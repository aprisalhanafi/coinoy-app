import { useId, useRef, useState } from 'react';
import {flushSync} from 'react-dom';
import { ArrowDown, CalendarDays, Calculator, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, ClipboardList, Coins, Ellipsis, House, List, Minus, SlidersHorizontal, Wallet } from 'lucide-react';
import { BRAND,useCopy } from './i18n.jsx';
import { FeatureFinder } from './feature-finder.jsx';
import { HelpButton } from './help.jsx';
import { activeSection,mainSections,workspaceTrail } from './navigation.js';
import { editNumber } from './number-input.js';
import { OptionPicker } from './option-picker.jsx';
import { DatePicker } from './date-picker.jsx';
import { dropdownIcon } from './dropdown-icons.js';
import { routeNames,workspaceRoute } from './journeys.js';
import { withPageMotion } from './motion.js';

const languages=[{options:[{value:'id',label:'Bahasa Indonesia',shortLabel:'ID'},{value:'en',label:'English',shortLabel:'EN'}]}];
const areaIcons={ringkasan:House,harian:List,rencana:Wallet,keputusan:Calculator,data:Ellipsis,catatan:ClipboardList,simulasi:CalendarDays};

export function LanguageControl() {
  const {language,setLanguage}=useCopy();
  return <div className="language-control"><OptionPicker label="Bahasa" value={language} onChange={setLanguage} groups={languages} hideLabel/></div>;
}

export function Brand({ href }) {
  const {t}=useCopy();
  const Mark=href?'a':'span';
  const props=href?{href,'aria-label':BRAND+' · '+t('Beranda')}:{};
  return <Mark className="brand" {...props}>
    <span className="brand-mark"><Coins size={21} strokeWidth={1.8} aria-hidden="true"/></span>
    <span>{BRAND}</span>
  </Mark>;
}

export function Shell({route,address,navigate,goBack,session,name,askHelp,children}) {
  const {t}=useCopy();
  const privateStage=(session.workspace||session.staging)&&session.method==='identity';
  const active=activeSection(route,privateStage,address);
  const path=workspaceTrail(address,route,privateStage);
  const parent=path.at(-1)?.href?path.at(-1):null;
  const accessPath=privateStage?'data/akses':'akses';
  const initials=name.trim().slice(0,2).toUpperCase();
  const profile=initials?t('{initials} · Pengaturan',{initials}):t('Pengaturan');
  const navigationMotion=useRef(null);
  const navigationSequence=useRef(0);
  const backLink=parent&&<a className="workspace-back" href={'#'+parent.href} data-back>
    <ChevronLeft size={20} aria-hidden="true"/><span>{t('Kembali')}</span>
  </a>;

  function followLink(event) {
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest('a[href]');
    const href=link?.getAttribute('href');
    if(!href?.startsWith('#')||(link.target&&link.target!=='_self')||link.hasAttribute('download'))return;
    if(!Object.hasOwn(routeNames,workspaceRoute(href).root))return;
    event.preventDefault();
    const next=href.slice(1);
    const step=++navigationSequence.current;
    navigationMotion.current?.skipTransition();
    if(link.hasAttribute('data-back'))withPageMotion(()=>flushSync(()=>goBack(next)),'back');
    else {
      const visit=()=>navigate(next,{reselect:true,replace:link.hasAttribute('data-replace-route'),source:link.closest('main')?href:undefined});
      if(!link.hasAttribute('data-offer-transition')||!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches||location.hash===href){
        if(location.hash===href)visit();
        else withPageMotion(()=>flushSync(visit));
        return;
      }
      const source=link.closest('.preview-quote')?.querySelector('h3')??link.querySelector('strong')??link;
      source.style.viewTransitionName='purchase-title';
      document.documentElement.dataset.offerMotion='';
      const animation=document.startViewTransition(()=>{
        if(step===navigationSequence.current)flushSync(visit);
      });
      navigationMotion.current=animation;
      void animation.finished.catch(()=>{}).finally(()=>{
        source.style.removeProperty('view-transition-name');
        if(navigationMotion.current===animation) {
          navigationMotion.current=null;
          delete document.documentElement.dataset.offerMotion;
        }
      });
    }
  }

  function navigation(mobile) {
    return <nav className={mobile?'workspace-dock':'workspace-nav'} aria-label={t(mobile?'Navigasi bawah':'Menu utama')} data-guide="nav">
      {mainSections(privateStage).map(([id,label])=>{
        const Icon=areaIcons[id];
        return <a key={id} href={'#'+id} aria-current={id===active?(parent?'location':'page'):undefined}>
          {mobile&&<Icon size={21} strokeWidth={1.75} aria-hidden="true"/>}<span>{t(label)}</span>
        </a>;
      })}
    </nav>;
  }

  return <div className="coinoy-workspace" onClick={followLink}>
    <a className="skip-link" href="#content" onClick={event=>{
      event.preventDefault();document.getElementById('content')?.focus();
    }}>{t('Langsung ke isi')}</a>
    <header className="workspace-toolbar" data-nested={Boolean(parent)}>
      <div className="workspace-toolbar-inner">
        <div className="toolbar-leading">
          {parent&&backLink}
          <div className="toolbar-brand"><Brand href="#ringkasan"/></div>
        </div>
        {navigation(false)}
        <div className="workspace-tools-right">
          {askHelp&&<HelpButton {...{navigate,privateStage}} ask={askHelp} staging={session.staging} role={session.role}/>}
          <span className="finder-anchor" data-guide="find"><FeatureFinder {...{navigate,privateStage}} staging={session.staging} role={session.role}/></span>
          <a className="toolbar-account" data-guide="account" href={'#'+accessPath} aria-label={profile} title={profile}>
            <span className="avatar" aria-hidden="true">{initials}</span>
          </a>
        </div>
      </div>
    </header>
    <main className={'main workspace-canvas'+(route==='ringkasan'?' workspace-home-canvas':'')} id="content" tabIndex={-1}>
      {parent&&<nav className="workspace-trail" aria-label={t('Lokasi halaman')}>
        <ol>{path.map(({href,label},index)=><li key={label}>
          {index>0&&<ChevronRight className="trail-divider" size={14} aria-hidden="true"/>}
          <a href={'#'+href}>{t(label)}</a>
        </li>)}</ol>
      </nav>}
      {children}
    </main>
    {navigation(true)}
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

export function Details({title,description,children,open = false,expanded,onExpanded,icon,className=''}) {
  const {t}=useCopy();
  const Icon=icon??dropdownIcon(title);
  const [local,setLocal]=useState(open);
  const isOpen=expanded??local;
  return <details className={('details '+className).trim()} open={isOpen} onToggle={event=>{
    const checked=event.currentTarget.open;
    if(checked!==isOpen)(onExpanded??setLocal)(checked);
  }}>
    <summary><span className="details-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.9}/></span><span className="details-label"><strong>{t(title)}</strong>{description&&<small>{t(description)}</small>}</span><ChevronDown size={17} aria-hidden="true"/></summary>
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

export function DateField(props) {
  return <DatePicker {...props}/>;
}

// Optional fields live here so a form shows only what most people need. `includes` names what is inside, in everyday words.
export function Extras({includes,children,open=false}) {
  const {t}=useCopy();
  return <Details className="form-extras" title="Pilihan lain (boleh dilewati)" icon={SlidersHorizontal}
    description={includes?.length?[...includes.slice(0,3).map(item=>t(item)),...(includes.length>3?[t('dan lainnya')]:[])].join(' · '):undefined} open={open}>{children}</Details>;
}

// A few mutually exclusive options shown side by side, for choices people make on every entry.
export function ChoicePills({label,value,onChange,items,hideLabel=false}) {
  const {t}=useCopy();
  const id=useId();
  return <div className="choice-pills" role="group" aria-labelledby={id}>
    <span id={id} className={hideLabel?'visually-hidden':undefined}>{t(label)}</span>
    <div className="choice-pills-row">{items.map(({value:option,label:name,Icon})=><button key={option} type="button"
      aria-pressed={option===value} onClick={()=>option!==value&&onChange(option)}>
      {Icon&&<Icon size={17} aria-hidden="true"/>}{t(name)}
    </button>)}</div>
  </div>;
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
