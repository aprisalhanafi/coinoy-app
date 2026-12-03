import {useState} from 'react';
import {ArrowRight,Check,CheckCheck,Inbox,Trash2} from 'lucide-react';
import {needsCheck,transactionAmount} from '../domain/preview/ledger.js';
import {dayAfter} from '../domain/cash-calendar.js';
import {useCopy} from './i18n.jsx';
import {Empty} from './ui.jsx';
import {Choice} from './preview/shared.jsx';
import {track} from './usage.js';
import {useEffect} from 'react';
import {UndoToast,useListGestures,useStagedRemoval} from './transaction-gestures.jsx';
import './transaction-inbox.css';

// Transactions that arrived on their own (bank notices, imports, receipts) wait here until the person confirms them.
// Swipe right or tap the check to confirm, swipe left to delete, pick another category to teach the merchant.
export function inboxRows(ledger,today) {
  const since=dayAfter(today,-45);
  return ledger.transactions.filter(row=>needsCheck(row)&&row.date>=since)
    .sort((a,b)=>b.date.localeCompare(a.date));
}

export function InboxLink({ledger,today,className=''}) {
  const {t}=useCopy();
  const count=inboxRows(ledger,today).length;
  if(!count)return null;
  return <a className={'inbox-link '+className} href="#harian/mutasi/tinjau">
    <Inbox size={17} aria-hidden="true"/>
    <span>{t(count===1?'1 transaksi dari impor atau struk perlu dicek':'{count} transaksi dari impor atau struk perlu dicek',{count})}</span>
    <ArrowRight size={16} aria-hidden="true"/>
  </a>;
}

export function TransactionInbox({ledger,today,mutate,busy}) {
  const {t,signed,money,day}=useCopy();
  const removal=useStagedRemoval(mutate);
  const [confirming,setConfirming]=useState([]);
  const hidden=new Set([...removal.hidden,...confirming]);
  const rows=inboxRows(ledger,today).filter(row=>!hidden.has(row.id)).slice(0,200);
  const order=rows.map(row=>row.id);
  const banks=Object.fromEntries(ledger.accounts.map(row=>[row.id,row.name]));
  useEffect(()=>{track('inbox.open');},[]);
  async function confirm(ids,change={},event=change.category?'inbox.recategorize':ids.length>1?'inbox.confirm-all':'inbox.confirm') {
    track(event);
    setConfirming(old=>[...old,...ids]);
    const saved=await mutate({type:'transaction-review',ids,...change});
    // The bell counts this inbox too, so it re-reads right away instead of on its next minute.
    if(saved)window.dispatchEvent(new Event('coinoy:bca-notices'));
    if(!saved)setConfirming(old=>old.filter(id=>!ids.includes(id)));
  }
  const gestures=useListGestures({order,selected:[],setSelected:()=>{},onRemove:ids=>removal.stage(ids,'inbox.delete'),onSwipeRight:id=>void confirm([id])});
  if(!rows.length)return <>
    <Empty title="Kotak masuk bersih" body="Transaksi dari notifikasi bank, impor, atau struk yang belum dicek akan muncul di sini."
      action={<a className="btn secondary" href="#harian/mutasi">{t('Lihat semua transaksi')}</a>}/>
    <UndoToast toast={removal.toast} undo={removal.undo} commit={removal.commit}/>
  </>;
  return <section className="transaction-inbox">
    <div className="transaction-inbox-head">
      <p>{t('Geser ke kanan kalau sudah benar, ke kiri untuk hapus. Kategori yang kamu ganti diingat untuk transaksi berikutnya dari tempat yang sama.')}</p>
      <button type="button" className="action-link is-main" disabled={busy} onClick={()=>void confirm(order)}>
        <CheckCheck size={16} aria-hidden="true"/>{t('Semua benar ({count})',{count:rows.length})}</button>
    </div>
    <ul className="preview-rows transaction-list inbox-list" aria-label={t('Transaksi yang perlu dicek')} ref={gestures.list} {...gestures.handlers}>
      {rows.map(row=>{
        const amount=transactionAmount(row);
        const fixed=row.kind==='transfer'||row.splits.length>0;
        return <li key={row.id} className="transaction-row" data-row-id={row.id}>
          <div className="transaction-swipe-under" aria-hidden="true">
            <span className="transaction-swipe-select"><Check size={18}/>{t('Benar')}</span>
            <span className="transaction-swipe-delete">{t('Hapus')}<Trash2 size={18}/></span>
          </div>
          <div className="transaction-row-body inbox-row">
            <div className="transaction-row-info">
              <strong>{row.label}</strong>
              <small>{day(row.date)} · {t(banks[row.account])}{row.bank?' · '+t('Notifikasi bank'):row.batch?' · '+t('Impor'):' · '+t('Struk')}</small>
              {!fixed&&<div className="inbox-category">
                <Choice label="Kategori" value={row.category} disabled={busy}
                  items={ledger.categories.map(item=>({value:item.id,label:item.name}))}
                  onChange={category=>void confirm([row.id],{category,learn:true})}/>
              </div>}
            </div>
            <div className="transaction-row-end">
              <strong>{row.kind==='transfer'?money(amount):signed(amount*(row.kind==='expense'?-1:1))}</strong>
              <div className="transaction-row-actions">
                <button type="button" className="quiet inbox-confirm" disabled={busy} aria-label={t('Tandai benar: {name}',{name:row.label})}
                  title={t('Benar')} onClick={()=>void confirm([row.id])}><Check size={17} aria-hidden="true"/></button>
                <button type="button" className="quiet transaction-remove" aria-label={t('Hapus transaksi {name}',{name:row.label})}
                  title={t('Hapus')} onClick={()=>removal.stage([row.id],'inbox.delete')}><Trash2 size={16} aria-hidden="true"/></button>
              </div>
            </div>
          </div>
        </li>;
      })}
    </ul>
    <UndoToast toast={removal.toast} undo={removal.undo} commit={removal.commit}/>
  </section>;
}
