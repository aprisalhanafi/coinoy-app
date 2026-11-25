import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock3, Lightbulb, ListChecks, X } from 'lucide-react';
import { readPreference, useCopy, writePreference } from './i18n.jsx';
import { guideChapters } from './guide-content.js';
import { reducedMotion } from './motion.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
const PAD=6;

function visibleAnchor(target) {
  return [...document.querySelectorAll('[data-guide="'+target+'"]')]
    .find(node=>{const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0;})??null;
}

function readDone(key) {
  try { return new Set(JSON.parse(readPreference(key,'[]'))); } catch { return new Set(); }
}

export function Guide({onFinish,onNavigate,privateStage,progressKey}) {
  const {t,language}=useCopy();
  const chapters=useMemo(()=>guideChapters(privateStage),[privateStage]);
  const total=chapters.reduce((sum,chapter)=>sum+chapter.steps.length,0);
  const [done,setDone]=useState(()=>readDone(progressKey));
  const [place,setPlace]=useState(null); // null = chapter list, otherwise {chapter,step}
  const modal=useRef(null);
  const card=useRef(null);
  const highlight=useRef(null);
  const heading=useRef(null);
  const moving=useRef(0);

  const chapter=place?chapters[place.chapter]:null;
  const current=chapter?.steps[place.step]??null;
  const target=current?.target??null;
  const overall=place?chapters.slice(0,place.chapter).reduce((sum,item)=>sum+item.steps.length,0)+place.step+1:0;

  const markDone=useCallback(id=>{
    setDone(old=>{
      const next=new Set(old).add(id);
      writePreference(progressKey,JSON.stringify([...next]));
      return next;
    });
  },[progressKey]);

  useLayoutEffect(()=>{
    const dialog=modal.current;
    const previous=document.activeElement;
    dialog.showModal();
    requestAnimationFrame(()=>dialog.dataset.ready='true');
    return ()=>{
      if(dialog.open) dialog.close();
      if(previous instanceof HTMLElement&&previous.isConnected) previous.focus({preventScroll:true});
    };
  },[]);

  useLayoutEffect(()=>{
    const marker=highlight.current;
    const coach=card.current;
    const dialog=modal.current;
    const anchor=target?visibleAnchor(target):null;
    const pinned=Boolean(anchor?.closest('.workspace-dock,.workspace-toolbar'));
    const compact=()=>document.documentElement.clientWidth<640;

    function position() {
      const width=document.documentElement.clientWidth;
      const height=document.documentElement.clientHeight;
      const rect=anchor?.getBoundingClientRect();
      coach.style.maxHeight='';
      const coachWidth=coach.offsetWidth;
      const coachHeight=coach.offsetHeight;
      const visible=Boolean(rect&&rect.bottom>8&&rect.top<height-8);
      dialog.dataset.spotlight=visible?'true':'false';
      coach.dataset.dock='';
      if(!visible) {
        coach.style.left=clamp((width-coachWidth)/2,12,width-coachWidth-12)+'px';
        coach.style.top=clamp((height-coachHeight)/2,12,height-coachHeight-12)+'px';
        return;
      }
      const x=Math.max(PAD,rect.left-PAD), y=Math.max(PAD,rect.top-PAD);
      const right=Math.min(width-PAD,rect.right+PAD), bottom=Math.min(height-PAD,rect.bottom+PAD);
      Object.assign(marker.style,{transform:'translate('+x+'px,'+y+'px)',width:right-x+'px',height:Math.max(18,bottom-y)+'px'});
      if(compact()) {
        const atBottom=rect.top+rect.height/2>height*.55;
        coach.dataset.dock=atBottom?'top':'bottom';
        coach.style.left='10px';
        coach.style.top=(atBottom?10:height-coachHeight-10)+'px';
        return;
      }
      const spaceBelow=height-bottom-26, spaceAbove=y-26;
      const natural=coach.scrollHeight;
      let top;
      if(natural<=spaceBelow) { coach.style.maxHeight=''; top=bottom+14; }
      else if(natural<=spaceAbove) { coach.style.maxHeight=''; top=y-coach.offsetHeight-14; }
      else if(Math.max(spaceBelow,spaceAbove)>=260) {
        // Not enough room for the whole card: shrink it to the larger gap and let its content scroll.
        const below=spaceBelow>=spaceAbove;
        coach.style.maxHeight=Math.max(spaceBelow,spaceAbove)+'px';
        top=below?bottom+14:y-coach.offsetHeight-14;
      } else { coach.style.maxHeight=''; top=height-coach.offsetHeight-18; }
      coach.style.left=clamp(rect.left,12,width-coachWidth-12)+'px';
      coach.style.top=clamp(top,12,height-coach.offsetHeight-12)+'px';
    }

    if(anchor&&!pinned) {
      const rect=anchor.getBoundingClientRect();
      const height=document.documentElement.clientHeight;
      const toolbar=document.querySelector('.workspace-toolbar')?.getBoundingClientRect().bottom??0;
      const reserve=coach.offsetHeight+28;
      let desired;
      if(compact()) desired=toolbar+12;
      else desired=rect.height+reserve<height-toolbar?Math.max(toolbar+16,(height-rect.height-reserve)/2):toolbar+16;
      const fits=rect.top>=toolbar+8&&rect.bottom<=height-(compact()?reserve:reserve);
      if(!fits) window.scrollTo({top:window.scrollY+rect.top-desired,behavior:reducedMotion()?'instant':'smooth'});
    }
    dialog.dataset.moving='true';
    window.clearTimeout(moving.current);
    moving.current=window.setTimeout(()=>{dialog.dataset.moving='false';},520);
    position();
    heading.current?.focus({preventScroll:true});
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,{passive:true});
    const observer=new ResizeObserver(position);
    observer.observe(coach);
    if(anchor) observer.observe(anchor);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',position);
    };
  },[target,place,language]);

  function startChapter(index) { setPlace({chapter:index,step:0}); }
  function next() {
    if(place.step<chapter.steps.length-1) return setPlace({...place,step:place.step+1});
    markDone(chapter.id);
    if(place.chapter<chapters.length-1) setPlace({chapter:place.chapter+1,step:0});
    else setPlace(null);
  }
  function back() {
    if(place.step>0) return setPlace({...place,step:place.step-1});
    if(place.chapter>0) setPlace({chapter:place.chapter-1,step:chapters[place.chapter-1].steps.length-1});
    else setPlace(null);
  }
  function onKeyDown(event) {
    if(!place||event.target.closest('input,textarea,select'))return;
    if(event.key==='ArrowRight'){event.preventDefault();next();}
    if(event.key==='ArrowLeft'){event.preventDefault();back();}
  }

  const resume=chapters.findIndex(item=>!done.has(item.id));
  const lastStep=place&&place.step===chapter.steps.length-1;
  const following=place&&chapters[place.chapter+1];

  return <dialog className="tour-modal" ref={modal} aria-labelledby="guide-title" aria-describedby="guide-description"
    data-spotlight="false" onKeyDown={onKeyDown} onCancel={event=>{event.preventDefault();onFinish();}}>
    <div ref={highlight} className="tour-highlight" aria-hidden="true"/>
    <div ref={card} className={'tour-card'+(place?'':' tour-menu')}>
      {place?<>
        <div className="tour-header">
          <button type="button" className="quiet tour-chapters" onClick={()=>setPlace(null)}><ListChecks size={16} aria-hidden="true"/>{t('Daftar bab')}</button>
          <span>{t('Bab {chapter}',{chapter:place.chapter+1})} · {place.step+1}/{chapter.steps.length}</span>
          <button type="button" className="icon-btn tour-close" onClick={onFinish} aria-label={t('Tutup panduan')}><X size={17} aria-hidden="true"/></button>
        </div>
        <div className="tour-progress" aria-hidden="true"><span style={{'--progress':overall/total}}/></div>
        <div className="tour-body" key={place.chapter+'-'+place.step}>
          <p className="tour-eyebrow">{t(chapter.title)}</p>
          <h2 id="guide-title" ref={heading} tabIndex={-1}>{t(current.title)}</h2>
          <p id="guide-description">{t(current.body)}</p>
          {current.when&&<p className="tour-when"><Clock3 size={15} aria-hidden="true"/><span><strong>{t('Kapan dipakai')}</strong> {t(current.when)}</span></p>}
          {current.items?.length>0&&<ul className="tour-items">
            {current.items.map(([label,description])=><li key={label}><strong>{t(label)}</strong><span>{t(description)}</span></li>)}
          </ul>}
          {current.tip&&<p className="tour-tip"><Lightbulb size={15} aria-hidden="true"/><span>{t(current.tip)}</span></p>}
          {current.try&&<button type="button" className="quiet tour-try" onClick={()=>{markDone(chapter.id);onNavigate(current.try.href);}}>
            {t('Coba sekarang')}: {t(current.try.label)} <ArrowRight size={15} aria-hidden="true"/></button>}
        </div>
        <div className="tour-actions">
          <button type="button" className="quiet" onClick={back}><ArrowLeft size={17} aria-hidden="true"/> {t('Kembali')}</button>
          <button type="button" className="btn primary" onClick={next}>
            {lastStep?following?t('Bab berikutnya'):t('Selesai'):t('Lanjut')} <ArrowRight size={17} aria-hidden="true"/>
          </button>
        </div>
      </>:<div className="tour-body" key="menu">
        <div className="tour-header">
          <span>{t('Panduan')} · {t('{done} dari {total} bab selesai',{done:chapters.filter(item=>done.has(item.id)).length,total:chapters.length})}</span>
          <button type="button" className="icon-btn tour-close" onClick={onFinish} aria-label={t('Tutup panduan')}><X size={17} aria-hidden="true"/></button>
        </div>
        <h2 id="guide-title" ref={heading} tabIndex={-1}>{t('Kenali Coinoy bagian demi bagian')}</h2>
        <p id="guide-description">{t('Setiap langkah menyorot bagian aslinya di layar, lalu menjelaskan fungsinya, kapan dipakai, dan apa saja isinya.')}</p>
        <ol className="tour-chapter-list">
          {chapters.map((item,index)=><li key={item.id}>
            <button type="button" onClick={()=>startChapter(index)} data-done={done.has(item.id)}>
              <span className="tour-chapter-index" aria-hidden="true">{done.has(item.id)?<Check size={15} strokeWidth={2.4}/>:index+1}</span>
              <span className="tour-chapter-copy"><strong>{t(item.title)}</strong><small>{t(item.summary)}</small></span>
              <span className="tour-chapter-count">{t('{count} langkah',{count:item.steps.length})}{done.has(item.id)&&<span className="visually-hidden">, {t('selesai')}</span>}</span>
            </button>
          </li>)}
        </ol>
        <div className="tour-actions">
          <button type="button" className="quiet" onClick={onFinish}>{t('Nanti saja')}</button>
          <button type="button" className="btn primary" onClick={()=>startChapter(resume<0?0:resume)}>
            {t(resume<=0?'Mulai dari awal':'Lanjutkan: {title}',{title:t(chapters[resume]?.title??'')})} <ArrowRight size={17} aria-hidden="true"/>
          </button>
        </div>
      </div>}
    </div>
  </dialog>;
}
