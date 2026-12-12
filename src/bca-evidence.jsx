import {Mail,Smartphone} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import './bca-evidence.css';

export const bcaHref='#data/integrasi/bca';

export function bcaTime(iso,locale,{day=true}={}) {
  if(!iso)return '';
  return new Intl.DateTimeFormat(locale,{...(day?{day:'numeric',month:'short'}:{}),hour:'2-digit',minute:'2-digit',
    hourCycle:'h23',timeZone:'Asia/Jakarta'}).format(new Date(iso))+' WIB';
}

export function BcaEvidence({bank}) {
  const {t}=useCopy();
  const sources=bank.sources??Object.keys(bank.receipts??{});
  return <div className="bca-evidence" aria-label={t('Sumber transaksi BCA')}>
    {bank.method&&<span>{bank.method}</span>}
    {sources.includes('MOBILE_PUSH')&&<span><Smartphone size={13} aria-hidden="true"/>{t('Android')}</span>}
    {sources.includes('EMAIL')&&<span><Mail size={13} aria-hidden="true"/>{t('Email')}</span>}
  </div>;
}
