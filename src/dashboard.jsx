import { ArrowRight, CalendarDays, ClipboardList, Plus, Wallet } from 'lucide-react';
import { currentMonth, GOALS } from '../domain/finance.js';
import { Details, MoneyRows } from './ui.jsx';
import { CompletionRail, DecisionTest, SignalAction } from './decision-cards.jsx';
import { PriorityBasis } from './decision-help.jsx';
import { useCopy } from './i18n.jsx';
import { JourneyLinks } from './journeys.jsx';

const slices=[
  ['needs','Kebutuhan','forest'],['lifestyle','Pengeluaran fleksibel','olive'],['sibling','Transfer rutin','sage'],
  ['shared','Biaya bersama','clay'],['debt','Cicilan berjalan','rose'],['reserve','Cadangan dan biaya lain','sand'],
  ['contribution','Setoran rutin','mint'],['spare','Sisa kas','muted'],
];

function CashAllocation({s}) {
  const {t,money,percent}=useCopy();
  const parts=slices.map(([key,label,tone])=>({key,label:key==='sibling'?s.supportName:label,tone,value:key==='reserve'?s.unlisted+s.buffer:s[key]}));
  const total=parts.reduce((sum,p)=>sum+Math.max(0,p.value??0),0);
  if(!s.configured||!total) return <p className="muted">{t('Isi pemasukan dan pengeluaran untuk melihat pembagian arus kas.')}</p>;
  let start=0;
  return <>
    <svg className="allocation-bar" viewBox="0 0 1000 16" preserveAspectRatio="none" aria-hidden="true">
      {parts.filter(p=>p.value>0).map(p=>{
        const width=1000*p.value/total;
        const offset=start;
        start+=width;
        return <rect key={p.key} className={'fill-'+p.tone} x={offset} width={width} height="16"/>;
      })}
    </svg>
    <dl className="breakdown">{parts.filter(p=>p.value!==0).map(p=><div key={p.key}>
      <dt><span className={'dot dot-'+p.tone}/>{t(p.label)}</dt><dd><strong className={p.value<0?'negative':undefined}>{money(p.value)}</strong><small>{s.income>0?percent(p.value/s.income):'—'}</small></dd>
    </div>)}</dl>
  </>;
}

function GoalRows({s,projection,openTarget}) {
  const {t,money,month}=useCopy();
  const allocated=s.configured?GOALS.filter(key=>projection.rows[1].allocations[key]>0):[];
  return <>
    {allocated.length>0&&<MoneyRows items={allocated.map(key=>({label:s.goalNames[key],detail:t('Setoran berikutnya'),value:money(projection.rows[1].allocations[key])}))}/>}
    {s.activeGoals.length?<div className="goal-ledger">
      {s.rolling&&<p className="muted small">{t('Saldo aktual per {month}',{month:month(s.rolling.month)})}</p>}
      {s.activeGoals.map(key=>{
        const target=s.targets[key];
        const recorded=key==='emergency'?s.emergencyBalance:s.rolling?.[key]??(s.start[key]>0?s.start[key]:null);
        const hit=projection.firstHit[key];
        const status=!target||!s.configured?'':hit===0?t('Tercapai'):hit?t('Bulan ke-{month}',{month:hit}):t('Di luar proyeksi');
        return <div key={key}><div><strong>{t(s.goalNames[key])}</strong>{status&&<small>{status}</small>}</div>
          <div><strong>{money(recorded)}</strong>{target>0&&<small>{t('dari {amount}',{amount:money(target)})}</small>}</div>
        </div>;
      })}
    </div>:<button className="quiet" type="button" onClick={()=>openTarget('rencana','plan-goals')}>{t('Atur tujuan')} <ArrowRight size={15} aria-hidden="true"/></button>}
  </>;
}

const shortcuts=[
  {href:'harian/laporan/gajian',label:'Tinjau gajian',Icon:Wallet},
  {href:'keputusan/kalender',label:'Cek kalender kas',Icon:CalendarDays},
  {href:'harian/bulanan/realisasi',label:'Catat realisasi',Icon:ClipboardList},
];

export function Dashboard({s,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI,privateStage,decisionDraft,updateDecision}) {
  const {t,money,month,decimal,number,prefix}=useCopy();
  const lead=signals.find(signal=>signal.id===assistant.focus)??signals[0];
  const next=signals.filter(signal=>signal.id!==lead.id);
  const rest=next.slice(3);
  const actual=s.activity;
  const incomplete=progress.filter(item=>!item.done);
  return <div className="decision-brief">
    <header className="brief-masthead">
      <div><p className="brief-date">{month(currentMonth())}</p>
        <h1 tabIndex={-1}>{t('Ringkasan keuangan')}</h1>
        <p>{t('Cek sisa kas bulan ini dan langkah yang perlu kamu ambil.')}</p>
      </div>
      {privateStage&&s.configured?<a className="btn secondary brief-record" href="#harian/mutasi/catat">
        <Plus size={17} aria-hidden="true"/> {t('Catat transaksi')}
      </a>:<button type="button" className="btn secondary brief-record" onClick={()=>openTarget(s.configured?'catatan':'rencana',s.configured?'ledger-actual':s.income===null?'plan-income':'plan-budget')}>
        <Plus size={17} aria-hidden="true"/> {t(s.configured?'Catat realisasi':'Lengkapi rencana')}
      </button>}
    </header>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}

    <div className="brief-lead-grid">
      <section className="cash-signal" aria-labelledby="cash-signal-title">
        <h2 id="cash-signal-title">{t(s.spare<0?'Defisit bulanan':'Sisa setelah setoran')}</h2>
        <div className="cash-signal-value" aria-label={money(s.spare<0?-s.spare:s.spare)}>
          {s.configured?<><small>{prefix}</small>{number(Math.abs(s.spare))}</>:'—'}
        </div>
        <p>{t(s.configured?s.spare<0?'Anggaran yang diisi melampaui pemasukan.':'Ruang tersisa per bulan setelah anggaran dan setoran rencana.':'Lengkapi pemasukan dan anggaran untuk mengukur ruang keputusan.')}</p>
        <dl className="cash-signal-baseline">
          <div><dt>{t('Pemasukan bersih')}</dt><dd>{money(s.income)}</dd></div>
          <div><dt>{t('Anggaran bulanan')}</dt><dd>{s.budgetReady?money(s.committed):'—'}</dd></div>
          <div><dt>{t('Setoran rencana')}</dt><dd>{money(s.contribution)}</dd></div>
        </dl>
      </section>
      <section className="brief-precedence" aria-labelledby="priority-title" data-guide="priority">
        <h2 id="priority-title">{t('Langkah utama')}</h2>
        <SignalAction signal={lead} openTarget={openTarget} lead/>
        {lead.id==='close-deficit'&&<button type="button" className="quiet" onClick={()=>{
          updateDecision(current=>({mode:'recurring',amounts:{...current.amounts,recurring:0},floor:null,shifted:0,shiftSource:'',undo:null}));
          openTarget('ringkasan','decision-test');
        }}>{t('Coba tutup defisit')} <ArrowRight size={16} aria-hidden="true"/></button>}
        <PriorityBasis {...{s,assistant,toggleAI}} signal={lead}/>
      </section>
    </div>

    {privateStage&&<section className="dashboard-shortcuts" aria-labelledby="dashboard-shortcuts-title" data-guide="shortcuts">
      <h2 id="dashboard-shortcuts-title">{t('Langsung ke tugas')}</h2>
      <JourneyLinks items={shortcuts}/>
    </section>}
    <div className="brief-workspace">
      <div>
        <DecisionTest key={s.scope} {...{s,projection,openTarget,decisionDraft,updateDecision}}/>
        {next.length>0&&<section className="brief-other" aria-labelledby="other-title">
          <header className="brief-section-header"><h2 id="other-title">{t('Perlu ditinjau juga')}</h2></header>
          {next.slice(0,3).map(signal=><SignalAction key={signal.id} signal={signal} openTarget={openTarget}/>)}
          {rest.length>0&&<Details title={t('Lihat {count} saran lain',{count:number(rest.length)})}>
            {rest.map(signal=><SignalAction key={signal.id} signal={signal} openTarget={openTarget}/>)}
          </Details>}
        </section>}
      </div>
      <aside className="brief-margin">
        <CompletionRail items={progress} openTarget={openTarget}/>
        {incomplete.length===0&&s.emergencyBalance!==null&&s.essential>0&&<div className="margin-fact">
          <small>{t('Cakupan dana darurat')}</small>
          <strong>{decimal(Math.round(s.emergencyBalance/s.essential*10)/10)} {t('bulan')}</strong>
        </div>}
        {actual&&<div className="margin-fact">
          <small>{t('Sisa realisasi {month}',{month:month(actual.month)})}</small>
          <strong>{money(actual.income-actual.spent-actual.saved)}</strong>
        </div>}
      </aside>
    </div>

    <section className="brief-details" aria-labelledby="details-title">
      <header className="brief-section-header"><h2 id="details-title">{t('Angka pendukung')}</h2></header>
      <Details title="Pembagian pemasukan"><CashAllocation s={s}/></Details>
      <Details title="Setoran dan target"><GoalRows {...{s,projection,openTarget}}/></Details>
      <Details title="Posisi terakhir">
        <MoneyRows items={[
          {label:'Kekayaan bersih tercatat',value:money(s.netWorth)},
          {label:'Dana darurat',value:money(s.emergencyBalance)},
          {label:'Sisa realisasi',detail:actual?month(actual.month):undefined,value:actual?money(actual.income-actual.spent-actual.saved):'—'},
        ]}/>
        <button type="button" className="quiet" onClick={()=>openTarget('catatan','ledger-balances')}>{t('Catat saldo')} <ArrowRight size={16} aria-hidden="true"/></button>
      </Details>
      {s.scope==='joint'&&<Details title="Kontribusi per orang"><div className="people-grid">{s.people.map(p=><div key={p.role}><h3>{t(p.name)}</h3>
        <MoneyRows items={[{label:'Pemasukan bersih',value:money(p.income)},{label:'Bagian biaya bersama',value:money(p.shared)},
          {label:'Ruang tabungan',value:money(p.available),negative:p.available<0}]}/>
      </div>)}</div></Details>}
    </section>
  </div>;
}
