import { ArrowRight, CalendarDays, MessageSquareText, Plus, Wallet, WalletCards } from 'lucide-react';
import { currentMonth, GOALS } from '../domain/finance.js';
import { Details, MoneyRows } from './ui.jsx';
import { CompletionRail, SignalAction } from './decision-cards.jsx';
import { PriorityBasis } from './decision-help.jsx';
import { useCopy } from './i18n.jsx';
import { FeatureMenu } from './feature-menu.jsx';
import { JourneyLinks } from './journeys.jsx';

const slices=[
  ['needs','Kebutuhan','forest'],['lifestyle','Pengeluaran fleksibel','olive'],['sibling','Transfer rutin','sage'],
  ['shared','Biaya bersama','clay'],['debt','Cicilan berjalan','rose'],['reserve','Cadangan dan biaya lain','sand'],
  ['contribution','Setoran rutin','mint'],['spare','Sisa kas','muted'],
];

function CashAllocation({s}) {
  const {t,money,percent}=useCopy();
  const selected=s.plan.savingTarget!==null;
  const parts=slices.map(([key,label,tone])=>({key,label:key==='sibling'?s.supportName:
    key==='spare'&&!selected?'Bisa dialokasikan bulan ini':label,tone,
    value:key==='reserve'?s.unlisted+s.buffer:key==='contribution'&&!selected?0:key==='spare'&&!selected?s.available:s[key]}));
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
    {allocated.length>0&&<MoneyRows items={allocated.map(key=>({label:s.goalNames[key],
      detail:t(s.plan.savingTarget===null?'Contoh pembagian setoran':'Perkiraan setoran berikutnya'),value:money(projection.rows[1].allocations[key])}))}/>}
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

const dailyTasks=[
  {href:'harian/mutasi/catat',label:'Catat transaksi',Icon:Plus},
  {href:'keputusan/kalender/jadwal',label:'Perbarui saldo',Icon:WalletCards},
  {href:'rencana/anggaran',label:'Atur anggaran',Icon:Wallet},
  {href:'keputusan/kalender/beli',label:'Cek sebelum belanja',Icon:CalendarDays},
];
const standardTasks=[
  {href:'catatan/realisasi',label:'Catat realisasi',Icon:Plus},
  {href:'catatan/saldo',label:'Perbarui saldo',Icon:WalletCards},
  dailyTasks[2],
  {href:'simulasi/anggaran',label:'Simulasi biaya',Icon:CalendarDays},
];

function MonthPosition({s}) {
  const {t,money}=useCopy();
  const hasTarget=s.plan.savingTarget!==null;
  const remaining=hasTarget?s.spare:s.available;
  const deficit=s.configured&&remaining<0;
  const canChart=s.configured&&s.income>0&&!deficit;
  return <section className="home-position" aria-labelledby="position-title">
    <h2 id="position-title">{t(deficit?'Defisit bulanan':hasTarget?'Sisa setelah setoran':'Bisa dialokasikan bulan ini')}</h2>
    <strong className="home-amount" data-deficit={deficit}>{money(remaining)}</strong>
    <p>{t(s.configured?hasTarget?'Dihitung dari anggaran bulanan dan setoran rencana.':
      'Pilih nominal setoran di Tujuan tabungan. Proyeksi memakai ruang yang tersedia sampai kamu memilih.':'Isi anggaran untuk melihat sisa uang bulan ini.')}</p>
    {canChart&&<div className="home-balance-bar" aria-hidden="true">
      <span style={{flexGrow:s.committed}}/><span style={{flexGrow:hasTarget?s.contribution:0}}/><span style={{flexGrow:remaining}}/>
    </div>}
    <dl className="home-baseline">
      <div><dt>{t('Pemasukan bersih')}</dt><dd>{money(s.income)}</dd></div>
      <div><dt>{t('Anggaran bulanan')}</dt><dd>{s.budgetReady?money(s.committed):'—'}</dd></div>
      <div><dt>{t('Setoran yang dipilih')}</dt><dd>{hasTarget?money(s.contribution):t('Belum dipilih')}</dd></div>
    </dl>
  </section>;
}

export function Dashboard({s,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI,privateStage,introPending,tour,attention,aiAvailable}) {
  const {t,money,month,number}=useCopy();
  const lead=signals.find(signal=>signal.id===assistant.focus)??signals[0];
  const next=signals.filter(signal=>signal.id!==lead.id);
  const actual=s.activity;
  const completed=progress.filter(item=>item.done).length;
  return <div className="home-view">
    <header className="home-header">
      <div className="home-period">
        <p className="home-month">{month(currentMonth())}</p>
        {introPending&&<button type="button" className="quiet home-guide" onClick={tour}>{t('Kenali Coinoy')} <ArrowRight size={17} aria-hidden="true"/></button>}
      </div>
      <h1 tabIndex={-1}>{t('Uang bulan ini')}</h1>
    </header>

    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <MonthPosition s={s}/>
    <section className="home-actions" aria-labelledby="home-actions-title" data-guide="shortcuts">
      <div className="home-action-heading">
        <h2 id="home-actions-title">{t('Aksi cepat')}</h2>
        {aiAvailable&&<a className="quiet" href="#bantu"><MessageSquareText size={16} aria-hidden="true"/>{t('Bantu isi dengan AI')}</a>}
      </div>
      <JourneyLinks items={privateStage?dailyTasks:standardTasks}/>
    </section>

    <FeatureMenu {...{privateStage}}/>

    <section className="home-priority" aria-labelledby="priority-title" data-guide="priority">
      <h2 id="priority-title">{t('Langkah yang disarankan')}</h2>
      <SignalAction signal={lead} openTarget={openTarget} lead/>
      <PriorityBasis {...{s,assistant,toggleAI}} signal={lead}/>
    </section>

    <div className="home-updates">{attention}</div>

    <section className="home-details" aria-label={t('Rincian rencana')}>
      <div data-guide="completion">
        <Details title="Kelengkapan rencana" description={t('{done} dari {total} bagian terisi',{done:number(completed),total:number(progress.length)})}>
          <CompletionRail items={progress} openTarget={openTarget} heading={false}/>
        </Details>
      </div>
      <Details title="Rincian bulan ini">
        <CashAllocation s={s}/>
        <MoneyRows items={[
          {label:'Dana darurat',value:money(s.emergencyBalance)},
          {label:'Kekayaan bersih tercatat',value:money(s.netWorth)},
          {label:'Sisa realisasi',detail:actual?month(actual.month):undefined,value:actual?money(actual.income-actual.spent-actual.saved):'—'},
        ]}/>
        <button type="button" className="quiet" onClick={()=>openTarget('catatan','ledger-balances')}>{t('Catat saldo')} <ArrowRight size={16} aria-hidden="true"/></button>
      </Details>
      <Details title="Setoran dan target"><GoalRows {...{s,projection,openTarget}}/></Details>
      {s.scope==='joint'&&<Details title="Kontribusi per orang"><div className="people-grid">{s.people.map(p=><div key={p.role}><h3>{t(p.name)}</h3>
        <MoneyRows items={[{label:'Pemasukan bersih',value:money(p.income)},{label:'Bagian biaya bersama',value:money(p.shared)},
          {label:'Ruang tabungan',value:money(p.available),negative:p.available<0}]}/>
      </div>)}</div></Details>}
      {next.length>0&&<Details title="Tinjauan lain">{next.map(signal=><SignalAction key={signal.id} signal={signal} openTarget={openTarget}/>)}</Details>}
    </section>
  </div>;
}
