import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, CalendarPlus, ClipboardList, Download, Plus, ReceiptText, Repeat, Trash2, Wallet} from 'lucide-react';
import {comparePurchase, paidFor, remainingFor, simulatedCashCalendar} from '../domain/cash-calendar.js';
import {readCashQuestion, readPurchaseContext} from '../domain/cash-question.js';
import {claimRemaining} from '../domain/cash-claims.js';
import {budgetBills,cashFromAccounts,nextMonthDay,scheduleName,unscheduledBills} from '../domain/personal-ledger.js';
import {useFinance} from './daily/use-finance.js';
import './balance-check.css';
import {track} from './usage.js';
import {CashClaims} from './cash-claims.jsx';
import {downloadData} from './file-data.jsx';
import {useCopy} from './i18n.jsx';
import {JourneyFollowUp,JourneyLinks} from './journeys.jsx';
import {cashViews} from './journeys.js';
import {OptionPicker} from './option-picker.jsx';
import {CheckField, ChoicePills, DateField, Details, Empty, Extras, Heading, MoneyRows, Notice, Num, Panel, RequestNotice, Skeleton, TextField} from './ui.jsx';

const statusNames={scheduled:'Dijadwalkan',paused:'Ditunda',cancelled:'Dibatalkan',paid:'Sudah dibayar'};
const issueNames={
  'balance-missing':'Isi berapa uang yang kamu pegang sekarang.',
  'balance-old':'Saldonya sudah lebih dari seminggu. Perbarui supaya hitungannya pas.',
  'reserve-missing':'Opsional: isi uang yang mau selalu disisakan.',
  'schedule-unconfirmed':'Simpan sekali lagi setelah gaji dan tagihan utama sudah masuk.',
};
const sourceNames={schedule:'Jadwal',payment:'Pembayaran aktual',decision:'Keputusan',proposal:'Simulasi',
  'claim-expense':'Pengeluaran ditalangi','claim-credit':'Pencairan biaya'};
const calendarPath='keputusan/kalender';
const paydayRules=[{options:[{value:'scheduled',label:'Tetap di tanggal itu'},{value:'before-weekend',label:'Maju ke Jumat'},{value:'after-weekend',label:'Mundur ke Senin'}]}];
const cashLinks=[
  {href:calendarPath+'/beli',label:'Cek sebelum belanja',description:'Cek batas belanja untuk tanggal yang kamu pilih.',Icon:Wallet},
  {href:calendarPath+'/jadwal',label:'Perbarui saldo dan jadwal',description:'Cocokkan kas, tanggal gajian, dan tagihan terdekat.',Icon:CalendarDays},
  {href:calendarPath+'/keputusan',label:'Keputusan tersimpan',description:'Kelola komitmen dan pembayaran yang sudah tercatat.',Icon:ClipboardList},
  {href:calendarPath+'/klaim',label:'Uang kembali dan penggantian biaya',description:'Lacak penggantian uang yang masih ditunggu.',Icon:ReceiptText},
];

function useCalendar(request,space,enabled) {
  const [attempt,reload]=useState(0);
  const [result,setResult]=useState(null);
  useEffect(()=>{
    if (!enabled) return;
    const control=new AbortController();
    request(space,{signal:control.signal})
      .then(value=>{if (!control.signal.aborted) setResult({space,attempt,value});})
      .catch(error=>{if (!control.signal.aborted) setResult({space,attempt,error});});
    return ()=>control.abort();
  },[request,space,enabled,attempt]);
  const current=enabled&&result?.space===space&&result.attempt===attempt?result:null;
  return {
    value:current?.value,error:current?.error,reload:()=>reload(value=>value+1),
    setValue:value=>setResult({space,attempt,value}),
  };
}

function useDateLabel() {
  const {locale}=useCopy();
  return useMemo(()=>{
    const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    return value=>value?format.format(new Date(value+'T12:00:00Z')):'—';
  },[locale]);
}

const schedulePills=[{value:'income',label:'Uang masuk',Icon:ArrowDownLeft},{value:'expense',label:'Tagihan',Icon:ArrowUpRight}];
const repeatPills=[{value:'once',label:'Sekali'},{value:'monthly',label:'Tiap bulan'}];

function ScheduleFields({entry,change,remove,balanceDate}) {
  const {t}=useCopy();
  const day=useDateLabel();
  const income=entry.kind==='income';
  const extras=[income?'Belum pasti masuk':'Bisa ditunda',...(income&&entry.recurrence==='monthly'?['Gajian di akhir pekan']:[]),'Sudah masuk saldo'];
  return <div className="cash-schedule">
    <div className="cash-schedule-head">
      <ChoicePills label="Jenis jadwal" hideLabel value={entry.kind} onChange={kind=>change({kind,reliable:kind==='income',flexible:false})} items={schedulePills}/>
      <button type="button" className="quiet" onClick={remove} aria-label={t('Hapus jadwal')}><Trash2 size={16} aria-hidden="true"/></button>
    </div>
    <div className="form-grid">
      <TextField label={income?'Uang apa?':'Tagihan apa?'} value={entry.label} onChange={label=>change({label})}
        placeholder={t(income?'Contoh: gaji':'Contoh: sewa kos, cicilan motor')} maxLength={80}/>
      <Num label="Jumlah" value={entry.amount} onChange={amount=>change({amount})} example={income?8000000:300000}/>
      <DateField label={income?'Tanggal masuk':'Tanggal bayar'} value={entry.date} onChange={date=>change({date,clearedThrough:null})}/>
      <ChoicePills label="Berulang?" value={entry.recurrence} onChange={recurrence=>change({recurrence,clearedThrough:null})} items={repeatPills}/>
    </div>
    <Extras includes={extras}>
      {income
        ? <CheckField label="Belum pasti masuk, jangan dihitung dulu" checked={!entry.reliable} onChange={value=>change({reliable:!value})}/>
        : <CheckField label="Bisa ditunda kalau uang sedang kurang" checked={entry.flexible} onChange={flexible=>change({flexible})}/>}
      {income&&entry.recurrence==='monthly'&&<OptionPicker label="Kalau tanggalnya jatuh di Sabtu atau Minggu"
        value={entry.paydayRule??'scheduled'} onChange={paydayRule=>change({paydayRule,clearedThrough:null,skipped:[]})} groups={paydayRules}/>}
      {entry.recurrence==='once'&&<CheckField label={income?'Uangnya sudah masuk dan sudah termasuk di saldo':'Sudah dibayar dan sudah terpotong dari saldo'}
        checked={entry.clearedThrough!==null} onChange={checked=>change({clearedThrough:checked?entry.date:null})}/>}
      {entry.recurrence==='monthly'&&<DateField label="Yang sudah termasuk di saldo sampai tanggal" value={entry.clearedThrough}
        onChange={value=>change({clearedThrough:value||null})} required={false}/>}
      {balanceDate&&<p className="muted small">{t('Jadwal sebelum {date} dianggap sudah termasuk di saldo.',{date:day(balanceDate)})}</p>}
    </Extras>
    {entry.skipped?.length>0&&<Details title="Jadwal yang ditunda"><ul className="cash-skipped">
      {entry.skipped.map(date=><li key={date}>{day(date)} <button type="button" className="quiet"
        onClick={()=>change({skipped:entry.skipped.filter(value=>value!==date)})}>{t('Pulihkan jadwal')}</button></li>)}
    </ul></Details>}
  </div>;
}

function CashSettings({settings,today,issues,onAction,busy,cashDraft,dedicated,fromAccounts=false}) {
  const {t,money}=useCopy();
  const {balance,bill,guided}=cashDraft??{};
  const duplicate=Boolean(bill&&settings.entries.some(entry=>entry.kind==='expense'&&entry.recurrence==='monthly'&&
    scheduleName(entry.label)===scheduleName(bill.label)));
  const newEntries=guided?.entries.reduce((entries,row)=>{
    const same=entry=>entry.kind===row.kind&&((scheduleName(entry.label)===scheduleName(row.label)&&
      (entry.date===row.date||entry.recurrence==='monthly'||!row.date))||
      (entry.kind==='income'&&row.date&&row.amount!==null&&entry.date===row.date&&entry.amount===row.amount));
    return settings.entries.some(same)||entries.some(same)?entries:[...entries,row];
  },[]);
  const [draft,setDraft]=useState(()=>{
    if(guided)return {...settings,confirmed:false,
      balance:guided.balance?.amount??settings.balance,balanceDate:guided.balance?.date??settings.balanceDate,
      reserve:guided.minimum??settings.reserve,entries:[...settings.entries,...newEntries]};
    if(balance)return {...settings,balance:balance.amount,balanceDate:balance.date,confirmed:false};
    if(!bill||duplicate)return settings;
    return {...settings,confirmed:false,entries:[...settings.entries,{id:crypto.randomUUID(),label:bill.label,
      amount:bill.amount,date:bill.date,kind:'expense',recurrence:'monthly',reliable:false,flexible:false,
      clearedThrough:bill.last,skipped:[]}]};
  });
  const incomplete=draft.entries.some(entry=>!entry.label.trim()||!entry.date||!(entry.amount>0));
  const set=change=>setDraft(old=>({...old,...change}));
  function add(kind) {
    setDraft(old=>({...old,entries:[...old.entries,{id:crypto.randomUUID(),label:kind==='income'?t('Gaji'):'',date:today,
      amount:null,kind,recurrence:'monthly',reliable:kind==='income',flexible:false,clearedThrough:null,skipped:[]}]}));
  }
  const form=<form onSubmit={e=>{e.preventDefault();onAction({type:'settings',settings:{...draft,confirmed:true,
    balanceDate:draft.balance!==null&&!draft.balanceDate?today:draft.balanceDate}});}}>
        <fieldset className="cash-form" disabled={busy}>
          {/* With accounts recorded, the balance comes from them: one number everywhere, changed by comparing balances. */}
          {fromAccounts?<div className="cash-balance-source">
            <span>{t('Saldo dari rekeningmu')}</span><strong>{money(settings.balance)}</strong>
            <a className="action-link" href="#harian/rekening">{t('Cocokkan di Rekening')} <ArrowRight size={15} aria-hidden="true"/></a>
          </div>:<div className="amount-hero"><Num label="Uang yang kamu pegang sekarang" value={draft.balance} onChange={balance=>set({balance,balanceDate:today})}
            signedValue example={3200000} hint="Total saldo rekening dan dompet yang dipakai sehari-hari."/></div>}
          {draft.entries.map(entry=><ScheduleFields key={entry.id} {...{entry}} balanceDate={draft.balanceDate}
            change={updates=>set({entries:draft.entries.map(item=>item.id===entry.id?{...item,...updates}:item)})}
            remove={()=>set({entries:draft.entries.filter(item=>item.id!==entry.id)})}/>)}
          <div className="preview-actions">
            <button type="button" className="btn secondary" onClick={()=>add('income')}><Plus size={16} aria-hidden="true"/>{t('Tambah gaji atau uang masuk')}</button>
            <button type="button" className="btn secondary" onClick={()=>add('expense')}><Plus size={16} aria-hidden="true"/>{t('Tambah tagihan')}</button>
          </div>
          <Extras includes={fromAccounts?['Uang yang mau selalu disisakan']:['Tanggal saldo','Uang yang mau selalu disisakan']}>
            <div className="form-grid">
              {!fromAccounts&&<DateField label="Saldo di atas dicek tanggal" value={draft.balanceDate} max={today} onChange={balanceDate=>set({balanceDate})}/>}
              <Num label="Uang yang mau selalu disisakan" value={draft.reserve} onChange={reserve=>set({reserve})} example={1000000}
                hint="Coinoy memberi tanda kalau saldo diperkirakan turun di bawah angka ini."/>
            </div>
          </Extras>
          {incomplete&&<p className="muted small">{t('Lengkapi nama, jumlah, dan tanggal tiap jadwal, atau hapus yang tidak dipakai.')}</p>}
          <button type="submit" className="btn primary" disabled={incomplete}>{t('Simpan')}</button>
        </fieldset>
      </form>;
  return <Panel title={dedicated?'Dasar perhitungan kas':'Saldo dan jadwal'} anchor="cash-settings" className={dedicated?'journey-editor':''}>
    {balance&&<Notice>{t('Saldo dari Harian masih draf. Cocokkan jadwal yang sudah termasuk di saldo sebelum menyimpan.')}</Notice>}
    {bill&&<Notice>{t(duplicate?'Sudah ada jadwal bulanan dengan nama ini. Periksa jadwal yang tersimpan.':
      'Periksa jumlah dan tanggal tagihan dari Harian sebelum menyimpan jadwal baru.')}</Notice>}
    {guided&&<Notice>{t('Cocokkan draf dari ceritamu. Untuk hitung sampai gajian, cek saldo, tanggalnya, dan jadwal utama. Tandai pemasukan yang cukup pasti.')}
      {newEntries.length<guided.entries.length&&<p>{t('Ada jadwal serupa di kalender. Periksa jadwal yang sudah ada agar biayanya tercatat sekali.')}</p>}
    </Notice>}
    {dedicated?form:<Details title="Ubah saldo dan jadwal" open={issues.length>0||Boolean(cashDraft)}>{form}</Details>}
    {issues.length>0&&<ul className="cash-issues">{issues.map(issue=><li key={issue}>{t(issueNames[issue])}</li>)}</ul>}
  </Panel>;
}

function ForecastSummary({projection}) {
  const {t,money}=useCopy();
  const day=useDateLabel();
  const nextIncome=projection.income?.[0];
  return <><div className="stat-strip cash-stats">
    <div><small>{t('Saldo tercatat')}</small><strong>{money(projection.opening)}</strong></div>
    <div><small>{t('Saldo terendah')}</small><strong>{money(projection.minimum)}</strong><small>{day(projection.minimumDate)}</small></div>
    <div><small>{t('Batas saldo minimum')}</small><strong>{money(projection.reserve)}</strong></div>
  </div>
    <MoneyRows items={[{label:t('Pemasukan berikutnya'),
      value:nextIncome?money(nextIncome.amount):'—',
      detail:nextIncome?day(nextIncome.date)+' · '+t(nextIncome.reliable?'Cukup pasti dan ikut dihitung':'Perkiraan dan belum dihitung'):
        t('Tambahkan tanggal dan jumlah gajian atau pemasukan berikutnya.')}]}/>
  </>;
}

function Recovery({result,onAction,busy}) {
  const {money,t}=useCopy();
  const day=useDateLabel();
  const {recovery,projection}=result;
  if (!projection.breach) return null;
  return <Panel title="Cek rencana kas" className="cash-recovery">
    <Notice tone="error">{t('Saldo diperkirakan turun di bawah batas mulai {date}.',{date:day(projection.breach)})}</Notice>
    <CashShortfall projection={projection}/>
    {/* Nothing flexible to delay: the way out is a fresh balance or a lower minimum, so both are one tap away. */}
    {!recovery&&<div className="preview-actions">
      <a className="action-link is-main" href={'#'+calendarPath+'/jadwal'}>{t('Perbarui saldo')} <ArrowRight size={16} aria-hidden="true"/></a>
      <a className="action-link" href={'#'+calendarPath+'/jadwal'}>{t('Ubah batas minimum')} <ArrowRight size={16} aria-hidden="true"/></a>
    </div>}
    {recovery&&<div className="cash-recovery-options">
      <p>{t('Tunda pos fleksibel berikut. Saldo terendah berubah dari {before} ke {after}.',
        {before:money(recovery.before),after:money(recovery.after)})}</p>
      <ul>{recovery.choices.map(item=><li key={item.id+item.sourceDate}>{item.label} · {money(-item.amount)} · {day(item.sourceDate)}</li>)}</ul>
      <button className="btn primary" type="button" disabled={busy}
        onClick={()=>onAction({type:'recover',expectedDate:result.today,
          choices:recovery.choices.map(row=>[row.source,row.id,row.sourceDate])})}>{t('Terapkan penundaan ini')}</button>
    </div>}
  </Panel>;
}

function CashShortfall({projection}) {
  const {t,money}=useCopy();
  const event=projection.breachEvent;
  if(!projection.breach)return null;
  return <p className="muted">{event?t('Kurang {amount} saat membayar {label}.',{amount:money(event.shortfall),label:event.label}):
    t('Saldo awal sudah di bawah batas yang ingin dijaga.')}</p>;
}

function PurchaseCheck({result,onAction,busy,initialPurchase,dedicated}) {
  const {t,money}=useCopy();
  const day=useDateLabel();
  function prepareScenario(fields) {
    return {...fields,reserve:result.calendar.settings.reserve,confirmed:result.calendar.settings.confirmed,reliable:false};
  }
  const [draft,setDraft]=useState(()=>({label:initialPurchase?.label??'',amount:initialPurchase?.amount??null,
    date:initialPurchase?.scenario||initialPurchase?.guided?initialPurchase.date??null:initialPurchase?.date??result.today,flexible:false}));
  const [scenario,setScenario]=useState(()=>initialPurchase?.scenario?prepareScenario(initialPurchase.scenario):null);
  const [question,setQuestion]=useState('');
  const [checked,setChecked]=useState(Boolean(initialPurchase?.autoCheck));
  const [questionError,setQuestionError]=useState('');
  const [earlierDate,setEarlierDate]=useState(null);
  const [acknowledged,setAcknowledged]=useState(null);
  const acknowledge=acknowledged===result.revision;
  const {comparison,earlier,failure}=useMemo(()=>{
    if(!checked)return {};
    try {
      const calendar=scenario?simulatedCashCalendar(result.calendar,result.today,scenario):result.calendar;
      if(scenario?.payday&&draft.date>scenario.payday)throw new Error('Pilih tanggal beli sampai tanggal pemasukan, atau kosongkan batas tanggal gaji.');
      const comparison=comparePurchase(calendar,result.today,draft,scenario?.payday);
      const earlier=earlierDate&&earlierDate>=result.today
        ?comparePurchase(calendar,result.today,{...draft,date:earlierDate},scenario?.payday):null;
      return {comparison,earlier};
    } catch(error) {return {failure:error.message};}
  },[checked,draft,earlierDate,result.calendar,result.today,scenario]);

  function set(fields) {
    setDraft(old=>({...old,...fields}));
    setChecked(false);setQuestionError('');setEarlierDate(null);setAcknowledged(null);
  }
  function check(event) {
    event.preventDefault();
    setQuestionError('');setChecked(true);
  }
  function changeScenario(key,value) {
    setScenario(old=>({...old,[key]:value}));
    set({});
  }
  function readQuestion() {
    try {
      const context=readPurchaseContext(question,result.today);
      if(context) {
        setScenario(prepareScenario(context.scenario));
        set({label:draft.label||t('Pengeluaran yang diuji'),amount:context.amount,date:context.date});
        return;
      }
      const fields=readCashQuestion(question,result.today);
      setScenario(null);
      set({...fields,label:draft.label||t('Pengeluaran yang diuji')});
      setChecked(true);
    } catch(error) {
      setQuestionError(error.message);setChecked(false);
    }
  }
  function compareDate(date) {
    setEarlierDate(date===earlierDate?null:draft.date);
    setDraft(old=>({...old,date}));setAcknowledged(null);
  }
  return <Panel title={dedicated?'Rincian pembelian':'Uji satu pengeluaran'} anchor="cash-purchase" className={dedicated?'journey-editor':''}
    description="Lihat dampaknya pada saldo terendah selama 45 hari.">
    {dedicated&&!scenario&&result.projection.issues.length>0&&<Notice>
      {t('Lengkapi dasar kas untuk menghitung batas belanja. Jumlah dan tanggal tetap ada saat kamu kembali dari jadwal.')}
      <a className="action-link" href={'#'+calendarPath+'/jadwal'}>{t('Perbarui saldo dan jadwal')} <ArrowRight size={16} aria-hidden="true"/></a>
    </Notice>}
    {comparison?.ready&&<p className="purchase-verdict" role="status">
      <strong>{t(comparison.proposal.breach?'Batas saldo terlewati':'Batas saldo terjaga')}</strong>
      <span>{comparison.proposal.breach
        ?t('Mulai {date}',{date:day(comparison.proposal.breach)})
        :t('Diperiksa sampai {date}',{date:day(comparison.proposal.end)})}</span>
    </p>}
    <form className="cash-form" onSubmit={check}>
      {scenario&&<fieldset className="cash-form">
        <legend>{t('Periksa angka dari pertanyaan')}</legend>
        <p className="muted small">{t('Angka ini hanya dipakai untuk simulasi. Tagihan mengikuti kalender yang sudah kamu catat.')}</p>
        <div className="form-grid">
          <Num label="Saldo untuk simulasi" value={scenario.balance} onChange={value=>changeScenario('balance',value)} signedValue
            hint="Kosongkan untuk memakai saldo terakhir dari kalender."/>
          <DateField label="Sampai tanggal pemasukan" value={scenario.payday} min={result.today} max={result.projection.end}
            onChange={value=>changeScenario('payday',value||null)} required={false}/>
          <Num label="Pemasukan dalam simulasi" value={scenario.income} onChange={value=>changeScenario('income',value)}
            hint="Jika diisi, jumlah ini menggantikan pemasukan terjadwal dalam perhitungan ini."/>
          <Num label="Batas saldo minimum" value={scenario.reserve} onChange={value=>changeScenario('reserve',value)} example={0}/>
        </div>
        {scenario.income>0&&<CheckField label="Pemasukan simulasi cukup pasti untuk dihitung" checked={scenario.reliable}
          onChange={value=>changeScenario('reliable',value)}/>}
        <CheckField label="Tagihan sampai tanggal yang diuji sudah lengkap" checked={scenario.confirmed}
          onChange={value=>changeScenario('confirmed',value)}/>
        <a className="action-link" href={'#'+calendarPath+'/jadwal'}>{t('Periksa tagihan di kalender')} <ArrowRight size={16} aria-hidden="true"/></a>
      </fieldset>}
      <div className="form-grid">
        <TextField label="Nama keputusan" value={draft.label} onChange={label=>set({label})} placeholder={t('Contoh: beli kursus')} maxLength={80}/>
        <Num label="Biaya" value={draft.amount} onChange={amount=>set({amount})} example={750000}/>
        <DateField label="Tanggal rencana bayar" value={draft.date} min={result.today} max={result.projection.end} onChange={date=>set({date})}/>
      </div>
      {!scenario&&<CheckField label="Keputusan boleh ditunda saat kas kurang" checked={draft.flexible}
        onChange={flexible=>setDraft(old=>({...old,flexible}))}/>}
      <button type="submit" className="btn secondary" disabled={busy}>{t('Hitung dampaknya')}</button>
    </form>
    <Details title="Tulis rencana dengan kata sendiri">
      <div className="cash-form">
        <TextField label="Rencana pengeluaran" value={question} onChange={setQuestion}
          placeholder="Contoh: beli kursus Rp750.000 Sabtu" maxLength={180}/>
        <button type="button" className="btn secondary" disabled={busy||!question.trim()} onClick={readQuestion}>{t('Baca dan hitung')}</button>
        {questionError&&<Notice tone="error" live>{t(questionError)}</Notice>}
      </div>
    </Details>
    {failure&&<Notice tone="error" live>{t(failure)}</Notice>}
    {scenario&&comparison&&!comparison.ready&&<Notice>{t('Lengkapi data ini untuk menilai batas belanja.')}
      <ul className="cash-issues">{comparison.base.issues.map(issue=><li key={issue}>{t(issueNames[issue])}</li>)}</ul>
    </Notice>}
    {comparison?.ready&&<div className="cash-comparison" aria-live="polite">
      <div className="stat-strip cash-stats">
        <div><small>{t('Terendah tanpa pembelian')}</small><strong>{money(comparison.base.minimum)}</strong></div>
        <div><small>{t('Terendah jika beli')}</small><strong>{money(comparison.proposal.minimum)}</strong><small>{day(comparison.proposal.minimumDate)}</small></div>
        <div><small>{t('Batas belanja tanggal ini')}</small><strong>{money(comparison.limit)}</strong></div>
      </div>
      <p className="muted">{t('Tanggal pembelian yang diuji · {date}',{date:day(draft.date)})}</p>
      <CashShortfall projection={comparison.proposal}/>
      {comparison.alternative&&<button type="button" className="quiet" onClick={()=>compareDate(comparison.alternative)}>
        {t('Bandingkan dengan {date}',{date:day(comparison.alternative)})} <ArrowRight size={16} aria-hidden="true"/>
      </button>}
      {earlier?.ready&&<div className="purchase-date-check">
        <MoneyRows items={[
          {label:t('Tanggal awal · {date}',{date:day(earlierDate)}),value:money(earlier.proposal.minimum)},
          {label:t('Tanggal yang diuji · {date}',{date:day(draft.date)}),value:money(comparison.proposal.minimum)},
        ]}/>
        <button type="button" className="quiet" onClick={()=>compareDate(earlierDate)}>{t('Kembali ke tanggal awal')}</button>
      </div>}
      {!scenario&&comparison.proposal.breach&&
        <CheckField label="Saya sudah melihat dampak pada batas saldo" checked={acknowledge}
          onChange={accepted=>setAcknowledged(accepted?result.revision:null)}/>}
      {!scenario&&<button type="button" className="btn primary" disabled={busy||(!!comparison.proposal.breach&&!acknowledge)}
        onClick={async()=>{if(await onAction({type:'schedule',...draft,acknowledge}))set({label:'',amount:null});}}>
        {t('Simpan keputusan')}
      </button>}
    </div>}
  </Panel>;
}

function SavedDecision({decision,calendar,today,balanceDate,horizon,onAction,busy}) {
  const {t,money}=useCopy();
  const day=useDateLabel();
  const [mode,setMode]=useState(null);
  const [date,setDate]=useState(today);
  const [amount,setAmount]=useState(null);
  const [final,setFinal]=useState(false);
  const [included,setIncluded]=useState(false);
  const [acknowledge,setAcknowledge]=useState(false);
  const [reversing,setReversing]=useState(null);
  const canChange=['scheduled','paused'].includes(decision.status);
  const paid=paidFor(decision), remaining=remainingFor(decision);
  const overage=mode==='payment'&&amount>remaining;
  let moved=null;
  if(mode==='move'&&date>=today&&date<=horizon&&remainingFor(decision)>0) {
    const withoutOriginal={...calendar,decisions:calendar.decisions.map(item=>item.id===decision.id?{...item,status:'paused'}:item)};
    moved=comparePurchase(withoutOriginal,today,{label:decision.label,amount:remainingFor(decision),date});
  }
  function begin(next) {
    setMode(next);
    setDate(next==='move'&&decision.date>=today&&decision.date<=horizon?decision.date:today);
    setAmount(null);setFinal(false);setIncluded(false);setAcknowledge(false);
  }
  async function submit(event) {
    event.preventDefault();
    if(await onAction({type:mode,id:decision.id,date,amount,final,acknowledge,acknowledgeOverage:overage&&acknowledge,
      includedInBalance:date===balanceDate&&included}))setMode(null);
  }
  return <article className="cash-commitment">
    <div className="cash-commitment-head">
      <div><h3>{decision.label}</h3><p>{day(decision.date)} · {t(statusNames[decision.status])}</p></div><strong>{money(decision.amount)}</strong>
    </div>
    {paid>0&&<p>{t('Dibayar {paid} dari rencana {planned}.',{paid:money(paid),planned:money(decision.amount)})}</p>}
    {paid>0&&<Details title="Rincian pembayaran">
      {decision.payments.filter(payment=>!payment.voided).map(payment=>
        <div className="cash-payment" key={payment.id}>
          <p>{day(payment.date)} · {money(payment.amount)}</p>
          {reversing===payment.id ? <div className="cash-actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={async()=>{
              if(await onAction({type:'void-payment',id:decision.id,paymentId:payment.id}))setReversing(null);
            }}>{t('Konfirmasi koreksi')}</button>
            <button type="button" className="quiet" onClick={()=>setReversing(null)}>{t('Kembali')}</button>
          </div> : <button type="button" className="quiet" onClick={()=>setReversing(payment.id)}>{t('Koreksi pembayaran')}</button>}
        </div>)}
    </Details>}
    {canChange&&!mode&&<div className="cash-actions">
      <button type="button" className="quiet" onClick={()=>begin('payment')}>{t('Catat pembayaran')}</button>
      <button type="button" className="quiet" onClick={()=>begin('move')}>{t('Jadwalkan ulang')}</button>
      {decision.status==='scheduled'&&<button type="button" className="quiet" disabled={busy}
        onClick={()=>onAction({type:'pause',id:decision.id})}>{t('Tunda')}</button>}
      <button type="button" className="quiet" disabled={busy} onClick={()=>begin('cancel')}>{t('Batalkan keputusan')}</button>
    </div>}
    {canChange&&mode&&<form className="cash-form" onSubmit={submit}>
      {mode==='cancel' ? <p>{t('Batalkan rencana ini? Pembayaran yang sudah dicatat tetap tersimpan.')}</p>
        : <DateField label={mode==='payment'?'Tanggal pembayaran aktual':'Tanggal baru'} value={date} onChange={value=>{setDate(value);setAcknowledge(false);}}
          min={mode==='move'?today:undefined} max={mode==='move'?horizon:today}/>}
      {mode==='payment'&&<>
        <Num label="Jumlah dibayar" value={amount} onChange={value=>{setAmount(value);setAcknowledge(false);}} example={remaining}/>
        <CheckField label="Ini pembayaran terakhir" checked={final} onChange={setFinal}/>
        {date===balanceDate&&<CheckField label="Sudah termasuk di saldo" checked={included} onChange={setIncluded}/>}
        {overage&&<><Notice>{t('Pembayaran melebihi sisa rencana sebesar {amount}.',{amount:money(amount-remaining)})}</Notice>
          <CheckField label="Jumlah yang lebih besar ini sudah benar" checked={acknowledge} onChange={setAcknowledge}/></>}
      </>}
      {moved&&<p>{t('Saldo terendah jika dipindah adalah {amount} pada {date}.',
        {amount:money(moved.proposal.minimum),date:day(moved.proposal.minimumDate)})}</p>}
      {moved?.proposal.breach&&<CheckField label="Saya sudah melihat dampak pada batas saldo" checked={acknowledge} onChange={setAcknowledge}/>}
      <div className="cash-actions"><button type="submit" className="btn primary" disabled={busy||
        (mode==='move'&&(!moved?.ready||(!!moved.proposal.breach&&!acknowledge)))||
        (mode==='payment'&&(!amount||(overage&&!acknowledge)))}>{t('Konfirmasi')}</button>
        <button type="button" className="quiet" onClick={()=>setMode(null)}>{t('Kembali')}</button></div>
    </form>}
    {decision.history.length>0&&<Details title="Riwayat keputusan">
      {decision.history.toReversed().map((record,index)=><p className="cash-history" key={record.type+'-'+index}>
        <time dateTime={record.day}>{day(record.day)}</time> · {t(({scheduled:'Dijadwalkan',moved:'Dijadwalkan ulang',
          payment:'Pembayaran aktual','void-payment':'Pembayaran dikoreksi',pause:'Ditunda',cancel:'Dibatalkan'})[record.type])}
        {record.amount!==undefined?' · '+money(record.amount):''}
        {record.evaluation?' · '+t('Saldo terendah')+' '+money(record.evaluation.minimum):''}
      </p>)}
    </Details>}
  </article>;
}

// `withBalance` is off while the accounts still need comparing: a running balance from an unknown start would only
// repeat the amounts (a salary shown as the whole balance).
function Timeline({projection,withBalance=true}) {
  const {t,money,signed}=useCopy();
  const day=useDateLabel();
  return <Panel title="Jadwal terdekat">
    {projection.rows.length===0?<p>{t('Jadwal dan pemakaian akan muncul di kalender ini.')}</p>
      : <ul className="cash-timeline">{projection.rows.map(row=><li key={row.source+row.id+row.sourceDate}>
        <span><strong>{row.label}</strong><small>{day(row.date)} · {t(sourceNames[row.source])}</small></span>
        <span><strong>{signed(row.amount)}</strong>{withBalance&&<small>{t('Saldo')} {money(row.balance)}</small>}</span>
      </li>)}</ul>}
  </Panel>;
}

export function useCashCalendar(request,space,enabled) {
  return useCalendar(request,space,enabled);
}

export function CashCalendarAlert({request,session,open,shared}) {
  const own=useCalendar(request,session.space,session.method==='identity'&&!shared);
  const value=shared?shared.value:own.value;
  const {t,money}=useCopy();
  const day=useDateLabel();
  const {projection,recovery}=value??{};
  const claim=(value?.calendar.claims??[]).find(item=>!item.closed&&item.expectedDate&&item.expectedDate<value.today&&claimRemaining(item)>0);
  // The home check card already explains a cash breach when it receives the calendar data.
  const cashAlert=!shared?.covered&&projection?.breach&&!projection.issues.length&&value?.balanceSource!=='accounts-unchecked';
  if (!cashAlert&&!claim) return null;
  return <aside className="cash-dashboard-alert" aria-label={t('Periksa arus kas')}>
    <CalendarDays size={22} aria-hidden="true"/>
    <div>{cashAlert?<><strong>{t('Saldo turun ke {amount} pada {date}',{amount:money(projection.minimum),date:day(projection.minimumDate)})}</strong>
      <p>{t(recovery?'Ada pos fleksibel yang bisa ditunda.':'Cek jadwal terdekat dan perbarui rencana kas.')}</p></>
      : <><strong>{t('Penggantian {amount} masih ditunggu',{amount:money(claimRemaining(claim))})}</strong>
        <p>{claim.label} · {t('Lewat perkiraan {date}.',{date:day(claim.expectedDate)})}</p></>}</div>
    <button type="button" className="btn secondary" onClick={()=>open(cashAlert?null:'cash-claims')}>
      {t(cashAlert?'Cek rencana':'Lihat klaim')} <ArrowRight size={17} aria-hidden="true"/></button>
  </aside>;
}

// One source of truth for the balance: when the recorded accounts say something else than the calendar, offer to use them.
function dismissedBills() {
  try {return JSON.parse(localStorage.getItem('coinoy.bills.dismissed')??'[]');} catch {return [];}
}

// Monthly bills seen twice in the ledger and not yet in the calendar, each added with one tap.
function BillSuggestions({ledger,settings,today,onAction,busy}) {
  const {t,money}=useCopy();
  const day=useDateLabel();
  const [hidden,setHidden]=useState(dismissedBills);
  const bills=unscheduledBills(ledger,today,settings.entries).filter(bill=>!hidden.includes(bill.key));
  if(!bills.length)return null;
  function dismiss(key) {
    track('bills.dismiss');
    const next=[...hidden,key].slice(-60);
    setHidden(next);
    try {localStorage.setItem('coinoy.bills.dismissed',JSON.stringify(next));} catch {}
  }
  return <section className="bill-suggestions" aria-labelledby="bill-suggestions-title">
    <h3 id="bill-suggestions-title"><Repeat size={17} aria-hidden="true"/>{t('Tagihan rutin terdeteksi')}</h3>
    <p>{t('Muncul tiap bulan di transaksimu. Jadwalkan supaya kalender kas memperhitungkannya.')}</p>
    <ul>{bills.map(bill=><li key={bill.key}>
      <div><strong>{bill.label}</strong>
        <small>{t('{amount} · berikutnya sekitar {date}',{amount:money(bill.amount),date:day(bill.date)})}</small></div>
      <div className="bill-suggestion-actions">
        <button type="button" className="action-link is-main" disabled={busy} onClick={()=>{track('bills.schedule');onAction({type:'settings',settings:{...settings,
          entries:[...settings.entries,{id:crypto.randomUUID(),label:bill.label,amount:bill.amount,date:bill.date,kind:'expense',
            recurrence:'monthly',reliable:false,flexible:false,clearedThrough:bill.last,skipped:[]}]}});}}>
          <CalendarPlus size={16} aria-hidden="true"/>{t('Jadwalkan')}</button>
        <button type="button" className="quiet" onClick={()=>dismiss(bill.key)}>{t('Bukan tagihan rutin')}</button>
      </div>
    </li>)}</ul>
  </section>;
}

// Dated budget lines (rent, utilities, bills, instalments) not in the calendar yet. The day is asked once per line,
// then the line repeats monthly, so the calendar is useful before the ledger has two months of history.
export function BudgetBills({budgetLines,settings,today,onAction,busy}) {
  const {t,money}=useCopy();
  const [hidden,setHidden]=useState(dismissedBills);
  const [days,setDays]=useState({});
  const bills=budgetBills(budgetLines,settings.entries).filter(bill=>!hidden.includes(bill.key));
  if(!bills.length)return null;
  function dismiss(key) {
    track('budget-bills.dismiss');
    const next=[...hidden,key].slice(-60);
    setHidden(next);
    try {localStorage.setItem('coinoy.bills.dismissed',JSON.stringify(next));} catch {}
  }
  function schedule(bill) {
    const dayOfMonth=Number(days[bill.key]);
    track('budget-bills.schedule');
    onAction({type:'settings',settings:{...settings,entries:[...settings.entries,{id:crypto.randomUUID(),label:bill.label,
      amount:bill.amount,date:nextMonthDay(today,dayOfMonth),kind:'expense',recurrence:'monthly',reliable:false,flexible:false,skipped:[]}]}});
  }
  return <section className="bill-suggestions" aria-labelledby="budget-bills-title">
    <h3 id="budget-bills-title"><CalendarPlus size={17} aria-hidden="true"/>{t('Jadwalkan dari anggaran')}</h3>
    <p>{t('Pos ini biasanya dibayar di tanggal yang sama tiap bulan. Isi tanggalnya sekali supaya kalender kas memperhitungkannya.')}</p>
    <ul>{bills.map(bill=>{
      const value=days[bill.key]??'';
      const valid=/^\d{1,2}$/.test(value)&&Number(value)>=1&&Number(value)<=31;
      return <li key={bill.key}>
        <div><strong>{bill.custom?bill.label:t(bill.label)}</strong><small>{t('{amount} per bulan',{amount:money(bill.amount)})}</small></div>
        <div className="bill-suggestion-actions">
          <label className="bill-day">
            <span>{t('Tanggal')}</span>
            <input type="text" inputMode="numeric" maxLength={2} placeholder="1–31" value={value}
              onChange={event=>setDays(old=>({...old,[bill.key]:event.target.value.replace(/\D/g,'')}))}/>
          </label>
          <button type="button" className="action-link is-main" disabled={busy||!valid} onClick={()=>schedule(bill)}>
            <CalendarPlus size={16} aria-hidden="true"/>{t('Jadwalkan')}</button>
          <button type="button" className="quiet" onClick={()=>dismiss(bill.key)}>{t('Tidak bertanggal tetap')}</button>
        </div>
      </li>;
    })}</ul>
  </section>;
}

function AccountSync({ledgerRequest,session,settings,today,onAction,busy,fromAccounts}) {
  const {t,money}=useCopy();
  const day=useDateLabel();
  const remote=useFinance(ledgerRequest,'/api/personal-ledger',session.space);
  const ledger=remote.data?.state.ledger;
  const snapshot=ledger?cashFromAccounts(ledger):null;
  const bills=ledger&&<BillSuggestions {...{ledger,settings,today,onAction,busy}}/>;
  if(!snapshot||fromAccounts)return bills;
  if(snapshot.included.some(row=>row.rupiah<0&&row.kind!=='Kartu kredit'))return <>
    <Notice tone="warning">
      <strong>{t('Saldo rekening tercatat masih minus')}</strong>{' '}
      {t('Kalender kas belum bisa memakai saldo rekening karena saldo awalnya kemungkinan belum diisi.')}
      <a className="action-link is-main" href="#harian/rekening">{t('Perbaiki saldo rekening')} <ArrowRight size={16} aria-hidden="true"/></a>
    </Notice>
    {bills}
  </>;
  if(snapshot.amount===settings.balance&&settings.balanceDate===today)return bills;
  return <>
    <Notice>
      <strong>{t('Saldo rekening tercatat {amount}',{amount:money(snapshot.amount)})}</strong>{' '}
      {t(settings.balance==null?'Kalender kas belum punya saldo.':'Kalender kas masih memakai {amount} dari {date}.',
        {amount:money(settings.balance),date:day(settings.balanceDate)})}
      <button type="button" className="action-link is-main" disabled={busy}
        onClick={()=>onAction({type:'settings',settings:{...settings,balance:snapshot.amount,balanceDate:today}})}>
        {t('Pakai saldo rekening')}</button>
    </Notice>
    {bills}
  </>;
}

export function CashCalendarPage({request,session,openAccess,view='outlook',initialPurchase,cashDraft,onDraftApplied,embedded=false,ledgerRequest,budgetLines}) {
  const {t}=useCopy();
  const day=useDateLabel();
  const enabled=session.method==='identity';
  const result=useCalendar(request,session.space,enabled);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(null);
  const [retry,setRetry]=useState(null);
  const [success,setSuccess]=useState(null);
  const onward=useRef(null);
  const settingsSaved=success?.view===view&&success.action==='settings';
  useEffect(()=>{if(settingsSaved)onward.current?.focus();},[settingsSaved]);

  async function submit(command) {
    setBusy(true);setError(null);setSuccess(null);
    try {
      const saved=await request(session.space,{method:'POST',body:command});
      result.setValue(saved);setRetry(null);
      if(cashDraft&&command.action.type==='settings')onDraftApplied?.();
      setSuccess({view,action:command.action.type});
      return true;
    } catch (problem) {
      setError(problem);
      setRetry(!problem.status||problem.status>=500?command:null);
      return false;
    } finally { setBusy(false); }
  }
  const onAction=action=>submit({requestId:crypto.randomUUID(),revision:result.value.revision,action});
  const content=result.value;
  function downloadCalendar() {
    const copy={format:'coinoy-cash-calendar-v1',currency:'IDR',timezone:'Asia/Jakarta',
      capturedOn:content.today,calendar:content.calendar};
    downloadData(JSON.stringify(copy,null,2),'coinoy-kalender-'+content.today+'.json','application/json');
  }
  const exportButton=content&&<button type="button" className="btn secondary" onClick={downloadCalendar}>
      <Download size={16} aria-hidden="true"/>{t('Unduh kalender')}
    </button>;
  const [title,description]=cashViews[view];
  const header=embedded?null:<Heading {...{title,description}} actions={view==='outlook'?exportButton:
    session.ai&&!cashDraft&&['jadwal','beli'].includes(view)&&<a className="action-link" href="#bantu?topik=cash">{t('Bantu isi dengan AI')} <ArrowRight size={16} aria-hidden="true"/></a>}/>;
  if (!enabled) return <>{header}<Empty title="Kalender ini bersifat pribadi"
    body="Hubungkan Google atau email untuk menyimpan keputusan di akun pribadi."
    action={<button type="button" className="btn primary" onClick={openAccess}>{t('Buka pengaturan akses')}</button>}/></>;
  if (!content) return <>{header}{result.error
    ? <RequestNotice error={result.error} section><button type="button" className="quiet" onClick={result.reload}>{t('Coba lagi')}</button></RequestNotice>
    : <Skeleton label="Memuat kalender kas"/>}</>;
  const blocked=busy||!!retry||error?.code==='calendar_changed';
  const settings=content.calendar.settings;
  const unchecked=content.balanceSource==='accounts-unchecked';
  // A balance taken from the accounts is today's, so the typed balance's age says nothing about it.
  const issues=content.projection.issues.filter(issue=>!(content.balanceSource?.startsWith('accounts')&&issue==='balance-old'));
  const decisions=content.calendar.decisions;
  return <div className="cash-page">
    {header}
    {error&&<RequestNotice error={error}>
      {retry&&<button type="button" className="quiet" disabled={busy} onClick={()=>submit(retry)}>{t('Coba simpan lagi')}</button>}
      {error.code==='calendar_changed'&&<button type="button" className="quiet" onClick={()=>{setError(null);result.reload();}}>{t('Muat ulang')}</button>}
    </RequestNotice>}
    {success?.view===view&&<div className="stack cash-save-feedback">
      <Notice tone="success" live>{t(settingsSaved?'Saldo dan jadwal tersimpan.':
        success.action==='schedule'?'Keputusan tersimpan.':'Perubahan tersimpan.')}
      </Notice>
      {settingsSaved&&<a ref={onward} className="btn primary" href={'#'+calendarPath}>{t('Lihat kalender kas')} <ArrowRight size={16} aria-hidden="true"/></a>}
      {settingsSaved&&initialPurchase?.guided&&<a className="action-link" href={'#'+calendarPath+'/beli'}>{t('Lanjut ke draf belanja')} <ArrowRight size={16} aria-hidden="true"/></a>}
      {success.action==='schedule'&&<a className="action-link" href={'#'+calendarPath+'/keputusan'}>{t('Lihat keputusan tersimpan')} <ArrowRight size={16} aria-hidden="true"/></a>}
    </div>}
    {view==='outlook'&&<>
      {/* While an account still needs comparing, the numbers would be empty and the typed-balance warnings would
          compete with it, so the account notice is the one thing asked. */}
      {!unchecked&&<ForecastSummary projection={content.projection}/>}
      {ledgerRequest&&<AccountSync {...{ledgerRequest,session,settings,onAction}} today={content.today} busy={blocked} fromAccounts={content.balanceSource==='accounts'}/>}
      <BudgetBills {...{budgetLines,settings,onAction}} today={content.today} busy={blocked}/>
      {issues.length>0&&!unchecked&&<Notice>
        <strong>{t('Kalender perlu diperbarui')}</strong>
        <ul className="cash-issues">{issues.map(issue=><li key={issue}>{t(issueNames[issue])}</li>)}</ul>
        <a className="action-link" href={'#'+calendarPath+'/jadwal'}>{t('Perbarui saldo dan jadwal')} <ArrowRight size={16} aria-hidden="true"/></a>
      </Notice>}
      {/* A shortfall measured from an unchecked balance contradicts the one thing asked above, so it waits. */}
      {!unchecked&&<Recovery result={content} {...{onAction,busy:blocked}}/>}
      <div className="journey-grid calendar-grid">
        <Timeline projection={content.projection} withBalance={!unchecked}/>
        <JourneyFollowUp title="Gunakan kalender" items={cashLinks}/>
      </div>
    </>}
    <div hidden={view!=='jadwal'}>
      <CashSettings key={JSON.stringify([settings,cashDraft])} {...{settings,issues,cashDraft,onAction}} today={content.today} busy={blocked} dedicated
        fromAccounts={content.balanceSource==='accounts'}/>
    </div>
    {view==='jadwal'&&<JourneyLinks items={[cashLinks[0]]}/>}
    <div hidden={view!=='beli'}>
      <PurchaseCheck key={JSON.stringify(initialPurchase??{})} result={content} {...{onAction,initialPurchase}} busy={blocked} dedicated/>
    </div>
    {view==='keputusan'&&(decisions.length===0?<Empty title="Belum ada keputusan tersimpan" body="Uji satu pengeluaran dulu, lalu simpan kalau ingin memasukkannya ke kalender."
      action={<a className="btn primary" href={'#'+calendarPath+'/beli'}>{t('Cek sebelum belanja')}</a>}/>
      :<Panel title="Komitmen dan pembayaran"><div className="cash-decisions">{decisions.toReversed().map(decision=>
        <SavedDecision key={decision.id} {...{decision,calendar:content.calendar,onAction,today:content.today,balanceDate:settings.balanceDate,
          horizon:content.projection.end,busy:blocked}}/>)}</div></Panel>)}
    {view==='klaim'&&<CashClaims claims={content.calendar.claims??[]} today={content.today} balanceDate={settings.balanceDate}
      {...{day,onAction,busy:blocked}}/>}
  </div>;
}
