import {useEffect,useMemo,useState} from 'react';
import {ArrowRight,Scale,CalendarDays,ChartNoAxesCombined,Coins,FileText,FlaskConical,FolderOpen,House,Landmark,Link2,ListChecks,ReceiptText,Settings2,SlidersHorizontal,UsersRound,Wallet,WalletCards} from 'lucide-react';
import {useFinance} from '../daily/use-finance.js';
import {useCopy} from '../i18n.jsx';
import {comparePurchaseScenario,purchaseChanges,purchaseHref} from '../../domain/purchase-scenarios.js';
import {JourneyFollowUp,JourneyIndex,JourneyLinks} from '../journeys.jsx';
import {DecisionTest} from '../decision-cards.jsx';
import {Projection} from '../simulation.jsx';
import {Heading,Notice,RequestNotice,Skeleton} from '../ui.jsx';
import {Offers,Projections} from '../preview/decisions.jsx';
import {Business,Documents} from '../preview/records.jsx';
import {Reports,Wealth} from '../preview/wealth.jsx';
import {Payoff} from './payoff.jsx';
import {Connections} from './connections.jsx';
import {BankNotificationsWorkspace,NOTIFICATION_SOURCES} from './bank-notifications.jsx';
import {NotificationsPage} from '../notifications.jsx';
import {DecisionAssistant} from './decision-assistant.jsx';
import {PurchaseWorkspace,ReviewDifference,SavedPurchases} from './purchase.jsx';
import {BuyDecisionPage} from '../buy-decision.jsx';
import {TaxAssistant} from '../tax-assistant.jsx';
import '../preview/workspace.css';
import './workspace.css';
import './purchase.css';

// Grouped by the question people bring, and each description says when to pick it over its neighbours.
const decisions=[
  {href:'keputusan/tunai-cicil',label:'Tunai atau cicil?',description:'Satu barang apa pun: bayar tunai atau ambil cicilan, lengkap dengan sarannya.',Icon:Scale},
  {href:'keputusan/kalender/beli',label:'Cek sebelum belanja',description:'Cukup tidaknya saldo di tanggal kamu mau bayar.',Icon:Wallet},
  {href:'keputusan/cicilan',label:'Hitung cicilan',description:'Rumah atau kendaraan: bunga, tenor panjang, dan dana awal.',Icon:House},
  {href:'keputusan/penawaran',label:'Bandingkan penawaran',description:'Sudah punya beberapa penawaran kredit? Bandingkan DP, cicilan, dan total biaya.',Icon:ReceiptText},
];
const decisionGroups=[{title:'Mau beli sesuatu',items:decisions},{title:'Anggaran, kas, dan utang',items:[
  {href:'keputusan/anggaran',label:'Dampak ke anggaran',description:'Lihat pengaruh biaya baru atau perubahan gaji terhadap setoran bulanan.',Icon:SlidersHorizontal},
  {href:'keputusan/kalender',label:'Kalender kas',description:'Cocokkan saldo, jadwal gaji, dan tagihan.',Icon:CalendarDays},
  {href:'keputusan/pelunasan',label:'Lunasi lebih cepat',description:'Cek penghematan bunga dari pembayaran tambahan.',Icon:WalletCards},
]},{title:'Target jangka panjang',items:[
  {href:'keputusan/proyeksi/tujuan',label:'Perkiraan tujuan',description:'Perkirakan kapan targetmu tercapai.',Icon:Coins},
  {href:'keputusan/proyeksi',label:'Bandingkan skenario',description:'Uji asumsi untuk penghasilan, inflasi, dan pensiun.',Icon:ChartNoAxesCombined},
]}];
const documentTools=[
  {href:'data/dokumen',label:'Dokumen keuangan',description:'Lihat atau tambahkan struk dan penawaran.',Icon:FileText},
  {href:'data/laporan',label:'Laporan keuangan',description:'Lihat angka per periode dan unduh laporan.',Icon:ListChecks},
  {href:'data/pajak',label:'Asisten SPT tahunan',description:'Siapkan daftar harta, utang, dan penghasilan untuk Coretax.',Icon:Landmark},
  {href:'data/akses/impor',label:'Impor atau ekspor rencana',description:'Pindahkan rencana lewat Excel atau CSV.',Icon:FolderOpen,owner:true},
];
const moreGroups=[{title:'Dokumen dan laporan',items:documentTools},{title:'Patungan, aset, dan usaha',items:[
  {href:'rencana/bersama',label:'Ruang bersama',description:'Undang anggota, atur izin, dan rencanakan tujuan bersama.',Icon:UsersRound},
  {href:'data/portofolio',label:'Portofolio',description:'Catat aset dan perubahan nilainya.',Icon:Coins},
  {href:'data/usaha',label:'Pembukuan usaha',description:'Kelola arus kas dan invoice usaha atau properti sewa.',Icon:House},
]},{title:'Akun dan bantuan',items:[
  {href:'data/akses',label:'Pengaturan',description:'Kelola profil, preferensi, dan perangkat.',Icon:Settings2},
  {href:'data/integrasi',label:'Integrasi',description:'Hubungkan sumber yang mengisi transaksi secara otomatis.',Icon:Link2},
  {href:'data/koneksi',label:'Kurs dan izin data',description:'Lihat kurs dan kelola izin baca data.',Icon:SlidersHorizontal},
  {href:'ruang-uji/mulai',label:'Coba data contoh',description:'Jelajahi fitur dengan rekening dan anggaran contoh.',Icon:FlaskConical},
]}];
const views={
  penawaran:['Bandingkan penawaran','Pilih penawaran untuk membandingkan uang muka, cicilan, dan total biaya.'],
  pelunasan:['Lunasi lebih cepat','Hitung apakah pembayaran ekstra menghemat bunga setelah biaya.'],
  proyeksi:['Bandingkan skenario','Uji perubahan penghasilan, pengeluaran, imbal hasil, atau masa pensiun.'],
  portofolio:['Portofolio','Pantau aset dan nilai yang terakhir dicatat.'],
  laporan:['Laporan keuangan','Tinjau angka per periode dan pilih format laporan untuk diunduh.'],
  pajak:['Asisten SPT tahunan','Daftar harta, utang, dan penghasilan dari catatanmu, disusun seperti isian SPT di Coretax.'],
  dokumen:['Dokumen keuangan','Temukan bukti yang tersimpan atau tambahkan sumber baru.'],
  usaha:['Pembukuan usaha','Tinjau arus kas dan piutang tanpa mencampurnya dengan kas pribadi.'],
  koneksi:['Kurs dan izin data','Lihat referensi kurs dan kelola bagaimana data Coinoy bisa diakses.'],
};
const path='/api/private-workspace';
const pages={penawaran:Offers,proyeksi:Projections,pelunasan:Payoff,dokumen:Documents,usaha:Business,koneksi:Connections};
const replace=(_previous,response)=>response;

function RemoteIssue({remote}) {
  const {t}=useCopy();
  if(!remote.error)return null;
  return <RequestNotice error={remote.error}>
    <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry():remote.load())}>
      {t(remote.retry?'Coba simpan lagi':'Muat ulang')}
    </button>
  </RequestNotice>;
}

function LedgerData({request,session,tab,state,props}) {
  const remote=useFinance(request,'/api/personal-ledger',session.space);
  if(!remote.data)return remote.error?<RemoteIssue {...{remote}}/>:<Skeleton label="Memuat data rekening"/>;
  const view={...state,ledger:remote.data.state.ledger,plan:{cycle:1}};
  if(tab==='pajak')return <TaxAssistant ledger={remote.data.state.ledger} workspace={state} today={remote.data.today}/>;
  return tab==='portofolio'?<Wealth {...props} state={view}/>:<Reports {...props} state={view}/>;
}

function WorkspacePage({tab,detail,params,session,request,plan,openCash,openReceipt,navigate,purchaseProps}) {
  const comparing=tab==='purchase';
  const remote=useFinance(request,path+(comparing?'?view=purchases':''),session.space);
  const {t}=useCopy();
  const [status,setStatus]=useState(false);
  const Page=pages[tab];
  const props=remote.data&&{
    state:remote.data.state,today:remote.data.today,personal:true,busy:remote.blocked,view:detail,params,plan,openCash,openReceipt,navigate,session,request,
    fetchAttachment:id=>request('/api/workspace-file?id='+encodeURIComponent(id),session.space),
    mutate:async action=>{
      setStatus(false);
      const result=await remote.send({revision:remote.data.revision,requestId:crypto.randomUUID(),action},replace);
      if(result)setStatus(true);
      return Boolean(result);
    },
  };
  return <>
    {(!comparing||!props)&&<RemoteIssue {...{remote}}/>}
    <span className="visually-hidden" role="status">{status?t('Data pribadi tersimpan'):''}</span>
    {comparing&&!props&&<Heading title="Bandingkan pilihan pembelian"/>}
    {!props&&!remote.error&&<Skeleton label="Memuat ruang pribadi"/>}
    {comparing&&props&&<PurchaseWorkspace data={remote.data} {...{params,navigate,...purchaseProps}} busy={props.busy} mutate={props.mutate}
      saving={remote.busy} saveIssue={<RemoteIssue {...{remote}}/>} failed={Boolean(remote.error)}/>}
    {props&&tab==='penawaran'&&detail!=='tambah'&&!params.has('doc')&&<SavedPurchases records={props.state.purchaseScenarios} space={session.space}/>}
    {props&&Page&&<Page {...props}/>}
    {props&&['portofolio','laporan','pajak'].includes(tab)&&<LedgerData {...{request,session,tab,props,state:props.state}}/>}
  </>;
}

export default function FinanceArea({area,address,section,detail,params,calendar,s,projection,scopeControl,openTarget,decisionDraft,updateDecision,tour,
  purchaseProps,openOffer,openGuide,renderCash,...props}) {
  const {t}=useCopy();
  const isDecisions=area==='keputusan';
  const tab=section;
  // One "Notifikasi bank" page; #data/integrasi/<bank> opens it with that bank chosen, so older links keep working.
  if(!isDecisions&&['integrasi','koneksi'].includes(tab)&&(detail==='bank'||NOTIFICATION_SOURCES.some(row=>row.id===detail)))
    return <BankNotificationsWorkspace bank={detail==='bank'?'':detail} {...props}/>;
  if(!isDecisions&&tab==='notifikasi')return <NotificationsPage {...props}/>;
  if(!isDecisions&&tab==='integrasi')return <div className="directory-workspace">
    <Heading title="Integrasi" description="Masukkan transaksi, sambungkan sumber, atau beri aplikasi lain izin baca."/>
    <JourneyIndex groups={[{title:'Masukkan data',items:[
      {href:'data/integrasi/bank',label:'Notifikasi bank',description:'BCA, Jago, Mandiri, SeaBank, dan lainnya. Catat dari notifikasi HP atau email bank.',Icon:Link2},
      {href:'harian/mutasi/impor',label:'Impor transaksi CSV',description:'Tinjau riwayat bank atau dompet sebelum mencatatnya.',Icon:ReceiptText},
      {href:'data/akses/impor',label:'Impor atau ekspor rencana',description:'Pindahkan rencana lewat Excel atau CSV.',Icon:FolderOpen,owner:true},
    ].filter(item=>!item.owner||props.session.role==='owner')},{title:'Referensi dan izin',items:[
      {href:'data/koneksi',label:'Kurs dan izin data',description:'Lihat referensi Bank Indonesia atau buat kunci baca yang bisa dicabut.',Icon:SlidersHorizontal},
    ]}]}/>
  </div>;
  if(isDecisions&&tab==='kalender')return calendar;
  if(isDecisions&&tab==='tunai-cicil')return <BuyDecisionPage s={s} request={props.request} session={props.session}/>;
  if(isDecisions&&tab==='penawaran'&&detail==='uji')return <div className="purchase-route">
    <WorkspacePage key={address} tab="purchase" detail={detail} params={params} purchaseProps={{...purchaseProps,address}} {...props}/>
  </div>;
  if(isDecisions&&tab==='anggaran')return <div className="journey-home">
    <Heading title="Dampak ke anggaran" description="Lihat pengaruh biaya baru atau perubahan gaji terhadap setoran bulanan."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <DecisionTest key={s.scope} {...{s,projection,openTarget,decisionDraft,updateDecision}} dedicated/>
    <JourneyFollowUp title="Butuh cek yang berbeda?" items={[
      {href:'keputusan/kalender/beli',label:'Cek sebelum belanja',description:'Pakai saldo aktual dan tanggal tagihan untuk cek satu pembelian.',Icon:CalendarDays},
      {href:'keputusan/anggaran/gabungan',label:'Biaya awal dan biaya rutin',description:'Hitung efek dua biaya sekaligus, misalnya biaya daftar dan langganan.',Icon:SlidersHorizontal},
    ]}/>
  </div>;
  if(isDecisions&&tab==='proyeksi'&&detail==='tujuan')return <div className="journey-home">
    <Heading title="Perkiraan tujuan" description="Lihat bagaimana saldo tujuan bisa tumbuh dengan setoran di rencana."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <Projection {...{s,projection}}/>
    <JourneyFollowUp title="Sesuaikan target" items={[
      {href:'rencana/tujuan',label:'Atur tujuan',description:'Ubah setoran atau target, lalu lihat lagi dampaknya.',Icon:SlidersHorizontal},
    ]}/>
  </div>;
  if(!isDecisions&&tab==='arsip')return <div className="directory-workspace">
    <Heading title="Dokumen dan laporan" description="Simpan bukti, buka laporan, atau pindahkan data."/>
    <JourneyLinks items={documentTools.filter(item=>!item.owner||props.session.role==='owner')}/>
  </div>;
  if(!Object.hasOwn(views,tab))return isDecisions?<div className="directory-workspace">
    <Heading title="Simulasi" description="Uji keputusan sebelum dijalankan: belanja, cicilan, anggaran, dan target."/>
    <DecisionAssistant {...{s,projection,openTarget,decisionDraft,updateDecision,openOffer,openGuide,renderCash}}/>
    <JourneyIndex groups={decisionGroups}/>
  </div>:<div className="directory-workspace">
    <Heading title="Lainnya" actions={<button className="btn secondary" type="button" onClick={tour}>{t('Buka panduan')}</button>}/>
    <JourneyIndex groups={moreGroups.map(group=>({...group,
      items:group.items.filter(item=>!item.owner||props.session.role==='owner'),
    }))}/>
  </div>;

  const offerForm=tab==='penawaran'&&(detail==='tambah'||params.has('doc'));
  const documentForm=tab==='dokumen'&&detail==='tambah';
  const documentDetail=tab==='dokumen'&&params.has('doc');
  const scenarioForm=tab==='proyeksi'&&detail==='skenario';
  const [title,description]=offerForm?['Tambah penawaran','Isi angka dari penyedia, atau periksa draf dari dokumen.']
    :documentForm?['Tambah dokumen','Pilih jenis sumber, lampirkan berkas, lalu tinjau sebelum menyimpan.']
      :documentDetail?['Rincian dokumen','Periksa sumber asli atau gunakan datanya sebagai draf.']
        :scenarioForm?['Buat skenario','Tetapkan satu perubahan yang ingin kamu bandingkan.']:views[tab];
  return <div className="preview-workspace advanced-workspace">
    <Heading {...{title,description}} actions={tab==='penawaran'&&!offerForm&&<a className="btn primary" href={'#'+purchaseHref()} data-offer-transition>
      {t('Uji pembelian')} <ArrowRight size={16} aria-hidden="true"/>
    </a>}/>
    <WorkspacePage key={address} {...{tab,detail,params,...props}}/>
  </div>;
}

export function OfferAlert({session,request}) {
  const {t}=useCopy();
  const {data,load}=useFinance(request,path+'?view=attention',session.space);
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==='visible')void load();};
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[load]);
  const offer=data?.offer;
  const review=data?.purchaseReview;
  const change=useMemo(()=>review?purchaseChanges(review.current.output,comparePurchaseScenario(review.current.input,review.context)):null,[review]);
  if(change) {
    const {current,context}=review;
    const cause=current.assumptions.income!==context.summary.income?'Pemasukan rencana berubah':
      current.assumptions.committed!==context.summary.committed?'Pengeluaran rencana berubah':
      current.calendarRevision!==context.calendarRevision?'Saldo atau jadwal kas berubah':'Rencana tujuan berubah';
    return <aside className="purchase-review" aria-label={t('Tinjau skenario pembelian')}>
      <div><p>{t(cause)}</p><h2>{current.input.label}</h2>
        <ReviewDifference change={change} goal={context.summary.goalNames[current.input.goal]}/>
      </div>
      <a className="btn secondary" href={'#'+purchaseHref({skenario:review.id})} data-offer-transition>
        {t('Bandingkan ulang')} <ArrowRight size={16} aria-hidden="true"/>
      </a>
    </aside>;
  }
  if(!offer)return null;
  return <aside className="cash-dashboard-alert" aria-label={t('Tinjau penawaran')}>
    <FolderOpen size={22} aria-hidden="true"/>
    <div><strong>{t(offer.expired?'Penawaran perlu diperbarui':'Penawaran mendekati kedaluwarsa')}</strong>
      <p>{offer.label} · {t('Berlaku sampai {date}',{date:offer.expires})}</p>
    </div>
    <a className="btn secondary" href={'#keputusan/penawaran?offer='+encodeURIComponent(offer.id)}>
      {t('Tinjau penawaran')} <ArrowRight size={16} aria-hidden="true"/>
    </a>
  </aside>;
}
