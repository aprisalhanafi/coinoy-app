import {useEffect,useRef,useState} from 'react';
import {sharingFields,sharingGroups} from '../../domain/collaboration-sharing.js';
import {useCopy} from '../i18n.jsx';
import {MoneyRows,Notice} from '../ui.jsx';

const allFields=sharingFields.map(field=>field.id);
const totals=new Set(['income','budget','contribution']);

function SharingCheck({label,selected,fields,onChange,disabled}) {
  const {t}=useCopy();
  const input=useRef(null);
  const count=fields.filter(field=>selected.includes(field)).length;
  useEffect(()=>{input.current.indeterminate=count>0&&count<fields.length;},[count,fields.length]);
  return <label className="sharing-check">
    <input ref={input} type="checkbox" checked={count===fields.length} disabled={disabled}
      onChange={event=>onChange(fields,event.target.checked)}/><span>{t(label)}</span>
  </label>;
}

export function SharingSettings({room,send,busy}) {
  const {t}=useCopy();
  const [draft,setDraft]=useState(null);
  const [saved,setSaved]=useState(false);
  const stored=room.mySharing??[],selected=draft?.fields??stored;
  const changed=selected.length!==stored.length||selected.some(field=>!stored.includes(field));
  const latest=draft===null||draft.revision===room.revision;
  function toggle(fields,checked) {
    setSaved(false);
    setDraft(previous=>{
      const original=previous?.fields??stored;
      return {revision:previous?.revision??room.revision,fields:checked?[...new Set([...original,...fields])]:
        original.filter(field=>!fields.includes(field))};
    });
  }
  return <form className="sharing-form" onSubmit={async event=>{
    event.preventDefault();
    if(changed&&latest&&!busy&&await send({type:'share-plan',fields:selected},draft.revision)){setDraft(null);setSaved(true);}
  }}>
    <div>
      <h3>{t('Data yang bisa dilihat anggota lain')}</h3>
      <p>{t('Biarkan kosong untuk berbagi target, tagihan, dan setoran yang dicatat di ruang ini saja.')}</p>
    </div>
    <div className="sharing-master"><SharingCheck label="Pilih semua data pribadi di bawah" fields={allFields} onChange={toggle} {...{selected,disabled:busy}}/></div>
    {sharingGroups.map(group=><fieldset key={group.title} className="sharing-group">
      <legend>{t(group.title)}</legend>
      <SharingCheck label="Pilih semua di kelompok ini" fields={group.fields.map(field=>field.id)} onChange={toggle}
        {...{selected,disabled:busy}}/>
      {group.fields.map(({id,label})=><SharingCheck key={id} label={label} fields={[id]} onChange={toggle} {...{selected,disabled:busy}}/>)}
    </fieldset>)}
    {!latest&&<Notice title="Ruang berubah saat kamu memilih izin">
      {t('Muat pilihan terkini, lalu tinjau lagi sebelum menyimpan.')}
      <button className="quiet" type="button" onClick={()=>setDraft(null)}>{t('Muat pilihan terkini')}</button>
    </Notice>}
    <div className="preview-actions">
      <button className="btn primary" type="submit" disabled={!changed||busy||!latest}>{t('Simpan izin berbagi')}</button>
      {changed&&<button className="quiet" type="button" onClick={()=>setDraft(null)}>{t('Batal')}</button>}
      {saved&&<span role="status">{t('Izin berbagi tersimpan.')}</span>}
    </div>
  </form>;
}

export function SharedOverview({room}) {
  const {t,money,month}=useCopy();
  const mine=room.sharedPlan?.[room.role]??{};
  const other=room.sharedPlan?.[room.role==='owner'?'partner':'owner']??{};
  const all=sharingFields.filter(({id})=>Object.hasOwn(mine,id)||Object.hasOwn(other,id));
  function display(data,id) {
    if(!Object.hasOwn(data,id))return <span>{t('Pribadi')}</span>;
    const value=data[id];
    if(Array.isArray(value))return value.length?<ul className="sharing-values">{value.map((item,index)=>
      <li key={index}><span>{item.label?t(item.label):t('Tujuan {number}',{number:item.position})}</span><strong>{money(item.amount)}</strong></li>)}</ul>:t('Belum diisi');
    if(value&&typeof value==='object')return <><span className="sharing-amount">{money(value.amount)}</span><small>{month(value.month)}</small></>;
    return <span className={value===null?undefined:'sharing-amount'}>{value===null?t('Belum diisi'):money(value)}</span>;
  }
  const combined=all.filter(({id})=>totals.has(id)&&Number.isFinite(mine[id])&&Number.isFinite(other[id]));
  return <section className="sharing-overview" aria-labelledby="combined-heading">
    <div>
      <h3 id="combined-heading">{t('Ringkasan gabungan')}</h3>
      <p>{t('Ringkasan mengikuti izin masing-masing. Angka dijumlahkan hanya kalau keduanya membagikan jenis data yang sama.')}</p>
    </div>
    {all.length>0?<dl className="sharing-compare">{all.map(({id,label})=><div key={id}>
      <dt>{t(label)}</dt>
      <dd><div><small>{t('Saya')}</small>{display(mine,id)}</div><div><small>{t('Anggota lain')}</small>{display(other,id)}</div></dd>
    </div>)}</dl>:<p>{t('Saat ini hanya data yang dicatat di ruang bersama yang terlihat oleh kedua akun.')}</p>}
    {combined.length>0&&<MoneyRows items={combined.map(({id,label})=>({label:t('Gabungan · {name}',{name:t(label)}),
      value:money(mine[id]+other[id])}))}/>}
  </section>;
}
