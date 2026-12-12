import { useState } from 'react';
import { ArrowRight, ArrowUpRight, CheckCircle2, CircleAlert, Info, Scale, Sparkles } from 'lucide-react';
import { jakartaDate } from '../domain/cash-calendar.js';
import { estimateFinancing, financingDraft, financingExamples, financingSource, financingYears } from '../domain/financing-preview.js';
import { DEFAULT_PERSONA, PERSONAS, dreamCheck, monthlyPicture } from '../domain/money-questions.js';
import { monthAfter } from '../domain/preview/values.js';
import { PaymentTiming, paymentDateRows } from './financing-fields.jsx';
import { durationText, GoalDuration, GoalNameField } from './goal-fields.jsx';
import { useCopy } from './i18n.jsx';
import { ChoicePills, Details, Extras, Num } from './ui.jsx';

function existingGoal(s, pick) {
  if (pick === 'emergency') return { amount: s.targets.emergency, saved: s.emergencyBalance };
  if (pick === 'wedding' && (!s.plan.goalName || /^(dana )?nikah$/i.test(s.plan.goalName))) {
    return { amount: s.plan.weddingPrice, months: s.plan.weddingMonths, saved: s.start.wedding };
  }
  const kind = pick === 'vehicle' ? 'ev' : pick === 'home' ? 'home' : null;
  if (!kind) return {};
  const price = s.plan[kind + 'Price'];
  const down = s.plan[kind + 'Down'];
  if (!price || down === null) return {};
  return { amount: Math.round(price * down / 100), saved: s.start[kind], fees: s.plan[kind + 'Fees'] };
}

function GoalResult({ title, tone, verdict, label, amount, rows = [], children }) {
  const { t, money } = useCopy();
  const Icon = tone === 'good' ? CheckCircle2 : tone === 'unknown' ? Info : CircleAlert;
  return <section className="decision-result goal-result" data-tone={tone}>
    {title && <p className="goal-result-label">{t(title)}</p>}
    <h3 className="decision-verdict"><Icon size={17} aria-hidden="true"/>{t(verdict)}</h3>
    {Number.isFinite(amount) && <dl className="decision-metric">
      <dt>{t(label)}</dt><dd>{money(amount)}</dd>
    </dl>}
    {rows.length > 0 && <dl className="decision-breakdown">
      {rows.map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}
    </dl>}
    {children}
  </section>;
}

function SavingsResult({ result, months, financed }) {
  const { t, money } = useCopy();
  const time = months === null ? '' : durationText(t, months);
  const title = financed ? 'Menyiapkan uang muka' : undefined;
  if (result.state === 'incomplete') return <GoalResult title={title} tone="unknown" verdict="Isi jumlah dan jangka waktu"/>;
  if (result.state === 'ready') return <GoalResult title={title} tone="good"
    verdict={financed ? 'Uang muka sudah terkumpul' : 'Dana sudah terkumpul'}/>;
  if (result.state === 'needs-plan') return <GoalResult title={title} tone="unknown"
    verdict="Cek dengan anggaranmu" label="Setoran yang dibutuhkan per bulan" amount={result.perMonth}>
    <p>{t('Isi pemasukan dan pengeluaran di atas untuk melihat apakah setoran ini muat.')}</p>
  </GoalResult>;
  const fits = result.state === 'yes';
  const rows = fits ? [['Sisa setelah menabung', money(result.leftover)]]
    : [
        ['Kurang per bulan', money(result.gap)],
        ...(result.monthsAtSpare ? [['Waktu dengan sisa sekarang', durationText(t, result.monthsAtSpare)]] : []),
        ['Pemasukan bulanan yang dibutuhkan', money(result.incomeNeeded)],
      ];
  return <GoalResult title={title} tone={fits && result.leftover > 0 ? 'good' : 'watch'}
    verdict={t(fits ? 'Bisa dalam {time}' : 'Belum cukup dalam {time}', { time })}
    label="Setoran per bulan" amount={result.perMonth} rows={rows}/>;
}

function InstallmentResult({terms, running}) {
  const { t, money, locale, percent } = useCopy();
  const title = 'Setelah pembelian';
  if (!terms) return <GoalResult title={title} tone="unknown" verdict="Periksa harga, tenor, bunga, dan tanggal cicilan"/>;
  const {budget,payment,later}=terms;
  const verdict = !budget?'Lengkapi anggaran untuk cek angsuran':budget.verdict === 'cash-deficit' ? 'Anggaran jadi minus'
    : budget.verdict === 'savings-change' ? 'Setoran perlu disesuaikan'
    : terms.ratioOver ? 'Cicilan melebihi batas rencanamu'
    : budget.flexibility === 0 ? 'Sisa bulanan pas di batas' : 'Masih ada sisa bulanan';
  return <GoalResult title={title} tone={!budget?'unknown':budget.after<0?'bad':budget.flexibility>0&&!terms.ratioOver?'good':'watch'} verdict={verdict}
    label={budget?(budget.savingFloor>0?'Sisa setelah biaya dan setoran':'Sisa setelah biaya bulanan baru'):'Perkiraan angsuran per bulan'}
    amount={budget?.flexibility??payment} rows={[
      ...(budget?[['Perkiraan angsuran per bulan',money(payment)]]:[]),
      ...(later!==null?[['Cicilan setelah perubahan bunga',money(later)]]:[]),
      ...(running!==null?[['Perubahan biaya pakai per bulan',money(running)]]:[]),
      ...(budget?.savingFloor>0?[['Setoran yang dijaga',money(budget.savingFloor)]]:[]),
      ...(terms.debtRatio!==null&&budget?[['Porsi cicilan dari pemasukan',percent(terms.debtRatio)]]:[]),
      ...paymentDateRows(terms,locale),
      ['Total harga, biaya awal, dan bunga',money(terms.totalPaid)],
    ]}>
    <p>{t(later!==null?'Cek sisa uang memakai cicilan yang paling tinggi.':'Dihitung dari anggaran saat ini.')}</p>
    {running===null&&<p>{t('Tambahkan biaya pakai yang belum masuk anggaran.')}</p>}
  </GoalResult>;
}

function FinancingFields({kind,values,months,update,today,saved}) {
  const {t,money}=useCopy();
  const buyOn=months?monthAfter(today,months):null;
  const example=financingExamples[kind];
  return <>
    <div className="dream-amounts">
      <div className="amount-hero"><Num label={kind==='ev'?'Harga kendaraan':'Harga rumah'} value={values.price}
        onChange={price=>update({price})} example={example.price}/></div>
      <div className="amount-hero"><Num label="Uang muka (DP)" value={values.down} onChange={down=>update({down})} unit="%" integer={false}
        hint={values.price>0&&values.down>=0&&values.down<=100?t('Setara {amount}',{amount:money(Math.round(values.price*values.down/100))}):undefined}
        example={20}/></div>
      <Num label="Tenor cicilan" value={values.years} onChange={years=>update({years})} unit="tahun" example={example.years}
        error={values.years!==null&&(values.years<1||values.years>financingYears[kind])?'Tenor di luar rentang simulasi.':undefined}/>
      <Num label={kind==='ev'?'Bunga flat per tahun':'Bunga efektif awal per tahun'} value={values.rate} onChange={rate=>update({rate})} unit="%" integer={false} example={example.rate}/>
    </div>
    <p className="muted small">{t('Pakai angka contoh atau ganti dengan ketentuan dari penawaranmu.')} <a href={financingSource[kind]} target="_blank" rel="noreferrer">
      {t('Lihat ketentuan bank')} <ArrowUpRight size={13} aria-hidden="true"/></a></p>
    <Extras includes={kind==='home'?['Bunga setelah masa awal','Jatuh tempo','Biaya lain']:['Jatuh tempo','Sudah terkumpul','Biaya lain']}>
      <div className="form-grid">
        {kind==='home'&&<>
          <Num label="Masa bunga awal" value={values.fixedYears} onChange={fixedYears=>update({fixedYears})} unit="tahun" example={3}
            hint="Isi 0 untuk bunga yang sama sepanjang tenor."/>
          {values.fixedYears>0&&values.fixedYears<values.years&&<Num label="Bunga setelah masa awal" value={values.floatingRate}
            onChange={floatingRate=>update({floatingRate})} unit="%" integer={false} example={11}/>}
        </>}
        <Num label="Sudah terkumpul (opsional)" value={saved} onChange={saved=>update({saved})} example={0}/>
        <Num label="Biaya awal selain uang muka" value={values.fees} onChange={fees=>update({fees})} example={1500000}/>
        <Num label="Tambahan biaya bulanan" value={values.running} onChange={running=>update({running})} example={250000}
          signedValue hint="Isi selisih biaya pakai yang belum masuk anggaran."/>
      </div>
      {values.down<100&&<PaymentTiming {...{buyOn,update}} firstDue={values.firstDue} prepaid={values.prepaid}/>}
    </Extras>
  </>;
}

export function DreamCard({ s, persona, openTarget, buyHref }) {
  const { t, money } = useCopy();
  const profile = PERSONAS[persona ?? DEFAULT_PERSONA];
  const [pick, setPick] = useState(profile.dreams[0][0]);
  const [drafts, setDrafts] = useState({});
  const preset = profile.dreams.find(([key]) => key === pick);
  const known = existingGoal(s, pick);
  const financed = pick === 'home' || pick === 'vehicle';
  const draft = drafts[pick] ?? {};
  const example = !Object.hasOwn(draft, 'amount') && known.amount == null && Boolean(preset?.[2]);
  const { name = '' } = draft;
  const amount = Object.hasOwn(draft, 'amount') ? draft.amount : known.amount ?? preset?.[2] ?? null;
  const months = Object.hasOwn(draft, 'months') ? draft.months : known.months ?? preset?.[3] ?? 12;
  const saved = Object.hasOwn(draft, 'saved') ? draft.saved : known.saved || null;
  const kind=pick==='home'?'home':'ev';
  const now=jakartaDate();
  const values=financed?{...financingDraft(s,kind),...draft}:null;
  const terms=financed?estimateFinancing(s,kind,values,{today:now,months}):null;
  const target=financed?terms?.upfront??null:amount>0?amount:null;
  const savingFloor = s.plan.savingTarget ?? 0;
  const result = dreamCheck({ amount: target, months, saved, picture: monthlyPicture(s), savingFloor });
  const label = name.trim() || preset?.[1] || 'Target tabungan';
  const options = [...profile.dreams.map(([value, title]) => ({ value, label: title })), { value: 'other', label: 'Lainnya' }];
  const update = patch => setDrafts(all => ({ ...all, [pick]: { ...all[pick], ...patch } }));
  // Example figures only show what to fill in; a verdict such as "Not enough" waits until the person enters their own.
  const untouched = !drafts[pick] && known.amount == null && !(financed && s.plan[kind+'Price'] > 0);
  return <article className="money-card dream-card" id="money-dream" tabIndex={-1} aria-labelledby="dream-title">
    <header className="dream-head"><h2 id="dream-title"><Sparkles size={17} aria-hidden="true"/>{t('Bisa nggak aku…?')}</h2>
      {buyHref&&<a className="action-link dream-buy" href={buyHref}><Scale size={15} aria-hidden="true"/>{t('Tunai atau cicil?')}</a>}</header>
    <ChoicePills label="Tujuan" hideLabel value={pick} onChange={setPick} items={options}/>
    {pick === 'other' && <GoalNameField value={name} onChange={name => update({ name })}/>}
    {financed?<FinancingFields key={pick} {...{kind,values,months,update,saved}} today={now}/>:<div className="dream-amounts" key={'amounts-'+pick}>
      <div className="amount-hero"><Num label="Butuh uang berapa?" value={amount} onChange={amount=>update({amount})}
        example={50000000} hint={example?'Angka contoh. Ubah sesuai rencanamu.':undefined}/></div>
      <div className="amount-hero"><Num label="Sudah terkumpul (opsional)" value={saved} onChange={saved=>update({saved})} example={0}/></div>
    </div>}
    <GoalDuration key={'duration-'+pick} label={financed ? 'Seberapa lama menyiapkan dana awal?' : undefined} value={months}
      onChange={months=>update({months,firstDue:null})}/>
    {untouched?<p className="goal-example-note"><Info size={15} aria-hidden="true"/>
      {t('Angka di atas masih contoh. Ganti dengan angkamu sendiri untuk melihat bisa atau tidaknya.')}</p>:
    <div className="goal-results" data-financed={financed} aria-live="polite">
      <SavingsResult {...{ result, months, financed }}/>
      {financed && <InstallmentResult terms={terms} running={values.running}/>}
    </div>}
    {financed&&terms&&<Details title="Rincian dana awal" description={money(terms.upfront)}>
      <dl className="decision-breakdown">
        {[['Uang muka (DP)',terms.down],['Biaya awal selain uang muka',terms.fees],
          ...(terms.advance>0?[['Cicilan yang dibayar di muka',terms.advance]]:[])].map(([key,value])=>
          <div key={key}><dt>{t(key)}</dt><dd>{money(value)}</dd></div>)}
      </dl>
    </Details>}
    {!untouched&&financed&&terms?.maximumPrice>0&&<div className="check-actions">
      <button type="button" className="btn secondary" onClick={()=>update({price:terms.maximumPrice})}>
        {t('Uji harga {amount}',{amount:money(terms.maximumPrice)})}</button>
      {terms.neededDown>values.down&&<button type="button" className="quiet" onClick={()=>update({down:terms.neededDown})}>
        {t('Uji DP {amount}%',{amount:terms.neededDown})}</button>}
    </div>}
    {!untouched&&financed&&terms?.maximumPrice===0&&<p className="muted small">{t('Tunda pembiayaan sampai ada ruang untuk cicilan.')}</p>}
    {!untouched && savingFloor > 0 && !financed && result.perMonth > 0 &&
      <p className="muted small">{t('Setoran yang sudah dipilih sebesar {amount} per bulan tetap dijaga.', { amount: money(savingFloor) })}</p>}
    {financed ? terms&&<button type="button" className="quiet check-link" onClick={()=>
      openTarget('simulasi','sim-financing',{mode:kind,financingDraft:{...terms.config,buyOn:terms.buyOn,
        prepaid:values.prepaid,firstDue:values.firstDue}})}>
      {t('Buka rincian pembiayaan')} <ArrowRight size={15} aria-hidden="true"/>
    </button> : target > 0 && months !== null && <button type="button" className="quiet check-link"
      onClick={() => openTarget('rencana', 'plan-goals', { goalDraft: { kind: pick, name: label, amount, months } })}>
      {t('Bawa ke rencana tabungan')} <ArrowRight size={15} aria-hidden="true"/>
    </button>}
  </article>;
}
