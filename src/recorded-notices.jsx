import {useState} from 'react';
import {ArrowRight,Pencil,Zap} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {bcaTime} from './bca-evidence.jsx';
import {FlowMark,NoticeAmount,categoryLabel} from './advanced/bca-review.jsx';
import {LedgerCategory,newCategoryInput,newCategoryName} from './preview/shared.jsx';

// What the bell counts as new: automatic bookings this device has not shown yet. Kept per device, like other view state.
const seenKey='coinoy:auto-seen';
export function lastSeenAuto() {
  try {return localStorage.getItem(seenKey)??'';} catch {return '';}
}
export const unseenAuto=(view,seen=lastSeenAuto())=>(view?.recorded??[]).filter(row=>row.auto&&row.occurredAt>seen).length;
// Returns true when the mark moved, so the bell is told to read again.
export function markAutoSeen(view) {
  const latest=(view?.recorded??[]).filter(row=>row.auto).map(row=>row.occurredAt).sort().at(-1)??'';
  if(!latest||latest<=lastSeenAuto())return false;
  try {localStorage.setItem(seenKey,latest);return true;} catch {return false;}
}

function RecordedRow({row,data,busy,save,budgetLines,fresh}) {
  const {t,locale}=useCopy();
  const [open,setOpen]=useState(false);
  const [choice,setChoice]=useState('');
  const account=data.accounts.find(item=>item.id===row.account);
  const target=row.kind==='transfer'&&data.accounts.find(item=>item.id===row.destination);
  const editable=row.kind!=='transfer'&&!row.split&&!row.refund;
  const pending=newCategoryName(choice);
  const name=target?t('Pindah ke {name}',{name:target.name}):pending||categoryLabel(data.categories,choice||row.category,t)||t('Lainnya');
  const when=row.occurredAt?bcaTime(row.occurredAt,locale):row.date;
  return <li className="bca-review-item recorded-item" data-flow={row.kind} data-fresh={fresh||undefined}>
    <div className="bca-review-heading">
      <FlowMark flow={row.kind}/>
      <div>
        <strong>{row.label}</strong>
        <small>{[when,account?.name].filter(Boolean).join(' · ')}</small>
        <div className="recorded-meta">
          {editable?<button type="button" className="quiet recorded-category" aria-expanded={open} disabled={busy}
            aria-label={t('Ubah kategori untuk {name}',{name:row.label})} onClick={()=>{setOpen(!open);setChoice('');}}>
            {name} <Pencil size={12} aria-hidden="true"/></button>
            :<span className="bca-review-category">{name}</span>}
          {row.auto&&<span className="recorded-auto"><Zap size={12} aria-hidden="true"/>{t('Otomatis')}</span>}
        </div>
      </div>
      <NoticeAmount item={{amountMinor:row.amount*100}} flow={row.kind}/>
    </div>
    {open&&<div className="recorded-editor">
      <div className="bca-review-fields preview-fields">
        <LedgerCategory ledger={data} value={choice||row.category} onChange={setChoice} budgetLines={budgetLines} creatable/>
      </div>
      {row.party&&<p>{t('Transaksi berikutnya dari {name} ikut masuk kategori ini.',{name:row.label})}</p>}
      <div className="preview-actions">
        <button type="button" className="btn primary" disabled={busy||!choice||choice===row.category} onClick={async()=>{
          const created=newCategoryInput(choice,budgetLines);
          if(await save({type:'recategorize',id:row.id,...(created?{newCategory:created}:{category:choice})})){setOpen(false);setChoice('');}
        }}>{t('Simpan kategori')}</button>
        <button type="button" className="quiet" onClick={()=>{setOpen(false);setChoice('');}}>{t('Batal')}</button>
        <a className="action-link" href={'#harian/mutasi?rekening='+encodeURIComponent(row.account)}>
          {t('Ubah detail lain di Transaksi')} <ArrowRight size={15} aria-hidden="true"/></a>
      </div>
    </div>}
  </li>;
}

// Bank-notice bookings of the last two weeks, automatic ones marked, each one's category changeable in place.
export function RecordedList({data,busy,save,budgetLines=[],seen}) {
  return <ul className="bca-review-list recorded-list">{data.recorded.map(row=>
    <RecordedRow key={row.id} {...{row,data,busy,save,budgetLines}} fresh={row.auto&&row.occurredAt>seen}/>)}</ul>;
}
