import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowRight,Bell,BellRing,CircleCheck,Inbox,Link2} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {useFinance,useVisibleFinanceRefresh} from './daily/use-finance.js';
import {BcaReviewList,BulkApprove,NOTICES_CHANGED,announceNoticeChange,bcaNoticeCount} from './advanced/bca-review.jsx';
import {Heading,Notice,Panel,RequestNotice,Skeleton} from './ui.jsx';
import {RecordedList,lastSeenAuto,markAutoSeen} from './recorded-notices.jsx';
import './advanced/bca.css';
import './notifications.css';
import './balance-check.css';
import './transaction-inbox.css';
import {BankHealthNotice} from './bank-health.jsx';

const endpoint='/api/bca';
export const notificationsPath='data/notifikasi';

// Reads the counts for the toolbar: notices waiting for a decision, and automatic bookings not seen yet on this device.
// Refreshes on focus, on a slow timer, and right after any review.
function useNoticeCount(request,space) {
  const [count,setCount]=useState({waiting:0,toCheck:0});
  const running=useRef(null);
  const read=useCallback(async(event)=>{
    // The first read always runs; later timer and focus reads wait until the page is visible.
    if(running.current||(event!=='initial'&&document.visibilityState==='hidden'))return;
    const controller=new AbortController();
    running.current=controller;
    try {
      const view=await request(endpoint,space,{signal:controller.signal});
      setCount({waiting:bcaNoticeCount(view),toCheck:view.toCheck??0});
    }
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
  const {waiting,toCheck}=useNoticeCount(request,session.space);
  // Only what needs the person counts. Bank transactions booked automatically are done; they are listed on the page
  // (marked new) but never add to the badge, so the number always matches the label and the page.
  const count=waiting+toCheck;
  const label=[t('Notifikasi'),waiting&&t('{n} menunggu ditinjau',{n:waiting}),
    toCheck&&t(toCheck===1?'1 transaksi dari impor atau struk perlu dicek':'{count} transaksi dari impor atau struk perlu dicek',{count:toCheck})]
    .filter(Boolean).join(', ');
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
  // Captured once per visit, so what was new when the page opened stays marked while it is read.
  const [seen]=useState(lastSeenAuto);
  useVisibleFinanceRefresh(remote.refresh,Boolean(data&&!remote.error));
  useEffect(()=>{if(markAutoSeen(data))announceNoticeChange();},[data]);
  async function save(values) {
    setMessage('');
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    if(!response)return false;
    setMessage(values.type==='approve-all'?t('{n} transaksi tersimpan.',{n:response.posted??0}):
      t(values.type==='recategorize'?'Kategori diperbarui.':values.type==='approve'?'Transaksi tersimpan.':values.type==='reread'?'Notifikasi terbaca. Periksa sarannya, lalu simpan.':'Notifikasi diabaikan.'));
    announceNoticeChange();
    return true;
  }
  const waiting=data?.notices.filter(item=>item.status!=='unreadable')??[];
  const unreadable=data?.notices.filter(item=>item.status==='unreadable')??[];
  // Any bank counts: BCA (phone or email) and the email banks (Jago, Mandiri, SeaBank).
  const connected=Boolean(data?.account||Object.values(data?.banks??{}).some(row=>row.account)||data?.jago?.account||
    Object.values(data?.channels??{}).some(row=>row.enabled));
  const count=waiting.length+unreadable.length;
  const toCheck=data?.toCheck??0;
  return <div className="preview-workspace bca-workspace notifications-page">
    <Heading title="Notifikasi bank" description="Transaksi dari notifikasi bank: yang menunggu keputusanmu dan yang sudah tercatat."
      actions={<div className="notifications-actions">
        <a className="btn secondary" href="#data/integrasi/bank">{t('Atur notifikasi bank')} <ArrowRight size={16} aria-hidden="true"/></a>
        {/* The bell lists bank notices; reminders from Coinoy to the phone and email are set up elsewhere, so link it here. */}
        <a className="action-link" href="#data/akses/email"><BellRing size={16} aria-hidden="true"/>{t('Atur pengingat HP dan email')}</a>
      </div>}/>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry():remote.load())}>
        {t(remote.retry?'Coba lagi':'Muat ulang')}</button>
    </RequestNotice>}
    {data&&<BankHealthNotice view={data} showHealthy/>}
    {!data&&!remote.error&&<Skeleton label="Memuat notifikasi"/>}
    {message&&<Notice tone="success" live>{message}</Notice>}
    {data&&count>0&&<p className="notifications-summary">
      {t(count===1?'1 notifikasi menunggu keputusanmu':'{n} notifikasi menunggu keputusanmu',{n:count})}
    </p>}
    {toCheck>0&&<a className="inbox-link notifications-inbox" href="#harian/mutasi/tinjau">
      <Inbox size={17} aria-hidden="true"/>
      <span>{t(toCheck===1?'1 transaksi dari impor atau struk perlu dicek':'{count} transaksi dari impor atau struk perlu dicek',{count:toCheck})}</span>
      <ArrowRight size={16} aria-hidden="true"/>
    </a>}
    {waiting.length>0&&<Panel title="Perlu ditinjau" description="Simpan untuk memasukkan ke saldo dan laporan, atau abaikan kalau sudah tercatat.">
      <BulkApprove data={data} items={waiting} busy={remote.blocked} save={save}/>
      <BcaReviewList data={data} items={waiting} busy={remote.blocked} save={save} budgetLines={plan?.budgetLines}/>
    </Panel>}
    {unreadable.length>0&&<Panel title="Belum terbaca" description="Pilih Baca dari email, lalu beri screenshot atau teks emailnya. Format yang terbaca akan dikenali untuk email berikutnya.">
      <BcaReviewList data={data} items={unreadable} busy={remote.blocked} save={save} budgetLines={plan?.budgetLines}/>
      <a className="action-link notifications-manual" href="#harian/mutasi/catat">{t('Catat transaksi manual')} <ArrowRight size={15} aria-hidden="true"/></a>
    </Panel>}
    {data&&count===0&&!toCheck&&<div className="notifications-empty">
      {connected?<CircleCheck size={28} strokeWidth={1.6} aria-hidden="true"/>:<Link2 size={28} strokeWidth={1.6} aria-hidden="true"/>}
      <strong>{t(connected?'Semua sudah ditinjau':'Belum ada sumber notifikasi')}</strong>
      <p>{t(connected?'Transaksi baru dari bank yang tersambung akan muncul di sini kalau perlu dicek.':
        'Sambungkan notifikasi bank supaya transaksi bisa masuk tanpa dicatat satu per satu.')}</p>
      {!connected&&<a className="btn primary" href="#data/integrasi/bank">{t('Sambungkan notifikasi bank')} <ArrowRight size={16} aria-hidden="true"/></a>}
      {connected&&!data.recorded?.length&&<a className="action-link" href="#harian/mutasi">{t('Lihat riwayat transaksi')} <ArrowRight size={15} aria-hidden="true"/></a>}
    </div>}
    {data?.recorded?.length>0&&<Panel title="Sudah tercatat" description="Transaksi 14 hari terakhir yang dicatat dari notifikasi bank. Kategorinya kurang pas? Ganti di sini.">
      <RecordedList data={data} busy={remote.blocked} save={save} budgetLines={plan?.budgetLines} seen={seen}/>
      <a className="action-link notifications-manual" href="#harian/mutasi">{t('Lihat semua transaksi')} <ArrowRight size={15} aria-hidden="true"/></a>
    </Panel>}
  </div>;
}
