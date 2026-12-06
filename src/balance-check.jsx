import {useId,useState} from 'react';
import {Check,CircleAlert,Scale} from 'lucide-react';
import {accountsToCheck,balanceAge,balances} from '../domain/preview/ledger.js';
import {useCopy} from './i18n.jsx';
import {NativeAmount} from './preview/shared.jsx';
import {track} from './usage.js';
import './balance-check.css';

// Weekly balance check-in: the person compares each everyday account with the bank app. "Sesuai" is one tap; a
// different number is booked as a visible adjustment (or fixes a starting balance that was never entered).
export function freshness(t,account,today) {
  const age=balanceAge(account,today);
  if(age==null)return t('Belum pernah dicocokkan');
  if(age<=0)return t('Dicocokkan hari ini');
  if(age===1)return t('Dicocokkan kemarin');
  return t('Dicocokkan {n} hari lalu',{n:age});
}

function CheckRow({account,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [editing,setEditing]=useState(false);
  const [value,setValue]=useState(null);
  const impossible=account.balance<0&&account.kind!=='Kartu kredit';
  const save=balance=>{
    track(balance===account.balance?'balance.match':'balance.adjust');
    return mutate({type:'account-reconcile',id:account.id,balance});
  };
  return <li className="balance-check-row" data-warning={impossible||undefined}>
    <div className="balance-check-info">
      <strong>{t(account.name)}</strong>
      <small>{impossible?<><CircleAlert size={13} aria-hidden="true"/>{t('Minus, saldo awal kemungkinan belum diisi')}</>:freshness(t,account,today)}</small>
    </div>
    <div className="balance-check-recorded">
      <small>{t('Tercatat')}</small>
      <strong>{money(account.rupiah)}</strong>
    </div>
    {!editing?<div className="balance-check-actions">
      {!impossible&&<button type="button" className="action-link is-main" disabled={busy} onClick={()=>void save(account.balance)}>
        <Check size={16} aria-hidden="true"/>{t('Sesuai')}</button>}
      <button type="button" className={impossible?'action-link is-main':'action-link'} disabled={busy}
        onClick={()=>{setEditing(true);setValue(null);}}>{t(impossible?'Isi saldo hari ini':'Beda')}</button>
    </div>:<form className="balance-check-edit" onSubmit={async event=>{
      event.preventDefault();
      if(value!=null&&await save(value))setEditing(false);
    }}>
      <NativeAmount label="Saldo di aplikasi bank sekarang" currency={account.currency} value={value} onChange={setValue}
        hint="Selisihnya dicatat sebagai penyesuaian saldo hari ini, bukan sebagai pengeluaran."/>
      <div className="balance-check-actions">
        <button type="submit" className="btn primary" disabled={busy||value==null}>{t('Simpan saldo')}</button>
        <button type="button" className="quiet" onClick={()=>setEditing(false)}>{t('Batal')}</button>
      </div>
    </form>}
  </li>;
}

export function BalanceCheck({ledger,today,mutate,busy,all=false,compact=false}) {
  const {t}=useCopy();
  const title=useId();
  const due=accountsToCheck(ledger,today);
  const rows=all?balances(ledger).filter(row=>row.cash):due;
  if(!rows.length||(!all&&!due.length))return null;
  return <section className="balance-check" aria-labelledby={title}>
    <header className={compact?'visually-hidden':undefined}>
      <span className="balance-check-mark" aria-hidden="true"><Scale size={18}/></span>
      <div>
        <h2 id={title}>{t('Cocokkan saldo')}</h2>
        <p>{t('Buka aplikasi bank, lalu bandingkan. Cukup seminggu sekali supaya angka kas tetap bisa dipercaya.')}</p>
      </div>
    </header>
    <ul>{rows.map(row=><CheckRow key={row.id} account={row} {...{today,mutate,busy}}/>)}</ul>
  </section>;
}
