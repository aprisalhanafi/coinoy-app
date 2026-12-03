import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowRight, Calculator, CalendarDays, CheckCircle2, CircleDashed, Compass, Plus, ShoppingBag, Sparkles, Target, Wallet, WalletCards } from 'lucide-react';
import { currentMonth, GOALS, sharedPot } from '../domain/finance.js';
import { flexibleDaily, goalTrack, paydayRunway } from '../domain/home-insights.js';
import { PERSONAS, monthlyPicture } from '../domain/money-questions.js';
import { DreamCard } from './home-goals.jsx';
import { HomeDecisions } from './home-decisions.jsx';
import { focusHomeField, HomeStart } from './home-start.jsx';
import { MonthlyHero, PersonaGuide, PersonaPicker, SplitCard, StartSteps, personaIcons, usePersona } from './home-questions.jsx';
import { Details, MoneyRows, RequestNotice, Skeleton } from './ui.jsx';
import { CompletionRail, SignalAction } from './decision-cards.jsx';
import { useCopy } from './i18n.jsx';
import { FeatureMenu } from './feature-menu.jsx';
import { useCashCalendar } from './cash-calendar.jsx';
import { Avatar, HouseholdBadge } from './household.jsx';
import { greetingName, useAccountProfile } from './account-profile.jsx';
import { reducedMotion, useCountUp, useReveal } from './motion.js';
import { track as trackUsage } from './usage.js';

const slices=[
  ['needs','Kebutuhan','forest'],['lifestyle','Pengeluaran fleksibel','olive'],['sibling','Transfer rutin','sage'],
  ['shared','Bagian bersama','clay'],['debt','Cicilan berjalan','rose'],['reserve','Cadangan dan biaya lain','sand'],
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
        const status=!target||!s.configured?'':hit===0?t('Tercapai'):hit?t('Bulan ke-{month}',{month:hit}):t('Di luar perkiraan');
        return <div key={key}><div><strong>{t(s.goalNames[key])}</strong>{status&&<small>{status}</small>}</div>
          <div><strong>{money(recorded)}</strong>{target>0&&<small>{t('dari {amount}',{amount:money(target)})}</small>}</div>
        </div>;
      })}
    </div>:<button className="quiet" type="button" onClick={()=>openTarget('rencana','plan-goals')}>{t('Atur tujuan')} <ArrowRight size={15} aria-hidden="true"/></button>}
  </>;
}

const dailyTasks=[
  {href:'harian/mutasi/catat',label:'Catat transaksi',hint:'Uang masuk atau keluar',Icon:Plus},
  {href:'keputusan/kalender/beli',label:'Cek sebelum belanja',hint:'Aman dibeli kapan?',Icon:ShoppingBag},
  {href:'keputusan/kalender/jadwal',label:'Perbarui saldo',hint:'Biar hitungan akurat',Icon:WalletCards},
  {href:'rencana/anggaran',label:'Atur anggaran',hint:'Pos bulanan',Icon:Wallet},
];
const standardTasks=[
  {href:'catatan/realisasi',label:'Catat pemakaian',hint:'Uang masuk dan keluar',Icon:Plus},
  {href:'keputusan/kalender/beli',label:'Cek sebelum belanja',hint:'Aman dibeli kapan?',Icon:ShoppingBag},
  {href:'catatan/saldo',label:'Perbarui saldo',hint:'Biar hitungan akurat',Icon:WalletCards},
  {href:'simulasi/anggaran',label:'Simulasi biaya',hint:'Dampak biaya baru',Icon:CalendarDays},
];

const goalTask={href:'rencana/tujuan',label:'Tabungan',hint:'Target kecil dulu',Icon:Target};
// Students get a savings shortcut instead of budget tools; the other modes keep the full set.
function tasksFor(privateStage,persona) {
  const base=privateStage?dailyTasks:standardTasks;
  return persona==='student'?[...base.slice(0,3),goalTask]:base;
}

function QuickActions({items}) {
  const {t}=useCopy();
  return <ul className="quick-actions">
    {items.map(({href,label,hint,Icon})=><li key={href}>
      <a className="quick-action" href={'#'+href}>
        <span className="quick-action-icon"><Icon size={20} strokeWidth={1.9} aria-hidden="true"/></span>
        <span className="quick-action-copy"><strong>{t(label)}</strong><small>{t(hint)}</small></span>
      </a>
    </li>)}
  </ul>;
}

const toneIcon={good:CheckCircle2,watch:AlertTriangle,bad:AlertTriangle,unknown:CircleDashed};
const toneWord={good:'Aman',watch:'Perlu dicek',bad:'Perlu tindakan',unknown:'Belum diisi'};

function useDay() {
  const {locale}=useCopy();
  return useMemo(()=>{
    const format=new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
    return value=>value?format.format(new Date(value+'T12:00:00Z')):'—';
  },[locale]);
}

function Tone({tone,word}) {
  const {t}=useCopy();
  const Icon=toneIcon[tone];
  return <span className="check-tone" data-tone={tone}><Icon size={14} strokeWidth={2.2} aria-hidden="true"/>{t(word??toneWord[tone])}</span>;
}

function Amount({value,className}) {
  const {money}=useCopy();
  return <strong className={className}>{money(useCountUp(value))}</strong>;
}

function Meter({parts,label}) {
  const total=parts.reduce((sum,part)=>sum+Math.max(0,part.value),0);
  return <div className="check-meter" role="img" aria-label={label}>
    {total>0&&parts.filter(part=>part.value>0).map(part=><span key={part.key} data-part={part.key} style={{flexGrow:part.value}}/>)}
  </div>;
}

// The balance is compared in one place: the Cocokkan saldo card further down Beranda. This card only points there, and
// falls back to the accounts page when that card is not on screen.
function showBalanceCheck(event) {
  const section=document.getElementById('balance-check-title')?.closest('section');
  trackUsage('balance.jump');
  if(!section)return;
  event.preventDefault();
  section.scrollIntoView({behavior:reducedMotion()?'auto':'smooth',block:'start'});
  section.querySelector('button, input')?.focus({preventScroll:true});
}

function RunwayCard({runway,fallback,loading,error,reload,enabled,openTarget,privateStage,personal,payday='gajian',unchecked=false}) {
  const {t,money}=useCopy();
  const day=useDay();
  const tone=unchecked||runway.state==='setup'||runway.balanceZero?'unknown':runway.status==='short'?'bad':runway.status==='tight'||runway.unconfirmed?'watch':'good';
  const buy=<button type="button" className="btn check-primary" onClick={()=>openTarget('keputusan','cash-purchase')}>
    <ShoppingBag size={17} aria-hidden="true"/>{t('Cek sebelum belanja')}</button>;
  let body;
  if(!enabled&&personal) body=<>
    <h3>{t('Kalender kas dihitung per orang')}</h3>
    <p className="check-note">{t('Saldo rekening dan tanggal gajian milik masing-masing. Buka tab namamu untuk melihat uang yang aman dipakai per hari.')}</p>
  </>;
  else if(!enabled) body=<>
    <h3>{fallback?t('Patokan belanja fleksibel dari anggaran'):t('Hubungkan akun untuk cek saldo sampai {payday}',{payday:t(payday)})}</h3>
    {fallback&&<p className="check-figure"><Amount value={fallback.perDay}/><span>{t('/hari')}</span></p>}
    <p className="check-note">{t(fallback?'Dihitung dari pos fleksibel {amount} per bulan. Hubungkan Google atau email untuk memakai saldo rekening dan tanggal gajian.':
      'Kalender kas memakai saldo rekening, gaji, dan tagihan untuk menghitung uang yang aman dipakai per hari.',{amount:money(fallback?.monthly)})}</p>
    <div className="check-actions"><a className="btn check-primary" href={privateStage?'#data/akses':'#akses'}>{t('Hubungkan akun')} <ArrowRight size={16} aria-hidden="true"/></a></div>
  </>;
  else if(loading) body=<Skeleton label="Memuat kalender kas" layout="result"/>;
  else if(error) body=<>
    <RequestNotice error={error}><button type="button" className="quiet" onClick={reload}>{t('Coba lagi')}</button></RequestNotice>
    {fallback&&<p className="check-fallback">{t('Sementara itu, patokan dari anggaran: {amount}/hari untuk pengeluaran fleksibel.',{amount:money(fallback.perDay)})}</p>}
  </>;
  // Accounts are recorded but one is below zero without a starting balance: compare it, rather than type a second number.
  else if(unchecked) body=<>
    <h3>{t('Cocokkan saldo rekening dulu')}</h3>
    <p className="check-note">{t('Ada rekening yang minus karena saldo awalnya belum diisi. Setelah dicocokkan, Coinoy memakai saldo rekeningmu untuk menghitung uang yang aman dipakai sampai {payday}.',{payday:t(payday)})}</p>
    <div className="check-actions"><a className="btn check-primary" href="#harian/rekening" onClick={showBalanceCheck}>
      {t('Isi saldo di bawah')} <ArrowDown size={16} aria-hidden="true"/></a></div>
  </>;
  else if(runway.state==='setup') body=<>
    <h3>{t('Isi saldo dan tanggal gajian untuk mendapat jawabannya')}</h3>
    <p className="check-note">{t('Masukkan saldo rekening hari ini, tanggal gajian, dan tagihan rutin. Coinoy menghitung saldo terendah sebelum gaji berikutnya dan berapa yang aman dipakai per hari.')}</p>
    {fallback&&<p className="check-fallback">{t('Sementara itu, patokan dari anggaran: {amount}/hari untuk pengeluaran fleksibel.',{amount:money(fallback.perDay)})}</p>}
    <div className="check-actions"><button type="button" className="btn check-primary" onClick={()=>openTarget('keputusan','cash-settings')}>
      {t('Isi saldo dan gajian')} <ArrowRight size={16} aria-hidden="true"/></button></div>
  </>;
  else if(runway.balanceZero) body=<>
    <h3>{t('Saldo hari ini tercatat Rp0')}</h3>
    <p className="check-note">{t('Kalau rekeningmu sebenarnya ada isinya, perbarui saldonya. Coinoy lalu menghitung uang yang aman dipakai per hari sampai {payday}.',{payday:t(payday)})}</p>
    <div className="check-actions"><button type="button" className="btn check-primary" onClick={()=>openTarget('keputusan','cash-settings')}>
      {t('Perbarui saldo')} <ArrowRight size={16} aria-hidden="true"/></button></div>
  </>;
  else {
    const headline=runway.status==='short'?t('Kurang {amount} sebelum gajian',{amount:money(-runway.lowest)}):
      runway.status==='tight'?t(runway.spendable===0&&runway.reserve===0?'Belum ada saldo yang bisa dipakai':'Mepet: saldo turun di bawah cadangan'):
      runway.unconfirmed?t('Perkiraan dari saldo dan jadwal yang terisi'):
      runway.state==='no-payday'?t('Aman untuk 45 hari ke depan'):t('Aman sampai {payday}',{payday:t(payday)});
    body=<>
      <div className="check-main">
        <h3>{headline}</h3>
        <p className="check-figure"><Amount value={runway.perDay}/><span>{t('/hari')}</span></p>
        <p className="check-note">{runway.status!=='safe'
          ?t('Saldo diperkirakan turun ke {amount} pada {low}. Tunda pengeluaran fleksibel atau geser tagihan sampai ada uang masuk.',{amount:money(runway.lowest),low:day(runway.lowestDate)})
          :runway.state==='ready'
          ?t('Aman dipakai per hari sampai {payday} {date} ({days} hari lagi), setelah tagihan terjadwal dan dana cadangan.',{payday:t(payday),date:day(runway.payday.date),days:runway.days})
          :t('Belum ada gaji terjadwal. Angka ini dibagi rata untuk {days} hari ke depan.',{days:runway.days})}</p>
      </div>
      <div className="check-side">
        <Meter label={t('Saldo terendah {amount}, cadangan {reserve}',{amount:money(runway.lowest),reserve:money(runway.reserve)})}
          parts={[{key:'reserve',value:Math.min(runway.reserve,Math.max(0,runway.lowest))},{key:'free',value:runway.spendable}]}/>
        <dl className="check-facts">
          <div><dt>{t('Saldo terendah')}</dt><dd className={runway.lowest<0?'negative-soft':undefined}>{money(runway.lowest)}<small>{day(runway.lowestDate)}</small></dd></div>
          <div><dt>{t('Dana cadangan')}</dt><dd>{runway.reserveMissing?t('Belum diisi'):money(runway.reserve)}</dd></div>
          <div><dt>{t('Bisa dipakai total')}</dt><dd>{money(runway.spendable)}</dd></div>
        </dl>
        {(runway.stale||runway.unconfirmed)&&<p className="check-fallback">{t(runway.stale?'Saldo terakhir dicek lebih dari 7 hari lalu. Perbarui supaya angkanya akurat.':
          'Jadwal gaji dan tagihan belum dikonfirmasi. Cek ulang supaya angkanya akurat.')}</p>}
        <div className="check-actions">{buy}
          <button type="button" className="quiet check-quiet" onClick={()=>openTarget('keputusan',runway.stale?'cash-settings':null)}>
            {t(runway.stale?'Perbarui saldo':'Lihat kalender kas')} <ArrowRight size={16} aria-hidden="true"/></button>
        </div>
      </div>
    </>;
  }
  return <article className="check-card check-daily" data-guide="runway" aria-labelledby="check-runway-title">
    <header><h2 id="check-runway-title"><CalendarDays size={17} aria-hidden="true"/>{t('Cukup sampai {payday}?',{payday:t(payday)})}</h2>
      {enabled&&!loading&&!error&&<Tone tone={tone}/>}{!enabled&&personal&&<Tone tone="unknown"/>}</header>
    {body}
  </article>;
}

function GoalCard({track,openTarget}) {
  const {t,money,month,percent}=useCopy();
  const focus=track.focus;
  // Nothing saved yet is "not started", not "safe", even when the plan reaches the target on time.
  const notStarted=track.state==='on-track'&&!(focus?.recorded>0);
  const tone=track.state==='setup'||notStarted?'unknown':['on-track','reached'].includes(track.state)?'good':track.state==='late'?'bad':'watch';
  const word=notStarted?'Belum mulai':tone==='good'?'Sesuai rencana':undefined;
  const values={name:t(focus?.name??''),date:month(focus?.reachedOn),amount:money(focus?.gap)};
  const headline={
    setup:'Belum ada tujuan dengan target',
    reached:'{name} sudah tercapai',
    late:'{name} kurang {amount} di tenggat',
    stalled:'{name} belum terkejar dengan setoran sekarang',
    'on-track':notStarted?'{name} bisa tercapai {date} kalau mulai disetor':'{name} tercapai {date}',
  }[track.state];
  return <article className="check-card check-goal" data-guide="goal-track" aria-labelledby="check-goal-title">
    <header><h2 id="check-goal-title"><Target size={17} aria-hidden="true"/>{t('Tujuan sesuai jadwal?')}</h2><Tone tone={tone} word={word}/></header>
    <h3>{t(headline,values)}</h3>
    {focus?<>
      <div className="check-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(focus.ratio*100)}
        aria-label={t(focus.name)}><span style={{'--progress':focus.ratio}}/></div>
      <p className="check-progress-copy"><strong>{money(focus.recorded)}</strong> {t('dari {amount}',{amount:money(focus.target)})} · {percent(focus.ratio)}</p>
      {track.others>0&&<p className="check-note">{t('+{count} tujuan lain sedang berjalan.',{count:track.others})}</p>}
    </>:<p className="check-note">{t('Tentukan dana darurat, menikah, kendaraan, atau rumah. Coinoy menghitung kapan target tercapai dari setoran bulanan.')}</p>}
    <button type="button" className="quiet check-link" onClick={()=>openTarget('rencana','plan-goals')}>
      {t(focus?'Lihat semua tujuan':'Atur tujuan')} <ArrowRight size={15} aria-hidden="true"/>
    </button>
  </article>;
}

function PotCard({household,s,openTarget}) {
  const {t,money}=useCopy();
  const pot=sharedPot(household);
  const short=s.people.length?['owner','partner'].filter(role=>{
    const personal=household.members[role];
    return personal.income!==null&&pot.contributions[role]>personal.income;
  }):[];
  const tone=pot.pot<=0?'unknown':short.length?'bad':pot.saving<=0?'watch':'good';
  const headline=pot.pot<=0?t('Kantong bersama belum diisi'):short.length?t('Iuran melebihi pemasukan {name}',{name:household.members[short[0]].name})
    :pot.saving<=0?t('Iuran baru menutup biaya bersama'):t('Iuran {amount} per bulan, {saving} untuk tujuan bersama',{amount:money(pot.pot),saving:money(pot.saving)});
  return <article className="check-card check-plan" data-guide="plan-health" aria-labelledby="check-pot-title">
    <header><h2 id="check-pot-title"><Wallet size={17} aria-hidden="true"/>{t('Kantong bersama cukup?')}</h2><Tone tone={tone}/></header>
    <h3>{headline}</h3>
    {pot.pot>0&&<>
      <div className="hh-bar" aria-hidden="true">{['owner','partner'].map(role=><span key={role} data-tone={role} style={{flexGrow:Math.max(pot.contributions[role],0.0001)}}/>)}</div>
      <ul className="hh-legend">{['owner','partner'].map(role=><li key={role}><Avatar name={household.members[role].name} tone={role} size="sm"/>
        {household.members[role].name} <strong>{money(pot.contributions[role])}</strong></li>)}</ul>
    </>}
    <p className="check-note">{t(pot.pot>0?'Biaya bersama {costs} dan tabungan bersama {saving} per bulan, dibagi sesuai cara yang kalian pilih.':
      'Isi biaya yang ditanggung berdua dan tabungan untuk tujuan bersama. Iuran tiap orang dihitung otomatis.',{costs:money(pot.costs),saving:money(pot.saving)})}</p>
    <button type="button" className="quiet check-link" onClick={()=>openTarget('rencana','plan-budget')}>
      {t(pot.pot>0?'Atur kantong bersama':'Isi kantong bersama')} <ArrowRight size={15} aria-hidden="true"/></button>
  </article>;
}

export function Dashboard({s,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI,privateStage,introPending,tour,attention,invitation,aiAvailable,cashRequest,session,household,quickSetup,saveHomeBasics,saving,cashFlow,heroActual}) {
  const {t,month,number}=useCopy();
  const mode=household.joint.mode;
  const identity=session.method==='identity';
  // Cash calendars belong to one account; a combined plan reads it from the joint view too.
  const cashEnabled=identity&&(s.scope===session.role||mode==='combined');
  const potView=mode==='shared'&&s.scope==='joint';
  const cash=useCashCalendar(cashRequest,session.space,session.method==='identity');
  const runway=useMemo(()=>paydayRunway(cash.value?.projection,cash.value?.today),[cash.value]);
  const fallback=useMemo(()=>flexibleDaily(s),[s]);
  const track=useMemo(()=>goalTrack(s,projection),[s,projection]);
  const personal=s.scope===session.role;
  const thisMonth=currentMonth();
  const positions=household.positions[session.role];
  const lockedEmergencyBalance=!Number.isFinite(positions[thisMonth]?.emergency)&&
    Object.entries(positions).some(([period,row])=>period<thisMonth&&Number.isFinite(row.emergency));
  const [persona,setPersona]=usePersona();
  const [guideOpen,setGuideOpen]=useState(false);
  const profile=PERSONAS[persona??'worker'];
  const PersonaIcon=personaIcons[persona??'worker'];
  const runwayCard=<RunwayCard {...{runway,fallback,openTarget,privateStage}} payday={profile.payday} enabled={cashEnabled} personal={identity&&!cashEnabled}
    loading={cashEnabled&&!cash.value&&!cash.error} error={cashEnabled&&!cash.value?cash.error:null} reload={cash.reload}
    unchecked={cashEnabled&&cash.value?.balanceSource==='accounts-unchecked'}/>;
  // With the cash calendar on, the answer from real balances is the first thing on Beranda.
  const runwayFirst=personal&&cashEnabled;
  const picture=monthlyPicture(s);
  const ready=picture.state==='ok'||picture.state==='short';
  const title=!ready?'Hitung sisa uangmu dalam 10 detik':'Uangmu bulan ini';
  const account=useAccountProfile()?.data?.state;
  const nickname=greetingName(account);
  const hour=new Date().getHours();
  const greeting=hour<4||hour>=18?'Selamat malam, {name}':hour<11?'Selamat pagi, {name}':hour<15?'Selamat siang, {name}':'Selamat sore, {name}';
  const lede=!ready?'Isi uang masuk dan pengeluaran per bulan. Sisanya Coinoy yang hitung: berapa yang bisa ditabung dan tujuan apa yang terjangkau.'
    :'Sisa uang, pembagian yang ideal, tujuan yang terjangkau, dan cukup tidaknya sampai {payday}.';
  const facts={
    hasGoal:track.state!=='setup'&&(track.focus?.recorded??0)>0,
    detailed:Boolean(s.configured)&&Math.max(0,s.unlisted??0)<(s.committed??0),
    logged:Boolean(s.activity),shared:mode!=='solo',
  };
  function go(step) {
    if(step==='goals')return openTarget('rencana','plan-goals');
    if(step==='budget')return openTarget('rencana','plan-budget');
    if(step==='log')window.location.hash=privateStage?'harian/mutasi/catat':'catatan/realisasi';
  }
  function openHomeDecision(route,anchor,options) {
    if(personal&&options?.id==='add-income'&&focusHomeField('income'))return;
    if(personal&&options?.id==='add-expenses'&&focusHomeField('spending'))return;
    openTarget(route,anchor,options);
  }
  const lead=signals.find(signal=>signal.id===assistant.focus)??signals[0];
  const next=signals.filter(signal=>signal.id!==lead.id);
  const actual=s.activity;
  const completed=progress.filter(item=>item.done).length;
  const {money}=useCopy();
  const view=useRef(null);
  useReveal(view);
  return <div className="home-view" ref={view}>
    <header className="home-header" data-guide="verdict" data-reveal>
      <div className="home-period">
        <p className="home-month">{month(thisMonth)}<HouseholdBadge state={household}/></p>
        {persona&&<button type="button" className="quiet home-persona" onClick={()=>setGuideOpen(true)} aria-haspopup="dialog">
          <PersonaIcon size={15} aria-hidden="true"/>{t('Mode {mode}',{mode:t(profile.label)})}<span>· {t('Ganti')}</span></button>}
        <button type="button" className={'quiet home-guide'+(introPending?' is-new':'')} onClick={tour}>
          <Compass size={17} aria-hidden="true"/>{t(introPending?'Kenali Coinoy':'Panduan')}</button>
      </div>
      <div className="home-title">
        {nickname&&<p className="home-greeting">{t(greeting,{name:nickname})}</p>}
        <h1 tabIndex={-1}>{t(title)}</h1>
      </div>
      <p className="home-lede">{t(lede,{payday:t(profile.payday)})}</p>
      {invitation}
      {scopeControl&&<div className="scope-row home-scope">{scopeControl}</div>}
    </header>

    {/* Beranda leads with real money: is the cash enough until payday, read from the accounts. The plan follows. */}
    <div className="home-monthly-slot" data-reveal>
      {runwayFirst&&<div className="home-check home-check-first">{runwayCard}</div>}
      {potView?<PotCard {...{household,s,openTarget}}/>:<MonthlyHero {...{s,persona,openTarget}} quickSetup={personal?quickSetup:null} busy={saving} actual={personal?heroActual:null}/>}
      {personal&&cashFlow}
    </div>
    <div className="home-plan">
      {personal&&<HomeStart key={session.space} {...{s,persona,cash,cashEnabled,lockedEmergencyBalance}} space={session.space}
        request={cashRequest} save={saveHomeBasics} busy={saving}/>}
      <section className="home-details" aria-label={t('Rincian rencana')} data-reveal>
        <div data-guide="completion">
          <Details title="Rincian tambahan" description={t('{done} dari {total} bagian terisi',{done:number(completed),total:number(progress.length)})}>
            <CompletionRail items={progress} openTarget={openTarget} heading={false}/>
          </Details>
        </div>
        <Details title="Rincian bulan ini">
          <CashAllocation s={s}/>
          <MoneyRows items={[
            {label:'Dana darurat',value:money(s.emergencyBalance)},
            {label:'Kekayaan bersih tercatat',value:money(s.netWorth)},
            {label:'Sisa pemakaian',detail:actual?month(actual.month):undefined,value:actual?money(actual.income-actual.spent-actual.saved):'—'},
          ]}/>
          <button type="button" className="quiet" onClick={()=>openTarget('catatan','ledger-balances')}>{t('Catat saldo')} <ArrowRight size={16} aria-hidden="true"/></button>
        </Details>
        <Details title="Setoran dan target"><GoalRows {...{s,projection,openTarget}}/></Details>
        {s.scope==='joint'&&<Details title="Kontribusi per orang"><div className="people-grid">{s.people.map(p=><div key={p.role} className="hh-person-card" data-tone={p.role}>
          <h3><Avatar name={p.name} tone={p.role} size="sm"/>{t(p.name)}</h3>
          <MoneyRows items={potView?[{label:'Iuran bersama',value:money(p.income)},{label:'Bagian biaya bersama',value:money(p.shared)},
            {label:'Ke tabungan bersama',value:money(p.available),negative:p.available<0}]:[
            {label:'Pemasukan setelah potongan',value:money(p.income)},
            {label:'Bagian pemasukan gabungan',value:s.income>0&&p.income!==null?Math.round(p.income/s.income*100)+'%':'—'}]}/>
        </div>)}</div></Details>}
        {next.length>0&&<Details title="Tinjauan lain">{next.map(signal=><SignalAction key={signal.id} signal={signal} openTarget={openTarget}/>)}</Details>}
      </section>
    </div>

    <div className="home-aside">
      <section className="home-actions" aria-labelledby="home-actions-title" data-guide="shortcuts" data-reveal>
        <div className="home-section-heading">
          <h2 id="home-actions-title">{t('Aksi cepat')}</h2>
          {aiAvailable&&<a className="action-link home-ai-link" href="#bantu"><Sparkles size={16} aria-hidden="true"/>{t('Bantu isi dengan AI')}</a>}
        </div>
        <QuickActions items={tasksFor(privateStage,persona)}/>
      </section>
      <div className="home-menu" data-reveal><FeatureMenu {...{privateStage}} simple={profile.simple} order={persona?profile.menu:null} hints={persona?profile.menuHints:undefined}/></div>
    </div>

    <section className="home-runway home-questions" aria-label={t('Pertanyaan utama')} data-reveal>
      <HomeDecisions {...{s,projection,runway,assistant,toggleAI,cashEnabled}} openTarget={openHomeDecision} cash={cashEnabled?cash.value:null} signal={lead}/>
      <section className="home-check" aria-label={t('Saldo dan tujuan')} data-reveal>
        {!runwayFirst&&runwayCard}
        <GoalCard {...{track,openTarget}}/>
      </section>
      {/* Big what-ifs (a wedding, a down payment, the ideal split) are a deliberate visit, not part of the daily glance. */}
      <Details title="Simulasi cepat" icon={Calculator} className="home-simulations"
        description={t('Bisa nggak aku beli, DP, dana darurat, dan pembagian ideal. Semua simulasi lengkap ada di Simulasi.')}>
        <DreamCard key={s.scope+'-dream-'+(persona??'none')} {...{s,persona,openTarget}} buyHref={privateStage&&personal?'#keputusan/tunai-cicil':undefined}/>
        {!potView&&<SplitCard key={persona??'none'} {...{s,persona}}/>}
        <a className="action-link" href="#simulasi">{t('Buka Simulasi')} <ArrowRight size={16} aria-hidden="true"/></a>
      </Details>
    </section>
    <PersonaGuide open={guideOpen} onClose={()=>setGuideOpen(false)} persona={persona} onChoose={setPersona}/>

    <div className="home-rest">
      {persona?<StartSteps persona={persona} facts={facts} onGo={go}/>:<PersonaPicker onChange={setPersona} onExplain={()=>setGuideOpen(true)}/>}
      <div className="home-updates">{attention({value:cash.value,covered:cashEnabled})}</div>
    </div>
  </div>;
}
