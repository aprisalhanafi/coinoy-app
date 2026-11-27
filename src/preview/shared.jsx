import {useId} from 'react';
import { Check, ChevronRight, Equal, Minus, Plus } from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {OptionPicker} from '../option-picker.jsx';
import {MoneyRows, Num} from '../ui.jsx';
import {currencies} from '../../domain/preview/values.js';

const cashFlowMarks={income:Plus,expense:Minus,net:Equal};

export function linkTo(tab) {
  return '#ruang-uji/'+tab;
}

export function Choice({label,value,onChange,items,disabled=false,placeholder}) {
  const options=items.map(item=>typeof item==='string'?{value:item,label:item}:item);
  return <OptionPicker label={label} value={value??''} onChange={onChange}
    groups={[{options}]} searchPlaceholder={options.length>8?'Cari opsi':undefined} {...{disabled,placeholder}}/>;
}

export function LedgerCategory({ledger,value,onChange,label='Kategori',automatic=false}) {
  const {t}=useCopy();
  const options=ledger.categories.map(row=>({value:row.id,label:row.parent
    ? t(ledger.categories.find(parent=>parent.id===row.parent)?.name)+' / '+t(row.name) : t(row.name)}));
  if(automatic) options.unshift({value:'',label:'Pakai aturan kategori'});
  return <Choice {...{label,value,onChange}} items={options}/>;
}

export function LedgerAccount({ledger,value,onChange,label='Rekening',onlyRupiah=false}) {
  return <Choice {...{label,value,onChange}}
    items={ledger.accounts.filter(row=>!onlyRupiah||row.currency==='IDR'&&row.kind!=='Kartu kredit')
      .map(row=>({value:row.id,label:row.name,description:row.currency}))}/>;
}

export function NativeAmount({currency,value,onChange,label='Jumlah',signedValue=false,example}) {
  const scale=currencies[currency]??1;
  return <Num label={label} value={value==null?null:value/scale} onChange={value=>onChange(value==null?null:Math.round(value*scale))}
    unit={currency==='IDR'?'Rp':currency} integer={scale===1} signedValue={signedValue} example={example}/>;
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

export function CashFlowFigures({totals}) {
  const {money}=useCopy();
  return <BigFigures items={[
    {label:'Pemasukan',value:money(totals?.income),flow:'income'},
    {label:'Pengeluaran',value:money(totals?.expense),flow:'expense'},
    {label:'Selisih',value:money(totals?.net),flow:'net'},
  ]}/>;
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
