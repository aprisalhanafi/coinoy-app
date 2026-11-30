import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,X} from 'lucide-react';
import {useCopy} from './i18n.jsx';

const visibleFor=4500;

// A confirmation after an action, shown as a small floating toast at the bottom of the screen (like Google's snackbar
// or Apple's HUD) instead of a banner pushing the page down. It leaves on its own, waits while hovered or focused, and
// can be closed. Screen readers hear it once through the status role.
export function Toast({children,action}) {
  const {t}=useCopy();
  const [state,setState]=useState('shown');
  const held=useRef(false);
  const timer=useRef(null);
  // Removed after the exit animation; the timer also covers reduced motion, where no animation runs.
  const leave=()=>{
    setState(current=>current==='shown'?'leaving':current);
    setTimeout(()=>setState('gone'),240);
  };
  const schedule=()=>{clearTimeout(timer.current);timer.current=setTimeout(()=>{if(!held.current)leave();},visibleFor);};
  useEffect(()=>{schedule();return ()=>clearTimeout(timer.current);},[]);
  if(state==='gone')return null;
  const hold=()=>{held.current=true;clearTimeout(timer.current);};
  const release=event=>{
    if(event.type==='blur'&&event.currentTarget.contains(event.relatedTarget))return;
    held.current=false;schedule();
  };
  return createPortal(<div className="toast-region">
    <div className="toast" data-state={state} onMouseEnter={hold} onMouseLeave={release} onFocus={hold} onBlur={release}>
      <span className="toast-mark" aria-hidden="true"><Check size={14} strokeWidth={3}/></span>
      <div className="toast-body" role="status">{children}</div>
      {action&&<div className="toast-action">{action}</div>}
      <button type="button" className="toast-close" aria-label={t('Tutup')} onClick={leave}><X size={16} aria-hidden="true"/></button>
    </div>
  </div>,document.body);
}
