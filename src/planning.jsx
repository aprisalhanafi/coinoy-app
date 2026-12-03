import { ChartNoAxesCombined, Check, ChevronLeft, ChevronRight, Save, Settings2, Target, UsersRound, Wallet, ArrowRight, Scale } from 'lucide-react';
import { GOALS, PLAN_GROUPS, blankActual, blankPosition, currentMonth, goalNames, historyFor, plannedGoals } from '../domain/finance.js';
import { Details, Heading, MoneyRows, Notice, Num, Panel, TextField } from './ui.jsx';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

// Reads the ledger and its budget maths only when the budget page is open in a personal space.
const BudgetFromActual=lazy(()=>import('./budget-from-actual.jsx').then(module=>({default:module.BudgetFromActual})));
import { BudgetInputs, GoalInputs, IncomeField } from './plan-inputs.jsx';
import { durationText } from './goal-fields.jsx';
import { OptionPicker } from './option-picker.jsx';
import { useCopy } from './i18n.jsx';
import { JourneyFollowUp, JourneyLinks } from './journeys.jsx';
import { CombinedBudgetNotice, HouseholdBadge, HouseholdSetup, SharedPotEditor, modeCopy } from './household.jsx';
import { planViews } from './journeys.js';

const basicGoalFields = new Set(['savingTarget','emergencyTarget','emergencyInvest','investBefore','investAfter','weddingPrice','weddingMonths','evPrice','evDown','homePrice','homeDown']);

function SaveActions({save,dirty,busy,next}) {
  const {t}=useCopy();
  const [saved,setSaved]=useState(false);
  const onward=useRef(null);
  const complete=Boolean(next&&saved&&!dirty);
  useEffect(()=>{if(complete)onward.current?.focus({preventScroll:true});},[complete]);
  return <div className="editor-actions">
    {complete?<>
      <small className="editor-saved" role="status"><Check size={16} aria-hidden="true"/>{t('Tersimpan')}</small>
      <a ref={onward} href={'#'+next.href} className="btn primary">{t(next.label)} <ChevronRight size={16} aria-hidden="true"/></a>
    </>:<>
      {dirty&&<small role="status">{t('Perubahan belum tersimpan')}</small>}
      <button className="btn primary" type="button" disabled={busy||!dirty} onClick={async()=>{
        setSaved(false);
        if(await save({inline:Boolean(next)}))setSaved(true);
      }}><Save size={16} aria-hidden="true"/> {t(busy?'Menyimpan…':'Simpan')}</button>
    </>}
  </div>;
}

function PlanFields({scope,state,edit}) {
  return <div className="stack">
    {PLAN_GROUPS.map(([group,fields])=><Details key={group} title={group}>
      <div className="form-grid">{fields.filter(([key])=>!basicGoalFields.has(key)).map(([key,label,unit])=><Num key={key} label={label} value={state.plans[scope][key]} unit={unit}
        integer={unit!=='%'} signedValue={/(Inflation|Yield)$/.test(key)||key==='inflation'}
        hint={key==='homeRunning'?'Isi selisih biaya tinggal di luar cicilan':key==='floatingRate'?'Digunakan untuk skenario perubahan bunga':undefined}
        onChange={value=>edit(['plans',scope,key],value)}/>)}</div>
    </Details>)}
  </div>;
}

const goalTask={href:'rencana/tujuan',label:'Tujuan tabungan',description:'Atur target, saldo awal, dan setoran.',Icon:Target};
const jointTask={href:'rencana/bersama',label:'Cara mengatur uang',description:'Pribadi, Berbagi dengan kantong bersama, atau Gabungan.',Icon:UsersRound};
const assumptionsTask={href:'rencana/lanjutan',label:'Asumsi rencana',description:'Sesuaikan pembagian setoran, imbal hasil, dan inflasi.',Icon:Settings2};

// This month's plan: where income goes, as a bar and rows. Without a chosen contribution the "left after saving" row
// would repeat the saving room, so it only appears once a contribution is set.
function PlanEstimate({s,action}) {
  const {money:rp,t,percent}=useCopy();
  const chosen=s.plan.savingTarget!==null;
  const share=s.configured&&s.income>0?Math.min(1,Math.max(0,s.committed/s.income)):null;
  return <Panel title="Rencana bulan ini" className="live-estimate" action={action}>
    {share!==null&&<div className="plan-split" aria-hidden="true">
      <span className="plan-split-spend" style={{width:share*100+'%'}}/><span className="plan-split-save"/>
    </div>}
    {share!==null&&<p className="plan-split-legend"><span data-key="spend">{t('Pengeluaran {share}',{share:percent(share)})}</span>
      <span data-key="save">{t('Ruang tabungan {share}',{share:percent(1-share)})}</span></p>}
    <MoneyRows items={[
      {label:'Pemasukan setelah potongan',value:rp(s.income)},{label:'Anggaran yang diisi',value:s.budgetReady?rp(s.committed):'—'},
      {label:'Ruang tabungan',value:s.configured?rp(s.available):'—',negative:s.available<0},
      {label:'Setoran yang dipilih',value:chosen?rp(s.plan.savingTarget):t('Belum dipilih')},
      ...(chosen?[{label:'Sisa setelah setoran',value:rp(s.spare),negative:s.spare<0}]:[]),
    ]}/>
    {!chosen&&s.configured&&s.available>0&&<a className="action-link is-main plan-choose" href="#rencana/tujuan">
      {t('Pilih setoran bulanan')} <ArrowRight size={16} aria-hidden="true"/></a>}
  </Panel>;
}

// Every goal with a target, as a progress bar, so the goals page shows where things stand before its links.
function GoalProgress({s}) {
  const {t,money,percent}=useCopy();
  const goals=['emergency','wedding','ev','home'].filter(key=>s.targets?.[key]>0).map(key=>{
    const recorded=key==='emergency'?s.emergencyBalance??s.start?.emergency??0:s.rolling?.[key]??s.start?.[key]??0;
    return {key,name:s.goalNames?.[key]??key,target:s.targets[key],recorded,ratio:Math.max(0,Math.min(1,recorded/s.targets[key]))};
  });
  if(!goals.length)return <Notice>{t('Belum ada target tabungan. Mulai dari dana darurat: 3–6 kali pengeluaran bulanan.')}
    <a className="action-link is-main" href="#rencana/tujuan">{t('Atur tujuan')} <ArrowRight size={16} aria-hidden="true"/></a></Notice>;
  return <Panel title="Progres tujuan" className="goal-progress">
    <ul>{goals.map(goal=><li key={goal.key}>
      <div><strong>{t(goal.name)}</strong><span>{money(goal.recorded)} <small>{t('dari {target}',{target:money(goal.target)})}</small></span></div>
      <span className="goal-progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goal.ratio*100)}
        aria-label={t(goal.name)}><span style={{width:goal.ratio*100+'%'}}/></span>
      <small>{goal.ratio>=1?t('Tercapai'):t('{share} terkumpul',{share:percent(goal.ratio)})}</small>
    </li>)}</ul>
  </Panel>;
}

function GoalDraftReview({draft,plan,onUse,busy}) {
  const {t,money}=useCopy();
  const emergency=draft.kind==='emergency';
  const saving=draft.kind==='monthly-saving';
  const current=saving?plan.savingTarget:emergency?plan.emergencyTarget:plan.weddingPrice;
  const currentLabel=saving?'Setoran bulanan':emergency?'Dana darurat':plan.goalName||'Dana nikah';
  return <div className="goal-draft-review">
    <strong>{t('Target dari Beranda')}</strong>
    <MoneyRows items={[
      {label:draft.name,value:money(draft.amount)},
      ...(!emergency&&!saving?[{label:'Waktu menuju target',value:durationText(t,draft.months)}]:[]),
    ]}/>
    {current>0&&<p className="muted small">{t('Angka baru akan mengganti target {name} di draf.',{name:t(currentLabel)})}</p>}
    <button type="button" className="btn secondary" disabled={busy} onClick={onUse}>{t('Pakai target di draf')}</button>
  </div>;
}

// Read-only list of this month's budget lines, largest first, so the items are visible without opening the editor.
function BudgetLines({lines=[],edit}) {
  const {money}=useCopy();
  const shown=lines.filter(line=>line.amount>0).toSorted((a,b)=>b.amount-a.amount);
  if(!shown.length)return null;
  return <Details title="Rincian pos anggaran" icon={Wallet} open className="plan-lines" description={money(shown.reduce((sum,line)=>sum+line.amount,0))}>
    <MoneyRows items={shown.map(line=>({label:line.label,raw:line.custom,value:money(line.amount)}))}/>
    {edit}
  </Details>;
}

export function PlanPage({scope,state,s,edit,replace,setScope,viewer,scopeControl,save,dirty,busy,view,privateStage,personalSpace,guideAvailable,goalDraft,request,space}) {
  const {t,money:rp}=useCopy();
  const [appliedGoal,setAppliedGoal]=useState(null);
  const editor=Object.hasOwn(planViews,view)?view:null;
  const person=state.members[scope];
  const mode=state.joint.mode;
  const saveProps={save,dirty,busy};
  const proposedGoal=goalDraft?.scope===scope&&appliedGoal!==goalDraft?goalDraft:null;
  function useGoal() {
    const change=proposedGoal.kind==='monthly-saving'?{savingTarget:proposedGoal.amount}:proposedGoal.kind==='emergency'?{emergencyTarget:proposedGoal.amount}:{
      goalName:proposedGoal.name,weddingPrice:proposedGoal.amount,weddingMonths:proposedGoal.months,
    };
    edit(['plans',scope],{...state.plans[scope],...change});
    setAppliedGoal(proposedGoal);
  }
  if(view==='target')return <div className="directory-workspace">
    <Heading title="Tujuan tabungan" description="Atur target, catat saldo, dan lihat perkiraan waktunya."/>
    <GoalProgress s={s}/>
    <JourneyLinks items={[
      {...goalTask,label:'Atur tujuan'},
      {href:privateStage?'harian/bulanan/saldo':'catatan/saldo',label:'Catat saldo tujuan',
        description:'Perbarui saldo yang sudah terkumpul.',Icon:Wallet},
      {href:privateStage?'keputusan/proyeksi/tujuan':'simulasi',label:'Perkiraan tujuan',
        description:'Perkirakan kapan targetmu tercapai.',Icon:ChartNoAxesCombined},
    ]}/>
  </div>;
  if(!editor)return <div className="plan-summary-page">
    <Heading title="Anggaran" description="Lihat pembagian uang bulan ini dan tujuan tabunganmu." actions={<a className="btn primary" href="#rencana/anggaran">
      <Wallet size={17} aria-hidden="true"/>{t('Ubah anggaran')}
    </a>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    {!personalSpace&&<a className="hh-plan-card" href="#rencana/bersama" data-mode={mode}>
      <HouseholdBadge state={state}/>
      <span>{t(modeCopy[mode].tagline)}</span>
    </a>}
    <PlanEstimate s={s} action={privateStage&&<a className="action-link" href="#harian/laporan">
      <Scale size={16} aria-hidden="true"/>{t('Lihat anggaran vs kenyataan')}</a>}/>
    <BudgetLines lines={s.budgetLines} edit={<a className="action-link" href="#rencana/anggaran">{t('Ubah pos')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    <section className="plan-summary-next" aria-label={t('Tujuan dan rencana bersama')}>
      <h2>{t('Tujuan dan rencana bersama')}</h2>
      <JourneyLinks items={[{...goalTask,href:'rencana/target'},personalSpace?
        {...jointTask,label:'Ruang bersama',description:'Undang anggota, atur izin, dan rencanakan tujuan bersama.'}:jointTask]}/>
      <Details title="Pengaturan lanjutan"><JourneyLinks items={[assumptionsTask]}/></Details>
    </section>
    {dirty&&<SaveActions {...saveProps}/>}
  </div>;

  const [title,description]=planViews[editor];
  const onward=editor==='tujuan'?{href:privateStage?'keputusan/proyeksi/tujuan':'simulasi',label:'Lihat perkiraan tujuan'}
    :{href:'rencana',label:'Lihat ringkasan anggaran'};
  return <>
    <Heading {...{title,description}} actions={guideAvailable&&['anggaran','tujuan'].includes(editor)&&
      <a className="action-link" href="#bantu?topik=plan">{t('Bantu isi dengan AI')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <div className={editor==='anggaran'?'plan-grid':'journey-editor'}>
      <div className="stack">
        {editor==='anggaran'&&scope==='joint'&&mode==='shared'&&<Panel title="Kantong bersama" anchor="plan-budget"
          description="Iuran bulanan dari kalian berdua untuk biaya dan tujuan bersama.">
          <SharedPotEditor {...{state,edit,setScope}}/>
        </Panel>}
        {editor==='anggaran'&&scope==='joint'&&mode!=='shared'&&<>
          <Panel title="Pemasukan" anchor="plan-income" description="Dua pemasukan masuk ke satu anggaran.">
            <div className="form-grid">{['owner','partner'].map(role=><Num key={role} label={t('Pemasukan setelah potongan {name}',{name:state.members[role].name})}
              value={state.members[role].income} example="5.000.000" onChange={n=>edit(['members',role,'income'],n)}/>)}</div>
          </Panel>
          <Panel title="Pengeluaran rutin gabungan" anchor="plan-budget" description="Satu daftar untuk semua pengeluaran bersama.">
            <CombinedBudgetNotice state={state} replace={replace}/>
            <BudgetInputs person={state.members.owner} edit={edit} scope="owner"/>
          </Panel>
        </>}
        {editor==='anggaran'&&scope!=='joint'&&<>
          <Panel title="Pemasukan" anchor="plan-income">
            <div className="form-grid">
              <TextField label="Nama profil" value={person.name} onChange={n=>edit(['members',scope,'name'],n)}/>
              <IncomeField person={person} onChange={n=>edit(['members',scope,'income'],n)}/>
            </div>
          </Panel>
          <Panel title="Pengeluaran rutin" anchor="plan-budget" description="Isi yang berlaku dan catat setiap biaya satu kali.">
            {privateStage&&request&&scope===viewer&&<Suspense fallback={null}>
              <BudgetFromActual {...{request,space,person,scope,edit}} lines={s.budgetLines}/></Suspense>}
            <BudgetInputs {...{person,edit,scope}}/>
          </Panel>
        </>}
        {editor==='bersama'&&<HouseholdSetup {...{state,edit,replace,setScope,viewer}}/>}
        {editor==='tujuan'&&<>
          <Panel title="Target dan setoran" anchor="plan-goals">
            {proposedGoal&&<GoalDraftReview draft={proposedGoal} plan={state.plans[scope]} busy={busy} onUse={useGoal}/>}
            <GoalInputs key={appliedGoal===goalDraft?'prefilled':'manual'} {...{s,scope,edit,person}} plan={state.plans[scope]}/>
          </Panel>
          {person&&<Details title="Saldo pembuka" description="Dipakai dalam perkiraan sampai saldo tujuan aktif tercatat di Catatan.">
            <div className="form-grid">{GOALS.map(key=><Num key={key} label={s.goalNames[key]} value={person.opening[key]}
              example="1.000.000" onChange={n=>edit(['members',scope,'opening',key],n)}/>)}</div>
          </Details>}
        </>}
        {editor==='lanjutan'&&<PlanFields {...{scope,state,edit}}/>}
      </div>
      {editor==='anggaran'&&<PlanEstimate s={s}/>}
    </div>
    <SaveActions key={editor} {...saveProps} next={onward}/>
    {editor==='anggaran'&&<JourneyFollowUp title="Langkah berikutnya" items={[goalTask]}/>}
  </>;
}

function shiftMonth(month, delta) {
  const [year,mon]=month.split('-').map(Number);
  return new Date(Date.UTC(year,mon-1+delta,1)).toISOString().slice(0,7);
}

// One "‹ November 2026 ›" control: arrows for the next or previous month, the middle opens a list of nearby months by year.
function MonthPicker({month,onChange}) {
  const {t,locale}=useCopy();
  const groups=useMemo(()=>{
    const formatter=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
    const current=new Date().toISOString().slice(0,7);
    const keys=[...new Set([...Array.from({length:36},(_,i)=>shiftMonth(current,i-24)),month])].sort().reverse();
    const years=[...new Set(keys.map(key=>key.slice(0,4)))];
    return years.map(year=>({label:year,options:keys.filter(key=>key.startsWith(year)).map(key=>({
      value:key,label:formatter.format(new Date(key+'-01T00:00:00Z')),
    }))}));
  },[locale,month]);
  return <div className="month-control" role="group" aria-label={t("Periode catatan")}>
    <button type="button" className="icon-btn" aria-label={t("Bulan sebelumnya")} disabled={month==='2000-01'}
      onClick={()=>onChange(shiftMonth(month,-1))}><ChevronLeft size={20} aria-hidden="true"/></button>
    <OptionPicker label="Bulan" title="Pilih bulan" value={month} groups={groups} searchPlaceholder="Cari bulan" hideLabel onChange={onChange}/>
    <button type="button" className="icon-btn" aria-label={t("Bulan berikutnya")} disabled={month==='2099-12'}
      onClick={()=>onChange(shiftMonth(month,1))}><ChevronRight size={20} aria-hidden="true"/></button>
  </div>;
}

export function LedgerPage({scope,state,edit,scopeControl,save,dirty,busy,requestedPeriod,view,privateStage,period,navigate}) {
  const {t,month:monthName,money:rp,signed}=useCopy();
  const [usedSuggestion,setUsedSuggestion]=useState(null);
  const month=requestedPeriod?.month??period??currentMonth();
  const path=privateStage?'harian/bulanan':'catatan';
  const setMonth=next=>navigate(path+(view?'/'+view:'')+'?bulan='+next,{replace:true,keepPosition:true});
  const current=state.actual[scope]?.[month]??blankActual();
  const balance=state.positions[scope]?.[month]??blankPosition();
  const names=goalNames(state.plans[scope]);
  const active=new Set(['emergency','cash',...plannedGoals(state.plans[scope]),...(state.joint.enabled?plannedGoals(state.plans.joint):[])]);
  const complete = ['income','spent','saved'].every(key=>Number.isFinite(current[key]));
  const history = historyFor(state,scope,'actual');
  const recent=Object.entries(history).sort(([a],[b])=>b.localeCompare(a)).slice(0,6);
  const suggestion=month===requestedPeriod?.month&&scope===requestedPeriod?.role&&usedSuggestion!==requestedPeriod
    ?requestedPeriod.actualDraft:null;
  function change(kind,key,value,fallback) {
    const existing=state[kind][scope]?.[month]??fallback;
    edit([kind,scope,month],{...existing,[key]:value});
  }
  const actualOnly=view==='realisasi', balancesOnly=view==='saldo';
  const index=privateStage&&!view;
  const onward=view&&{href:path+(actualOnly?'/saldo':'/realisasi')+'?bulan='+month,
    label:actualOnly?'Catat saldo akhir':'Catat pemakaian bulanan'};
  const title=actualOnly?'Catat pemakaian bulanan':balancesOnly?'Catat saldo akhir':privateStage?'Tutup bulan':'Catatan bulanan';
  const description=actualOnly?'Bandingkan pemasukan, pengeluaran, dan setoran yang benar-benar terjadi.'
    :balancesOnly?'Perbarui saldo tujuan di akhir bulan dan lihat posisi keuanganmu.'
    :'Tinjau pemakaian dan saldo tujuan berdasarkan bulan.';
  return <>
    <Heading {...{title,description}}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    {scope==='joint'?<Notice>{t("Pemakaian gabungan muncul untuk bulan yang lengkap di kedua profil. Pilih nama masing-masing untuk mengisi angka.")}</Notice>:<>
      <MonthPicker month={month} onChange={setMonth}/>
      {index?<div className="journey-grid">
        <JourneyFollowUp title="Catatan bulan ini" items={[
          {href:path+'/realisasi?bulan='+month,label:'Catat pemakaian bulanan',description:'Cocokkan uang masuk, pengeluaran, dan setoran bulan ini.'},
          {href:path+'/saldo?bulan='+month,label:'Catat saldo akhir',description:'Perbarui saldo tujuan di akhir bulan dan lihat posisi keuanganmu.'},
          {href:'harian/laporan',label:'Lihat ringkasan transaksi',description:'Gunakan total dari transaksi yang sudah kamu catat.'},
        ]}/>
        <Panel title="Arus kas sebenarnya">
          <MoneyRows items={[
            {label:'Uang masuk',value:rp(current.income)},{label:'Pengeluaran aktual',value:rp(current.spent)},
            {label:'Setoran bersih',value:rp(current.saved)},
          ]}/>
        </Panel>
      </div>:<div className={actualOnly||balancesOnly?'journey-editor':'overview-grid'}>
        {!balancesOnly&&<Panel title="Arus kas sebenarnya" anchor="ledger-actual" description="Isi 0 untuk pos yang memang kosong.">
          {suggestion&&<div className="daily-actual-draft">
            <strong>{t('Ringkasan dari transaksi Harian')}</strong>
            <p className="muted">{t('Periksa angka ini sebelum menyalinnya. Tekan Simpan untuk mencatatnya.')}</p>
            <MoneyRows items={[
              ...(suggestion.income!==undefined?[{label:'Uang masuk',value:rp(suggestion.income)}]:[]),
              ...(suggestion.spent!==undefined?[{label:'Pengeluaran aktual',value:rp(suggestion.spent)}]:[]),
            ]}/>
            <button type="button" className="btn secondary" disabled={busy} onClick={()=>{
              edit(['actual',scope,month],{...current,...suggestion});
              setUsedSuggestion(requestedPeriod);
            }}>{t('Salin ke draf catatan')}</button>
          </div>}
          <div className="form-grid">{[
            ['income','Uang masuk','5.000.000'],['spent','Pengeluaran aktual','3.500.000'],['saved','Setoran bersih','1.000.000'],['planned','Target setoran','1.000.000'],
          ].map(([key,label,example])=><Num key={key} label={label} value={current[key]} signedValue={key==='saved'} example={example}
            hint={key==='saved'?'Setoran tujuan dikurangi penarikan':key==='spent'?'Termasuk pembayaran cicilan dan transfer rutin':undefined}
            onChange={n=>change('actual',key,n,blankActual())}/>)}</div>
          <TextField label="Catatan bulan ini" maxLength={300} value={current.note} onChange={n=>change('actual','note',n,blankActual())}/>
          <MoneyRows items={[{label:'Sisa kas aktual',value:complete?rp(current.income-current.spent-current.saved):'—'},
            {label:'Selisih setoran dari target',value:complete&&current.planned!==null?signed(current.saved-current.planned):'—'}]}/>
        </Panel>}
        {!actualOnly&&<Panel title="Saldo akhir bulan" anchor="ledger-balances" description="Catat saldo berdasarkan tujuan. Jika satu rekening dipakai untuk beberapa tujuan, bagi saldonya.">
          <div className="form-grid">{GOALS.filter(key=>active.has(key)).map(key=><Num key={key}
            label={names[key]} value={balance[key]} example="2.000.000" onChange={n=>change('positions',key,n,blankPosition())}/>)}</div>
          <Details title="Saldo lain dan utang" description="Isi aset lain dan sisa utang untuk menghitung kekayaan bersih" open={Boolean(balance.other||balance.debt)||GOALS.some(key=>!active.has(key)&&balance[key]!==null)}>
            <div className="form-grid">{[...GOALS.filter(key=>!active.has(key)),'other','debt'].map(key=><Num key={key}
              label={names[key]??(key==='other'?'Nilai aset lain':'Sisa pokok utang')} value={balance[key]} example="1.000.000"
              onChange={n=>change('positions',key,n,blankPosition())}/>)}</div>
          </Details>
        </Panel>}
      </div>}
      {(!index||dirty)&&<SaveActions key={scope+month+view} {...{save,dirty,busy}} next={onward}/>}
    </>}
    {(!view||scope==='joint')&&<Panel title="Bulan yang sudah tercatat" description={scope==='joint'?'Hanya bulan yang lengkap pada kedua profil.':undefined}>
      {recent.length?<div className="history-list">{recent.map(([period,row])=><div key={period}>
        <strong>{monthName(period)}</strong><span>{t("Masuk")+" "}<b>{rp(row.income)}</b></span><span>{t("Pengeluaran")+" "}<b>{rp(row.spent)}</b></span><span>{t("Setoran")+" "}<b>{rp(row.saved)}</b></span>
        {scope!=='joint'&&<button type="button" className="quiet" onClick={()=>setMonth(period)}>{t("Buka")+" "}<ChevronRight size={16} aria-hidden="true"/></button>}
      </div>)}</div>:<p className="muted">{t("Belum ada bulan dengan pemasukan, pengeluaran, dan setoran lengkap.")}</p>}
    </Panel>}
  </>;
}
