import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCopy } from './i18n.jsx';

// Dates are ISO strings (yyyy-mm-dd) handled in UTC so a day never shifts with the time zone.
const compactScreen='(max-width: 640px)';
const pad=n=>String(n).padStart(2,'0');
const toIso=date=>date.getUTCFullYear()+'-'+pad(date.getUTCMonth()+1)+'-'+pad(date.getUTCDate());
const fromIso=iso=>{const [y,m,d]=iso.split('-').map(Number);return new Date(Date.UTC(y,m-1,d));};
const valid=iso=>typeof iso==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(iso)&&toIso(fromIso(iso))===iso;
const addDays=(iso,n)=>{const d=fromIso(iso);d.setUTCDate(d.getUTCDate()+n);return toIso(d);};
const monthKey=iso=>iso.slice(0,7);
const addMonths=(key,n)=>{const [y,m]=key.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+n,1));return toIso(d).slice(0,7);};
const localToday=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const daysIn=key=>{const [y,m]=key.split('-').map(Number);return new Date(Date.UTC(y,m,0)).getUTCDate();};

export function relativeDay(iso,today) {
  const diff=Math.round((fromIso(iso)-fromIso(today))/864e5);
  return {0:'Hari ini','-1':'Kemarin',1:'Besok'}[diff]??null;
}

function position(dialog,trigger) {
  const view=window.visualViewport;
  const height=document.documentElement.clientHeight;
  const width=document.documentElement.clientWidth;
  const viewHeight=view?.height??height;
  dialog.style.setProperty('--picker-screen-bottom',Math.max(0,height-viewHeight-(view?.offsetTop??0))+'px');
  if(window.matchMedia(compactScreen).matches)return;
  const rect=trigger.getBoundingClientRect();
  const panelWidth=Math.min(360,width-24);
  const left=Math.max(12,Math.min(rect.left,width-panelWidth-12));
  const panelHeight=Math.min(dialog.scrollHeight||470,height-24);
  const below=height-rect.bottom-16, above=rect.top-16;
  const up=below<panelHeight&&above>below;
  const top=up?Math.max(12,rect.top-8-panelHeight):Math.min(rect.bottom+8,height-panelHeight-12);
  dialog.style.setProperty('--picker-width',panelWidth+'px');
  dialog.style.setProperty('--picker-left',left+'px');
  dialog.style.setProperty('--picker-top',Math.max(12,top)+'px');
}

export function DatePicker({label,value,onChange,min,max,required=true}) {
  const {t,locale,language}=useCopy();
  const id=useId();
  const trigger=useRef(null);
  const dialog=useRef(null);
  const grid=useRef(null);
  const today=localToday();
  const selected=valid(value)?value:'';
  const inRange=iso=>(!min||iso>=min)&&(!max||iso<=max);
  const anchor=selected||(inRange(today)?today:min&&today<min?min:max&&today>max?max:today);
  const [open,setOpen]=useState(false);
  const [month,setMonth]=useState(monthKey(anchor));
  const [focus,setFocus]=useState(anchor);
  const [mode,setMode]=useState('days');
  const [direction,setDirection]=useState(0);

  const weekStart=language==='id'?1:0;
  const fmt=options=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',...options});
  const short=fmt({weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const long=fmt({weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const monthTitle=fmt({month:'long',year:'numeric'});
  const monthName=fmt({month:'short'});
  const weekday=fmt({weekday:'short'});
  const weekdayLong=fmt({weekday:'long'});
  const relative=selected?relativeDay(selected,today):null;

  const first=fromIso(month+'-01');
  const lead=(first.getUTCDay()-weekStart+7)%7;
  const total=daysIn(month);
  const cells=[...Array(lead).fill(null),...Array.from({length:total},(_,i)=>month+'-'+pad(i+1))];
  while(cells.length%7)cells.push(null);
  const heads=Array.from({length:7},(_,i)=>fromIso('2024-01-0'+(7+((i+weekStart)%7)))); // 7 Jan 2024 is a Sunday
  const canPrev=!min||addMonths(month,-1)>=monthKey(min);
  const canNext=!max||addMonths(month,1)<=monthKey(max);
  const year=Number(month.slice(0,4));

  const quick=[[today,'Hari ini'],[addDays(today,-1),'Kemarin'],[addDays(today,1),'Besok'],[addDays(today,7),'Minggu depan']]
    .filter(([iso])=>inRange(iso)).slice(0,3);

  useLayoutEffect(()=>{
    if(!open)return;
    const panel=dialog.current;
    const reposition=()=>position(panel,trigger.current);
    if(!panel.open)panel.showModal();
    reposition();
    window.addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('resize',reposition);
    return ()=>{
      window.removeEventListener('resize',reposition);
      window.visualViewport?.removeEventListener('resize',reposition);
    };
  },[open]);

  useLayoutEffect(()=>{
    if(!open||mode!=='days')return;
    grid.current?.querySelector('[data-focus="true"]')?.focus({preventScroll:true});
  },[open,focus,month,mode]);

  function openPicker() {
    setMonth(monthKey(anchor));
    setFocus(anchor);
    setMode('days');
    setDirection(0);
    setOpen(true);
  }
  function dismiss() {
    setOpen(false);
    dialog.current?.close();
  }
  function choose(iso) {
    if(!inRange(iso))return;
    dismiss();
    if(iso!==value)onChange(iso);
  }
  function showMonth(key) {
    setDirection(key>month?1:key<month?-1:0);
    setMonth(key);
  }
  function step(n) {
    const key=addMonths(month,n);
    showMonth(key);
    const day=Math.min(Number(focus.slice(8)),daysIn(key));
    setFocus(key+'-'+pad(day));
  }
  function moveFocus(iso) {
    if((min&&iso<min)||(max&&iso>max))return;
    setFocus(iso);
    if(monthKey(iso)!==month)showMonth(monthKey(iso));
  }
  function gridKeys(event) {
    const dow=(fromIso(focus).getUTCDay()-weekStart+7)%7;
    const moves={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-dow,End:6-dow};
    if(event.key in moves){event.preventDefault();moveFocus(addDays(focus,moves[event.key]));}
    else if(event.key==='PageUp'||event.key==='PageDown') {
      event.preventDefault();
      const key=addMonths(month,event.key==='PageUp'?-1:1);
      moveFocus(key+'-'+pad(Math.min(Number(focus.slice(8)),daysIn(key))));
    }
  }

  return <div className="field date-picker">
    <span id={id+'-label'}>{t(label)}</span>
    <button ref={trigger} type="button" className={'option-trigger date-trigger'+(selected?'':' is-empty')}
      aria-haspopup="dialog" aria-expanded={open} aria-labelledby={id+'-label '+id+'-value'} onClick={openPicker}
      onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();openPicker();}}}>
      <span className="option-trigger-icon"><CalendarDays size={17} strokeWidth={1.9} aria-hidden="true"/></span>
      <span className="date-value" id={id+'-value'}>
        {selected?<>{relative&&<strong>{t(relative)}</strong>}<span>{short.format(fromIso(selected))}</span></>
          :<span>{t('Pilih tanggal')}</span>}
      </span>
    </button>
    <dialog ref={dialog} className="option-dialog date-dialog" aria-labelledby={id+'-title'}
      onClose={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}
      onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();dismiss();}}}
      onClick={event=>{if(event.target===dialog.current)dismiss();}}>
      {open&&<div className="date-sheet">
        <header className="option-dialog-header">
          <h2 id={id+'-title'}>{t(label)}</h2>
          <button type="button" className="option-close" aria-label={t('Tutup kalender')} onClick={dismiss}><X size={19} aria-hidden="true"/></button>
        </header>
        <p className="date-summary" aria-live="polite">{selected?long.format(fromIso(selected)):t('Belum ada tanggal')}</p>
        {quick.length>0&&<div className="date-quick" role="group" aria-label={t('Pilihan cepat')}>
          {quick.map(([iso,name])=><button key={iso} type="button" aria-pressed={iso===selected} onClick={()=>choose(iso)}>
            {t(name)}
          </button>)}
        </div>}
        <div className="date-nav">
          <button type="button" className="date-title" aria-expanded={mode==='months'} onClick={()=>setMode(mode==='days'?'months':'days')}>
            {mode==='days'?monthTitle.format(first):year}
            <ChevronRight size={16} aria-hidden="true" className="date-title-chevron"/>
          </button>
          <div className="date-arrows">
            <button type="button" aria-label={t(mode==='days'?'Bulan sebelumnya':'Tahun sebelumnya')}
              disabled={mode==='days'?!canPrev:Boolean(min)&&year-1<Number(min.slice(0,4))}
              onClick={()=>mode==='days'?step(-1):showMonth(addMonths(month,-12))}><ChevronLeft size={20} aria-hidden="true"/></button>
            <button type="button" aria-label={t(mode==='days'?'Bulan berikutnya':'Tahun berikutnya')}
              disabled={mode==='days'?!canNext:Boolean(max)&&year+1>Number(max.slice(0,4))}
              onClick={()=>mode==='days'?step(1):showMonth(addMonths(month,12))}><ChevronRight size={20} aria-hidden="true"/></button>
          </div>
        </div>
        {mode==='days'?<div ref={grid} key={month} className="date-grid" data-direction={direction} role="grid"
          aria-label={monthTitle.format(first)} onKeyDown={gridKeys}>
          <div role="row" className="date-row date-heads">{heads.map(day=><span role="columnheader" key={day.getUTCDay()}
            aria-label={weekdayLong.format(day)}>{weekday.format(day).replace('.','').slice(0,language==='id'?3:2)}</span>)}</div>
          {Array.from({length:cells.length/7},(_,row)=><div role="row" className="date-row" key={row}>
            {cells.slice(row*7,row*7+7).map((iso,col)=>iso?<span role="gridcell" key={iso} aria-selected={iso===selected}>
              <button type="button" className="date-day" disabled={!inRange(iso)} data-focus={iso===focus}
                tabIndex={iso===focus?0:-1} aria-current={iso===today?'date':undefined}
                aria-label={long.format(fromIso(iso))} onClick={()=>choose(iso)} onFocus={()=>setFocus(iso)}>
                {Number(iso.slice(8))}
              </button>
            </span>:<span role="gridcell" key={'blank'+col} aria-hidden="true"/>)}
          </div>)}
        </div>
        :<div className="date-months" role="group" aria-label={String(year)}>
          {Array.from({length:12},(_,i)=>{
            const key=year+'-'+pad(i+1);
            const blocked=(min&&key<monthKey(min))||(max&&key>monthKey(max));
            return <button key={key} type="button" disabled={Boolean(blocked)} aria-pressed={key===month}
              onClick={()=>{showMonth(key);setFocus(key+'-'+pad(Math.min(Number(focus.slice(8)),daysIn(key))));setMode('days');}}>
              {monthName.format(fromIso(key+'-01'))}
            </button>;
          })}
        </div>}
        {!required&&selected&&<footer className="date-footer">
          <button type="button" className="quiet" onClick={()=>{dismiss();onChange('');}}>{t('Kosongkan tanggal')}</button>
        </footer>}
      </div>}
    </dialog>
  </div>;
}
