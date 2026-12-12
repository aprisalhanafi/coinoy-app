import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { useCopy } from './i18n.jsx';
import { dropdownIcon } from './dropdown-icons.js';

const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const compactScreen = '(max-width: 640px)';

function positionPanel(dialog, trigger, searchable) {
  const view=window.visualViewport;
  const height=document.documentElement.clientHeight;
  const width=document.documentElement.clientWidth;
  const viewHeight=view?.height??height;
  const bottom=Math.max(0,height-viewHeight-(view?.offsetTop??0));
  dialog.style.setProperty('--picker-screen-bottom',bottom+'px');
  dialog.style.setProperty('--picker-screen-max',Math.floor(viewHeight*.83)+'px');
  if (window.matchMedia(compactScreen).matches) return;

  const rect=trigger.getBoundingClientRect();
  const preferredHeight=searchable?418:296;
  const panelWidth=Math.min(Math.max(rect.width,searchable?320:248),440,width-24);
  const left=Math.max(12,Math.min(rect.left,width-panelWidth-12));
  const below=height-rect.bottom-20;
  const above=rect.top-20;
  const opensUp=below<preferredHeight&&above>below;
  dialog.style.setProperty('--picker-width',panelWidth+'px');
  dialog.style.setProperty('--picker-left',left+'px');
  dialog.style.setProperty('--picker-top',opensUp?'auto':(rect.bottom+8)+'px');
  dialog.style.setProperty('--picker-bottom',opensUp?(height-rect.top+8)+'px':'auto');
  dialog.style.setProperty('--picker-max',Math.max(132,Math.min(preferredHeight,opensUp?above:below))+'px');
}

// `createLabel` (e.g. 'Tambah kategori "{name}"') lets the search add a new option: typing a name that matches nothing
// exactly offers it at the end of the list, and choosing it calls onChange with `createPrefix + name`.
export function OptionPicker({label,title=label,value,onChange,groups,searchPlaceholder,placeholder='Pilih',disabled=false,hideLabel=false,revealSelection=true,
  createLabel,createPrefix='new:'}) {
  const {t}=useCopy();
  const id=useId();
  const trigger=useRef(null);
  const dialog=useRef(null);
  const search=useRef(null);
  const heading=useRef(null);
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [active,setActive]=useState('');
  const all=groups.flatMap(group=>group.options);
  const selected=all.find(option=>option.value===value);
  const LabelIcon=dropdownIcon(label);
  const selectedIcon=selected?.icon??<LabelIcon size={16} strokeWidth={1.9} aria-hidden="true"/>;
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const visible=terms.length?groups.map(group=>({...group,options:group.options.filter(option=>{
    const labels=[option.label,option.description??'',group.label??''];
    const text=normalize([...labels,...labels.map(label=>t(label))].join(' '));
    return terms.every(term=>text.includes(term));
  })})).filter(group=>group.options.length>0):groups;
  const options=visible.flatMap(group=>group.options);
  const typed=query.trim().replace(/\s+/g,' ').slice(0,36);
  const creatable=Boolean(createLabel&&typed)&&!all.some(option=>[option.label,t(option.label)].some(text=>normalize(text)===normalize(typed)));
  const focusValue=options.some(option=>option.value===active)?active:options[0]?.value;

  function optionNode(key) { return document.getElementById(id+'-option-'+key); }

  useLayoutEffect(()=>{
    if(!open) return;
    const panel=dialog.current;
    const reposition=()=>positionPanel(panel,trigger.current,Boolean(searchPlaceholder));
    reposition();
    if(!panel.open) panel.showModal();
    const first=optionNode(value)??panel.querySelector('[role="option"]');
    if(revealSelection) first?.scrollIntoView({block:'nearest'});
    const target=search.current
      ? window.matchMedia(compactScreen).matches?heading.current:search.current
      : first??heading.current;
    target?.focus({preventScroll:true});
    window.addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('resize',reposition);
    return ()=>{
      window.removeEventListener('resize',reposition);
      window.visualViewport?.removeEventListener('resize',reposition);
    };
  },[open,value,searchPlaceholder,revealSelection]);

  function openPicker() {
    setQuery('');
    setActive(value);
    setOpen(true);
  }

  function dismiss() {
    setOpen(false);
    dialog.current.close();
  }

  function select(option) {
    dismiss();
    if(option.value!==value) onChange(option.value);
  }

  function focusOption(index) {
    const option=options[index];
    if(!option) return;
    setActive(option.value);
    const element=optionNode(option.value);
    element?.focus({preventScroll:true});
    element?.scrollIntoView({block:'nearest'});
  }

  function moveInList(event) {
    const index=options.findIndex(option=>option.value===focusValue);
    const next={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:options.length-1}[event.key];
    if(next===undefined) return;
    event.preventDefault();
    focusOption(Math.max(0,Math.min(options.length-1,next)));
  }

  function searchKeys(event) {
    if(event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();
      focusOption(event.key==='ArrowDown'?0:options.length-1);
    } else if(event.key==='Enter'&&options.length===1) {
      event.preventDefault();
      select(options[0]);
    } else if(event.key==='Enter'&&!options.length&&creatable) {
      event.preventDefault();
      select({value:createPrefix+typed});
    }
  }

  return <div className="field option-picker">
    <span id={id+'-label'} className={hideLabel?'visually-hidden':undefined}>{t(label)}</span>
    <button ref={trigger} className="option-trigger" type="button" disabled={disabled}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id+'-dialog'} aria-labelledby={id+'-label '+id+'-value'}
      onClick={openPicker} onKeyDown={event=>{
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();openPicker();}
      }}>
      {selectedIcon&&<span className="option-trigger-icon">{selectedIcon}</span>}
      <span className="option-value" id={id+'-value'} aria-label={selected?.shortLabel?t(selected.label):undefined}>{t(selected?.shortLabel??selected?.label??placeholder)}</span>
      <ChevronDown size={16} className="option-chevron" aria-hidden="true"/>
    </button>
    <dialog ref={dialog} id={id+'-dialog'} className="option-dialog" aria-labelledby={id+'-title'}
      onClose={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}
      onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();dismiss();}}}
      onClick={event=>{if(event.target===dialog.current) dismiss();}}>
      {open&&<div className="option-dialog-content">
        <header className="option-dialog-header">
          <h2 id={id+'-title'} ref={heading} tabIndex={-1}>{t(title)}</h2>
          <button type="button" className="option-close" aria-label={t('Tutup pilihan')} onClick={dismiss}>
            <X size={19} aria-hidden="true"/>
          </button>
        </header>
        {searchPlaceholder&&<div className="option-search">
          <Search size={17} aria-hidden="true"/>
          <input ref={search} type="search" aria-label={t(searchPlaceholder)} placeholder={t(searchPlaceholder)}
            value={query} onChange={event=>{setQuery(event.target.value);setActive('');}} onKeyDown={searchKeys}/>
        </div>}
        {options.length>0?<div role="listbox" className="option-list" aria-labelledby={id+'-title'} onKeyDown={moveInList}>
          {visible.map(({label:group,options:items},index)=><div key={group??index} role="group" className="option-group"
            aria-labelledby={group?id+'-group-'+index:undefined}>
            {group&&<div className="option-group-label" id={id+'-group-'+index}>{t(group)}</div>}
            {items.map(option=>{
              const optionId=id+'-option-'+option.value;
              return <button key={option.value} id={optionId} type="button" role="option" className="option-row"
                tabIndex={option.value===focusValue?0:-1} aria-selected={option.value===value}
                aria-labelledby={optionId+'-label'} aria-describedby={option.description?optionId+'-hint':undefined}
                onFocus={()=>setActive(option.value)} onClick={()=>select(option)}>
                {option.icon&&<span className="option-icon">{option.icon}</span>}
                <span className="option-copy"><span id={optionId+'-label'}>{t(option.label)}</span>
                  {option.description&&<small id={optionId+'-hint'}>{t(option.description)}</small>}</span>
                {option.value===value&&<Check className="option-check" size={17} aria-hidden="true"/>}
              </button>;
            })}
          </div>)}
        </div>:!creatable&&<p className="option-empty" role="status">{t('Tidak ada pilihan yang cocok.')}</p>}
        {creatable&&<button type="button" className="option-row option-create" onClick={()=>select({value:createPrefix+typed})}>
          <span className="option-icon"><Plus size={16} aria-hidden="true"/></span>
          <span className="option-copy"><span>{t(createLabel,{name:typed})}</span>
            <small>{t('Dibuat saat kamu menyimpan.')}</small></span>
        </button>}
      </div>}
    </dialog>
  </div>;
}
