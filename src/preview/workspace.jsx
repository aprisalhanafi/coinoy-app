import {useCallback,useEffect,useRef,useState} from 'react';
import {
  ArrowRight, Banknote, CalendarDays, ChartNoAxesCombined, CircleHelp, ClipboardList, Coins, FileText,
  FlaskConical, House, Link2, ListChecks, ReceiptText, Sparkles, Target, Users, Wallet, WalletCards,
} from 'lucide-react';
import {balances} from '../../domain/preview/ledger.js';
import {previewActions} from '../../domain/preview/model.js';
import {useCopy} from '../i18n.jsx';
import {CashCalendarPage} from '../cash-calendar.jsx';
import {Details,Notice,Panel,Skeleton} from '../ui.jsx';
import {Accounts,Activity} from './ledger.jsx';
import {Budget,Goals,SharedPlans} from './planning.jsx';
import {Offers,Projections} from './decisions.jsx';
import {Reports,Wealth} from './wealth.jsx';
import {Business,Documents} from './records.jsx';
import {Services} from './services.jsx';
import {Assistant,Recommended} from './assistant.jsx';
import {ListLink,download,linkTo} from './shared.jsx';
import './workspace.css';

const groups=[
  {label:'Mulai',tabs:[['mulai','Ikhtisar',FlaskConical]]},
  {label:'Uang harian',tabs:[['rekening','Rekening',Wallet],['aktivitas','Transaksi',ClipboardList],['anggaran','Anggaran dan tagihan',WalletCards]]},
  {label:'Rencana',tabs:[['tujuan','Tujuan dan gajian',Target],['bersama','Patungan',Users],['kalender','Keputusan kas',CalendarDays],
    ['penawaran','Penawaran',ReceiptText],['proyeksi','Perkiraan',ChartNoAxesCombined]]},
  {label:'Data dan aset',tabs:[['aset','Kekayaan',Coins],['laporan','Laporan',ListChecks],['dokumen','Dokumen',FileText],['usaha','Usaha dan sewa',House]]},
  {label:'Layanan',tabs:[['koneksi','Koneksi dan layanan',Link2],['asisten','Asisten uji',Sparkles]]},
];
const catalog=groups.flatMap(group=>group.tabs);
const pages={rekening:Accounts,aktivitas:Activity,anggaran:Budget,tujuan:Goals,bersama:SharedPlans,penawaran:Offers,proyeksi:Projections,
  aset:Wealth,laporan:Reports,dokumen:Documents,usaha:Business,koneksi:Services,asisten:Assistant};

function locationInfo() {
  const [path,query='']=location.hash.split('?');
  const segment=path.split('/')[1];
  return {tab:catalog.some(([id])=>id===segment)?segment:'mulai',params:new URLSearchParams(query)};
}

function Overview({state,today,mutate,busy,revision}) {
  const {t,money}=useCopy();
  const [confirm,setConfirm]=useState(false);
  const liquid=balances(state.ledger).filter(row=>row.cash).reduce((sum,row)=>sum+row.rupiah,0);
  const explored=[
    {tab:'aktivitas',title:'Coba impor dan deteksi duplikat',description:'Impor CSV contoh dua kali, lalu periksa transaksi.',Icon:ClipboardList,done:state.ledger.batches.length>0},
    {tab:'kalender',title:'Uji belanja saat gaji bergeser',description:'Gunakan contoh pembelian Rp750.000.',Icon:CalendarDays},
    {tab:'bersama',title:'Setujui bagian sebagai pasangan',description:'Ganti peran uji dan lihat total patungan berubah.',Icon:Users,done:state.shared.some(row=>row.approved.owner&&row.approved.partner)},
    {tab:'penawaran',title:'Bandingkan dua mobil listrik',description:'Lihat selisih biaya, lalu uji uang muka di kalender.',Icon:ReceiptText,done:state.offers.length>3},
    {tab:'koneksi',title:'Uji sinkron bank dan pembayaran',description:'Lihat status belum selesai, gagal, dan berhasil.',Icon:Banknote,done:state.services.length>0||Object.values(state.providers).some(row=>row.pulls>0)},
  ];
  return <>
    <div className="preview-overview">
      <section className="preview-balance">
        <span>{t('Uang harian contoh')}</span>
        <strong>{money(liquid)}</strong>
        <p>{t('Dari rekening yang dimasukkan ke uang harian.')}</p>
        <a className="preview-inline-link" href={linkTo('rekening')}>{t('Lihat rekening')} <ArrowRight size={16} aria-hidden="true"/></a>
      </section>
      <Panel title="Perlu ditinjau hari ini">
        <Recommended items={previewActions(state,today)} {...{mutate,busy}}/>
      </Panel>
    </div>
    <div className="preview-split">
      <Panel title="Coba satu alur" description="Mulai dari contoh. Semua halaman tersedia dari menu Ruang Uji.">
        <div className="preview-quickstart">{explored.map(item=><ListLink key={item.tab} {...item}/>)}</div>
      </Panel>
      <Panel title="Peta fitur" description="Buka halaman sesuai keputusan atau pekerjaan yang ingin lo coba.">
        <div className="preview-map">{groups.slice(1).map(group=><div key={group.label}>
          <h3>{t(group.label)}</h3>
          {group.tabs.map(([id,label,Icon])=><ListLink key={id} tab={id} title={label} Icon={Icon}/>)}
        </div>)}</div>
      </Panel>
    </div>
    <Details title="Data Ruang Uji">
      <div className="preview-actions">
        <button type="button" className="btn secondary" onClick={()=>download('coinoy-ruang-uji.json',JSON.stringify({
          format:'coinoy-preview-1',captured:today,revision,data:state,
        },null,2),'application/json')}>{t('Unduh data uji')}</button>
        <button type="button" className="quiet" disabled={busy} onClick={async()=>{
          if(!confirm){setConfirm(true);return;}
          if(await mutate({type:'reset',confirmed:true}))setConfirm(false);
        }}>{t(confirm?'Konfirmasi reset data modul':'Reset data modul uji')}</button>
      </div>
      {confirm&&<p className="muted small">{t('Reset mengembalikan data contoh di modul ini. Kalender uji memiliki catatan tersendiri.')}</p>}
    </Details>
  </>;
}

export default function PreviewWorkspace({session,request,onReturn}) {
  const {t}=useCopy();
  const [route,setRoute]=useState(locationInfo);
  const [remote,setRemote]=useState(null),[error,setError]=useState(null),[busy,setBusy]=useState(false),[success,setSuccess]=useState(false);
  const inFlight=useRef(false);
  const navFocus=useRef(null);
  const load=useCallback(async signal=>{
    try {
      const value=await request('/api/preview',session.space,{signal});
      if(!signal?.aborted) {setRemote(value);setError(null);}
    }catch(err) {if(!signal?.aborted)setError(err);}
  },[session.space,request]);
  useEffect(()=>{
    const signal=new AbortController();
    void load(signal.signal);
    return ()=>signal.abort();
  },[load]);
  useEffect(()=>{
    const update=()=>{
      if(!location.hash.startsWith('#ruang-uji'))return;
      setRoute(locationInfo());
    };
    window.addEventListener('hashchange',update);
    return ()=>window.removeEventListener('hashchange',update);
  },[]);
  useEffect(()=>{
    if(!navFocus.current)return;
    navFocus.current.focus({preventScroll:true});
  },[route.tab]);

  async function mutate(action) {
    if(inFlight.current||!remote||error?.code==='preview_changed')return false;
    setBusy(true);setError(null);setSuccess(false);inFlight.current=true;
    const command={action,revision:remote.revision,requestId:crypto.randomUUID()};
    try {
      const next=await request('/api/preview',session.space,{method:'POST',body:command});
      setRemote(next);setSuccess(true);return true;
    }catch(err) {setError(err);return false;}
    finally{setBusy(false);inFlight.current=false;}
  }
  const apiCalendar=useCallback((space,options)=>request('/api/preview/calendar',space,options),[request]);
  const group=groups.find(group=>group.tabs.some(([id])=>id===route.tab));
  const title=catalog.find(([id])=>id===route.tab)[1];
  const Page=pages[route.tab];
  const props=remote?{state:remote.state,today:remote.today,revision:remote.revision,busy:busy||error?.code==='preview_changed',mutate,params:route.params}:null;
  const cashRaw=route.params.get('amount');
  const cashDate=route.params.get('date');
  const fromLink=/^[1-9]\d{0,12}$/.test(cashRaw??'')?{amount:Number(cashRaw),label:t('Pengeluaran yang diuji'),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(cashDate??'')&&cashDate>=remote?.today?{date:cashDate}:{})}:null;
  return <div className="preview-workspace">
    <header className="preview-top">
      <div><span><FlaskConical size={16} aria-hidden="true"/> {t('Ruang Uji')}</span>
        <h1 ref={navFocus} tabIndex={-1}>{t(title)}</h1>
        <p>{t('Data contoh. Rekening, layanan, dan tindakan mitra di sini adalah simulasi.')}</p></div>
      <button type="button" className="btn secondary" onClick={onReturn}>{t('Rencana pribadi')}</button>
    </header>
    <nav className="preview-groups" aria-label={t('Area Ruang Uji')}>{groups.map(item=><a href={linkTo(item.tabs[0][0])}
      key={item.label} aria-current={item===group?'true':undefined}>{t(item.label)}</a>)}</nav>
    {group.tabs.length>1&&<nav className="preview-subnav" aria-label={t('Halaman Ruang Uji')}>{group.tabs.map(([id,label,Icon])=>
      <a href={linkTo(id)} key={id} aria-current={id===route.tab?'page':undefined}><Icon size={17} aria-hidden="true"/>{t(label)}</a>)}</nav>}
    {error&&<Notice tone="error" live><span>{t(error.message)}</span>{(!remote||error.code==='preview_changed')&&
      <button type="button" className="quiet" onClick={()=>void load()}>{t('Muat ulang')}</button>}</Notice>}
    <div className="visually-hidden" aria-live="polite" role="status">{success?t('Tersimpan di Ruang Uji'):''}</div>
    {!remote&&!error&&<Skeleton label="Memuat Ruang Uji" layout="workspace"/>}
    {remote&&route.tab==='mulai'&&<Overview {...props}/>}
    {remote&&route.tab==='kalender'&&<CashCalendarPage embedded request={apiCalendar} session={session} openAccess={onReturn}
      initialPurchase={fromLink??{amount:750000,label:t('Kursus contoh'),date:remote.today}}
      section={route.params.get('section')}/>}
    {remote&&Page&&<Page key={route.tab+':'+route.params.get('doc')} {...props}/>}
    {route.tab!=='asisten'&&route.tab!=='mulai'&&<a className="preview-inline-link preview-help" href={linkTo('asisten')}>
      <CircleHelp size={16} aria-hidden="true"/>{t('Tanya Coinoy tentang rencana ini')}</a>}
  </div>;
}
