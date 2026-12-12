import {useState} from 'react';
import {bulkApprovable} from '../../domain/bca-ledger.js';
import {bankLabel} from '../../domain/email-banks.js';
import {ArrowDownLeft,ArrowLeftRight,ArrowUpRight,CheckCheck,CircleHelp,Landmark, ArrowRight } from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {BcaEvidence,bcaTime} from '../bca-evidence.jsx';
import {Choice,LedgerCategory,newCategoryInput,newCategoryName} from '../preview/shared.jsx';
import {EmailSource} from './email-source.jsx';

// Shared by the BCA integration screen and the Notifications page, so both review a notice the same way.
export const bcaReasons={
  format:'Format notifikasi belum dikenali.',
  direction:'Belum kelihatan apakah uangnya masuk atau keluar.',
  amount:'Jumlah transaksi tidak bisa dipastikan dari notifikasi.',
  time:'Tanggal atau jam transaksi tidak terbaca.',
  details:'Notifikasi belum memuat tanggal transaksi atau nama pihak lain.',
  reference_conflict:'Nomor referensi yang sama sudah ada dengan jumlah atau arah yang berbeda. Cocokkan di BCA sebelum mencatat.',
  possible_duplicate:'Ada transaksi yang mirip. Buka riwayat sebelum mencatat lagi.',
  possible_manual_match:'Ada catatan manual yang mirip di rekening ini. Abaikan jika sudah tercatat.',
  account:'Rekening tujuan tidak tersedia. Periksa rekening di Harian.',
  opening_date:'Tanggal transaksi sebelum tanggal saldo awal rekening. Cocokkan saldo awal agar jumlahnya tidak dihitung dua kali.',
  opening_day:'Transaksi ini terjadi di hari saldo awal sebelum jalur diatur. Abaikan jika jumlahnya sudah masuk ke saldo awal.',
  future_date:'Tanggal transaksi masih di masa depan.',
  fractional:'Jumlah mencakup pecahan rupiah. Harian menyimpan jumlah dalam rupiah bulat.',
  capacity:'Riwayat penuh. Ekspor catatan sebelum mengosongkan ruang.',
  account_unconfirmed:'Empat digit rekening tidak terlihat. Cocokkan rekeningnya sebelum menyimpan.',
  transaction_time:'Tanggal notifikasi dan transaksi berjauhan. Cocokkan dengan catatan BCA.',
  movement:'Kalau ini pindah antar-rekening milikmu, pilih rekening tujuan agar tidak dihitung sebagai belanja.',
  manual_review:'Periksa jumlah dan kategori sebelum dicatat.',
  ai_read:'Dibaca AI karena format emailnya baru. Formatnya sudah dipelajari, jadi email berikutnya dibaca otomatis. Cocokkan jumlah, tanggal, dan pihaknya dengan email sebelum menyimpan.',
};
const cannotBook=new Set(['reference_conflict','account','opening_date','future_date','fractional','capacity']);

export const bcaNoticeCount=data=>data?.notices?.length??0;

export function categoryLabel(categories,id,t) {
  const row=categories.find(item=>item.id===id);
  if(!row)return '';
  const parent=row.parent&&categories.find(item=>item.id===row.parent);
  return parent?t(parent.name)+' / '+t(row.name):t(row.name);
}

// Direction is carried by the amount itself: its sign, colour and a plain word above it.
const flowOf=(item,target)=>item.status==='unreadable'?'unknown':target?'transfer':item.kind;

export function NoticeAmount({item,flow=item.kind}) {
  const {prefix,decimal}=useCopy();
  return <strong className="bca-entry-amount" data-flow={flow}>
    {flow==='income'?'+':flow==='expense'?'−':''}{prefix} {decimal(item.amountMinor/100)}
  </strong>;
}

// A fixed mark at the start of every card so direction can be spotted while scrolling, before reading any text.
const flowIcons={income:ArrowDownLeft,expense:ArrowUpRight,transfer:ArrowLeftRight,unknown:CircleHelp};
export function FlowMark({flow}) {
  const Icon=flowIcons[flow];
  return <span className="bca-flow-mark" data-flow={flow} aria-hidden="true"><Icon size={20} strokeWidth={2.25}/></span>;
}

function NoticeFlow({item,flow,target}) {
  const {t}=useCopy();
  if(flow==='unknown')return null;
  return <div className="bca-review-flow" data-flow={flow}>
    <span>{flow==='transfer'?t('Pindah ke {name}',{name:target.name}):t(flow==='income'?'Uang masuk':'Uang keluar')}</span>
    {item.amountMinor&&<NoticeAmount item={item} flow={flow}/>}
  </div>;
}

function ReviewNotice({item,data,busy,save,budgetLines}) {
  const {t,locale}=useCopy();
  const [expanded,setExpanded]=useState(false);
  const [pasting,setPasting]=useState(false);
  const [pasted,setPasted]=useState('');
  const [category,setCategory]=useState('');
  // A move to the person's own account arrives pre-filled; '' records it as an expense instead.
  const [destination,setDestination]=useState(item.suggestedDestination??'');
  const unreadable=item.status==='unreadable';
  // Money in from one's own account has no "move" option here, so the hint suggests dismissing it instead.
  const suggested=data.accounts.find(row=>row.id===item.suggestedDestination);
  const reason=item.reason==='movement'&&item.kind==='income'?
    'Kalau uang ini datang dari rekeningmu sendiri, abaikan supaya tidak dihitung sebagai pemasukan.':
    suggested&&destination===suggested.id&&item.reason==='manual_review'?
    'Coinoy mengenali ini sebagai pindah ke rekeningmu sendiri. Pilih Tinjau kalau ternyata pengeluaran.':bcaReasons[item.reason];
  const target=data.accounts.find(row=>row.id===item.account);
  const bookable=!unreadable&&!cannotBook.has(item.reason);
  const moved=item.amountMinor&&item.kind==='expense'&&(['ATM','Transfer','BI-FAST','m-Transfer','VA'].includes(item.method)||item.category==='topup');
  const alternatives=data.accounts.filter(row=>row.id!==item.account&&row.currency==='IDR'&&
    (!row.openingDate||row.openingDate<=item.date));
  const bank=bankLabel(item.bank);
  const label=item.party||item.counterpart?.split(' · ')[0]||t(unreadable?'Notifikasi belum terbaca':item.kind==='income'?'Pemasukan {bank}':'Pengeluaran {bank}',{bank});
  const moveTo=destination&&data.accounts.find(row=>row.id===destination);
  const flow=flowOf(item,moveTo);
  const kindLine=flow==='unknown'?t(item.reason==='direction'?'Belum jelas masuk atau keluar':'Jenis dan kategori belum terbaca'):
    !moveTo&&(newCategoryName(category)||categoryLabel(data.categories,category||item.category,t));
  return <li className="bca-review-item" data-flow={flow}>
    <div className="bca-review-heading">
      <FlowMark flow={flow}/>
      <div><strong>{label}</strong>
        <small>{kindLine&&<><span className="bca-review-category">{kindLine}</span>{' · '}</>}
          {[bcaTime(item.occurredAt,locale),target?.name].filter(Boolean).join(' · ')}</small></div>
      {flow==='unknown'?item.amountMinor&&<NoticeAmount item={item} flow="unknown"/>:<NoticeFlow {...{item,flow}} target={moveTo}/>}
    </div>
    <BcaEvidence bank={item}/>
    {unreadable&&pasting&&<div className="bca-reread">
      <p>{t('Pilih screenshot email transaksinya, atau salin seluruh isi emailnya dan tempel di sini. Isinya hanya dibaca, tidak disimpan.')}</p>
      <EmailSource value={pasted} onChange={setPasted} busy={busy}
        onText={async text=>{if(await save({type:'reread',id:item.id,text})){setPasting(false);setPasted('');}}}/>
    </div>}
    {reason&&!(unreadable&&item.reason==='direction')&&<p>{t(reason)}</p>}
    {bookable&&expanded&&<div className="bca-review-fields preview-fields">
      {moved&&alternatives.length>0&&<Choice label="Pindah ke rekening sendiri?" value={destination} onChange={setDestination} items={[
        {value:'',label:'Catat sebagai pengeluaran'},...alternatives.map(row=>({value:row.id,label:row.name,Icon:Landmark}))]}/>}
      {!destination&&<LedgerCategory ledger={data} value={category||item.category} onChange={setCategory} budgetLines={budgetLines} creatable/>}
    </div>}
    <div className="preview-actions">
      {bookable&&<button type="button" className={expanded?'btn primary':'btn secondary'} disabled={busy} onClick={()=>{
        if(!expanded)setExpanded(true);
        else {
          const created=!destination&&newCategoryInput(category,budgetLines);
          void save({type:'approve',id:item.id,category:created?undefined:category||undefined,destination,...(created?{newCategory:created}:{})});
        }
      }}>{t(expanded?'Simpan transaksi':'Tinjau transaksi')}</button>}
      {expanded&&<button type="button" className="quiet" onClick={()=>{setExpanded(false);setCategory('');setDestination(item.suggestedDestination??'');}}>{t('Batal')}</button>}
      {unreadable&&<button type="button" className={pasting?'btn primary':'btn secondary'} disabled={busy||(pasting&&!pasted.trim())}
        onClick={async()=>{
          if(!pasting){setPasting(true);return;}
          if(await save({type:'reread',id:item.id,text:pasted})){setPasting(false);setPasted('');}
        }}>{t(pasting?'Baca ulang':'Baca dari email')}</button>}
      {unreadable&&pasting&&<button type="button" className="quiet" onClick={()=>{setPasting(false);setPasted('');}}>{t('Batal')}</button>}
      <button type="button" className="quiet" disabled={busy} onClick={()=>void save({type:'dismiss',id:item.id})}>{t('Abaikan')}</button>
      {!unreadable&&['possible_duplicate','possible_manual_match','reference_conflict'].includes(item.reason)&&
        <a className="action-link" href="#harian/mutasi">{t('Lihat riwayat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>}
    </div>
  </li>;
}

// Books every notice whose suggestion can stand on its own, after one confirmation that says what will happen.
export function BulkApprove({data,items,busy,save}) {
  const {t}=useCopy();
  const [confirm,setConfirm]=useState(false);
  const ready=items.filter(bulkApprovable);
  if(ready.length<2)return null;
  const moves=ready.filter(item=>item.kind==='expense'&&item.suggestedDestination).length;
  const incoming=ready.filter(item=>item.kind==='income').length;
  const outgoing=ready.length-moves-incoming;
  const parts=[outgoing&&t('{n} keluar',{n:outgoing}),incoming&&t('{n} masuk',{n:incoming}),moves&&t('{n} pindah rekening',{n:moves})].filter(Boolean);
  const left=items.length-ready.length;
  return <div className="bca-bulk" role="group" aria-label={t('Terima semua saran')}>
    <p>{confirm?t('{n} transaksi akan dicatat dengan jenis dan kategori yang disarankan: {parts}.',{n:ready.length,parts:parts.join(', ')}):
      t('Jenis, kategori, dan rekening tujuan sudah disarankan Coinoy. Ubah satu per satu kalau ada yang keliru, lalu terima sisanya sekaligus.')}
      {left>0&&' '+t('{n} notifikasi tetap perlu dicek sendiri.',{n:left})}</p>
    <div className="preview-actions">
      <button type="button" className={confirm?'btn primary':'btn secondary'} disabled={busy} onClick={async()=>{
        if(!confirm){setConfirm(true);return;}
        if(await save({type:'approve-all',ids:ready.map(item=>item.id)}))setConfirm(false);
      }}><CheckCheck size={16} aria-hidden="true"/>{t(confirm?'Ya, catat {n} transaksi':'Terima semua ({n})',{n:ready.length})}</button>
      {confirm&&<button type="button" className="quiet" onClick={()=>setConfirm(false)}>{t('Batal')}</button>}
    </div>
  </div>;
}

export function BcaReviewList({data,busy,save,items=data.notices,budgetLines=[]}) {
  return <ul className="bca-review-list">{items.map(item=><ReviewNotice key={item.id} {...{item,data,busy,save,budgetLines}}/>)}</ul>;
}

// Lets the toolbar badge refresh as soon as a notice is saved or dismissed anywhere in the app.
export const NOTICES_CHANGED='coinoy:bca-notices';
export const announceNoticeChange=()=>window.dispatchEvent(new Event(NOTICES_CHANGED));
