import {useEffect,useRef} from 'react';

// A page with its own steps (a draft under review, a form opened from a list) registers how to go one step back,
// so the toolbar's Back returns to the previous step instead of leaving the page.
let current=null;

export function stepBack() {
  if(!current)return false;
  current();
  return true;
}

export function usePageBack(active,onBack) {
  const latest=useRef(onBack);
  latest.current=onBack;
  useEffect(()=>{
    if(!active)return;
    const handler=()=>latest.current();
    current=handler;
    return ()=>{if(current===handler)current=null;};
  },[active]);
}
