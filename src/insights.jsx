import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowDownRight,ArrowRight,ArrowUpRight,Sparkles,TriangleAlert} from 'lucide-react';
import {compareCategories,categoryTrend,monthlySeries} from '../domain/insights.js';
import {personalBudget} from '../domain/personal-ledger.js';
import {balances,dailyBalance,openingMonth} from '../domain/preview/ledger.js';
import {BalanceChart,niceTicks} from './balance-chart.jsx';
import {useCopy} from './i18n.jsx';
import {ChoicePills,Details,Notice,Panel} from './ui.jsx';
import {AccountSwitch,Choice,useCashAccount} from './preview/shared.jsx';
import './home-cashflow.css';
import './insights.css';

const compareItems=[
  {value:'last',label:'Bulan lalu'},{value:'avg2',label:'Rata-rata 2 bulan'},{value:'avg3',label:'Rata-rata 3 bulan'},
  {value:'year',label:'Tahun lalu'},{value:'pick',label:'Pilih bulan'},
];
const compareWords={last:'bulan lalu',avg2:'rata-rata 2 bulan terakhir',avg3:'rata-rata 3 bulan terakhir',year:'bulan yang sama tahun lalu'};

function useWidth() {
  const frame=useRef(null);
  const [width,setWidth]=useState(0);
  useLayoutEffect(()=>{
    const node=frame.current;
    if(!node)return undefined;
    const observer=new ResizeObserver(([entry])=>setWidth(Math.round(entry.contentRect.width)));
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  return [frame,width];
}

function useAxisMoney() {
  const {locale,prefix}=useCopy();
  const compact=new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1});
  return value=>(value<0?'−':'')+prefix+' '+compact.format(Math.abs(value));
}

const ledgerMonths=(ledger,today)=>[...new Set([today.slice(0,7),...ledger.transactions.map(row=>row.date.slice(0,7))])].sort().reverse();

function TableView({head,rows,caption}) {
  const {t}=useCopy();
  return <Details title="Lihat sebagai tabel" className="insight-table-details">
    <div className="insight-table-scroll"><table className="insight-table">
      <caption className="visually-hidden">{t(caption)}</caption>
      <thead><tr>{head.map((cell,index)=><th key={index} scope="col">{t(cell)}</th>)}</tr></thead>
      <tbody>{rows.map((row,index)=><tr key={index}>{row.map((cell,column)=>column===0
        ?<th key={column} scope="row">{cell}</th>:<td key={column}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
  </Details>;
}

// Money in and out per month as paired columns, the difference as a line on the same rupiah axis. When columns are
// narrow (a year on a phone) every other month is labelled, always including the latest; the tooltip names each one.
export function MonthlyFlowChart({series}) {
  const {t,money,signed,locale}=useCopy();
  const axisMoney=useAxisMoney();
  const [frame,width]=useWidth();
  const [active,setActive]=useState(null);
  const short=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
  const long=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const at=month=>new Date(month+'-15T00:00:00Z');
  const english=locale.startsWith('en');
  const names={income:english?'Money in':'Uang masuk',expense:english?'Money out':'Uang keluar',net:t('Selisih')};
  const ticks=niceTicks(Math.min(0,...series.map(row=>row.net)),Math.max(1,...series.map(row=>Math.max(row.income,row.expense))),4);
  const floor=ticks[0], ceiling=ticks.at(-1);
  const HEIGHT=200, AXIS=22, labelWidth=Math.max(...ticks.map(value=>axisMoney(value).length))*6.2+10;
  const plotWidth=Math.max(0,width-labelWidth-4), slot=plotWidth/series.length;
  const bar=Math.max(4,Math.min(22,(slot-10)/2));
  const y=value=>8+(ceiling-value)/(ceiling-floor||1)*(HEIGHT-16);
  const cx=index=>labelWidth+slot*index+slot/2;
  const line=series.map((row,index)=>(index?'L':'M')+cx(index).toFixed(1)+' '+y(row.net).toFixed(1)).join(' ');
  const pick=clientX=>{
    const box=frame.current.getBoundingClientRect();
    setActive(Math.max(0,Math.min(series.length-1,Math.floor((clientX-box.left-labelWidth)/(slot||1)))));
  };
  const key=event=>{
    const step={ArrowLeft:-1,ArrowRight:1}[event.key];
    if(!step)return;
    event.preventDefault();
    setActive(current=>Math.max(0,Math.min(series.length-1,(current??series.length-1)+step)));
  };
  const chosen=active!==null?series[active]:null;
  const summary=series.map(row=>`${long.format(at(row.month))}: ${names.income} ${money(row.income)}, ${names.expense} ${money(row.expense)}`).join('. ');
  return <figure className="insight-chart">
    <ul className="insight-legend">
      <li><span className="swatch swatch-in"/>{names.income}</li>
      <li><span className="swatch swatch-out"/>{names.expense}</li>
      <li><span className="swatch swatch-net"/>{names.net}</li>
    </ul>
    <div ref={frame} className="insight-chart-frame" tabIndex={0} role="img" aria-label={summary} style={{minHeight:HEIGHT+AXIS}}
      onPointerMove={event=>pick(event.clientX)} onPointerDown={event=>pick(event.clientX)}
      onPointerLeave={event=>{if(event.pointerType==='mouse')setActive(null);}} onKeyDown={key} onBlur={()=>setActive(null)}>
      {width>0&&<svg width={width} height={HEIGHT+AXIS} aria-hidden="true">
        {ticks.map(value=><g key={value}>
          <line className={value===0?'insight-zero':'insight-grid'} x1={labelWidth} x2={width-4} y1={y(value)} y2={y(value)}/>
          <text className="insight-axis" x={labelWidth-8} y={y(value)+4} textAnchor="end">{axisMoney(value)}</text>
        </g>)}
        {series.map((row,index)=><g key={row.month} className={active===index?'is-active':undefined}>
          {active===index&&<rect className="insight-hover" x={cx(index)-slot/2+2} width={slot-4} y={0} height={HEIGHT}/>}
          <rect className="bar-in" x={cx(index)-bar-1} width={bar} rx="3" y={y(Math.max(0,row.income))} height={Math.max(row.income>0?2:0,y(0)-y(row.income))}/>
          <rect className="bar-out" x={cx(index)+1} width={bar} rx="3" y={y(Math.max(0,row.expense))} height={Math.max(row.expense>0?2:0,y(0)-y(row.expense))}/>
          {(slot>=34||index%2===(series.length-1)%2)&&<text className="insight-axis" x={cx(index)} y={HEIGHT+AXIS-5} textAnchor="middle">{short.format(at(row.month))}{row.partial?'*':''}</text>}
        </g>)}
        <path d={line} className="net-line"/>
        {series.map((row,index)=><circle key={row.month} className="net-dot" cx={cx(index)} cy={y(row.net)} r={active===index?5:3.5}/>)}
      </svg>}
      {chosen&&<div className="insight-tip" role="status" style={{'--tip-x':`${Math.max(90,Math.min(width-90,cx(active)))}px`}}>
        <span>{long.format(at(chosen.month))}{chosen.partial?' · '+t('berjalan'):''}</span>
        <small>{names.income} <strong>{money(chosen.income)}</strong></small>
        <small>{names.expense} <strong>{money(chosen.expense)}</strong></small>
        <small>{names.net} <strong>{signed(chosen.net)}</strong></small>
      </div>}
    </div>
    {series.some(row=>row.partial)&&<figcaption className="insight-note">{t('* Bulan berjalan, dihitung sampai hari ini.')}</figcaption>}
    <TableView caption="Uang masuk dan keluar per bulan" head={['Bulan',names.income,names.expense,names.net]}
      rows={series.map(row=>[long.format(at(row.month))+(row.partial?'*':''),money(row.income),money(row.expense),signed(row.net)])}/>
  </figure>;
}

// Each category as a bar for the chosen month, with a marker at the comparison amount.
export function CategoryCompareChart({rows,baselineLabel}) {
  const {t,money}=useCopy();
  const shown=rows.filter(row=>row.current>0||row.baseline>0).slice(0,10);
  const top=Math.max(1,...shown.map(row=>Math.max(row.current,row.baseline)));
  if(!shown.length)return null;
  return <figure className="insight-chart">
    {baselineLabel&&<ul className="insight-legend">
      <li><span className="swatch swatch-main"/>{t('Bulan yang dilihat')}</li>
      <li><span className="swatch swatch-mark"/>{baselineLabel}</li>
    </ul>}
    <ul className="category-bars">{shown.map(row=>{
      const up=row.diff>0;
      return <li key={row.id} tabIndex={0} aria-label={baselineLabel?`${t(row.name)}: ${money(row.current)}; ${baselineLabel} ${money(row.baseline)}`:`${t(row.name)}: ${money(row.current)}`}>
        <div className="category-bar-head"><span>{t(row.name)}</span><strong>{money(row.current)}</strong></div>
        <div className="category-bar-track" aria-hidden="true">
          <span className="category-bar-fill" style={{width:`${row.current/top*100}%`}}/>
          {row.baseline>0&&<span className="category-bar-mark" style={{left:`${row.baseline/top*100}%`}}/>}
        </div>
        {baselineLabel&&<small className="category-bar-note">{row.baseline>0
          ?<>{baselineLabel} {money(row.baseline)}{row.diff!==0&&<span className={up?'is-up':'is-down'}>
            {up?<ArrowUpRight size={13} aria-hidden="true"/>:<ArrowDownRight size={13} aria-hidden="true"/>}
            {money(Math.abs(row.diff))}{row.pct!==null?` (${Math.abs(row.pct)}%)`:''}</span>}</>
          :t('Belum ada di pembanding')}</small>}
      </li>;
    })}</ul>
    {baselineLabel?<TableView caption="Pengeluaran per kategori" head={['Kategori','Bulan yang dilihat',baselineLabel,'Selisih']}
      rows={shown.map(row=>[t(row.name),money(row.current),money(row.baseline),
        (row.diff>0?'+':row.diff<0?'−':'')+money(Math.abs(row.diff))+(row.pct!==null?` (${row.pct>0?'+':''}${row.pct}%)`:'')])}/>
      :<TableView caption="Pengeluaran per kategori" head={['Kategori','Bulan yang dilihat']} rows={shown.map(row=>[t(row.name),money(row.current)])}/>}
  </figure>;
}

// Budget lines as tracks: the fill is what was spent, a line past the track end means over budget.
export function BudgetBars({lines}) {
  const {t,money}=useCopy();
  const shown=lines.filter(row=>row.amount>0||row.spent>0);
  if(!shown.length)return null;
  return <figure className="insight-chart">
    <ul className="insight-legend">
      <li><span className="swatch swatch-main"/>{t('Terpakai')}</li>
      <li><span className="swatch swatch-track"/>{t('Anggaran')}</li>
      <li><span className="swatch swatch-over"/>{t('Lewat anggaran')}</li>
    </ul>
    <ul className="category-bars">{shown.map(row=>{
      const over=row.spent>row.amount;
      const share=row.amount>0?Math.min(1,row.spent/row.amount):1;
      return <li key={row.id} tabIndex={0} aria-label={t('{name}: terpakai {spent} dari anggaran {budget}',{name:row.custom?row.label:t(row.label),spent:money(row.spent),budget:money(row.amount)})}>
        <div className="category-bar-head"><span>{row.custom?row.label:t(row.label)}</span><strong>{money(row.spent)}</strong></div>
        <div className="category-bar-track budget-track" aria-hidden="true">
          <span className={'category-bar-fill'+(over?' is-over':'')} style={{width:`${share*100}%`}}/>
        </div>
        <small className="category-bar-note">{t('dari {budget}',{budget:money(row.amount)})}
          <span className={over?'is-up':'is-down'}>{over?t('lewat {amount}',{amount:money(row.spent-row.amount)}):t('sisa {amount}',{amount:money(row.amount-row.spent)})}</span></small>
      </li>;
    })}</ul>
    <TableView caption="Anggaran vs kenyataan" head={['Pos anggaran','Anggaran','Terpakai','Sisa']}
      rows={shown.map(row=>[row.custom?row.label:t(row.label),money(row.amount),money(row.spent),money(row.amount-row.spent)])}/>
  </figure>;
}

// The categories that cost the most, one small chart each on its own scale, same months on every chart.
export function CategoryTrend({trend}) {
  const {t,money,locale}=useCopy();
  const short=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
  const long=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const at=month=>new Date(month+'-15T00:00:00Z');
  const [focus,setFocus]=useState({});
  if(!trend.categories.length)return null;
  const last=trend.months.length-1;
  return <figure className="insight-chart">
    <div className="trend-grid">{trend.categories.map(row=>{
      const top=Math.max(1,...row.values), index=focus[row.id]??last;
      return <section key={row.id} className="trend-card" aria-label={t(row.name)}>
        <header><strong>{t(row.name)}</strong><small>{long.format(at(trend.months[index]))} · {money(row.values[index])}</small></header>
        <div className="trend-bars" onPointerLeave={()=>setFocus(current=>({...current,[row.id]:undefined}))}>
          {row.values.map((value,column)=><button key={trend.months[column]} type="button" className="trend-bar"
            data-current={column===last?'true':undefined} data-active={column===index?'true':undefined}
            aria-label={`${long.format(at(trend.months[column]))}: ${money(value)}`}
            onPointerEnter={()=>setFocus(current=>({...current,[row.id]:column}))} onFocus={()=>setFocus(current=>({...current,[row.id]:column}))}>
            {value>0&&<span style={{height:`${Math.max(4,value/top*100)}%`}}/>}
          </button>)}
        </div>
        <footer aria-hidden="true"><span>{short.format(at(trend.months[0]))}</span><span>{short.format(at(trend.months[last]))}*</span></footer>
      </section>;
    })}</div>
    <figcaption className="insight-note">{t('* Bulan berjalan, dihitung sampai hari ini.')}</figcaption>
    <TableView caption="Tren kategori" head={['Kategori',...trend.months.map(month=>short.format(at(month)))]}
      rows={trend.categories.map(row=>[t(row.name),...row.values.map(money)])}/>
  </figure>;
}

// What changed in spending, as plain sentences computed from the ledger, the per-category chart, and optional AI tips.
export function CategoryInsights({ledger,today,plan,session,request,showChart=true}) {
  const {t,money,month,language}=useCopy();
  const current=today.slice(0,7);
  const months=ledgerMonths(ledger,today);
  const [period,setPeriod]=useState(()=>openingMonth(ledger,today));
  const [mode,setMode]=useState('last');
  const [picked,setPicked]=useState(()=>months.find(key=>key<openingMonth(ledger,today))??'');
  const [advice,setAdvice]=useState({state:'idle',tips:[],key:''});
  const compare=mode==='pick'?picked:mode;
  const comparison=useMemo(()=>compareCategories(ledger,today,{period,compare}),[ledger,today,period,compare]);
  const budget=useMemo(()=>period===current&&plan?.budgetLines?personalBudget(ledger,plan.budgetLines,period,today).lines:[],[ledger,plan,period,current,today]);
  const label=mode==='pick'?(picked?month(picked):t('bulan pilihan')):t(compareWords[mode]);
  const baselineLabel=mode==='pick'&&picked?month(picked):t(compareItems.find(item=>item.value===mode).label);
  const key=period+'|'+compare;
  const pct=row=>row.pct===null?'':` (${Math.abs(row.pct)}%)`;
  const over=budget.filter(row=>row.amount>0&&row.spent>row.amount).sort((a,b)=>(b.spent-b.amount)-(a.spent-a.amount));
  const tips=advice.key===key?advice.tips:[];
  async function ask() {
    setAdvice({state:'busy',tips:[],key});
    try {
      const result=await request('/api/insight-advice',session.space,{method:'POST',body:{period,compare,language}});
      setAdvice({state:'done',tips:result.tips??[],key});
    } catch(error) {setAdvice({state:'error',tips:[],key,error:error.message});}
  }
  const tipFor=id=>tips.find(tip=>tip.category===id);
  const pickable=months.filter(key=>key<period);
  return <div className="insight-block">
    <div className="insight-controls">
      <Choice label="Bulan laporan" value={period} onChange={setPeriod} items={months.map(key=>({value:key,label:month(key)}))}/>
      <ChoicePills label="Bandingkan dengan" value={mode} onChange={setMode} items={compareItems}/>
      {mode==='pick'&&<Choice label="Bulan pembanding" value={picked} onChange={setPicked}
        items={pickable.map(key=>({value:key,label:month(key)}))} placeholder={t('Pilih bulan')}/>}
    </div>
    {comparison.partial&&comparison.available&&<p className="insight-note">{t('Bulan ini dihitung sampai tanggal {day}. Pembandingnya juga sampai tanggal yang sama, supaya adil.',{day:comparison.through})}</p>}
    {!comparison.available?<Notice>{t('Belum ada transaksi di {label}, jadi belum bisa dibandingkan.',{label})}</Notice>:<ul className="insight-list">
      <li className="insight-item">
        <span className="insight-icon">{comparison.total.diff>0?<ArrowUpRight size={18} aria-hidden="true"/>:<ArrowDownRight size={18} aria-hidden="true"/>}</span>
        <p>{comparison.total.diff===0?t('Total pengeluaran {amount}, sama dengan {label}.',{amount:money(comparison.total.current),label})
          :t(comparison.total.diff>0?'Total pengeluaran {amount}, {diff}{pct} lebih banyak dari {label}.':'Total pengeluaran {amount}, {diff}{pct} lebih sedikit dari {label}.',
            {amount:money(comparison.total.current),diff:money(Math.abs(comparison.total.diff)),pct:pct(comparison.total),label})}</p>
      </li>
      {comparison.up.map(row=><li key={row.id} className="insight-item is-up">
        <span className="insight-icon"><ArrowUpRight size={18} aria-hidden="true"/></span>
        <div><p>{row.baseline>0?t('{name} {amount}, naik {diff}{pct} dari {label}.',{name:t(row.name),amount:money(row.current),diff:money(row.diff),pct:pct(row),label})
          :t('{name} {amount}, sebelumnya belum ada di {label}.',{name:t(row.name),amount:money(row.current),label})}</p>
          {tipFor(row.id)&&<p className="insight-tip-ai"><Sparkles size={14} aria-hidden="true"/>{tipFor(row.id).advice}</p>}</div>
      </li>)}
      {comparison.down.map(row=><li key={row.id} className="insight-item is-down">
        <span className="insight-icon"><ArrowDownRight size={18} aria-hidden="true"/></span>
        <div><p>{t('{name} {amount}, turun {diff}{pct} dari {label}.',{name:t(row.name),amount:money(row.current),diff:money(-row.diff),pct:pct(row),label})}</p>
          {tipFor(row.id)&&<p className="insight-tip-ai"><Sparkles size={14} aria-hidden="true"/>{tipFor(row.id).advice}</p>}</div>
      </li>)}
      {over.map(row=><li key={row.id} className="insight-item is-over">
        <span className="insight-icon"><TriangleAlert size={18} aria-hidden="true"/></span>
        <p>{t('{name}: terpakai {spent} dari anggaran {budget}, lewat {over}.',{name:row.custom?row.label:t(row.label),spent:money(row.spent),budget:money(row.amount),over:money(row.spent-row.amount)})}</p>
      </li>)}
      {!comparison.up.length&&!comparison.down.length&&<li className="insight-item">
        <span className="insight-icon"><ArrowRight size={18} aria-hidden="true"/></span>
        <p>{t('Belum ada kategori yang berubah banyak dibanding {label}.',{label})}</p>
      </li>}
    </ul>}
    {session?.ai&&comparison.available&&(comparison.up.length>0||comparison.down.length>0)&&<div className="insight-ai">
      <button type="button" className="btn secondary" disabled={advice.state==='busy'&&advice.key===key} onClick={()=>void ask()}>
        <Sparkles size={16} aria-hidden="true"/>{t(advice.state==='busy'&&advice.key===key?'Menyusun saran…':tips.length?'Minta saran lagi':'Minta saran AI')}
      </button>
      <small>{t('AI hanya merangkai saran. Semua angka dihitung dari transaksimu.')}</small>
      {advice.key===key&&advice.state==='error'&&<Notice tone="error" live>{t(advice.error)}</Notice>}
      {advice.key===key&&advice.state==='done'&&!tips.length&&<p className="insight-note">{t('Belum ada saran untuk perubahan ini.')}</p>}
    </div>}
    {showChart&&<CategoryCompareChart rows={comparison.available?comparison.rows:comparison.rows.filter(row=>row.current>0)}
      baselineLabel={comparison.available?baselineLabel:null}/>}
  </div>;
}

function BalanceByDay({ledger,today}) {
  const {t,month}=useCopy();
  const accounts=ledger.accounts;
  const [account,setAccount]=useCashAccount(accounts);
  const months=ledgerMonths(ledger,today);
  const [period,setPeriod]=useState(()=>openingMonth(ledger,today));
  const end=period===today.slice(0,7)?today:period+'-'+String(new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).getUTCDate()).padStart(2,'0');
  const days=useMemo(()=>dailyBalance(ledger,{from:period+'-01',to:end,account}),[ledger,period,end,account]);
  const amounts=useMemo(()=>{
    const rows=balances(ledger);
    return Object.fromEntries([['',rows.reduce((sum,row)=>sum+row.rupiah,0)],...rows.map(row=>[row.id,row.rupiah])]);
  },[ledger]);
  const chosen=accounts.find(row=>row.id===account);
  return <>
    <div className="insight-controls">
      <Choice label="Bulan laporan" value={period} onChange={setPeriod} items={months.map(key=>({value:key,label:month(key)}))}/>
      <AccountSwitch accounts={accounts} value={account} onChange={setAccount} amounts={amounts}/>
    </div>
    <BalanceChart key={account+period} days={days} label={chosen?t('Saldo {name} per hari',{name:chosen.name}):t('Saldo semua rekening per hari')}/>
  </>;
}

export function InsightsPage({ledger,today,plan,session,request}) {
  const {t,month}=useCopy();
  const [range,setRange]=useState(6);
  const series=useMemo(()=>monthlySeries(ledger,today,range),[ledger,today,range]);
  const trend=useMemo(()=>categoryTrend(ledger,today),[ledger,today]);
  // Early in a quiet new month the budget shows the month that just ended, measured to its last day.
  const budgetMonth=openingMonth(ledger,today);
  const budgetEnd=budgetMonth===today.slice(0,7)?today:new Date(Date.UTC(Number(budgetMonth.slice(0,4)),Number(budgetMonth.slice(5,7)),0)).toISOString().slice(0,10);
  const budget=useMemo(()=>plan?.budgetLines?personalBudget(ledger,plan.budgetLines,budgetMonth,budgetEnd).lines:[],[ledger,plan,budgetMonth,budgetEnd]);
  if(!ledger.accounts.length)return <Notice>{t('Tambahkan rekening dan catat transaksi dulu. Grafik terisi dari transaksimu.')}
    <a className="action-link" href="#harian/rekening">{t('Ke rekening')} <ArrowRight size={16} aria-hidden="true"/></a></Notice>;
  return <div className="insights-page">
    <Panel title="Apa yang berubah?" description="Pengeluaran per kategori dibandingkan bulan lain. Angkanya dihitung dari transaksi tercatat, termasuk dari notifikasi bank.">
      <CategoryInsights {...{ledger,today,plan,session,request}}/>
    </Panel>
    {budget.some(row=>row.amount>0||row.spent>0)&&<Panel title="Anggaran vs kenyataan" description={budgetMonth===today.slice(0,7)?'Pemakaian bulan ini untuk tiap pos anggaran.':t('Pemakaian {month} untuk tiap pos anggaran.',{month:month(budgetMonth)})}>
      <BudgetBars lines={budget}/>
    </Panel>}
    <Panel title="Uang masuk dan keluar per bulan" description="Transfer antarrekening sendiri tidak dihitung."
      action={<ChoicePills label="Rentang" hideLabel value={range} onChange={setRange} items={[{value:6,label:'6 bulan'},{value:12,label:'12 bulan'}]}/>}>
      <MonthlyFlowChart series={series}/>
    </Panel>
    <Panel title="Saldo per hari" description="Saldo di akhir tiap hari, dengan uang masuk dan keluar di bawahnya.">
      <BalanceByDay {...{ledger,today}}/>
    </Panel>
    {trend.categories.length>0&&trend.months.length>1&&<Panel title="Tren kategori 6 bulan" description="Kategori dengan pengeluaran terbesar. Tiap grafik memakai skalanya sendiri; bulan terakhir berwarna paling tegas.">
      <CategoryTrend trend={trend}/>
    </Panel>}
  </div>;
}
