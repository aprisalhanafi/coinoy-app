import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowRight,Bell,Check,CircleCheck,Link2} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {useFinance,useVisibleFinanceRefresh} from './daily/use-finance.js';
import {BcaReviewList,BulkApprove,NOTICES_CHANGED,announceNoticeChange,bcaNoticeCount} from './advanced/bca-review.jsx';
import {Heading,Panel,RequestNotice,Skeleton} from './ui.jsx';
import './advanced/bca.css';
import './notifications.css';

const endpoint='/api/bca';
export const notificationsPath='data/notifikasi';

// Reads only the waiting count for the toolbar. Refreshes on focus, on a slow timer, and right after any review.
function useNoticeCount(request,space) {
  const [count,setCount]=useState(0);
  const running=useRef(null);
  const read=useCallback(async(event)=>{
    // The first read always runs; later timer and focus reads wait until the page is visible.
    if(running.current||(event!=='initial'&&document.visibilityState==='hidden'))return;
    const controller=new AbortController();
    running.current=controller;
    try {setCount(bcaNoticeCount(await request(endpoint,space,{signal:controller.signal})));}
    catch { /* The badge keeps its last value; the page shows the error. */ }
    finally {if(running.current===controller)running.current=null;}
  },[request,space]);
  useEffect(()=>{
    void read('initial');
    const interval=window.setInterval(read,60_000);
    document.addEventListener('visibilitychange',read);
    window.addEventListener('focus',read);
    window.addEventListener(NOTICES_CHANGED,read);
    return ()=>{
      clearInterval(interval);running.current?.abort();running.current=null;
      document.removeEventListener('visibilitychange',read);
      window.removeEventListener('focus',read);
      window.removeEventListener(NOTICES_CHANGED,read);
    };
  },[read]);
  return count;
}

// `current` comes from the app's route, which changes without a hashchange event.
export function NotificationBell({session,request,current}) {
  const {t}=useCopy();
  const count=useNoticeCount(request,session.space);
  const label=count?t('Notifikasi, {n} menunggu ditinjau',{n:count}):t('Notifikasi');
  return <a className="finder-trigger notification-trigger" href={'#'+notificationsPath} aria-label={label} title={label}
    aria-current={current?'page':undefined} data-guide="notifications">
    <Bell size={19} strokeWidth={1.8} aria-hidden="true"/>
    {count>0&&<span className="notification-badge" aria-hidden="true">{count>99?'99+':count}</span>}
  </a>;
}

export function NotificationsPage({session,request,plan}) {
  const {t}=useCopy();
  const remote=useFinance(request,endpoint,session.space);
  const {data}=remote;
  const [message,setMessage]=useState('');
  useVisibleFinanceRefresh(remote.refresh,Boolean(data&&!remote.error));
  async function save(values) {
    setMessage('');
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    if(!response)return false;
    setMessage(values.type==='approve-all'?t('{n} transaksi tersimpan.',{n:response.posted??0}):
      t(values.type==='approve'?'Transaksi tersimpan.':values.type==='reread'?'Notifikasi terbaca. Periksa sarannya, lalu simpan.':'Notifikasi diabaikan.'));
    announceNoticeChange();
    return true;
  }
  const waiting=data?.notices.filter(item=>item.status!=='unreadable')??[];
  const unreadable=data?.notices.filter(item=>item.status==='unreadable')??[];
  // Any bank counts: BCA (phone or email) and the email banks (Jago, Mandiri, SeaBank).
  const connected=Boolean(data?.account||Object.values(data?.banks??{}).some(row=>row.account)||data?.jago?.account||
    Object.values(data?.channels??{}).some(row=>row.enabled));
  const count=waiting.length+unreadable.length;
  return <div className="preview-workspace bca-workspace notifications-page">
    <Heading title="Notifikasi" description="Transaksi dari notifikasi bank yang menunggu keputusanmu."
      actions={<a className="btn secondary" href="#data/integrasi/bank">{t('Atur sumber notifikasi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry():remote.load())}>
        {t(remote.retry?'Coba lagi':'Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label="Memuat notifikasi"/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{message}</p>}
    {data&&count>0&&<p className="notifications-summary">
      {t(count===1?'1 notifikasi menunggu keputusanmu':'{n} notifikasi menunggu keputusanmu',{n:count})}
    </p>}
    {waiting.length>0&&<Panel title="Perlu ditinjau" description="Simpan untuk memasukkan ke saldo dan laporan, atau abaikan kalau sudah tercatat.">
      <BulkApprove data={data} items={waiting} busy={remote.blocked} save={save}/>
      <BcaReviewList data={data} items={waiting} busy={remote.blocked} save={save} budgetLines={plan?.budgetLines}/>
    </Panel>}
    {unreadable.length>0&&<Panel title="Belum terbaca" description="Pilih Baca dari email, lalu beri screenshot atau teks emailnya. Format yang terbaca akan dikenali untuk email berikutnya.">
      <BcaReviewList data={data} items={unreadable} busy={remote.blocked} save={save} budgetLines={plan?.budgetLines}/>
      <a className="action-link notifications-manual" href="#harian/mutasi/catat">{t('Catat transaksi manual')} <ArrowRight size={15} aria-hidden="true"/></a>
    </Panel>}
    {data&&count===0&&<div className="notifications-empty">
      {connected?<CircleCheck size={28} strokeWidth={1.6} aria-hidden="true"/>:<Link2 size={28} strokeWidth={1.6} aria-hidden="true"/>}
      <strong>{t(connected?'Semua sudah ditinjau':'Belum ada sumber notifikasi')}</strong>
      <p>{t(connected?'Transaksi baru dari bank yang tersambung akan muncul di sini kalau perlu dicek.':
        'Sambungkan notifikasi bank supaya transaksi bisa masuk tanpa dicatat satu per satu.')}</p>
      {!connected&&<a className="btn primary" href="#data/integrasi/bank">{t('Sambungkan notifikasi bank')} <ArrowRight size={16} aria-hidden="true"/></a>}
      {connected&&<a className="action-link" href="#harian/mutasi">{t('Lihat riwayat transaksi')} <ArrowRight size={15} aria-hidden="true"/></a>}
    </div>}
  </div>;
}
