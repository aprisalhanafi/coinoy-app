import { useState } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, Info, Sparkles } from 'lucide-react';
import { monthlyCommitment } from '../domain/decisions.js';
import { DEFAULT_PERSONA, PERSONAS, dreamCheck, monthlyPicture } from '../domain/money-questions.js';
import { durationText, GoalDuration, GoalNameField } from './goal-fields.jsx';
import { useCopy } from './i18n.jsx';
import { ChoicePills, Extras, Num } from './ui.jsx';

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

function InstallmentResult({ budget, payment, ownership }) {
  const { t, money } = useCopy();
  const title = 'Setelah pembelian';
  if (!budget) return <GoalResult title={title} tone="unknown" verdict="Lengkapi anggaran untuk cek angsuran"/>;
  if (payment === null) return <GoalResult title={title} tone={budget.flexibility<=0?'watch':'unknown'}
    verdict={budget.flexibility<=0?'Belum ada ruang untuk angsuran':'Cek ruang untuk angsuran'}
    label="Ruang untuk angsuran per bulan" amount={Math.max(0, budget.flexibility)}>
    <p>{t('Isi angsuran dari penawaran untuk melihat sisa uang setelah pembelian.')}</p>
  </GoalResult>;
  const verdict = budget.verdict === 'cash-deficit' ? 'Anggaran jadi minus'
    : budget.verdict === 'savings-change' ? 'Setoran perlu disesuaikan'
    : budget.flexibility === 0 ? 'Sisa bulanan pas di batas' : 'Masih ada sisa bulanan';
  return <GoalResult title={title} tone={budget.flexibility > 0 ? 'good' : budget.after < 0 ? 'bad' : 'watch'} verdict={verdict}
    label={budget.savingFloor > 0 ? 'Sisa setelah biaya dan setoran' : 'Sisa setelah biaya bulanan baru'}
    amount={budget.flexibility} rows={[
      ['Angsuran per bulan', money(payment)],
      ...(ownership > 0 ? [['Tambahan biaya bulanan', money(ownership)]] : []),
      ...(budget.savingFloor > 0 ? [['Setoran yang dijaga', money(budget.savingFloor)]] : []),
    ]}>
    <p>{t(ownership === null ? 'Dari anggaran saat ini. Tambahkan biaya pakai bila belum tercatat.' : 'Dihitung dari anggaran saat ini.')}</p>
  </GoalResult>;
}

export function DreamCard({ s, persona, openTarget, openOffer }) {
  const { t, money } = useCopy();
  const profile = PERSONAS[persona ?? DEFAULT_PERSONA];
  const [pick, setPick] = useState(profile.dreams[0][0]);
  const [drafts, setDrafts] = useState({});
  const preset = profile.dreams.find(([key]) => key === pick);
  const known = existingGoal(s, pick);
  const financed = pick === 'home' || pick === 'vehicle';
  const draft = drafts[pick] ?? {};
  const example = !Object.hasOwn(draft, 'amount') && known.amount == null && Boolean(preset?.[2]);
  const { name = '', payment = null, ownership = null, fees = known.fees || null } = draft;
  const amount = Object.hasOwn(draft, 'amount') ? draft.amount : known.amount ?? preset?.[2] ?? null;
  const months = Object.hasOwn(draft, 'months') ? draft.months : known.months ?? preset?.[3] ?? 12;
  const saved = Object.hasOwn(draft, 'saved') ? draft.saved : known.saved || null;
  const target = amount === null || (!financed && amount === 0) ? null : amount + (financed ? fees ?? 0 : 0);
  const savingFloor = s.plan.savingTarget ?? 0;
  const result = dreamCheck({ amount: target, months, saved, picture: monthlyPicture(s), savingFloor });
  const budget = financed ? monthlyCommitment(s, (payment ?? 0) + (ownership ?? 0), savingFloor) : null;
  const label = name.trim() || preset?.[1] || 'Target tabungan';
  const options = [...profile.dreams.map(([value, title]) => ({ value, label: title })), { value: 'other', label: 'Lainnya' }];
  const update = patch => setDrafts(all => ({ ...all, [pick]: { ...all[pick], ...patch } }));
  function reviewFinancing() {
    const mode = pick === 'home' ? 'home' : 'ev';
    if (openOffer && payment > 0) {
      openOffer({ label: t(label), terms: { kind: mode === 'home' ? 'home' : 'other', mode: 'fixed',
        down: amount, payment, fees: fees ?? 0, ownership: ownership ?? 0 } });
      return;
    }
    const financingDraft = {
      ...(amount !== null ? { downAmount: amount } : {}),
      ...(fees !== null ? { [mode + 'Fees']: fees } : {}),
      ...(ownership !== null ? { [mode + 'Running']: ownership, ...(mode === 'ev' ? { evSavings: 0 } : {}) } : {}),
    };
    openTarget('simulasi', 'sim-financing', { mode, financingDraft });
  }
  return <article className="money-card dream-card" id="money-dream" tabIndex={-1} aria-labelledby="dream-title">
    <header><h2 id="dream-title"><Sparkles size={17} aria-hidden="true"/>{t('Bisa nggak aku…?')}</h2></header>
    <ChoicePills label="Tujuan" hideLabel value={pick} onChange={setPick} items={options}/>
    {pick === 'other' && <GoalNameField value={name} onChange={name => update({ name })}/>}
    <div className="dream-amounts" key={'amounts-'+pick}>
      <div className="amount-hero"><Num label={financed ? 'Uang muka (DP)' : 'Butuh uang berapa?'}
        value={amount} onChange={amount => update({ amount })} example={50000000}
        hint={example ? 'Angka contoh. Ubah sesuai rencanamu.' : undefined}/></div>
      {financed
        ? <div className="amount-hero"><Num label="Angsuran per bulan (opsional)" value={payment}
          onChange={payment => update({ payment })} example={1500000}/></div>
        : <div className="amount-hero"><Num label="Sudah terkumpul (opsional)" value={saved}
          onChange={saved => update({ saved })} example={0}/></div>}
    </div>
    <GoalDuration key={'duration-'+pick} label={financed ? 'Kapan ingin membeli?' : undefined} value={months} onChange={months => update({ months })}/>
    {financed && <Extras key={'extra-'+pick} includes={['Sudah terkumpul', 'Biaya awal lain', 'Biaya pakai']}>
      <div className="form-grid">
        <Num label="Sudah terkumpul (opsional)" value={saved} onChange={saved => update({ saved })} example={0}/>
        <Num label="Biaya awal selain uang muka" value={fees} onChange={fees => update({ fees })} example={1500000}/>
        <Num label="Tambahan biaya bulanan" value={ownership} onChange={ownership => update({ ownership })} example={250000}
          hint="Isi biaya pakai yang belum masuk anggaran bulananmu."/>
      </div>
    </Extras>}
    <div className="goal-results" data-financed={financed} aria-live="polite">
      <SavingsResult {...{ result, months, financed }}/>
      {financed && <InstallmentResult {...{ budget, payment, ownership }}/>}
    </div>
    {savingFloor > 0 && !financed && result.perMonth > 0 &&
      <p className="muted small">{t('Setoran yang sudah dipilih sebesar {amount} per bulan tetap dijaga.', { amount: money(savingFloor) })}</p>}
    {financed ? <button type="button" className="quiet check-link" onClick={reviewFinancing}>
      {t(payment === null ? 'Hitung angsuran lebih rinci' : 'Cek penawaran lebih rinci')} <ArrowRight size={15} aria-hidden="true"/>
    </button> : target > 0 && months !== null && <button type="button" className="quiet check-link"
      onClick={() => openTarget('rencana', 'plan-goals', { goalDraft: { kind: pick, name: label, amount, months } })}>
      {t('Bawa ke rencana tabungan')} <ArrowRight size={15} aria-hidden="true"/>
    </button>}
  </article>;
}
