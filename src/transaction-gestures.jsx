import {useCallback,useEffect,useRef,useState} from 'react';
import {Check,GripVertical,Tag,Trash2,X} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {track} from './usage.js';
import './transaction-gestures.css';

// Fast transaction removal without opening each transaction:
// - every row has a delete button, and touch rows swipe left to delete or right to select;
// - a long press starts selection and dragging the finger across rows selects the range;
// - the grip drags one row, or every selected row, onto the trash or a category in the dock;
// - removals wait a few seconds behind an undo toast before they reach the server.

const undoDelay=6000;
const longPress=450;
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const interactive='button,a,input,select,textarea,label,[data-drag-handle],.transaction-category-editor';

export function useStagedRemoval(mutate) {
  const latest=useRef(mutate);
  latest.current=mutate;
  const pending=useRef(null);
  const [hidden,setHidden]=useState([]);
  const [toast,setToast]=useState(null);
  const flush=useCallback(async item=>{
    if(!item)return;
    clearTimeout(item.timer);
    if(pending.current===item)pending.current=null;
    setToast(current=>current?.item===item?null:current);
    const saved=await latest.current({type:'transaction-remove',ids:item.ids});
    if(!saved)setHidden(old=>old.filter(id=>!item.ids.includes(id)));
  },[]);
  const stage=useCallback((ids,source='transactions.batch-delete')=>{
    if(!ids.length)return;
    track(source);
    void flush(pending.current);
    const item={ids};
    item.timer=setTimeout(()=>void flush(item),undoDelay);
    pending.current=item;
    setHidden(old=>[...old,...ids]);
    setToast({item,count:ids.length});
  },[flush]);
  const undo=useCallback(()=>{
    const item=pending.current;
    if(!item)return;
    track('transactions.undo');
    clearTimeout(item.timer);
    pending.current=null;
    setHidden(old=>old.filter(id=>!item.ids.includes(id)));
    setToast(null);
  },[]);
  // Leaving the page or the tab keeps the removal the person asked for.
  useEffect(()=>{
    const leave=()=>void flush(pending.current);
    addEventListener('pagehide',leave);
    return ()=>{removeEventListener('pagehide',leave);leave();};
  },[flush]);
  return {hidden,stage,undo,toast,commit:()=>void flush(pending.current)};
}

export function UndoToast({toast,undo,commit}) {
  const {t}=useCopy();
  if(!toast)return null;
  return <div className="toast-region transaction-undo-region">
    <div className="toast transaction-undo" role="status" key={toast.item.timer}>
      <span className="toast-mark transaction-undo-mark"><Trash2 size={12} aria-hidden="true"/></span>
      <span className="toast-body">{toast.count===1?t('Transaksi dihapus'):t('{count} transaksi dihapus',{count:toast.count})}</span>
      <span className="toast-action"><button type="button" className="transaction-undo-button" onClick={undo}>{t('Urungkan')}</button></span>
      <button type="button" className="toast-close" aria-label={t('Tutup')} onClick={commit}><X size={16} aria-hidden="true"/></button>
      {!reduced()&&<span className="transaction-undo-timer" style={{animationDuration:undoDelay+'ms'}} aria-hidden="true"/>}
    </div>
  </div>;
}

// Pointer gestures for the whole list, handled once on the <ul>.
export function useListGestures({order,selected,setSelected,onRemove,onSwipeRight=null}) {
  const list=useRef(null);
  const gesture=useRef(null);
  const anchor=useRef(null);
  const latest=useRef({order,selected,setSelected,onRemove});
  latest.current={order,selected,setSelected,onRemove,onSwipeRight};

  const reset=(row,remove)=>{
    const body=row?.querySelector('.transaction-row-body');
    if(!body)return;
    body.style.transition=reduced()?'none':'';
    body.style.transform=remove&&!reduced()?'translateX(-105%)':'';
    if(!remove)delete row.dataset.swipe;
    delete row.dataset.armed;
  };

  useEffect(()=>{
    const node=list.current;
    if(!node)return;
    // Scrolling would cancel a swipe or a selection drag, so a gesture in progress keeps the finger.
    const hold=event=>{if(['swipe','select'].includes(gesture.current?.mode)&&event.cancelable)event.preventDefault();};
    node.addEventListener('touchmove',hold,{passive:false});
    return ()=>node.removeEventListener('touchmove',hold);
  });

  function rowAt(x,y) {
    return document.elementFromPoint(x,y)?.closest?.('[data-row-id]');
  }
  function down(event) {
    if(event.pointerType==='mouse'||event.button>0||event.target.closest(interactive))return;
    const row=event.target.closest('[data-row-id]');
    if(!row)return;
    const state={id:row.dataset.rowId,row,x:event.clientX,y:event.clientY,mode:'pending',pointer:event.pointerId};
    state.timer=setTimeout(()=>{
      if(gesture.current!==state||state.mode!=='pending')return;
      const {selected,setSelected}=latest.current;
      state.mode='select';
      state.base=selected.filter(id=>id!==state.id);
      anchor.current=state.id;
      navigator.vibrate?.(12);
      setSelected([...state.base,state.id]);
    },longPress);
    gesture.current=state;
  }
  function move(event) {
    const state=gesture.current;
    if(!state||event.pointerId!==state.pointer)return;
    const dx=event.clientX-state.x, dy=event.clientY-state.y;
    if(state.mode==='pending') {
      if(Math.hypot(dx,dy)>8)clearTimeout(state.timer);
      if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.3) {
        state.mode='swipe';
        try {state.row.setPointerCapture(event.pointerId);} catch {}
        const body=state.row.querySelector('.transaction-row-body');
        if(body)body.style.transition='none';
      }
      else if(Math.abs(dy)>8)state.mode='scroll';
    }
    if(state.mode==='swipe') {
      const width=state.row.offsetWidth||320;
      const limit=Math.min(132,width*.38);
      const offset=Math.abs(dx)>limit?Math.sign(dx)*(limit+(Math.abs(dx)-limit)*.35):dx;
      const body=state.row.querySelector('.transaction-row-body');
      if(body)body.style.transform=`translateX(${offset}px)`;
      state.row.dataset.swipe=dx<0?'delete':'select';
      const armed=Math.abs(dx)>=limit;
      if(armed&&state.row.dataset.armed!=='true')navigator.vibrate?.(8);
      if(armed)state.row.dataset.armed='true';
      else delete state.row.dataset.armed;
      state.dx=dx;
    }
    if(state.mode==='select') {
      const row=rowAt(event.clientX,event.clientY);
      const {order,setSelected}=latest.current;
      if(!row)return;
      const from=order.indexOf(anchor.current), to=order.indexOf(row.dataset.rowId);
      if(from<0||to<0)return;
      const range=order.slice(Math.min(from,to),Math.max(from,to)+1);
      setSelected([...new Set([...state.base,...range])]);
    }
  }
  function up(event) {
    const state=gesture.current;
    if(!state||event.pointerId!==state.pointer)return;
    clearTimeout(state.timer);
    gesture.current=null;
    if(state.mode==='swipe') {
      state.suppress=true;
      const armed=state.row.dataset.armed==='true';
      const {onRemove,setSelected,onSwipeRight}=latest.current;
      if(armed&&state.dx<0) {
        reset(state.row,true);
        setTimeout(()=>onRemove([state.id],'transactions.swipe-delete'),reduced()?0:160);
        return;
      }
      if(armed&&state.dx>0)(onSwipeRight?onSwipeRight(state.id):setSelected(old=>old.includes(state.id)?old.filter(id=>id!==state.id):[...old,state.id]));
      reset(state.row,false);
    }
    if(state.mode==='select'||state.mode==='swipe')list.current.dataset.suppressClick='true';
  }
  function cancel(event) {
    const state=gesture.current;
    if(!state||event.pointerId!==state.pointer)return;
    clearTimeout(state.timer);
    gesture.current=null;
    reset(state.row,false);
  }
  // A tap on a row while something is selected adds or drops it, on any pointer.
  function click(event) {
    if(list.current?.dataset.suppressClick) {delete list.current.dataset.suppressClick;return;}
    const row=event.target.closest('[data-row-id]');
    const {selected,setSelected,order}=latest.current;
    if(!row||!selected.length||event.target.closest(interactive))return;
    const id=row.dataset.rowId;
    if(event.shiftKey&&anchor.current) {
      const from=order.indexOf(anchor.current), to=order.indexOf(id);
      if(from>=0&&to>=0)return setSelected([...new Set([...selected,...order.slice(Math.min(from,to),Math.max(from,to)+1)])]);
    }
    anchor.current=id;
    setSelected(selected.includes(id)?selected.filter(item=>item!==id):[...selected,id]);
  }
  function contextMenu(event) {
    if(gesture.current?.mode==='select'||event.pointerType==='touch'||event.nativeEvent?.pointerType==='touch')event.preventDefault();
  }
  // Checkboxes: shift-click selects the range from the last choice.
  function toggle(id,event) {
    const {order,selected,setSelected}=latest.current;
    const on=!selected.includes(id);
    if(event?.nativeEvent?.shiftKey&&anchor.current) {
      const from=order.indexOf(anchor.current), to=order.indexOf(id);
      if(from>=0&&to>=0) {
        const range=order.slice(Math.min(from,to),Math.max(from,to)+1);
        setSelected(on?[...new Set([...selected,...range])]:selected.filter(item=>!range.includes(item)));
        anchor.current=id;
        return;
      }
    }
    anchor.current=id;
    setSelected(on?[...selected,id]:selected.filter(item=>item!==id));
  }
  return {list,toggle,handlers:{onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:cancel,onClick:click,onContextMenu:contextMenu}};
}

// Drag one row, or the whole selection, from its grip onto the dock.
export function useRowDrag({selected,onDrop}) {
  const [drag,setDrag]=useState(null);
  const latest=useRef({selected,onDrop});
  latest.current={selected,onDrop};
  const current=useRef(null);
  current.current=drag;
  function target(x,y) {
    return document.elementFromPoint(x,y)?.closest?.('[data-drop]')?.dataset.drop??null;
  }
  function handle(id) {
    return {
      'data-drag-handle':'',
      onPointerDown(event) {
        if(event.button>0)return;
        event.preventDefault();
        try {event.currentTarget.setPointerCapture(event.pointerId);} catch {}
        const {selected}=latest.current;
        const ids=selected.includes(id)?selected:[id];
        navigator.vibrate?.(10);
        setDrag({ids,x:event.clientX,y:event.clientY,over:null,pointer:event.pointerId});
      },
      onPointerMove(event) {
        setDrag(old=>old&&old.pointer===event.pointerId?{...old,x:event.clientX,y:event.clientY,over:target(event.clientX,event.clientY)}:old);
      },
      onPointerUp(event) {
        const old=current.current;
        if(!old||old.pointer!==event.pointerId)return;
        const over=target(event.clientX,event.clientY);
        setDrag(null);
        if(over)latest.current.onDrop(old.ids,over);
      },
      onPointerCancel() {setDrag(null);},
    };
  }
  useEffect(()=>{
    if(!drag)return;
    const stop=event=>{if(event.key==='Escape')setDrag(null);};
    addEventListener('keydown',stop);
    return ()=>removeEventListener('keydown',stop);
  },[Boolean(drag)]);
  return {drag,handle};
}

export function DragGhost({drag}) {
  const {t}=useCopy();
  if(!drag)return null;
  return <div className="transaction-drag-ghost" style={{transform:`translate(${drag.x+14}px,${drag.y+14}px)`}} aria-hidden="true">
    <GripVertical size={14}/>{drag.ids.length===1?t('1 transaksi'):t('{count} transaksi',{count:drag.ids.length})}
  </div>;
}

export function DropDock({drag,categories}) {
  const {t}=useCopy();
  if(!drag)return null;
  return <div className="transaction-drop-dock" role="region" aria-label={t('Lepas di sini')}>
    <div className="transaction-drop-zones">
      <div className="transaction-drop trash" data-drop="trash" data-over={drag.over==='trash'||undefined}>
        <Trash2 size={18} aria-hidden="true"/><span>{t('Lepas untuk hapus')}</span>
      </div>
      {categories.map(row=><div key={row.id} className="transaction-drop" data-drop={'category:'+row.id}
        data-over={drag.over==='category:'+row.id||undefined}>
        <Tag size={15} aria-hidden="true"/><span>{t(row.name)}</span>
      </div>)}
    </div>
  </div>;
}

export function SelectionBar({count,total,onAll,onClear,onRemove,children}) {
  const {t}=useCopy();
  const [more,setMore]=useState(false);
  if(!count)return null;
  return <div className="transaction-selection-bar" role="region" aria-label={t('Transaksi terpilih')}>
    <div className="transaction-selection-head">
      <button type="button" className="quiet icon-button" aria-label={t('Batal memilih')} onClick={onClear}><X size={18} aria-hidden="true"/></button>
      <strong aria-live="polite">{t('{count} dipilih',{count})}</strong>
      {count<total&&<button type="button" className="quiet transaction-select-all" onClick={onAll}><Check size={15} aria-hidden="true"/>{t('Semua')}</button>}
      {children&&<button type="button" className="quiet icon-button" aria-label={t('Ubah kategori terpilih')} title={t('Ubah kategori terpilih')}
        aria-expanded={more} onClick={()=>setMore(!more)}><Tag size={17} aria-hidden="true"/></button>}
      <button type="button" className="btn transaction-selection-remove" onClick={onRemove}>
        <Trash2 size={16} aria-hidden="true"/>{t('Hapus')}
      </button>
    </div>
    {more&&children}
  </div>;
}
