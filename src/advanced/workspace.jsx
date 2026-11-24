import {useState} from 'react';
import {ArrowRight,CalendarDays,ChartNoAxesCombined,Coins,FileText,FolderOpen,House,Link2,ListChecks,ReceiptText,Settings2,SlidersHorizontal,Wallet,WalletCards} from 'lucide-react';
import {useFinance} from '../daily/use-finance.js';
import {useCopy} from '../i18n.jsx';
import {JourneyBack,JourneyFollowUp,JourneyIndex} from '../journeys.jsx';
import {DecisionTest} from '../decision-cards.jsx';
import {Projection} from '../simulation.jsx';
import {Heading,Notice,Skeleton} from '../ui.jsx';
import {Offers,Projections} from '../preview/decisions.jsx';
import {Business,Documents} from '../preview/records.jsx';
import {Reports,Wealth} from '../preview/wealth.jsx';
import {Payoff} from './payoff.jsx';
import {Connections} from './connections.jsx';
import '../preview/workspace.css';
import './workspace.css';

const decisions=[{title:'Belanja dan arus kas',items:[
  {href:'keputusan/anggaran',label:'Simulasi anggaran',description:'Cek biaya baru atau pemasukan turun terhadap setoran bulanan.',Icon:SlidersHorizontal},
  {href:'keputusan/kalender',label:'Cek kalender kas',description:'Lihat kapan saldo turun, gaji masuk, atau tagihan jatuh tempo.',Icon:CalendarDays},
  {href:'keputusan/kalender/beli',label:'Uji sebelum beli',description:'Cari tahu apakah satu pembelian muat pada tanggal tertentu.',Icon:Wallet},
]},{title:'Pinjaman dan cicilan',items:[
  {href:'keputusan/cicilan',label:'Hitung cicilan',description:'Simulasikan KPR atau pembiayaan kendaraan.',Icon:House},
  {href:'keputusan/penawaran',label:'Bandingkan penawaran',description:'Bandingkan uang muka, cicilan, dan total biaya dari penyedia.',Icon:ReceiptText},
  {href:'keputusan/pelunasan',label:'Lunasi lebih cepat',description:'Uji tambahan pembayaran dan penghematan bunga setelah biaya.',Icon:WalletCards},
]},{title:'Tujuan jangka panjang',items:[
  {href:'keputusan/proyeksi/tujuan',label:'Lihat proyeksi tujuan',description:'Perkirakan kapan targetmu tercapai dengan setoran saat ini.',Icon:Coins},
  {href:'keputusan/proyeksi',label:'Bandingkan skenario',description:'Lihat dampak perubahan pemasukan, inflasi, atau pensiun.',Icon:ChartNoAxesCombined},
]}];
const dataPages=[{title:'Aset dan laporan',items:[
  {href:'data/portofolio',label:'Portofolio',description:'Catat aset dan perubahan nilainya.',Icon:Coins},
  {href:'data/laporan',label:'Laporan keuangan',description:'Tinjau saldo, arus kas, dan unduh laporan.',Icon:ListChecks},
]},{title:'Dokumen dan usaha',items:[
  {href:'data/dokumen',label:'Dokumen keuangan',description:'Simpan bukti atau siapkan draf transaksi dari struk.',Icon:FileText},
  {href:'data/usaha',label:'Pembukuan usaha',description:'Catat arus kas, invoice, dan piutang usaha atau properti sewa.',Icon:House},
]},{title:'Impor, ekspor, dan akses',items:[
  {href:'data/akses/impor',label:'Impor atau ekspor rencana',description:'Pindahkan data rencana antara Coinoy, Excel, dan CSV.',Icon:FileText},
  {href:'data/akses',label:'Akses dan perangkat',description:'Kelola perangkat aktif, akun, dan cadangan.',Icon:Settings2},
  {href:'data/koneksi',label:'Koneksi dan kurs',description:'Lihat kurs referensi, opsi berbagi data, dan status integrasi.',Icon:Link2},
]}];
const views={
  penawaran:['Bandingkan penawaran','Pilih penawaran untuk membandingkan uang muka, cicilan, dan total biaya.'],
  pelunasan:['Lunasi lebih cepat','Hitung apakah pembayaran ekstra menghemat bunga setelah biaya.'],
  proyeksi:['Bandingkan skenario','Uji perubahan penghasilan, pengeluaran, imbal hasil, atau masa pensiun.'],
  portofolio:['Portofolio','Pantau aset dan nilai yang terakhir dicatat.'],
  laporan:['Laporan keuangan','Tinjau angka per periode dan pilih format laporan untuk diunduh.'],
  dokumen:['Dokumen keuangan','Temukan bukti yang tersimpan atau tambahkan sumber baru.'],
  usaha:['Pembukuan usaha','Tinjau arus kas dan piutang tanpa mencampurnya dengan kas pribadi.'],
  koneksi:['Koneksi dan kurs','Lihat referensi kurs dan kelola bagaimana data Coinoy bisa diakses.'],
};
const path='/api/private-workspace';
const pages={penawaran:Offers,proyeksi:Projections,pelunasan:Payoff,dokumen:Documents,usaha:Business,koneksi:Connections};
const replace=(_previous,response)=>response;

function RemoteIssue({remote}) {
  const {t}=useCopy();
  if(!remote.error)return null;
  return <Notice tone="error" live>{t(remote.error.message)}{' '}
    <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry():remote.load())}>
      {t(remote.retry?'Coba simpan lagi':'Muat ulang')}
    </button>
  </Notice>;
}

function LedgerData({request,session,tab,state,props}) {
  const remote=useFinance(request,'/api/personal-ledger',session.space);
  if(!remote.data)return remote.error?<RemoteIssue {...{remote}}/>:<Skeleton label="Memuat data rekening"/>;
  const view={...state,ledger:remote.data.state.ledger,plan:{cycle:1}};
  return tab==='portofolio'?<Wealth {...props} state={view}/>:<Reports {...props} state={view}/>;
}

function WorkspacePage({tab,detail,params,session,request,plan,openCash,openReceipt,navigate}) {
  const remote=useFinance(request,path,session.space);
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
    <RemoteIssue {...{remote}}/>
    <span className="visually-hidden" role="status">{status?t('Data pribadi tersimpan'):''}</span>
    {!props&&!remote.error&&<Skeleton label="Memuat ruang pribadi"/>}
    {props&&Page&&<Page {...props}/>}
    {props&&['portofolio','laporan'].includes(tab)&&<LedgerData {...{request,session,tab,props,state:props.state}}/>}
  </>;
}

export default function FinanceArea({area,address,section,detail,params,calendar,s,projection,scopeControl,openTarget,decisionDraft,updateDecision,...props}) {
  const isDecisions=area==='keputusan';
  const tab=section;
  const decisionBack={href:'keputusan',label:'Kembali ke Keputusan'};
  const dataBack={href:'data',label:'Kembali ke Data'};
  if(isDecisions&&tab==='kalender')return calendar;
  if(isDecisions&&tab==='anggaran')return <div className="journey-home">
    <JourneyBack {...decisionBack}/>
    <Heading title="Simulasi anggaran" description="Uji perubahan selama sebulan dengan anggaran dan setoran rencanamu."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <DecisionTest key={s.scope} {...{s,projection,openTarget,decisionDraft,updateDecision}} dedicated/>
    <JourneyFollowUp title="Butuh cek yang berbeda?" items={[
      {href:'keputusan/kalender/beli',label:'Uji sebelum beli',description:'Pakai saldo aktual dan tanggal tagihan untuk cek satu pembelian.',Icon:CalendarDays},
      {href:'keputusan/anggaran/gabungan',label:'Biaya awal dan biaya rutin',description:'Hitung efek dua biaya sekaligus, misalnya biaya daftar dan langganan.',Icon:SlidersHorizontal},
    ]}/>
  </div>;
  if(isDecisions&&tab==='proyeksi'&&detail==='tujuan')return <div className="journey-home">
    <JourneyBack {...decisionBack}/>
    <Heading title="Proyeksi tujuan" description="Lihat bagaimana saldo tujuan bisa tumbuh dengan setoran di rencana."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <Projection {...{s,projection}}/>
    <JourneyFollowUp title="Sesuaikan target" items={[
      {href:'rencana/tujuan',label:'Atur tujuan',description:'Ubah setoran atau target, lalu lihat lagi dampaknya.',Icon:SlidersHorizontal},
    ]}/>
  </div>;
  if(!Object.hasOwn(views,tab))return <div className="journey-home">
    <Heading title={isDecisions?'Uji keputusan':'Data keuangan'} description={isDecisions?
      'Pilih yang ingin kamu putuskan, dari belanja minggu ini sampai target jangka panjang.':
      'Cari angka, bukti, atau pengaturan yang kamu perlukan.'}/>
    <JourneyIndex groups={isDecisions?decisions:dataPages.map(group=>({...group,
      items:group.items.filter(item=>item.href!=='data/akses/impor'||props.session.role==='owner'),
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
  const parent=offerForm?{href:'keputusan/penawaran',label:'Kembali ke penawaran'}
    :scenarioForm?{href:'keputusan/proyeksi',label:'Kembali ke skenario'}
      :documentForm||documentDetail?{href:'data/dokumen',label:'Kembali ke dokumen'}:isDecisions?decisionBack:dataBack;
  return <div className="preview-workspace advanced-workspace">
    <JourneyBack {...parent}/>
    <Heading {...{title,description}}/>
    <WorkspacePage key={address} {...{tab,detail,params,...props}}/>
  </div>;
}

export function OfferAlert({session,request}) {
  const {t}=useCopy();
  const {data}=useFinance(request,path+'?view=attention',session.space);
  const offer=data?.offer;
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
