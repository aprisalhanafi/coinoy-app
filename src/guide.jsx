import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, Compass, Lightbulb, X } from 'lucide-react';
import { readPreference, useCopy, writePreference } from './i18n.jsx';
import { guideChapters } from './guide-content.js';
import { reducedMotion } from './motion.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
const PAD=6;
const SCROLL_SETTLE=120;
const SPOTLIGHT_DURATION=220;

function visibleAnchor(target) {
  return [...document.querySelectorAll('[data-guide="'+target+'"]')]
    .find(node=>{const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0;})??null;
}

function spotlightBounds(rect,width,topLimit,bottomLimit,shift=0) {
  if(!rect)return null;
  const left=Math.max(PAD,rect.left-PAD);
  const right=Math.min(width-PAD,rect.right+PAD);
  const top=Math.max(topLimit,rect.top-PAD-shift);
  const bottom=Math.min(bottomLimit,rect.bottom+PAD-shift);
  return right>left&&bottom>top?{left,right,top,bottom}:null;
}

function moveScrim(scrim,width,height,bounds,previous,radius,cornerSize) {
  const centerX=previous?clamp((previous.left+previous.right)/2,PAD,width-PAD):width/2;
  const centerY=previous?clamp((previous.top+previous.bottom)/2,PAD,height-PAD):height/2;
  const {left,right,top,bottom}=bounds??{left:centerX,right:centerX,top:centerY,bottom:centerY};
  // The four edges share one opacity layer. A small overlap keeps their seams invisible.
  const strips=[
    [0,0,width,top+1],
    [0,bottom-1,width,height-bottom+1],
    [0,top,left+1,bottom-top],
    [right-1,top,width-right+1,bottom-top],
  ];
  for(const [index,[x,y,w,h]] of strips.entries()) {
    scrim.children[index].style.transform=`translate3d(${x}px,${y}px,0) scale(${w},${h})`;
  }
  const corners=[[left,top],[right,top],[right,bottom],[left,bottom]];
  for(const [index,[x,y]] of corners.entries()) {
    scrim.children[index+strips.length].style.transform=`translate3d(${x}px,${y}px,0) rotate(${index*90}deg) scale(${radius/cornerSize})`;
  }
}

function placeCoach(coach,bounds,width,height) {
  const cardWidth=coach.offsetWidth, cardHeight=coach.offsetHeight;
  let x=(width-cardWidth)/2, y=(height-cardHeight)/2;
  if(bounds) {
    if(width<=640) {
      const acrossBottom=(bounds.top+bounds.bottom)/2>height*.55;
      y=acrossBottom?10:height-cardHeight-10;
    } else {
      x=bounds.left+PAD;
      const below=height-bounds.bottom-26, above=bounds.top-26;
      if(cardHeight<=below) y=bounds.bottom+14;
      else if(cardHeight<=above) y=bounds.top-cardHeight-14;
      else if(width-bounds.right>=cardWidth+26) { x=bounds.right+14; y=bounds.top; }
      else if(bounds.left>=cardWidth+26) { x=bounds.left-cardWidth-14; y=bounds.top; }
      else if(Math.max(below,above)>=260) {
        const useBelow=below>=above;
        const maxHeight=useBelow?below:above;
        coach.style.maxHeight=maxHeight+'px';
        y=useBelow?bounds.bottom+14:bounds.top-maxHeight-14;
      } else y=height-cardHeight-18;
    }
  }
  const left=Math.round(clamp(x,10,width-cardWidth-10));
  const placedHeight=coach.offsetHeight;
  const top=Math.round(clamp(y,10,height-placedHeight-10));
  coach.style.translate=`${left}px ${top}px`;
  return {left,top,right:left+cardWidth,bottom:top+placedHeight};
}

function glideCoach(coach,from) {
  const to=coach.getBoundingClientRect();
  const style=getComputedStyle(coach);
  const transform=`translate3d(${from.left-to.left}px,${from.top-to.top}px,0) scale(${from.width/to.width},${from.height/to.height})`;
  return coach.animate([
    {transform,transformOrigin:'top left'},
    {transform:'none',transformOrigin:'top left'},
  ],{duration:Number(style.getPropertyValue('--tour-duration-ms')),easing:style.getPropertyValue('--ease-out').trim()});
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
  const spotlight=useRef(null);
  const heading=useRef(null);
  const scrollDestination=useRef(null);
  const lastSpotlight=useRef(null);
  const previousStep=useRef(0);
  const previousCard=useRef(null);
  const cardMotion=useRef(null);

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
    const ready=requestAnimationFrame(()=>dialog.dataset.ready='true');
    return ()=>{
      cancelAnimationFrame(ready);
      cardMotion.current?.cancel();
      if(dialog.open) dialog.close();
      if(previous instanceof HTMLElement&&previous.isConnected) previous.focus({preventScroll:true});
    };
  },[]);

  useLayoutEffect(()=>{
    const [shade,outline,cue]=spotlight.current.children;
    const coach=card.current;
    const dialog=modal.current;
    const anchor=target?visibleAnchor(target):null;
    const pinned=Boolean(anchor?.closest('.workspace-dock,.workspace-toolbar'));
    const toolbar=document.querySelector('.workspace-toolbar');
    const dock=document.querySelector('.workspace-dock');
    const cornerSize=parseFloat(getComputedStyle(dialog).getPropertyValue('--tour-cutout-radius'));
    let scrollTimer=0, followFrame=0, morphFrame=0, resizeFrame=0;
    let view,coachBox,paintedWidth,paintedHeight;

    function viewport() {
      const width=dialog.clientWidth, height=dialog.clientHeight;
      const top=pinned?PAD:Math.max(PAD,toolbar?.getBoundingClientRect().bottom??0);
      const dockRect=dock?.getBoundingClientRect();
      const bottom=!pinned&&dockRect?.height?dockRect.top:height-PAD;
      return {width,height,top,bottom};
    }

    function paintSpotlight(bounds,rect) {
      const {width,height,top,bottom}=view;
      const previous=lastSpotlight.current;
      const w=bounds?bounds.right-bounds.left:0;
      const h=bounds?bounds.bottom-bounds.top:0;
      const radius=Math.min(cornerSize,w/2,h/2);
      if(bounds||previous||width!==paintedWidth||height!==paintedHeight) {
        moveScrim(shade,width,height,bounds,previous,radius,cornerSize);
        paintedWidth=width;
        paintedHeight=height;
      }
      lastSpotlight.current=bounds;

      outline.hidden=!bounds;
      if(bounds) {
        outline.style.transform=`translate3d(${bounds.left}px,${bounds.top}px,0)`;
        if(!previous||w!==previous.right-previous.left||h!==previous.bottom-previous.top) {
          outline.style.width=w+'px';
          outline.style.height=h+'px';
          outline.style.borderRadius=radius+'px';
        }
      }

      const offscreen=rect&&!bounds&&(rect.bottom<top?'up':rect.top>bottom?'down':null);
      cue.hidden=!offscreen;
      if(offscreen) {
        cue.dataset.direction=offscreen;
        const x=clamp(rect.left+rect.width/2,16,width-16);
        let y=offscreen==='up'?top+16:bottom-16;
        if(x>coachBox.left-16&&x<coachBox.right+16&&y>coachBox.top-16&&y<coachBox.bottom+16) {
          y=offscreen==='up'?coachBox.bottom+16:coachBox.top-16;
        }
        cue.style.transform=`translate3d(${x}px,${clamp(y,top+16,bottom-16)}px,0) translate(-50%,-50%)`;
      }
    }

    function morphSpotlight(from,to) {
      const start=performance.now();
      function frame(now) {
        const progress=clamp((now-start)/SPOTLIGHT_DURATION,0,1);
        const eased=1-(1-progress)**3;
        const bounds={};
        for(const edge of ['left','right','top','bottom']) bounds[edge]=from[edge]+(to[edge]-from[edge])*eased;
        paintSpotlight(bounds);
        morphFrame=progress<1?requestAnimationFrame(frame):0;
      }
      morphFrame=requestAnimationFrame(frame);
    }

    function followScroll() {
      followFrame=0;
      const {width,top,bottom}=view;
      const rect=anchor?.getBoundingClientRect();
      paintSpotlight(spotlightBounds(rect,width,top,bottom),rect);
    }

    function settleScroll() {
      clearTimeout(scrollTimer);
      scrollTimer=window.setTimeout(()=>{
        scrollDestination.current=null;
        // Reconcile sticky anchors and any scrolling the user interrupted.
        layout(false);
      },SCROLL_SETTLE);
    }

    function layout(reveal,priorCard) {
      const nextView=viewport();
      const {width,height,top,bottom}=nextView;
      if(!reveal&&morphFrame&&width===view.width&&height===view.height&&top===view.top&&bottom===view.bottom)return;
      view=nextView;
      cancelAnimationFrame(morphFrame);
      morphFrame=0;
      const rect=anchor?.getBoundingClientRect();
      const from=window.scrollY;
      const animate=!reducedMotion();
      const oldPosition=coach.style.translate;
      const fromCard=animate&&dialog.dataset.ready&&coach.animate?(priorCard??coach.getBoundingClientRect()):null;
      let to=from;
      coach.style.maxHeight='';
      if(reveal&&rect&&!pinned) {
        const reserve=coach.offsetHeight+28;
        const visible=rect.top>=top+8&&rect.bottom<=bottom-8;
        const room=Math.max(rect.top-top,bottom-rect.bottom);
        const beside=width>640&&Math.max(rect.left,width-rect.right)>=coach.offsetWidth+28;
        if(!visible||(!beside&&room<reserve&&rect.height+reserve<bottom-top)) {
          const desired=width<=640?top+12:Math.max(top+16,(height-rect.height-reserve)/2);
          to=clamp(from+rect.top-desired,0,document.scrollingElement.scrollHeight-height);
        }
      }

      const scrolls=Math.abs(to-from)>1;
      const smooth=scrolls&&animate;
      const bounds=spotlightBounds(rect,width,top,bottom,to-from);
      coachBox=placeCoach(coach,bounds,width,height);
      if(fromCard&&(priorCard||oldPosition!==coach.style.translate)) {
        cardMotion.current?.cancel();
        cardMotion.current=glideCoach(coach,fromCard);
      }
      if(smooth)paintSpotlight(spotlightBounds(rect,width,top,bottom),rect);
      else if(reveal&&animate&&!scrolls&&bounds&&lastSpotlight.current) morphSpotlight(lastSpotlight.current,bounds);
      else paintSpotlight(bounds,rect);

      // The card has a fixed destination. The cutout follows the live anchor while scrolling.
      if(reveal&&(scrolls||scrollDestination.current!==null)) {
        scrollDestination.current=smooth?to:null;
        window.scrollTo({top:to,behavior:smooth?'smooth':'instant'});
        if(smooth)settleScroll();
      }
    }

    function onScroll() {
      if(scrollDestination.current!==null)settleScroll();
      cancelAnimationFrame(morphFrame);
      morphFrame=0;
      if(anchor&&!followFrame)followFrame=requestAnimationFrame(followScroll);
    }

    function onResize() {
      if(resizeFrame)return;
      resizeFrame=requestAnimationFrame(()=>{
        resizeFrame=0;
        if(scrollDestination.current===null)layout(false);
        else view=viewport();
      });
    }

    dialog.dataset.direction=overall<previousStep.current?'back':'forward';
    const changedStep=overall!==previousStep.current;
    previousStep.current=overall;
    layout(changedStep||scrollDestination.current!==null,previousCard.current);
    previousCard.current=null;
    heading.current?.focus({preventScroll:true});
    window.addEventListener('resize',onResize);
    window.addEventListener('scroll',onScroll,{passive:true});
    const observer=new ResizeObserver(onResize);
    if(anchor) observer.observe(anchor);
    observer.observe(coach);
    return ()=>{
      clearTimeout(scrollTimer);
      cancelAnimationFrame(followFrame);
      cancelAnimationFrame(morphFrame);
      cancelAnimationFrame(resizeFrame);
      observer.disconnect();
      window.removeEventListener('resize',onResize);
      window.removeEventListener('scroll',onScroll);
    };
  },[target,overall,language]);

  function showStep(nextPlace) {
    previousCard.current=card.current.getBoundingClientRect();
    setPlace(nextPlace);
  }
  function startChapter(index) { showStep({chapter:index,step:0}); }
  function next() {
    if(place.step<chapter.steps.length-1) return showStep({...place,step:place.step+1});
    markDone(chapter.id);
    if(place.chapter<chapters.length-1) showStep({chapter:place.chapter+1,step:0});
    else showStep(null);
  }
  function back() {
    if(place.step>0) return showStep({...place,step:place.step-1});
    if(place.chapter>0) showStep({chapter:place.chapter-1,step:chapters[place.chapter-1].steps.length-1});
    else showStep(null);
  }
  function onKeyDown(event) {
    if(!place||event.target.closest('input,textarea,select'))return;
    if(event.key==='ArrowRight'){event.preventDefault();next();}
    if(event.key==='ArrowLeft'){event.preventDefault();back();}
  }

  const resume=chapters.findIndex(item=>!done.has(item.id));
  const lastStep=place&&place.step===chapter.steps.length-1;
  const following=place&&chapters[place.chapter+1];
  const guideLabel=<><Compass size={16} aria-hidden="true"/>{t('Panduan')}</>;

  return <dialog className="tour-modal" ref={modal} aria-labelledby="guide-title" aria-describedby="guide-description"
    onKeyDown={onKeyDown} onCancel={event=>{event.preventDefault();onFinish();}}>
    <div ref={spotlight} className="tour-spotlight" aria-hidden="true">
      <div className="tour-scrim"><span/><span/><span/><span/><i/><i/><i/><i/></div>
      <span className="tour-outline" hidden/>
      <span className="tour-edge" hidden><ArrowDown size={16}/></span>
    </div>
    <div ref={card} className={'tour-card'+(place?'':' tour-menu')}>
      <div className="tour-header">
        {place?<button type="button" className="tour-label tour-chapters" onClick={()=>showStep(null)} aria-label={t('Daftar bab')} title={t('Daftar bab')}>
          {guideLabel}<ChevronDown size={13} aria-hidden="true"/>
        </button>:<span className="tour-label">{guideLabel}</span>}
        <span className="tour-status">{place
          ?<>{t('Bab {chapter}',{chapter:place.chapter+1})} · {place.step+1}/{chapter.steps.length}</>
          :t('{done} dari {total} bab selesai',{done:chapters.filter(item=>done.has(item.id)).length,total:chapters.length})}</span>
        <button type="button" className="icon-btn tour-close" onClick={onFinish} aria-label={t('Tutup panduan')}><X size={17} aria-hidden="true"/></button>
      </div>
      {place?<>
        <div className="tour-progress" aria-hidden="true"><span style={{'--progress':overall/total}}/></div>
        <div className="tour-body" key={place.chapter+'-'+place.step}>
          <div className="tour-copy">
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
        </div>
        <div className="tour-actions">
          <button type="button" className="quiet" onClick={back}><ArrowLeft size={17} aria-hidden="true"/> {t('Kembali')}</button>
          <button type="button" className="btn primary" onClick={next}>
            {lastStep?following?t('Bab berikutnya'):t('Selesai'):t('Lanjut')} <ArrowRight size={17} aria-hidden="true"/>
          </button>
        </div>
      </>:<>
        <div className="tour-body" key="menu">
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
        </div>
        <div className="tour-actions">
          <button type="button" className="quiet" onClick={onFinish}>{t('Nanti saja')}</button>
          <button type="button" className="btn primary" onClick={()=>startChapter(resume<0?0:resume)}>
            {t(resume<=0?'Mulai dari awal':'Lanjutkan: {title}',{title:t(chapters[resume]?.title??'')})} <ArrowRight size={17} aria-hidden="true"/>
          </button>
        </div>
      </>}
    </div>
  </dialog>;
}
