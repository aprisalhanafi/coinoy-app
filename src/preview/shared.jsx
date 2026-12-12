import {useId,useState} from 'react';
import { ArrowLeftRight, Check, ChevronRight, Equal, Landmark, Layers, Minus, Plus } from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {OptionPicker} from '../option-picker.jsx';
import {MoneyRows, Num} from '../ui.jsx';
import {currencies} from '../../domain/preview/values.js';
import {ledgerBudgetPosition} from '../../domain/personal-ledger.js';

const cashFlowMarks={income:Plus,expense:Minus,net:Equal,transfer:ArrowLeftRight};

export function linkTo(tab) {
  return '#ruang-uji/'+tab;
}

export function Choice({label,value,onChange,items,disabled=false,placeholder}) {
  const options=items.map(item=>typeof item==='string'?{value:item,label:item}:item);
  return <OptionPicker label={label} value={value??''} onChange={onChange}
    groups={[{options}]} searchPlaceholder={options.length>8?'Cari opsi':undefined} {...{disabled,placeholder}}/>;
}

const sameText=(a,b)=>a.toLocaleLowerCase('id-ID').trim()===b.toLocaleLowerCase('id-ID').trim();

// A value "new:<name>" is a category that does not exist yet; it is created when the transaction is saved.
export const newCategoryName=value=>typeof value==='string'&&value.startsWith('new:')?value.slice(4):'';
// The budget line a new category belongs to, when it was picked from (or typed as) a budget line's name.
export function newCategoryInput(value,budgetLines=[]) {
  const name=newCategoryName(value);
  if(!name)return undefined;
  return {name,position:budgetLines.find(line=>sameText(line.label,name))?.id??''};
}

// Categories to record with. With `budgetLines`, budget lines that have no category of their own yet are offered too,
// and with `creatable` the search can add a new category ("Rokok") on the spot.
export function LedgerCategory({ledger,value,onChange,label='Kategori',automatic=false,budgetLines=[],creatable=false}) {
  const {t}=useCopy();
  const options=ledger.categories.map(row=>({value:row.id,label:row.parent
    ? t(ledger.categories.find(parent=>parent.id===row.parent)?.name)+' / '+t(row.name) : t(row.name)}));
  if(automatic) options.unshift({value:'',label:'Pakai aturan kategori'});
  const names=ledger.categories.filter(row=>!row.parent).flatMap(row=>[row.name,t(row.name)]);
  const linked=new Set(ledger.categories.map(row=>ledgerBudgetPosition(row,ledger.categories)).filter(Boolean));
  const fromBudget=budgetLines.filter(line=>line.label&&!linked.has(line.id)&&!names.some(name=>sameText(name,line.label))&&!sameText(newCategoryName(value),line.label))
    .map(line=>({value:'new:'+line.label,label:line.label,description:'Kategori baru dari pos anggaranmu'}));
  const pending=newCategoryName(value);
  if(pending)options.push({value,label:pending,description:'Kategori baru, dibuat saat disimpan'});
  const groups=[{options},...(fromBudget.length?[{label:'Dari pos anggaranmu',options:fromBudget}]:[])];
  return <OptionPicker {...{label,value,onChange,groups}} searchPlaceholder={options.length+fromBudget.length>8||creatable?'Cari opsi':undefined}
    createLabel={creatable?'Tambah kategori "{name}"':undefined}/>;
}

export function LedgerAccount({ledger,value,onChange,label='Rekening',onlyRupiah=false}) {
  return <Choice {...{label,value,onChange}}
    items={ledger.accounts.filter(row=>!onlyRupiah||row.currency==='IDR'&&row.kind!=='Kartu kredit')
      .map(row=>({value:row.id,label:row.name,description:row.currency}))}/>;
}

export function NativeAmount({currency,value,onChange,label='Jumlah',signedValue=false,example,hint}) {
  const scale=currencies[currency]??1;
  return <Num label={label} value={value==null?null:value/scale} onChange={value=>onChange(value==null?null:Math.round(value*scale))}
    unit={currency==='IDR'?'Rp':currency} integer={scale===1} signedValue={signedValue} example={example} hint={hint}/>;
}

export function BigFigures({items}) {
  const {t}=useCopy();
  return <dl className="preview-figures">{items.map(({label,value,detail,flow})=>{
    const Mark=cashFlowMarks[flow];
    return <div key={label} data-cash-flow={flow}>
      <dt>
        {Mark&&<span className="preview-figure-mark" aria-hidden="true"><Mark size={20} strokeWidth={2.15}/></span>}
        {t(label)}
      </dt>
      <dd><span className="preview-figure-value">{value}</span>{detail&&<small>{t(detail)}</small>}</dd>
    </div>;
  })}</dl>;
}

// One account also shows money moved to or from the person's other accounts, and the net is the change in its balance.
export function CashFlowFigures({totals,account=false}) {
  const {money,signed}=useCopy();
  const moved=account&&totals&&(totals.movedIn||totals.movedOut)?totals.movedIn-totals.movedOut:null;
  return <BigFigures items={[
    {label:'Pemasukan',value:money(totals?.income),flow:'income'},
    {label:'Pengeluaran',value:money(totals?.expense),flow:'expense'},
    ...(moved!==null?[{label:'Pindah antar rekening',value:signed(moved),flow:'transfer'}]:[]),
    {label:account?'Perubahan saldo':'Selisih',value:account?signed(totals?.net??0):money(totals?.net),flow:'net'},
  ]}/>;
}

// The cash-flow sum laid out like a statement: one row per part, a rule, then the result it adds up to.
export function CashFlowStatement({totals,account=false}) {
  const {t,money,signed}=useCopy();
  const moved=account&&(totals.movedIn||totals.movedOut)?totals.movedIn-totals.movedOut:null;
  const rows=[['income','Pemasukan',money(totals.income)],['expense','Pengeluaran',money(totals.expense?-totals.expense:0)],
    ...(moved!==null?[['transfer','Pindah antar rekening',signed(moved)]]:[])];
  const Mark=flow=>{const Icon=cashFlowMarks[flow];return <span className="preview-figure-mark" aria-hidden="true"><Icon size={15} strokeWidth={2.2}/></span>;};
  return <dl className="flow-statement">
    {rows.map(([flow,label,value])=><div key={flow} data-cash-flow={flow}><dt>{Mark(flow)}{t(label)}</dt><dd>{value}</dd></div>)}
    <div data-cash-flow="net" className="flow-statement-total">
      <dt>{Mark('net')}{t(account?'Perubahan saldo':'Selisih')}</dt><dd>{signed(totals.net)}</dd>
    </div>
  </dl>;
}

const accountKey='coinoy:cash-account';
// The chosen account is a per-viewer convenience shared by Beranda and Transaksi; storage may be unavailable.
export function useCashAccount(accounts,initial='') {
  const [value,setValue]=useState(()=>{
    let saved=initial;
    if(!saved)try {saved=localStorage.getItem(accountKey)??'';} catch {saved='';}
    return saved;
  });
  const current=accounts.some(row=>row.id===value)?value:'';
  function choose(next) {
    setValue(next);
    try {localStorage.setItem(accountKey,next);} catch {/* The choice still applies on this page. */}
  }
  return [current,choose];
}

// Up to three accounts fit as pills next to "Semua rekening"; more become one picker that lists every balance.
export function AccountSwitch({accounts,value,onChange,label='Rekening mana?',amounts}) {
  const {t,money}=useCopy();
  const id=useId();
  if(accounts.length<2)return null;
  if(accounts.length>3)return <div className="account-switch account-picker">
    <OptionPicker label={label} hideLabel value={value} onChange={onChange} searchPlaceholder={accounts.length>7?'Cari rekening':undefined}
      groups={[{options:[{value:'',label:t('Semua rekening'),icon:<Layers size={16} aria-hidden="true"/>,
        description:amounts?money(amounts['']):undefined},
      ...accounts.map(row=>({value:row.id,label:row.name,icon:<Landmark size={16} aria-hidden="true"/>,
        description:amounts?money(amounts[row.id]):undefined}))]}]}/>
  </div>;
  const items=[{id:'',name:t('Semua rekening'),Icon:Layers},...accounts.map(row=>({id:row.id,name:row.name,Icon:Landmark}))];
  return <div className="choice-pills account-switch" role="group" aria-labelledby={id}>
    <span id={id} className="visually-hidden">{t(label)}</span>
    <div className="choice-pills-row">{items.map(({id:option,name,Icon})=><button key={option} type="button"
      aria-pressed={option===value} onClick={()=>option!==value&&onChange(option)}>
      <Icon size={16} aria-hidden="true"/><span>{name}</span>
    </button>)}</div>
  </div>;
}

export function OutputRows({items}) {
  return <MoneyRows items={items.map(([label,value,detail])=>({label,value,detail}))}/>;
}

export function PreviewButton({children,busy,disabled=false}) {
  const {t}=useCopy();
  return <button type="submit" className="btn primary" disabled={busy||disabled}>{busy?t('Menyimpan…'):t(children)}</button>;
}

export function NamedForm({onSubmit,children,className=''}) {
  return <form className={'preview-form '+className} onSubmit={event=>{event.preventDefault();void onSubmit();}}>{children}</form>;
}

export function TextArea({label,value,onChange,placeholder,maxLength=12000,rows=4}) {
  const {t}=useCopy();
  const id=useId();
  return <label className="field" htmlFor={id}><span>{t(label)}</span>
    <textarea id={id} value={value} onChange={event=>onChange(event.target.value)} placeholder={t(placeholder)}
      rows={rows} maxLength={maxLength}/>
  </label>;
}

export function ListLink({tab,title,description,Icon,done}) {
  const {t}=useCopy();
  return <a className="preview-list-link" href={linkTo(tab)}>
    {Icon&&<Icon size={20} aria-hidden="true"/>}
    <span><strong>{t(title)}</strong>{description&&<small>{t(description)}</small>}</span>
    {done?<Check size={17} aria-label={t('Sudah dicoba')}/>:<ChevronRight size={17} aria-hidden="true"/>}
  </a>;
}

export function download(name,content,type='text/csv;charset=utf-8') {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download=name;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function statusLabel(value) {
  return ({pending:'Menunggu hasil',failed:'Gagal',complete:'Selesai',imported:'Diimpor',undone:'Diurungkan'})[value]??value;
}
