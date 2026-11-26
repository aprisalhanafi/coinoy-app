import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Check, CheckCircle2, CircleAlert, GraduationCap, House, Info, ListChecks, PiggyBank, Scale, Sparkles, X } from 'lucide-react';
import { DEFAULT_PERSONA, PERSONAS, customSplit, dreamCheck, emergencyRange, monthlyPicture, ruleCheck, splitFor, startSteps } from '../domain/money-questions.js';
import { useCopy } from './i18n.jsx';
import { useCountUp } from './motion.js';
import { ChoicePills, Num } from './ui.jsx';

export const personaIcons = { student: GraduationCap, worker: BriefcaseBusiness, family: House };

// Per-browser preferences. Each read and write is guarded so private mode still works for the visit.
function useStored(key, fallback, valid = () => true) {
  const [value, setValue] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(key) ?? 'null'); return saved !== null && valid(saved) ? saved : fallback; } catch { return fallback; }
  });
  function save(next) {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* keep it for this visit */ }
  }
  return [value, save];
}

export function usePersona() {
  const [persona, setPersona] = useState(() => {
    try { const saved = localStorage.getItem('coinoy-persona'); return Object.hasOwn(PERSONAS, saved ?? '') ? saved : null; } catch { return null; }
  });
  function choose(next) {
    setPersona(next);
    try { localStorage.setItem('coinoy-persona', next); } catch { /* private mode: keep it for this visit */ }
  }
  return [persona, choose];
}

const splitLabel = split => [split.needs, split.wants, split.save].map(part => Math.round(part * 100)).join('/');

// First visit: pick how Coinoy is used, with a way to compare the modes before choosing.
export function PersonaPicker({ onChange, onExplain }) {
  const { t } = useCopy();
  return <section className="persona-prompt" aria-labelledby="persona-title">
    <div className="persona-prompt-head">
      <div><h2 id="persona-title">{t('Kamu pakai Coinoy untuk…')}</h2>
        <p>{t('Pilih dari sumber uang utamamu. Patokan, contoh, dan fitur yang muncul ikut menyesuaikan.')}</p></div>
      <button type="button" className="quiet persona-explain" onClick={onExplain}><Info size={16} aria-hidden="true"/>{t('Bedanya apa?')}</button>
    </div>
    <div className="persona-cards">{Object.entries(PERSONAS).map(([key, profile]) => {
      const Icon = personaIcons[key];
      return <button key={key} type="button" className="persona-card" onClick={() => onChange(key)}>
        <span className="persona-icon"><Icon size={20} aria-hidden="true"/></span>
        <strong>{t(profile.label)}</strong><small>{t(profile.blurb)}</small>
      </button>;
    })}</div>
  </section>;
}

// What each mode is for, who it fits, and what changes. A sheet with three choices on top and the details of the one in focus.
export function PersonaGuide({ open, onClose, persona, onChoose }) {
  const { t } = useCopy();
  const dialog = useRef(null);
  const [viewing, setViewing] = useState(persona ?? DEFAULT_PERSONA);
  useEffect(() => {
    const node = dialog.current;
    if (open && !node.open) { setViewing(persona ?? DEFAULT_PERSONA); node.showModal(); }
    if (!open && node.open) node.close();
  }, [open, persona]);
  const profile = PERSONAS[viewing];
  const current = viewing === persona;
  return <dialog ref={dialog} className="feature-finder sheet persona-sheet" aria-labelledby="persona-guide-title" onClose={onClose}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="sheet-head">
      <div><h2 id="persona-guide-title">{t('Pakai Coinoy untuk apa?')}</h2>
        <p>{t('Pilih dari sumber uang utamamu. Bisa diganti kapan saja tanpa mengubah datamu.')}</p></div>
      <button type="button" className="sheet-close" aria-label={t('Tutup')} onClick={onClose}><X size={18} aria-hidden="true"/></button>
    </div>
    <div className="sheet-body">
      <div className="persona-tiles" role="radiogroup" aria-label={t('Mode')}>{Object.entries(PERSONAS).map(([key, item]) => {
        const Icon = personaIcons[key];
        return <button key={key} type="button" role="radio" aria-checked={viewing === key} className="persona-tile" onClick={() => setViewing(key)}>
          <span className="persona-icon"><Icon size={20} aria-hidden="true"/></span>
          <strong>{t(item.label)}</strong>
          {key === persona && <span className="persona-badge">{t('Dipakai')}</span>}
        </button>;
      })}</div>
      <section key={viewing} className="persona-detail" aria-live="polite">
        <p className="persona-lead">{t(profile.blurb)}</p>
        <div className="persona-columns">
          <div><h3>{t('Cocok kalau')}</h3><ul className="tick-list">{profile.fits.map(item => <li key={item}><Check size={15} aria-hidden="true"/>{t(item)}</li>)}</ul></div>
          <div><h3>{t('Yang muncul duluan')}</h3><ul className="tick-list">{profile.focus.map(item => <li key={item}><Check size={15} aria-hidden="true"/>{t(item)}</li>)}</ul></div>
        </div>
        <dl className="persona-stats">
          <div><dt>{t('Patokan pembagian')}</dt><dd>{splitLabel(profile.split)}<small>{t('kebutuhan / keinginan / tabungan')}</small></dd></div>
          <div><dt>{t('Dana darurat ideal')}</dt><dd>{t('{low}–{high}×', { low: profile.emergency[0], high: profile.emergency[1] })}<small>{t('pengeluaran bulanan')}</small></dd></div>
        </dl>
        {profile.hidden && <p className="persona-note">{t(profile.hidden)}</p>}
      </section>
    </div>
    <div className="sheet-foot">
      <p>{t('Kuliah sambil kerja dan gajimu yang paling besar? Pilih Penghasilan sendiri.')}</p>
      <button type="button" className="btn primary" disabled={current} onClick={() => { onChoose(viewing); onClose(); }}>
        {current ? <><Check size={16} aria-hidden="true"/>{t('Sedang dipakai')}</> : t('Pakai {mode}', { mode: t(profile.label) })}</button>
    </div>
  </dialog>;
}

function QuickStart({ picture, persona, quickSetup, busy }) {
  const { t } = useCopy();
  const profile = PERSONAS[persona ?? DEFAULT_PERSONA];
  const [income, setIncome] = useState(picture.income ?? null);
  const [spending, setSpending] = useState(null);
  const needsSpending = picture.state !== 'ok' && picture.state !== 'short';
  return <form className="money-quick" onSubmit={event => { event.preventDefault(); quickSetup(income, needsSpending ? spending : null); }}>
    <div className="money-quick-fields">
      <div className="amount-hero"><Num label={profile.income} value={income} onChange={setIncome} example={profile.incomeExample}/></div>
      {needsSpending && <div className="amount-hero"><Num label="Pengeluaran per bulan, kira-kira" value={spending} onChange={setSpending}
        example={profile.spendingExample} hint="Total makan, tempat tinggal, transport, dan tagihan. Rinciannya bisa nanti."/></div>}
    </div>
    <div className="check-actions">
      <button type="submit" className="btn check-primary" disabled={busy || !(income > 0) || (needsSpending && spending === null)}>
        {t('Hitung sisaku')} <ArrowRight size={16} aria-hidden="true"/></button>
    </div>
  </form>;
}

// Where income goes, as one ring: needs, wants, and what is left. The centre shows the share that stays.
function MoneyRing({ picture }) {
  const { t, percent } = useCopy();
  const base = Math.max(picture.income, picture.spending, 1);
  const parts = [
    { key: 'needs', label: 'Kebutuhan', value: picture.needs },
    { key: 'wants', label: 'Keinginan', value: picture.wants },
    { key: 'left', label: 'Sisa', value: Math.max(0, picture.left) },
  ];
  const radius = 54, length = 2 * Math.PI * radius, gap = 5;
  let start = 0;
  const arcs = parts.filter(part => part.value > 0).map(part => {
    const size = length * part.value / base;
    const arc = { ...part, dash: Math.max(0, size - gap), offset: -start };
    start += size;
    return arc;
  });
  const short = picture.left < 0;
  return <div className="money-ring-wrap">
    <figure className="money-ring" role="img"
      aria-label={parts.map(part => t(part.label) + ' ' + percent(part.value / Math.max(picture.income, 1))).join(', ')}>
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle className="money-ring-track" cx="66" cy="66" r={radius}/>
        {arcs.map((arc, index) => <circle key={arc.key} data-part={arc.key} cx="66" cy="66" r={radius}
          strokeDasharray={`${arc.dash} ${length}`} strokeDashoffset={arc.offset} style={{ '--delay': index * 120 + 'ms', '--length': length }}/>)}
      </svg>
      <figcaption><strong>{short ? '−' : ''}{percent(Math.abs(picture.left) / Math.max(picture.income, 1))}</strong>
        <span>{t(short ? 'kurang' : 'tersisa')}</span></figcaption>
    </figure>
    <ul className="money-ring-legend">{parts.map(part => <li key={part.key} data-part={part.key}>
      <span>{t(part.label)}</span><strong>{percent(part.value / Math.max(picture.income, 1))}</strong></li>)}</ul>
  </div>;
}

// Question 1, as the visual centre of Beranda: how much is left each month.
export function MonthlyHero({ s, persona, quickSetup, busy, openTarget }) {
  const { t, money, percent } = useCopy();
  const picture = monthlyPicture(s);
  const profile = PERSONAS[persona ?? DEFAULT_PERSONA];
  const ready = picture.state === 'ok' || picture.state === 'short';
  const shown = useCountUp(Math.abs(picture.left ?? 0));
  const tone = !ready ? 'unknown' : picture.left < 0 ? 'bad' : picture.saveRatio + 1e-9 < profile.split.save ? 'watch' : 'good';
  const word = { unknown: 'Belum diisi', bad: 'Kurang', watch: 'Bisa lebih baik', good: 'Sehat' }[tone];
  const Mark = tone === 'good' ? CheckCircle2 : CircleAlert;
  return <article className="check-card check-runway money-hero" id="money-monthly" data-guide="plan-health" aria-labelledby="money-title">
    <header><h2 id="money-title"><PiggyBank size={17} aria-hidden="true"/>{t('Sisa uangku tiap bulan berapa?')}</h2>
      <span className="check-tone" data-tone={tone}><Mark size={14} strokeWidth={2.2} aria-hidden="true"/>{t(word)}</span></header>
    {!ready ? <div className="check-main">
      <h3>{t(picture.state === 'no-income' ? 'Isi dua angka, sisanya Coinoy yang hitung' : 'Tinggal satu angka lagi')}</h3>
      <p className="check-note">{t('Langsung kelihatan sisa uangmu tiap bulan, berapa yang bisa ditabung, dan tujuan apa yang terjangkau.')}</p>
      <QuickStart {...{ picture, persona, quickSetup, busy }}/>
    </div> : <div className="money-hero-body">
      <div className="money-hero-main">
        <p className="check-figure"><strong>{picture.left < 0 ? '−' : ''}{money(shown)}</strong><span>{t('/bulan')}</span></p>
        <p className="money-hero-note">{picture.left < 0
          ? t('Pengeluaran {spending} lebih besar dari uang masuk {income}.', { spending: money(picture.spending), income: money(picture.income) })
          : t('Dari uang masuk {income}. Patokanmu: sisihkan minimal {goal}.', { income: money(picture.income), goal: percent(profile.split.save) })}</p>
        <div className="check-actions">
          <button type="button" className="btn check-primary" onClick={() => openTarget('rencana', 'plan-budget')}>{t('Rinci pengeluaran')}</button>
          <button type="button" className="quiet check-quiet" onClick={() => document.getElementById('money-dream')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            {t('Bisa nggak aku…?')} <ArrowRight size={16} aria-hidden="true"/></button>
        </div>
      </div>
      <MoneyRing picture={picture}/>
    </div>}
  </article>;
}

// The few steps that matter most for this mode, ticked off from the data already entered.
export function StartSteps({ persona, facts, onGo }) {
  const { t } = useCopy();
  if (!persona) return null;
  const steps = startSteps(persona, facts);
  const done = steps.filter(step => step.done).length;
  if (!steps.length || done === steps.length) return null;
  const next = steps.find(step => !step.done);
  return <article className="money-card start-steps" aria-labelledby="start-title">
    <header className="start-head"><h2 id="start-title"><ListChecks size={17} aria-hidden="true"/>{t('Mulai dari sini')}</h2>
      <span className="start-count">{t('{done} dari {total} selesai', { done, total: steps.length })}</span></header>
    <div className="start-track" aria-hidden="true"><span style={{ '--progress': done / steps.length }}/></div>
    <ol className="start-list">{steps.map((step, index) => <li key={step.id} data-done={step.done} data-next={step === next}>
      <span className="start-mark">{step.done ? <Check size={14} strokeWidth={2.6} aria-hidden="true"/> : index + 1}</span>
      <span className="start-label">{t(step.label, step.values)}{step.done && <span className="visually-hidden"> ({t('selesai')})</span>}</span>
      {!step.done && <button type="button" className={step === next ? 'btn primary' : 'quiet'} onClick={() => onGo(step.go)}>
        {t(step === next ? 'Mulai' : 'Buka')} <ArrowRight size={15} aria-hidden="true"/></button>}
    </li>)}</ol>
  </article>;
}

function RuleBars({ check }) {
  const { t, money, percent } = useCopy();
  return <ul className="rule-bars">{check.rows.map(row => <li key={row.key} data-ok={row.ok}>
    <div className="rule-bar-head"><span>{t(row.label)}</span>
      <span><strong>{percent(row.share)}</strong> · {t(row.limit ? 'maks {goal}' : 'min {goal}', { goal: percent(row.goal) })}</span></div>
    <div className="rule-track" aria-hidden="true"><span style={{ '--fill': Math.min(1, row.share) }}/><i style={{ '--mark': row.goal }}/></div>
    <small>{money(row.actual)}{row.ok ? '' : ' · ' + t(row.limit ? 'lebih {amount}' : 'kurang {amount}', { amount: money(Math.abs(row.actual - row.target)) })}</small>
  </li>)}</ul>;
}

function SplitSliders({ value, onChange }) {
  const { t } = useCopy();
  const split = customSplit(value);
  const pct = part => Math.round(part * 100);
  const set = patch => onChange({ needs: pct(split.needs), save: pct(split.save), ...patch });
  return <div className="split-sliders">
    {[['needs', 'Kebutuhan'], ['save', 'Tabungan']].map(([key, label]) => <label key={key} className="split-slider">
      <span>{t(label)} <strong>{pct(split[key])}%</strong></span>
      <input type="range" min={0} max={key === 'needs' ? 90 : 100 - pct(split.needs)} step={5} value={pct(split[key])}
        onChange={event => set({ [key]: Number(event.target.value) })}/>
    </label>)}
    <p className="split-rest">{t('Keinginan')} <strong>{pct(split.wants)}%</strong> <span>{t('(sisanya otomatis)')}</span></p>
  </div>;
}

// Question 2: how should the money be split? A recommendation for this mode, the common rule, or the person's own split.
export function SplitCard({ s, persona }) {
  const { t, money, percent } = useCopy();
  const [choice, setChoice] = useStored('coinoy-split', 'recommended', value => ['recommended', '50/30/20', 'custom'].includes(value));
  const [custom, setCustom] = useStored('coinoy-split-custom', { needs: 50, save: 20 }, value => typeof value === 'object');
  const picture = monthlyPicture(s);
  if (picture.state !== 'ok' && picture.state !== 'short') return null;
  const recommended = splitLabel(PERSONAS[persona ?? DEFAULT_PERSONA].split);
  // When the recommendation already is 50/30/20, offering both would be the same button twice.
  const options = [{ value: 'recommended', label: t('Rekomendasi') + ' ' + recommended },
    ...(recommended === '50/30/20' ? [] : [{ value: '50/30/20', label: '50/30/20' }]), { value: 'custom', label: 'Atur sendiri' }];
  const active = options.some(option => option.value === choice) ? choice : 'recommended';
  const split = splitFor(active, persona ?? DEFAULT_PERSONA, custom);
  const check = ruleCheck(picture, split);
  const range = emergencyRange(picture, persona ?? DEFAULT_PERSONA);
  if (!check) return null;
  const advice = check.fits ? t('Pembagianmu sudah pas. Pertahankan, lalu arahkan sisanya ke tujuan.')
    : check.biggest?.key === 'needs' ? t(active === 'custom'
      ? 'Kebutuhan pokokmu {amount} di atas pembagianmu. Cek tempat tinggal dan transport, atau cari tambahan pemasukan.'
      : 'Kebutuhan pokokmu {amount} di atas patokan. Cek tempat tinggal dan transport. Kalau memang sulit ditekan, pilih Atur sendiri supaya patokannya realistis.', { amount: money(check.biggest.excess) })
    : check.biggest ? t('Kurangi {label} sekitar {amount} per bulan supaya bisa menabung {save}.',
      { label: t(check.biggest.label).toLowerCase(), amount: money(check.biggest.excess), save: money(check.saveTarget) })
    : t('Sisihkan {save} per bulan ({ratio}) begitu uang masuk, sebelum dipakai yang lain.', { save: money(check.saveTarget), ratio: percent(split.save) });
  return <article className="money-card split-card" id="money-split" aria-labelledby="split-title">
    <header><h2 id="split-title"><Scale size={17} aria-hidden="true"/>{t('Idealnya dibagi berapa?')}</h2></header>
    <ChoicePills label="Patokan" hideLabel value={active} onChange={setChoice} items={options}/>
    <p className="split-note">{t(split.note)}</p>
    {active === 'custom' && <SplitSliders value={custom} onChange={setCustom}/>}
    <RuleBars check={check}/>
    <p className={'money-advice ' + (check.fits ? 'is-good' : 'is-watch')}>
      {check.fits ? <CheckCircle2 size={17} aria-hidden="true"/> : <CircleAlert size={17} aria-hidden="true"/>}<span>{advice}</span></p>
    <dl className="split-facts">
      {range && <div><dt>{t('Dana darurat ideal')}</dt>
        <dd><strong>{money(range.from)}–{money(range.to)}</strong><small>{t('{low}–{high}× pengeluaran bulanan', { low: range.low, high: range.high })}</small></dd></div>}
      {check.debt && <div data-ok={check.debt.ok}><dt>{t('Cicilan')}</dt>
        <dd><strong>{percent(check.debt.share)}</strong><small>{t(check.debt.ok ? 'Aman, di bawah batas {limit} dari uang masuk' : 'Di atas batas aman {limit} dari uang masuk', { limit: percent(check.debt.limit) })}</small></dd></div>}
    </dl>
  </article>;
}

const durations = [6, 12, 24, 36, 60];

// Question 3: can I afford a wedding, a house, a car... and what would it take?
export function DreamCard({ s, persona, openTarget }) {
  const { t, money } = useCopy();
  const profile = PERSONAS[persona ?? DEFAULT_PERSONA];
  const [pick, setPick] = useState(profile.dreams[0][0]);
  const preset = profile.dreams.find(([key]) => key === pick);
  const [amount, setAmount] = useState(preset?.[2] ?? null);
  const [months, setMonths] = useState(preset?.[3] ?? 12);
  const [saved, setSaved] = useState(null);
  const picture = monthlyPicture(s);
  const result = dreamCheck({ amount, months, saved: saved ?? 0, picture });
  const options = [...profile.dreams.map(([value, label]) => ({ value, label })), { value: 'other', label: 'Lainnya' }];
  function choose(value) {
    setPick(value);
    const next = profile.dreams.find(([key]) => key === value);
    if (next) { setAmount(next[2]); setMonths(next[3]); }
  }
  const span = count => count < 12 ? t('{n} bulan', { n: count }) : count % 12 === 0 ? t('{n} tahun', { n: count / 12 })
    : t('{y} tahun {m} bulan', { y: Math.floor(count / 12), m: count % 12 });
  const years = span(months);
  return <article className="money-card dream-card" id="money-dream" aria-labelledby="dream-title">
    <header><h2 id="dream-title"><Sparkles size={17} aria-hidden="true"/>{t('Bisa nggak aku…?')}</h2></header>
    <ChoicePills label="Tujuan" hideLabel value={pick} onChange={choose} items={options}/>
    <div className="dream-amounts">
      <div className="amount-hero"><Num label="Butuh uang berapa?" value={amount} onChange={setAmount} example={50000000}
        hint={['home', 'vehicle'].includes(pick) ? 'Untuk rumah atau kendaraan, isi uang mukanya (DP), biasanya 10–30% dari harga.' : undefined}/></div>
      <div className="amount-hero"><Num label="Sudah terkumpul (opsional)" value={saved} onChange={setSaved} example={0}/></div>
    </div>
    <div className="dream-fields">
      <ChoicePills label="Dalam berapa lama?" value={months} onChange={setMonths}
        items={durations.map(value => ({ value, label: value % 12 === 0 ? t('{n} thn', { n: value / 12 }) : t('{n} bln', { n: value }) }))}/>
    </div>
    <div className="dream-answer" aria-live="polite" data-state={result.state}>
      {result.state === 'needs-plan' && <p>{t('Isi uang masuk dan pengeluaran di kartu atas dulu, lalu jawabannya muncul di sini.')}</p>}
      {result.state === 'incomplete' && <p>{t('Isi jumlah dan waktunya.')}</p>}
      {result.state === 'ready' && <p><strong>{t('Bisa sekarang.')}</strong> {t('Uang yang terkumpul sudah cukup.')}</p>}
      {result.state === 'yes' && <>
        <p className="dream-verdict"><CheckCircle2 size={18} aria-hidden="true"/><strong>{t('Bisa dalam {time}.', { time: years })}</strong></p>
        <p>{t('Sisihkan {amount} per bulan. Masih tersisa {left} tiap bulan untuk yang lain.', { amount: money(result.perMonth), left: money(result.leftover) })}</p>
      </>}
      {result.state === 'not-yet' && <>
        <p className="dream-verdict"><CircleAlert size={18} aria-hidden="true"/><strong>{t('Belum cukup kalau {time}.', { time: years })}</strong></p>
        <p>{t('Perlu {need} per bulan, sedangkan sisamu sekarang {spare}.', { need: money(result.perMonth), spare: money(result.spare) })}</p>
        <ul className="dream-options">
          {result.monthsAtSpare && <li>{t('Dengan sisa sekarang, tercapai dalam sekitar {time}.', { time: span(result.monthsAtSpare) })}</li>}
          <li>{t('Atau butuh uang masuk sekitar {amount} per bulan.', { amount: money(result.incomeNeeded) })}</li>
          <li>{t('Atau kurangi pengeluaran {amount} per bulan.', { amount: money(result.trim) })}</li>
        </ul>
      </>}
    </div>
    {['yes', 'not-yet'].includes(result.state) && <button type="button" className="quiet check-link" onClick={() => openTarget('rencana', 'plan-goals')}>
      {t('Jadikan tujuan tabungan')} <ArrowRight size={15} aria-hidden="true"/></button>}
  </article>;
}
