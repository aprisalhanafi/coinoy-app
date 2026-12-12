import {useEffect,useState} from 'react';
import {MailWarning,Settings2,X} from 'lucide-react';
import {bankHealth} from '../domain/bank-health.js';
import {useCopy} from './i18n.jsx';
import {track} from './usage.js';

const dismissedKey='coinoy.bank-quiet.dismissed';
const readDismissed=()=>{try{return JSON.parse(localStorage.getItem(dismissedKey)??'{}')??{};}catch{return {};}};

export function lastArrival(t,row) {
  return row.days===0?t('Notifikasi {bank} terakhir masuk hari ini',{bank:row.name}):
    row.days===1?t('Notifikasi {bank} terakhir masuk kemarin',{bank:row.name}):
    t('Notifikasi {bank} terakhir masuk {n} hari lalu',{bank:row.name,n:row.days});
}

// Pass `view` when the /api/bca view is already loaded; otherwise the notice reads it once by itself.
export function BankHealthNotice({view:given,request,space,showHealthy=false}) {
  const {t}=useCopy();
  const [loaded,setLoaded]=useState(null);
  const [dismissed,setDismissed]=useState(readDismissed);
  useEffect(()=>{
    if(given||!request)return;
    const controller=new AbortController();
    request('/api/bca',space,{signal:controller.signal}).then(setLoaded).catch(()=>{});
    return ()=>controller.abort();
  },[given,request,space]);
  const rows=bankHealth(given??loaded);
  const quiet=rows.filter(row=>row.quiet&&dismissed[row.bank]!==row.last);
  if(!quiet.length) {
    if(!showHealthy||!rows.length)return null;
    return <p className="bank-health-ok">{rows.map(row=>lastArrival(t,row)).join(' · ')}</p>;
  }
  const dismiss=()=>{
    const next={...dismissed,...Object.fromEntries(quiet.map(row=>[row.bank,row.last]))};
    setDismissed(next);
    try{localStorage.setItem(dismissedKey,JSON.stringify(next));}catch{}
  };
  return <section className="bank-health" aria-label={t('Pencatatan otomatis')}>
    <MailWarning size={18} aria-hidden="true"/>
    <div>
      <strong>{quiet.map(row=>lastArrival(t,row)).join(' · ')}</strong>
      <p>{t('Kalau sejak itu kamu bertransaksi, penerusan email mungkin terputus. Cek pengaturannya supaya transaksi tetap tercatat sendiri.')}</p>
      <div className="bank-health-actions">
        <a className="action-link is-main" href="#data/integrasi/bank" onClick={()=>track('bank.health-open')}>
          <Settings2 size={15} aria-hidden="true"/>{t('Cek penerusan email')}</a>
        <button type="button" className="quiet" onClick={dismiss}><X size={15} aria-hidden="true"/>{t('Memang tidak ada transaksi')}</button>
      </div>
    </div>
  </section>;
}
