import {ArrowRight,Eye,Landmark,Zap} from 'lucide-react';
import {EMAIL_BANKS,EMAIL_BANK_IDS} from '../../domain/email-banks.js';
import {useCopy} from '../i18n.jsx';
import {useFinance} from '../daily/use-finance.js';
import {Heading,Panel} from '../ui.jsx';
import {BcaWorkspace} from './bca.jsx';
import {BankEmailWorkspace} from './bank-email.jsx';
import './bca.css';

// Every bank (and later e-wallet) whose notifications Coinoy reads lives behind one entry in Integrations. The person
// picks the source here; each tile says whether it is connected and how it records, so the list scales as sources grow.
export const NOTIFICATION_SOURCES=[
  {id:'bca',name:'BCA',detail:'Notifikasi HP dan email myBCA'},
  ...EMAIL_BANK_IDS.map(id=>({id,name:EMAIL_BANKS[id].name,detail:'Email transaksi {bank}'})),
];

function sourceState(data,id) {
  if(!data)return null;
  if(id==='bca') {
    const on=Boolean(data.account&&Object.values(data.channels??{}).some(row=>row.enabled));
    return on?{on,mode:data.mode}:{on:false};
  }
  const route=data.banks?.[id];
  return route?.account?{on:true,mode:route.mode}:{on:false};
}

function lastDelivery(data,id) {
  if(!data)return '';
  if(id==='bca')return Object.values(data.channels??{}).map(row=>row.last??'').sort().at(-1)??'';
  return data.banks?.[id]?.last??'';
}

// With no bank picked, the space under the tiles shows when each connected bank last sent something, so a silent
// connection is noticed without opening every bank.
function DeliveryOverview({data}) {
  const {t,locale}=useCopy();
  const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'});
  const rows=NOTIFICATION_SOURCES.filter(row=>sourceState(data,row.id)?.on);
  if(!rows.length)return null;
  return <Panel title="Kiriman terakhir" description="Kapan tiap bank yang tersambung terakhir mengirim notifikasi ke Coinoy.">
    <ul className="bank-deliveries">{rows.map(row=>{
      const last=lastDelivery(data,row.id);
      return <li key={row.id}><a href={`#data/integrasi/${row.id}`}>
        <strong>{row.name}</strong>
        <span>{last?format.format(new Date(last)):t('Belum ada kiriman')}</span>
        <ArrowRight size={15} aria-hidden="true"/>
      </a></li>;
    })}</ul>
  </Panel>;
}

export function BankNotificationsWorkspace({bank='',...props}) {
  const {t}=useCopy();
  const remote=useFinance(props.request,'/api/bca',props.session.space);
  const data=remote.data;
  const chosen=NOTIFICATION_SOURCES.find(row=>row.id===bank);
  const accountId=chosen?.id==='bca'?data?.account:data?.banks?.[bank]?.account;
  return <div className="preview-workspace bca-workspace">
    <Heading title="Notifikasi bank" description="Pilih bank, lalu sambungkan notifikasinya supaya transaksi tercatat tanpa diketik."
      actions={<a className="btn secondary" href={accountId?`#harian/mutasi?rekening=${encodeURIComponent(accountId)}`:'#data/notifikasi'}>
        {t(accountId?'Lihat transaksi':'Buka Notifikasi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    <nav className="bank-sources" aria-label={t('Pilih bank')}>
      {NOTIFICATION_SOURCES.map(row=>{
        const state=sourceState(data,row.id);
        // Three separate signals, readable without reading: the dot is the connection status, the chip below the rule
        // is the recording preference, and an unconnected bank shows a dashed outline with "Sambungkan".
        const on=Boolean(state?.on), auto=state?.mode==='auto';
        return <a key={row.id} className="bank-source" href={`#data/integrasi/${row.id}`} aria-current={row.id===bank?'page':undefined}
          data-on={state?(on?'true':'false'):undefined}>
          <span className="bank-source-head">
            <span className="bank-source-logo"><Landmark size={18} aria-hidden="true"/></span>
            <span className="bank-source-title"><strong>{row.name}</strong>
              {state?<span className="bank-source-status"><i aria-hidden="true"/>{t(on?'Tersambung':'Belum disambung')}</span>:
                <small>{t(row.detail,{bank:row.name})}</small>}</span>
          </span>
          {state&&<span className="bank-source-foot">
            {on?<span className="bank-source-mode" data-mode={auto?'auto':'review'}>
              {auto?<Zap size={14} aria-hidden="true"/>:<Eye size={14} aria-hidden="true"/>}{t(auto?'Catat otomatis':'Tinjau dulu')}</span>:
              <span className="bank-source-cta">{t('Sambungkan')} <ArrowRight size={14} aria-hidden="true"/></span>}
          </span>}
        </a>;
      })}
    </nav>
    {!chosen&&<DeliveryOverview data={data}/>}
    {!chosen&&<p className="bca-footnote">{t('Pilih bank di atas untuk menyambungkan atau mengubah pengaturannya. Bank lain dan dompet digital akan muncul di sini.')}</p>}
    {/* Saving inside a bank refreshes the tiles, so their status follows the change. */}
    {chosen?.id==='bca'&&<BcaWorkspace key="bca" embedded onChange={remote.refresh} {...props}/>}
    {chosen&&chosen.id!=='bca'&&<BankEmailWorkspace key={chosen.id} bank={chosen.id} embedded onChange={remote.refresh} {...props}/>}
  </div>;
}
