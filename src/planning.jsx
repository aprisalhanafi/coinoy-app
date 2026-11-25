import { ChartNoAxesCombined, Check, ChevronLeft, ChevronRight, Save, Settings2, Target, UsersRound, Wallet } from 'lucide-react';
import { GOALS, PLAN_GROUPS, blankActual, blankPosition, currentMonth, goalNames, historyFor, plannedGoals } from '../domain/finance.js';
import { Details, Heading, MoneyRows, Notice, Num, Panel, TextField } from './ui.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BudgetInputs, GoalInputs, IncomeField } from './plan-inputs.jsx';
import { OptionPicker } from './option-picker.jsx';
import { useCopy } from './i18n.jsx';
import { JourneyFollowUp, JourneyLinks } from './journeys.jsx';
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
const jointTask={href:'rencana/bersama',label:'Rencana bersama',description:'Pisahkan kontribusi tiap orang dan bagi biaya.',Icon:UsersRound};
const assumptionsTask={href:'rencana/lanjutan',label:'Asumsi rencana',description:'Sesuaikan pembagian setoran, imbal hasil, dan inflasi.',Icon:Settings2};

function PlanEstimate({s}) {
  const {money:rp,t}=useCopy();
  return <Panel title="Rencana bulan ini" className="live-estimate">
    <MoneyRows items={[
      {label:'Pemasukan bersih',value:rp(s.income)},{label:'Anggaran yang diisi',value:s.budgetReady?rp(s.committed):'—'},
      {label:'Ruang tabungan',value:s.configured?rp(s.available):'—',negative:s.available<0},
      {label:'Setoran yang dipilih',value:s.plan.savingTarget===null?t('Belum dipilih'):rp(s.plan.savingTarget)},
      {label:s.plan.savingTarget===null?'Bisa dialokasikan bulan ini':'Sisa setelah setoran',
        value:rp(s.plan.savingTarget===null?s.available:s.spare),negative:(s.plan.savingTarget===null?s.available:s.spare)<0},
    ]}/>
  </Panel>;
}

export function PlanPage({scope,state,s,edit,scopeControl,save,dirty,busy,view,privateStage,guideAvailable}) {
  const {t,money:rp}=useCopy();
  const editor=Object.hasOwn(planViews,view)?view:null;
  const partnerReady=state.members.partner.income!==null && state.members.owner.income!==null;
  const person=state.members[scope];
  const saveProps={save,dirty,busy};
  if(view==='target')return <div className="directory-workspace">
    <Heading title="Tujuan tabungan" description="Atur target, catat saldo, dan lihat perkiraan waktunya."/>
    <JourneyLinks items={[
      {...goalTask,label:'Atur tujuan'},
      {href:privateStage?'harian/bulanan/saldo':'catatan/saldo',label:'Catat saldo tujuan',
        description:'Perbarui saldo yang sudah terkumpul.',Icon:Wallet},
      {href:privateStage?'keputusan/proyeksi/tujuan':'simulasi',label:'Proyeksi tujuan',
        description:'Perkirakan kapan targetmu tercapai.',Icon:ChartNoAxesCombined},
    ]}/>
  </div>;
  if(!editor)return <div className="plan-summary-page">
    <Heading title="Anggaran" description="Lihat pembagian uang bulan ini dan tujuan tabunganmu." actions={<a className="btn primary" href="#rencana/anggaran">
      <Wallet size={17} aria-hidden="true"/>{t('Ubah anggaran')}
    </a>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <PlanEstimate s={s}/>
    {privateStage&&<a className="btn secondary" href="#harian/laporan">{t('Lihat anggaran vs realisasi')}</a>}
    <section className="plan-summary-next" aria-label={t('Tujuan dan rencana bersama')}>
      <h2>{t('Tujuan dan rencana bersama')}</h2>
      <JourneyLinks items={[{...goalTask,href:'rencana/target'},jointTask]}/>
      <Details title="Pengaturan lanjutan"><JourneyLinks items={[assumptionsTask]}/></Details>
    </section>
    {dirty&&<SaveActions {...saveProps}/>}
  </div>;

  const [title,description]=planViews[editor];
  const onward=editor==='tujuan'?{href:privateStage?'keputusan/proyeksi/tujuan':'simulasi',label:'Lihat proyeksi tujuan'}
    :{href:'rencana',label:'Lihat ringkasan anggaran'};
  return <>
    <Heading {...{title,description}} actions={guideAvailable&&['anggaran','tujuan'].includes(editor)&&
      <a className="quiet" href="#bantu?topik=plan">{t('Bantu isi dengan AI')}</a>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <div className={editor==='anggaran'?'plan-grid':'journey-editor'}>
      <div className="stack">
        {editor==='anggaran'&&(scope==='joint'?<Panel title="Anggaran gabungan" anchor="plan-budget">
          <p>{t('Anggaran gabungan memakai pemasukan dan pengeluaran di kedua profil.')}</p>
          <a className="quiet" href="#rencana/bersama">{t('Atur pembagian biaya bersama')} <ChevronRight size={16} aria-hidden="true"/></a>
        </Panel>:<>
          <Panel title="Pemasukan" anchor="plan-income">
            <div className="form-grid">
              <TextField label="Nama profil" value={person.name} onChange={n=>edit(['members',scope,'name'],n)}/>
              <IncomeField person={person} onChange={n=>edit(['members',scope,'income'],n)}/>
            </div>
          </Panel>
          <Panel title="Pengeluaran rutin" anchor="plan-budget" description="Isi yang berlaku dan catat setiap biaya satu kali.">
            <BudgetInputs {...{person,edit,scope}}/>
          </Panel>
        </>)}
        {editor==='bersama'&&<Panel title="Pembagian biaya bersama">
          <label className="toggle"><input type="checkbox" checked={state.joint.enabled}
            onChange={e=>edit(['joint','enabled'],e.target.checked)}/><span>{t('Aktifkan rencana bersama')}</span></label>
          {state.joint.enabled&&!partnerReady&&<Notice>{t('Isi pemasukan bersih di kedua profil untuk membuka tampilan Bersama.')} <a className="quiet" href="#rencana/anggaran">{t('Buka anggaran')}</a></Notice>}
          {state.joint.enabled&&<>
          <div className="form-grid">
            <Num label="Biaya bersama tambahan / bulan" value={state.joint.extra} onChange={n=>edit(['joint','extra'],n??0)} hint="Isi hanya biaya di luar dua anggaran pribadi."/>
            <Num label={t('Porsi {name}',{name:t(state.members.owner.name)})} unit="%" integer={false} value={state.joint.ownerShare} onChange={n=>edit(['joint','ownerShare'],n??50)}/>
          </div>
          <MoneyRows items={[
            {label:t('Porsi {name}',{name:state.members.owner.name}),value:rp(Math.round(state.joint.extra*state.joint.ownerShare/100))},
            {label:t('Porsi {name}',{name:state.members.partner.name}),value:rp(state.joint.extra-Math.round(state.joint.extra*state.joint.ownerShare/100))},
          ]}/>
          </>}
        </Panel>}
        {editor==='tujuan'&&<>
          <Panel title="Target dan setoran" anchor="plan-goals">
            <GoalInputs {...{s,scope,edit,person}} plan={state.plans[scope]}/>
          </Panel>
          {person&&<Details title="Saldo pembuka" description="Dipakai dalam proyeksi sampai saldo tujuan aktif tercatat di Catatan.">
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

const yearOptions = Array.from({length:10},(_,index)=>{
  const start=2000+index*10;
  return {label:start+'–'+(start+9),options:Array.from({length:10},(_,offset)=>{
    const year=String(start+offset);
    return {value:year,label:year};
  })};
});

function MonthPicker({month,onChange}) {
  const {t,locale}=useCopy();
  const monthOptions=useMemo(()=>{
    const formatter=new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'});
    return [{options:Array.from({length:12},(_,index)=>({
      value:String(index+1).padStart(2,'0'),label:formatter.format(new Date(Date.UTC(2020,index,1))),
    }))}];
  },[locale]);
  const [year,period]=month.split('-');
  return <div className="month-control" role="group" aria-label={t("Periode catatan")}>
    <button type="button" className="icon-btn" aria-label={t("Bulan sebelumnya")} disabled={month==='2000-01'}
      onClick={()=>onChange(shiftMonth(month,-1))}><ChevronLeft size={20} aria-hidden="true"/></button>
    <OptionPicker label="Bulan" title="Pilih bulan" value={period} groups={monthOptions} hideLabel
      onChange={value=>onChange(year+'-'+value)}/>
    <OptionPicker label="Tahun" title="Pilih tahun" value={year} groups={yearOptions} searchPlaceholder="Cari tahun" hideLabel
      onChange={value=>onChange(value+'-'+period)}/>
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
    label:actualOnly?'Catat saldo akhir':'Catat realisasi bulanan'};
  const title=actualOnly?'Catat realisasi bulanan':balancesOnly?'Catat saldo akhir':privateStage?'Tutup bulan':'Catatan bulanan';
  const description=actualOnly?'Bandingkan pemasukan, pengeluaran, dan setoran yang benar-benar terjadi.'
    :balancesOnly?'Perbarui saldo tujuan di akhir bulan dan lihat posisi keuanganmu.'
    :'Tinjau realisasi dan saldo tujuan berdasarkan bulan.';
  return <>
    <Heading {...{title,description}}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    {scope==='joint'?<Notice>{t("Realisasi gabungan muncul untuk bulan yang lengkap di kedua profil. Pilih nama masing-masing untuk mengisi angka.")}</Notice>:<>
      <MonthPicker month={month} onChange={setMonth}/>
      {index?<div className="journey-grid">
        <JourneyFollowUp title="Catatan bulan ini" items={[
          {href:path+'/realisasi?bulan='+month,label:'Catat realisasi bulanan',description:'Cocokkan uang masuk, pengeluaran, dan setoran bulan ini.'},
          {href:path+'/saldo?bulan='+month,label:'Catat saldo akhir',description:'Perbarui saldo tujuan di akhir bulan dan lihat posisi keuanganmu.'},
          {href:'harian/laporan',label:'Lihat ringkasan transaksi',description:'Gunakan total dari transaksi yang sudah kamu catat.'},
        ]}/>
        <Panel title="Realisasi arus kas">
          <MoneyRows items={[
            {label:'Uang masuk',value:rp(current.income)},{label:'Pengeluaran aktual',value:rp(current.spent)},
            {label:'Setoran bersih',value:rp(current.saved)},
          ]}/>
        </Panel>
      </div>:<div className={actualOnly||balancesOnly?'journey-editor':'overview-grid'}>
        {!balancesOnly&&<Panel title="Realisasi arus kas" anchor="ledger-actual" description="Isi 0 untuk pos yang memang kosong.">
          {suggestion&&<div className="daily-actual-draft">
            <strong>{t('Ringkasan dari mutasi Harian')}</strong>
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
