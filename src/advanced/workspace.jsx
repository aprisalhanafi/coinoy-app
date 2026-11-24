import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarDays,ChartNoAxesCombined,Coins,FileText,FolderOpen,House,Link2,ListChecks,ReceiptText,WalletCards} from 'lucide-react';
import {useFinance} from '../daily/use-finance.js';
import {useCopy} from '../i18n.jsx';
import {Heading,Notice,Skeleton} from '../ui.jsx';
import {Offers,Projections} from '../preview/decisions.jsx';
import {Business,Documents} from '../preview/records.jsx';
import {Reports,Wealth} from '../preview/wealth.jsx';
import {Payoff} from './payoff.jsx';
import {Connections} from './connections.jsx';
import '../preview/workspace.css';
import './workspace.css';

const decisions=[
  ['kalender','Kalender',CalendarDays],
  ['penawaran','Penawaran',ReceiptText],
  ['pelunasan','Pelunasan',WalletCards],
  ['proyeksi','Proyeksi',ChartNoAxesCombined],
];
const dataPages=[
  ['portofolio','Portofolio',Coins],
  ['laporan','Laporan',ListChecks],
  ['dokumen','Dokumen',FileText],
  ['usaha','Usaha',House],
  ['koneksi','Koneksi',Link2],
];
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

function WorkspacePage({tab,params,session,request,plan,openCash,openReceipt}) {
  const remote=useFinance(request,path,session.space);
  const {t}=useCopy();
  const [status,setStatus]=useState(false);
  const Page=pages[tab];
  const props=remote.data&&{
    state:remote.data.state,today:remote.data.today,personal:true,busy:remote.blocked,params,plan,openCash,openReceipt,session,request,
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
    {tab==='proyeksi'&&<a className="preview-inline-link" href="#simulasi">{t('Lihat simulasi dari Rencana')} <ArrowRight size={16} aria-hidden="true"/></a>}
  </>;
}

export default function FinanceArea({area,address,calendar,...props}) {
  const {t}=useCopy();
  const menu=useRef(null);
  const seen=useRef(null);
  const [segment,query='']=address.split('?');
  const params=new URLSearchParams(query);
  const isDecisions=area==='keputusan';
  const tabs=isDecisions?decisions:dataPages;
  const tab=tabs.find(([id])=>id===segment.split('/')[1])?.[0]??tabs[0][0];
  useEffect(()=>{
    if(seen.current&&seen.current!==tab)menu.current?.focus({preventScroll:true});
    seen.current=tab;
  },[tab]);
  return <div className="preview-workspace advanced-workspace">
    {tab!=='kalender'&&<Heading title={isDecisions?'Uji keputusan besar':'Data keuangan'}
      description={isDecisions?'Bandingkan biaya, dampak ke anggaran, dan waktu yang lo butuhkan.'
        :'Kelola aset, laporan, dokumen, dan catatan usaha dari akun pribadi.'}/>}
    <nav className="advanced-tabs" aria-label={t(isDecisions?'Menu Keputusan':'Menu Data')} tabIndex={-1} ref={menu}>
      {tabs.map(([id,label,Icon])=><a href={'#'+area+(id==='kalender'?'':'/'+id)} key={id} aria-current={id===tab?'page':undefined}>
        <Icon size={17} aria-hidden="true"/><span>{t(label)}</span>
      </a>)}
    </nav>
    {tab==='kalender'?calendar:<WorkspacePage key={address} {...{tab,params,...props}}/>}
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
