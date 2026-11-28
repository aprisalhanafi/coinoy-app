import {useLayoutEffect,useRef,useState} from 'react';
import {useCopy} from './i18n.jsx';

const LINE=128, STRIP=34, GAP=12, AXIS=18, RIGHT_PAD=6;

// Rounded steps (1, 2, 2.5, 5 × 10ⁿ) so the axis reads "Rp 500 rb", "Rp 1 jt", never "Rp 487.233".
export function niceTicks(low,high,count=3) {
  const span=Math.max(high-low,Math.abs(high)*.1,1);
  const raw=span/(count-1), power=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].map(base=>base*power).find(value=>value>=raw);
  const start=Math.floor(low/step)*step;
  const ticks=[];
  for(let value=start;value<high+step*.999||ticks.length<2;value+=step)ticks.push(Math.round(value));
  return ticks;
}

// The month's balance as one line on one axis, with each day's money in and out on its own strip below it (same days,
// separate scale). Pointer, touch and arrow keys show a day; the summary sentence is the text alternative.
export function BalanceChart({days,label}) {
  const {t,money,signed,locale,prefix}=useCopy();
  const frame=useRef(null);
  const [width,setWidth]=useState(0);
  const [active,setActive]=useState(null);
  useLayoutEffect(()=>{
    const node=frame.current;
    if(!node)return undefined;
    const observer=new ResizeObserver(([entry])=>setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return ()=>observer.disconnect();
  },[days.length>1]);
  if(days.length<2)return null;
  const compact=new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1});
  const axisMoney=value=>(value<0?'−':'')+prefix+' '+compact.format(Math.abs(value));
  const dayLabel=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const longDay=new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const at=date=>new Date(date+'T00:00:00Z');
  const values=days.map(day=>day.balance);
  const ticks=niceTicks(Math.min(...values),Math.max(...values));
  const floor=ticks[0], ceiling=ticks.at(-1);
  // "Masuk" alone already means "Sign in" in the shared copy, so the strip labels are chosen by language here.
  const english=locale.startsWith('en'), inLabel=english?'In':'Masuk', outLabel=english?'Out':'Keluar';
  const labelWidth=Math.max(...[...ticks.map(axisMoney),outLabel].map(text=>text.length))*6.2+10;
  const plotLeft=labelWidth, plotWidth=Math.max(0,width-plotLeft-RIGHT_PAD);
  const x=index=>plotLeft+index*plotWidth/(days.length-1);
  const y=value=>6+(ceiling-value)/(ceiling-floor||1)*(LINE-12);
  const points=days.map((day,index)=>[x(index),y(day.balance)]);
  const line=points.map(([px,py],index)=>(index?'L':'M')+px.toFixed(1)+' '+py.toFixed(1)).join(' ');
  const base=y(Math.max(floor,Math.min(0,ceiling)));
  const area=line+` L${points.at(-1)[0].toFixed(1)} ${base.toFixed(1)} L${points[0][0].toFixed(1)} ${base.toFixed(1)} Z`;
  const flowMax=Math.max(1,...days.map(day=>Math.max(day.income,day.expense)));
  const stripTop=LINE+GAP, stripMid=stripTop+STRIP/2, half=STRIP/2-1;
  const barWidth=Math.max(2,Math.min(8,plotWidth/days.length-2));
  const height=stripTop+STRIP+AXIS;
  const lowest=days.reduce((min,day)=>day.balance<min.balance?day:min,days[0]);
  // Date marks every week (every two on a phone), dropping one that would crowd the last day's label.
  const perDay=plotWidth/(days.length-1), every=7*Math.max(1,Math.ceil(46/(7*perDay||1)));
  const marks=days.map((entry,index)=>({entry,index})).filter(({index})=>index===days.length-1||
    (index%every===0&&(days.length-1-index)*perDay>=50));
  const summary=t('Saldo dari {start} pada {from} menjadi {end} pada {to}. Terendah {low} pada {lowDate}.',{
    start:money(days[0].balance),from:dayLabel.format(at(days[0].date)),end:money(days.at(-1).balance),
    to:dayLabel.format(at(days.at(-1).date)),low:money(lowest.balance),lowDate:dayLabel.format(at(lowest.date))});
  function pick(clientX) {
    const box=frame.current.getBoundingClientRect();
    const index=Math.round((clientX-box.left-plotLeft)/(plotWidth/(days.length-1)));
    setActive(Math.max(0,Math.min(days.length-1,index)));
  }
  function key(event) {
    if(event.key==='Home'||event.key==='End'){event.preventDefault();setActive(event.key==='Home'?0:days.length-1);return;}
    const step={ArrowLeft:-1,ArrowRight:1}[event.key];
    if(!step)return;
    event.preventDefault();
    setActive(current=>Math.max(0,Math.min(days.length-1,(current??days.length-1)+step)));
  }
  const day=active!==null?days[active]:null;
  const point=active!==null?points[active]:points.at(-1);
  return <figure className="balance-chart">
    <figcaption>{t(label)}</figcaption>
    <dl className="balance-stats">
      <div><dt>{t('Awal bulan')}</dt><dd>{money(days[0].balance)}</dd></div>
      <div><dt>{t('Terendah')}</dt><dd className={lowest.balance<0?'is-negative':undefined}>{money(lowest.balance)}<small>{dayLabel.format(at(lowest.date))}</small></dd></div>
      <div><dt>{t('Sekarang')}</dt><dd className={days.at(-1).balance<0?'is-negative':undefined}>{money(days.at(-1).balance)}</dd></div>
    </dl>
    <div ref={frame} className="balance-chart-frame" tabIndex={0} role="img" aria-label={summary} style={{minHeight:height}}
      onPointerMove={event=>pick(event.clientX)} onPointerDown={event=>pick(event.clientX)}
      onPointerLeave={event=>{if(event.pointerType==='mouse')setActive(null);}} onKeyDown={key} onBlur={()=>setActive(null)}>
      {width>0&&<svg width={width} height={height} aria-hidden="true">
        <defs><linearGradient id="balance-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--pine)" stopOpacity=".14"/><stop offset="1" stopColor="var(--pine)" stopOpacity="0"/>
        </linearGradient></defs>
        {ticks.map(value=><g key={value}>
          <line className={value===0&&floor<0?'balance-zero':'balance-grid'} x1={plotLeft} x2={width-RIGHT_PAD} y1={y(value)} y2={y(value)}/>
          <text className="balance-axis" x={plotLeft-8} y={y(value)+4} textAnchor="end">{axisMoney(value)}</text>
        </g>)}
        <path d={area} fill="url(#balance-fill)"/>
        <path d={line} className="balance-line"/>
        <line className="balance-grid" x1={plotLeft} x2={width-RIGHT_PAD} y1={stripMid} y2={stripMid}/>
        <text className="balance-axis" x={plotLeft-8} y={stripMid-5} textAnchor="end">{inLabel}</text>
        <text className="balance-axis" x={plotLeft-8} y={stripMid+13} textAnchor="end">{outLabel}</text>
        {days.map((entry,index)=><g key={entry.date}>
          {entry.income>0&&<rect className="balance-in" x={x(index)-barWidth/2} width={barWidth} rx="1.5"
            y={stripMid-1-Math.max(2,entry.income/flowMax*half)} height={Math.max(2,entry.income/flowMax*half)}/>}
          {entry.expense>0&&<rect className="balance-out" x={x(index)-barWidth/2} width={barWidth} rx="1.5"
            y={stripMid+1} height={Math.max(2,entry.expense/flowMax*half)}/>}
        </g>)}
        {marks.map(({entry,index})=><text key={entry.date} className="balance-axis" x={x(index)} y={height-4}
          textAnchor={index===0?'start':index===days.length-1?'end':'middle'}>{dayLabel.format(at(entry.date))}</text>)}
        {day&&<line className="balance-cross" x1={point[0]} x2={point[0]} y1={0} y2={stripTop+STRIP}/>}
        <circle className="balance-dot" cx={point[0]} cy={point[1]} r="4.5"/>
      </svg>}
      {day&&<div className="balance-tip" role="status" style={{'--tip-x':`${Math.max(80,Math.min(width-80,point[0]))}px`}}>
        <span>{longDay.format(at(day.date))}</span>
        <strong>{money(day.balance)}</strong>
        <small>{day.income>0||day.expense>0?[day.income>0&&t('Masuk {amount}',{amount:signed(day.income)}),
          day.expense>0&&t('Keluar {amount}',{amount:money(-day.expense)})].filter(Boolean).join(' · '):t('Tidak ada transaksi')}</small>
      </div>}
    </div>
  </figure>;
}
