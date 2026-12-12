import { useEffect, useRef, useState } from 'react';

export function reducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

const easeOut = progress => 1 - Math.pow(1 - progress, 4);

// Animates a number from its previous value to the next one. Non-finite values pass straight through.
export function useCountUp(value, duration = 900) {
  const [shown, setShown] = useState(()=>Number.isFinite(value)&&!reducedMotion()?0:value);
  const from = useRef(Number.isFinite(value)&&!reducedMotion()?0:value);
  useEffect(()=>{
    if(!Number.isFinite(value)||reducedMotion()||!Number.isFinite(from.current)) {
      from.current=value;setShown(value);return;
    }
    const start=from.current, began=performance.now();
    let frame=requestAnimationFrame(function tick(now) {
      const progress=Math.min(1,(now-began)/duration);
      const current=start+(value-start)*easeOut(progress);
      from.current=current;
      setShown(progress===1?value:Math.round(current));
      if(progress<1)frame=requestAnimationFrame(tick);
    });
    return ()=>cancelAnimationFrame(frame);
  },[value,duration]);
  return shown;
}

let activePageMotion=null;

// Runs a navigation inside a view transition so the page canvas cross-fades with a spring.
// The toolbar and dock keep their own view-transition names, so they stay still.
export function withPageMotion(update, direction='forward') {
  if(!document.startViewTransition||reducedMotion()||document.documentElement.dataset.offerMotion!==undefined) { update(); return; }
  activePageMotion?.skipTransition();
  document.documentElement.dataset.pageMotion=direction;
  const transition=document.startViewTransition(()=>{ update(); });
  activePageMotion=transition;
  void transition.finished.catch(()=>{}).finally(()=>{
    if(activePageMotion===transition) {
      activePageMotion=null;
      delete document.documentElement.dataset.pageMotion;
    }
  });
}

// Marks [data-reveal] children as shown when they scroll into view. Elements visible on mount
// get a short stagger so the first screen settles in sequence.
export function useReveal(container) {
  useEffect(()=>{
    const root=container.current;
    if(!root)return;
    if(reducedMotion()||!('IntersectionObserver' in window)) {
      root.querySelectorAll('[data-reveal]').forEach(item=>item.dataset.shown='');
      return;
    }
    const mounted=performance.now();
    let order=0;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) {
        if(!entry.isIntersecting)continue;
        const early=performance.now()-mounted<450;
        entry.target.style.setProperty('--reveal-delay',(early?Math.min(order++,6)*70:0)+'ms');
        entry.target.dataset.shown='';
        observer.unobserve(entry.target);
      }
    },{rootMargin:'0px 0px -6% 0px',threshold:.08});
    const watched=new WeakSet();
    const watch=()=>root.querySelectorAll('[data-reveal]:not([data-shown])').forEach(item=>{
      if(!watched.has(item)){watched.add(item);observer.observe(item);}
    });
    watch();
    // Sections that mount later (alerts, scope changes) are picked up as they appear.
    const mutations=new MutationObserver(watch);
    mutations.observe(root,{childList:true,subtree:true});
    return ()=>{observer.disconnect();mutations.disconnect();};
  },[container]);
}
