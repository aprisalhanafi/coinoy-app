import {useState} from 'react';
import {ArrowDownLeft,ArrowLeftRight,ArrowUpRight,CircleHelp,Landmark} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {BcaEvidence,bcaTime} from '../bca-evidence.jsx';
import {Choice,LedgerCategory} from '../preview/shared.jsx';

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
};
const cannotBook=new Set(['reference_conflict','account','opening_date','future_date','fractional','capacity']);

export const bcaNoticeCount=data=>data?.notices?.length??0;

function categoryLabel(categories,id,t) {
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
function FlowMark({flow}) {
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

function ReviewNotice({item,data,busy,save}) {
  const {t,locale}=useCopy();
  const [expanded,setExpanded]=useState(false);
  const [category,setCategory]=useState('');
  const [destination,setDestination]=useState('');
  const unreadable=item.status==='unreadable';
  // Money in from one's own account has no "move" option here, so the hint suggests dismissing it instead.
  const reason=item.reason==='movement'&&item.kind==='income'?
    'Kalau uang ini datang dari rekeningmu sendiri, abaikan supaya tidak dihitung sebagai pemasukan.':bcaReasons[item.reason];
  const target=data.accounts.find(row=>row.id===item.account);
  const bookable=!unreadable&&!cannotBook.has(item.reason);
  const moved=item.amountMinor&&item.kind==='expense'&&['ATM','Transfer','BI-FAST','m-Transfer'].includes(item.method);
  const alternatives=data.accounts.filter(row=>row.id!==item.account&&row.currency==='IDR'&&
    (!row.openingDate||row.openingDate<=item.date));
  const label=item.party||t(unreadable?'Notifikasi belum terbaca':item.kind==='income'?'Pemasukan BCA':'Pengeluaran BCA');
  const moveTo=destination&&data.accounts.find(row=>row.id===destination);
  const flow=flowOf(item,moveTo);
  const kindLine=flow==='unknown'?t(item.reason==='direction'?'Belum jelas masuk atau keluar':'Jenis dan kategori belum terbaca'):
    !moveTo&&categoryLabel(data.categories,category||item.category,t);
  return <li className="bca-review-item" data-flow={flow}>
    <div className="bca-review-heading">
      <FlowMark flow={flow}/>
      <div><strong>{label}</strong>
        <small>{kindLine&&<><span className="bca-review-category">{kindLine}</span>{' · '}</>}
          {[bcaTime(item.occurredAt,locale),target?.name].filter(Boolean).join(' · ')}</small></div>
      {flow==='unknown'?item.amountMinor&&<NoticeAmount item={item} flow="unknown"/>:<NoticeFlow {...{item,flow}} target={moveTo}/>}
    </div>
    <BcaEvidence bank={item}/>
    {reason&&!(unreadable&&item.reason==='direction')&&<p>{t(reason)}</p>}
    {bookable&&expanded&&<div className="bca-review-fields preview-fields">
      {moved&&alternatives.length>0&&<Choice label="Pindah ke rekening sendiri?" value={destination} onChange={setDestination} items={[
        {value:'',label:'Catat sebagai pengeluaran'},...alternatives.map(row=>({value:row.id,label:row.name,Icon:Landmark}))]}/>}
      {!destination&&<LedgerCategory ledger={data} value={category||item.category} onChange={setCategory}/>}
    </div>}
    <div className="preview-actions">
      {bookable&&<button type="button" className={expanded?'btn primary':'btn secondary'} disabled={busy} onClick={()=>{
        if(!expanded)setExpanded(true);
        else void save({type:'approve',id:item.id,category:category||undefined,destination:destination||undefined});
      }}>{t(expanded?'Simpan transaksi':'Tinjau transaksi')}</button>}
      {expanded&&<button type="button" className="quiet" onClick={()=>{setExpanded(false);setCategory('');setDestination('');}}>{t('Batal')}</button>}
      <button type="button" className="quiet" disabled={busy} onClick={()=>void save({type:'dismiss',id:item.id})}>{t('Abaikan')}</button>
      {!unreadable&&['possible_duplicate','possible_manual_match','reference_conflict'].includes(item.reason)&&
        <a className="quiet" href="#harian/mutasi">{t('Lihat riwayat transaksi')}</a>}
    </div>
  </li>;
}

export function BcaReviewList({data,busy,save,items=data.notices}) {
  return <ul className="bca-review-list">{items.map(item=><ReviewNotice key={item.id} {...{item,data,busy,save}}/>)}</ul>;
}

// Lets the toolbar badge refresh as soon as a notice is saved or dismissed anywhere in the app.
export const NOTICES_CHANGED='coinoy:bca-notices';
export const announceNoticeChange=()=>window.dispatchEvent(new Event(NOTICES_CHANGED));
