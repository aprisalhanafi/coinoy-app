import {useEffect,useRef,useState} from 'react';
import {CornerDownLeft,Search,X} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {findFeatures,mainSections} from './navigation.js';

export function FeatureFinder({navigate,privateStage,staging,role,openAssistant}) {
  const {t}=useCopy();
  const [query,setQuery]=useState('');
  const dialog=useRef(null);
  const input=useRef(null);
  const trigger=useRef(null);
  const results=useRef(null);
  const chosen=useRef(false);
  const matches=findFeatures(query,{privateStage,staging,role,translate:t});
  const groups=Object.fromEntries(mainSections(privateStage));

  function show() {
    if(dialog.current.open)return;
    chosen.current=false;
    setQuery('');
    dialog.current.showModal();
    input.current.focus();
  }

  useEffect(()=>{
    function onKey(event) {
      if((event.metaKey||event.ctrlKey)&&!event.shiftKey&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
        event.preventDefault();
        show();
      }
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[]);

  function select(href) {
    chosen.current=true;
    dialog.current.close();
    navigate(href);
  }

  function move(event,index) {
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    event.preventDefault();
    const buttons=results.current?.querySelectorAll('button')??[];
    const next=index+(event.key==='ArrowDown'?1:-1);
    if(next<0)input.current.focus();
    else buttons[Math.min(next,buttons.length-1)]?.focus();
  }

  return <>
    <button className="finder-trigger" type="button" onClick={show} ref={trigger} aria-haspopup="dialog" aria-label={t('Cari fitur')}>
      <Search size={18} aria-hidden="true"/><span>{t('Cari fitur')}</span>
    </button>
    <dialog ref={dialog} className="feature-finder" aria-labelledby="feature-finder-title"
      onKeyDown={event=>{
        if(event.key!=='Escape')return;
        event.preventDefault();
        dialog.current.close();
      }}
      onClose={()=>{if(!chosen.current)trigger.current?.focus();}}>
      <header>
        <h2 id="feature-finder-title">{t('Cari fitur')}</h2>
        <button type="button" className="icon-btn" aria-label={t('Tutup pencarian')} onClick={()=>dialog.current.close()}>
          <X size={20} aria-hidden="true"/>
        </button>
      </header>
      <form className="finder-field" role="search" onSubmit={event=>{
        event.preventDefault();
        if(matches.length)select(matches[0].href);
      }}>
        <Search size={18} aria-hidden="true"/>
        <input ref={input} type="search" aria-label={t('Cari fitur Coinoy')} value={query}
          onChange={event=>setQuery(event.target.value)} onKeyDown={event=>move(event,-1)}
          placeholder={t('Misalnya gaji, KPR, atau CSV')} autoComplete="off"/>
      </form>
      <div className="finder-results">
        <p aria-live="polite">{query.trim()?t('{n} fitur ditemukan',{n:matches.length}):t('Akses cepat')}</p>
        {matches.length?<ul ref={results}>
          {matches.map(({href,label,area},index)=><li key={href}>
            <button type="button" onClick={()=>select(href)} onKeyDown={event=>move(event,index)}>
              <span><strong>{t(label)}</strong><small>{t(groups[area]??'Pengaturan')}</small></span>
              <CornerDownLeft size={16} aria-hidden="true"/>
            </button>
          </li>)}
        </ul>:<p className="finder-empty">{t('Coba satu kata seperti gaji, utang, atau impor.')}</p>}
        {query.trim().split(/\s+/).length>=3&&<button type="button" className="btn secondary finder-ask" onClick={()=>{
          chosen.current=true;dialog.current.close();
          if(openAssistant)openAssistant(query);
          else window.dispatchEvent(new CustomEvent('coinoy-help',{detail:query}));
        }}>{openAssistant?t('Lanjutkan di Asisten Coinoy'):t('Tanya Bantuan: "{q}"',{q:query.trim().slice(0,40)})}</button>}
      </div>
    </dialog>
  </>;
}
