import { useId, useState } from 'react';
import { ArrowDown, BookOpen, CalendarDays, Check, ChevronDown, CircleAlert, ClipboardList, Coins, Compass, FlaskConical, FolderOpen, LockKeyhole, Minus, SlidersHorizontal } from 'lucide-react';
import { BRAND,useCopy } from './i18n.jsx';
import { routeNames } from './journeys.js';
import { editNumber } from './number-input.js';
import { OptionPicker } from './option-picker.jsx';

const languages=[{options:[{value:'id',label:'Bahasa Indonesia',shortLabel:'ID'},{value:'en',label:'English',shortLabel:'EN'}]}];
const navItems = [
  { id:'ringkasan',Icon:Compass }, {id:'rencana',Icon:SlidersHorizontal},
  {id:'keputusan',Icon:CalendarDays}, {id:'catatan',Icon:ClipboardList}, {id:'simulasi',Icon:FlaskConical},
];

export function LanguageControl() {
  const {language,setLanguage}=useCopy();
  return <div className="language-control"><OptionPicker label="Bahasa" value={language} onChange={setLanguage} groups={languages} hideLabel/></div>;
}

export function Brand({ onClick }) {
  const {t}=useCopy();
  const Mark=onClick?'button':'span';
  const props=onClick?{type:'button',onClick,'aria-label':BRAND+' · '+t('Ringkasan')}:{};
  return <Mark className="brand" {...props}>
    <span className="brand-mark"><Coins size={21} strokeWidth={1.8} aria-hidden="true"/></span>
    <span>{BRAND}</span>
  </Mark>;
}

export function Shell({route,navigate,session,name,lock,tour,children}) {
  const {t}=useCopy();
  const tag = name.trim().slice(0,2).toUpperCase();
  const privateStage=session.staging&&session.method==='identity';
  const items=privateStage
    ? navItems.map(item=>item.id==='catatan'?{...item,id:'harian'}:item.id==='simulasi'?{id:'data',Icon:FolderOpen}:item) : navItems;
  const parent=privateStage?({catatan:'harian',simulasi:'keputusan',akses:'data'}[route]??route):route;
  const accessPath=privateStage?'data/akses':'akses';
  function nav(mobile) {
    return <nav aria-label={t(mobile ? 'Navigasi bawah' : 'Menu utama')} className={mobile ? 'bottom-nav' : 'side-nav'}>
      {items.map(({id,Icon})=><a key={id} href={'#'+id}
        aria-current={id===parent ? 'page' : undefined}>
        <Icon size={19} aria-hidden="true"/><span>{t(routeNames[id])}</span>
      </a>)}
    </nav>;
  }
  return <div className="app-shell">
    <a className="skip-link" href="#content" onClick={event=>{
      event.preventDefault();document.getElementById('content')?.focus();
    }}>{t('Langsung ke isi')}</a>
    <aside className="sidebar">
      <Brand onClick={()=>navigate('ringkasan')}/>
      {nav(false)}
      <div className="side-foot">
        <button className="account-link" type="button" onClick={()=>navigate(accessPath)} aria-current={route==='akses' ? 'page' : undefined}>
          <span className="avatar" aria-hidden="true">{tag}</span><span><strong>{name}</strong><small>{t(session.role==='owner'?'Pemilik ruang':'Anggota ruang')}</small></span>
        </button>
        <button className="lock-link" type="button" onClick={lock}><LockKeyhole size={17} aria-hidden="true"/> {t(session.method==='identity'?'Keluar':'Kunci ruang')}</button>
      </div>
    </aside>
    <header className="mobile-header">
      <Brand onClick={()=>navigate('ringkasan')}/>
      <button className="icon-btn" type="button" onClick={()=>navigate(accessPath)} aria-label={t('Pengaturan akses')}><span className="avatar" aria-hidden="true">{tag}</span></button>
    </header>
    <main className="main" id="content" tabIndex={-1}>
      <div className={'workspace-tools'+(route==='ruang-uji'?' preview-tools':'')}>
        {route!=='ruang-uji'&&<span className="workspace-section">{t(routeNames[parent])}</span>}
        <div className="tool-links">
          {session.staging&&route!=='ruang-uji'&&<a className="preview-entry quiet" href="#ruang-uji/mulai">
            <FlaskConical size={16} aria-hidden="true"/>{t('Ruang Uji')}</a>}
          {route!=='ruang-uji'&&<button type="button" onClick={tour} className="quiet guide-button"><BookOpen size={16} aria-hidden="true"/>{t('Panduan')}</button>}
          <LanguageControl/>
        </div>
      </div>
      {children}
    </main>
    {nav(true)}
  </div>;
}

export function ScopeTabs({scope,setScope,names,joint}) {
  const {t}=useCopy();
  return <div className="segments scope-tabs" role="group" aria-label={t('Lingkup rencana')}>
    {['owner','partner',...(joint?['joint']:[])].map(id=><button type="button" key={id} onClick={()=>setScope(id)} aria-pressed={id===scope}>
      {id==='joint'?t('Bersama'):t(names[id])}
    </button>)}
  </div>;
}

export function Heading({title,description,actions,children}) {
  const {t}=useCopy();
  return <header className="page-heading">
    <div><h1 tabIndex={-1}>{t(title)}</h1>{description&&<p>{t(description)}</p>}</div>
    {actions&&<div className="heading-actions">{actions}</div>}{children}
  </header>;
}

export function Panel({title,description,action,children,className = '',anchor}) {
  const {t}=useCopy();
  const id = useId();
  return <section id={anchor} tabIndex={anchor?-1:undefined} className={'panel '+className} aria-labelledby={id}>
    <header className="panel-heading"><div><h2 id={id}>{t(title)}</h2>{description&&<p>{t(description)}</p>}</div>{action}</header>
    {children}
  </section>;
}

export function Details({title,description,children,open = false}) {
  const {t}=useCopy();
  const [expanded,setExpanded]=useState(open);
  return <details className="details" open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}>
    <summary><span><strong>{t(title)}</strong>{description&&<small>{t(description)}</small>}</span><ChevronDown size={17} aria-hidden="true"/></summary>
    <div className="details-body">{children}</div>
  </details>;
}

export function Num({label,value,onChange,unit='Rp',signedValue = false,hint,integer=true,example}) {
  const {t,language,prefix,number,decimal}=useCopy();
  const id=useId();
  const [draft,setDraft]=useState(null);
  const display=draft??(Number.isFinite(value)?(integer?number:decimal)(value):'');
  const exampleValue=typeof example==='number'?decimal(example)
    :language==='en'&&integer&&/^\d{1,3}(\.\d{3})+$/.test(example??'')?example.replaceAll('.',','):example;
  const describedBy=[unit?id+'-unit':null,hint?id+'-hint':null].filter(Boolean).join(' ');
  function change(event) {
    const input=event.currentTarget, caret=input.selectionStart??input.value.length;
    const {inputType,data}=event.nativeEvent;
    const next=editNumber(input.value,caret,display,{language,integer,signedValue,unit,inputType,data});
    const position=next?.caret??Math.max(0,caret-Math.max(0,input.value.length-display.length));
    const formatted=next?.display??display;
    if(input.value!==formatted)input.value=formatted;
    if(input.selectionStart!==position||input.selectionEnd!==position)input.setSelectionRange(position,position);
    if(!next)return;
    setDraft(next.display);
    if(next.amount!==value)onChange(next.amount);
  }
  return <label className="field" htmlFor={id}>
    <span id={id+'-label'}>{t(label)}</span>
    <span className="input-wrap">
      {unit==='Rp'&&<span className="input-prefix" aria-hidden="true">{prefix}</span>}
      <input id={id} type="text" className="numeric-input" value={display}
        inputMode={signedValue?undefined:integer?'numeric':'decimal'} autoComplete="off" spellCheck={false}
        aria-labelledby={id+'-label'} aria-describedby={describedBy||undefined} placeholder={exampleValue??'—'}
        onBlur={()=>setDraft(null)} onChange={change} />
      {unit!=='Rp'&&unit&&<span className="input-suffix" aria-hidden="true">{t(unit)}</span>}
    </span>
    {unit&&<span className="visually-hidden" id={id+'-unit'}>{t(unit==='Rp'?'Rupiah':unit==='%'?'Persen':unit)}</span>}
    {hint&&<small id={id+'-hint'}>{t(hint)}</small>}
  </label>;
}

export function Skeleton({label,layout='rows'}) {
  const {t}=useCopy();
  return <div className={'skeleton-state skeleton-'+layout} role="status" aria-live="polite">
    <span className="visually-hidden">{t(label)}</span>
    <div className="skeleton-shapes" aria-hidden="true">
      <span/><span/><span/><span/>
    </div>
  </div>;
}

export function TextField({label,value,onChange,placeholder,maxLength=45,autoComplete='off',type='text'}) {
  const {t}=useCopy();
  const id=useId();
  return <label className="field" htmlFor={id}><span>{t(label)}</span><span className="input-wrap">
    <input id={id} type={type} value={value} onChange={event=>onChange(event.target.value)} autoComplete={autoComplete}
      placeholder={placeholder?t(placeholder):undefined} maxLength={maxLength} />
  </span></label>;
}

export function DateField({label,value,onChange,min,max,required=true}) {
  const {t}=useCopy();
  const id=useId();
  function commit(event) {
    if(event.currentTarget.value!==(value??''))onChange(event.currentTarget.value);
  }
  return <label className="field" htmlFor={id}><span>{t(label)}</span>
    <input id={id} type="date" value={value??''} min={min} max={max} required={required} onInput={commit} onChange={commit}/>
  </label>;
}

export function CheckField({label,checked,onChange}) {
  const {t}=useCopy();
  return <label className="cash-check"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/><span>{t(label)}</span></label>;
}

export function Notice({children,tone='neutral',live=false}) {
  const {t}=useCopy();
  const Icon=tone==='error'?CircleAlert:tone==='success'?Check:Minus;
  return <div className={'notice '+tone} role={tone==='error'?'alert':live?'status':undefined}>
    <Icon size={17} aria-hidden="true"/><div>{typeof children==='string'?t(children):children}</div>
  </div>;
}

export function Empty({title,body,action}) {
  const {t}=useCopy();
  return <div className="empty"><span className="empty-icon"><ArrowDown size={19} aria-hidden="true"/></span>
    <strong>{t(title)}</strong><p>{t(body)}</p>{action}
  </div>;
}

export function MoneyRows({items,className=''}) {
  const {t}=useCopy();
  return <dl className={'money-rows '+className}>{items.map(item=><div key={item.label}>
    <dt>{t(item.label)}{item.detail&&<small>{t(item.detail)}</small>}</dt>
    <dd className={item.negative?'negative':undefined}>{item.value}</dd>
  </div>)}</dl>;
}
