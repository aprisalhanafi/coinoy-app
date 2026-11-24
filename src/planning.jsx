import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { GOALS, PLAN_GROUPS, blankActual, blankPosition, currentMonth, goalNames, historyFor, plannedGoals } from '../domain/finance.js';
import { Details, Heading, MoneyRows, Notice, Num, Panel, TextField } from './ui.jsx';
import { useMemo, useState } from 'react';
import { BudgetInputs, GoalInputs, IncomeField } from './plan-inputs.jsx';
import { OptionPicker } from './option-picker.jsx';
import { useCopy } from './i18n.jsx';

const basicGoalFields = new Set(['emergencyInvest','investBefore','investAfter','weddingPrice','weddingMonths','evPrice','evDown','homePrice','homeDown']);

function SaveButton({save,dirty,busy}) {
  const {t}=useCopy();
  return <button className="btn primary" type="button" onClick={save} disabled={busy||!dirty}>
    <Save size={16} aria-hidden="true"/> {t(busy?'Menyimpan…':'Simpan')}
  </button>;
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

export function PlanPage({scope,state,s,edit,scopeControl,save,dirty,busy}) {
  const {t,money:rp}=useCopy();
  const partnerReady=state.members.partner.income!==null && state.members.owner.income!==null;
  const person=state.members[scope];
  return <>
    <Heading title="Rencana" description="Atur pemasukan, anggaran bulanan, dan tujuan." actions={<SaveButton {...{save,dirty,busy}}/>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <div className="plan-grid">
      <div className="stack">
        {scope==='joint'?<Panel title="Rencana bersama" anchor="plan-budget" description="Isi tambahan biaya bersama dan bagian yang dibayar setiap anggota.">
          <div className="form-grid">
            <Num label="Biaya bersama tambahan / bulan" value={state.joint.extra} onChange={n=>edit(['joint','extra'],n??0)} hint="Isi hanya biaya di luar dua anggaran pribadi."/>
            <Num label={t('Porsi {name}',{name:t(state.members.owner.name)})} unit="%" integer={false} value={state.joint.ownerShare} onChange={n=>edit(['joint','ownerShare'],n??50)}/>
          </div>
          <MoneyRows items={s.people.map(p=>({label:p.name,detail:'Bagian biaya bersama',value:rp(p.shared)}))}/>
        </Panel>:<>
          <Panel title="Pemasukan" anchor="plan-income">
            <div className="form-grid">
              <TextField label="Nama profil" value={person.name} onChange={n=>edit(['members',scope,'name'],n)}/>
              <IncomeField person={person} onChange={n=>edit(['members',scope,'income'],n)}/>
            </div>
          </Panel>
          <Panel title="Anggaran bulanan" anchor="plan-budget" description="Isi yang berlaku dan catat setiap biaya satu kali.">
            <BudgetInputs {...{person,edit,scope}}/>
          </Panel>
          <Details title="Saldo pembuka" description="Dipakai dalam proyeksi sampai saldo tujuan aktif tercatat di Catatan.">
            <div className="form-grid">{GOALS.map(key=><Num key={key} label={s.goalNames[key]} value={person.opening[key]}
              example="1.000.000" onChange={n=>edit(['members',scope,'opening',key],n)}/>)}</div>
          </Details>
        </>}
      </div>
      <div className="stack">
        <Panel title="Perkiraan bulanan" className="live-estimate">
          <MoneyRows items={[
            {label:'Pemasukan bersih',value:rp(s.income)},{label:'Anggaran yang diisi',value:s.budgetReady?rp(s.committed):'—'},
            {label:'Ruang tabungan',value:rp(s.available),negative:s.available<0},
            {label:'Setoran rutin',value:rp(s.contribution)},{label:'Sisa setelah setoran',value:rp(s.spare),negative:s.spare<0},
          ]}/>
        </Panel>
        <Panel title="Tujuan keuangan" anchor="plan-goals" description="Isi tujuan yang relevan untuk profil ini.">
          <GoalInputs {...{s,scope,edit,person}} plan={state.plans[scope]}/>
        </Panel>
        <Details title="Rencana bersama" description="Opsional untuk dua profil" open={state.joint.enabled}>
          <label className="toggle"><input type="checkbox" checked={state.joint.enabled} onChange={e=>edit(['joint','enabled'],e.target.checked)}/><span>{t("Aktifkan rencana bersama")}</span></label>
          {state.joint.enabled&&!partnerReady&&<p className="muted small">{t("Isi pemasukan bersih di kedua profil untuk membuka tampilan Bersama.")}</p>}
        </Details>
        <Details title="Pengaturan lanjutan" description="Pembagian setoran, perkiraan imbal hasil, dan pembiayaan">
          <PlanFields {...{scope,state,edit}}/>
        </Details>
      </div>
    </div>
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

export function LedgerPage({scope,state,edit,scopeControl,save,dirty,busy,requestedPeriod}) {
  const {t,month:monthName,money:rp,signed}=useCopy();
  const [selection,setSelection]=useState(null);
  const [usedSuggestion,setUsedSuggestion]=useState(null);
  const month=selection&&selection.request===requestedPeriod?selection.month:requestedPeriod?.month??currentMonth();
  const setMonth=period=>setSelection({request:requestedPeriod,month:period});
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
  return <>
    <Heading title="Catatan" description="Realisasi dan saldo yang benar-benar tercatat tiap bulan." actions={scope!=='joint'&&<SaveButton {...{save,dirty,busy}}/>}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    {scope==='joint'?<Notice>{t("Realisasi gabungan muncul untuk bulan yang lengkap di kedua profil. Pilih nama masing-masing untuk mengisi angka.")}</Notice>:<>
      <MonthPicker month={month} onChange={setMonth}/>
      <div className="overview-grid">
        <Panel title="Realisasi arus kas" anchor="ledger-actual" description="Isi 0 untuk pos yang memang kosong.">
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
        </Panel>
        <Panel title="Saldo akhir bulan" anchor="ledger-balances" description="Catat saldo berdasarkan tujuan. Jika satu rekening dipakai untuk beberapa tujuan, bagi saldonya.">
          <div className="form-grid">{GOALS.filter(key=>active.has(key)).map(key=><Num key={key}
            label={names[key]} value={balance[key]} example="2.000.000" onChange={n=>change('positions',key,n,blankPosition())}/>)}</div>
          <Details title="Saldo lain dan utang" description="Isi aset lain dan sisa utang untuk menghitung kekayaan bersih" open={Boolean(balance.other||balance.debt)||GOALS.some(key=>!active.has(key)&&balance[key]!==null)}>
            <div className="form-grid">{[...GOALS.filter(key=>!active.has(key)),'other','debt'].map(key=><Num key={key}
              label={names[key]??(key==='other'?'Nilai aset lain':'Sisa pokok utang')} value={balance[key]} example="1.000.000"
              onChange={n=>change('positions',key,n,blankPosition())}/>)}</div>
          </Details>
        </Panel>
      </div>
    </>}
    <Panel title="Bulan yang sudah tercatat" description={scope==='joint'?'Hanya bulan yang lengkap pada kedua profil.':undefined}>
      {recent.length?<div className="history-list">{recent.map(([period,row])=><div key={period}>
        <strong>{monthName(period)}</strong><span>{t("Masuk")+" "}<b>{rp(row.income)}</b></span><span>{t("Pengeluaran")+" "}<b>{rp(row.spent)}</b></span><span>{t("Setoran")+" "}<b>{rp(row.saved)}</b></span>
        {scope!=='joint'&&<button type="button" className="quiet" onClick={()=>setMonth(period)}>{t("Buka")+" "}<ChevronRight size={16} aria-hidden="true"/></button>}
      </div>)}</div>:<p className="muted">{t("Belum ada bulan dengan pemasukan, pengeluaran, dan setoran lengkap.")}</p>}
    </Panel>
  </>;
}
