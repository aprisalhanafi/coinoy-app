import { useEffect, useRef, useState } from 'react';
import { GraduationCap, Hammer, Laptop, Pencil, Store } from 'lucide-react';
import { GOAL_MONTH_LIMIT, goalDurationMonths } from '../domain/money-questions.js';
import { useCopy } from './i18n.jsx';
import { ChoicePills, Num, TextField } from './ui.jsx';

const goalSuggestions = [
  { value: 'Dana pendidikan', label: 'Dana pendidikan', Icon: GraduationCap },
  { value: 'Laptop baru', label: 'Laptop baru', Icon: Laptop },
  { value: 'Modal usaha', label: 'Modal usaha', Icon: Store },
  { value: 'Renovasi rumah', label: 'Renovasi rumah', Icon: Hammer },
  { value: 'custom', label: 'Tulis sendiri', Icon: Pencil },
];

export function GoalNameField({ value, onChange }) {
  const [writing, setWriting] = useState(false);
  const match = value && goalSuggestions.some(item => item.value === value);
  const custom = writing || Boolean(value && !match);
  return <div className="goal-fields">
    <ChoicePills label="Contoh tujuan" value={custom ? 'custom' : value} items={goalSuggestions}
      onChange={name => {
        setWriting(name === 'custom');
        if (name !== 'custom') onChange(name);
      }}/>
    {custom && <TextField label="Nama target" value={value} placeholder="Contoh Dana pendidikan" onChange={onChange}/>}
  </div>;
}

const goalPresets = [6, 12, 24, 36, 60];
const durationUnits = [{ value: 'months', label: 'Bulan' }, { value: 'years', label: 'Tahun' }];

export function durationText(t, months) {
  if (months < 12) return t('{n} bulan', { n: months });
  if (months % 12 === 0) return t('{n} tahun', { n: months / 12 });
  return t('{y} tahun {m} bulan', { y: Math.floor(months / 12), m: months % 12 });
}

function durationEntry(months) {
  return months > 0 && months % 12 === 0
    ? { unit: 'years', amount: months / 12 }
    : { unit: 'months', amount: months ?? null };
}

export function GoalDuration({ label = 'Dalam berapa lama?', value, onChange, presets = goalPresets }) {
  const { t } = useCopy();
  const [entry, setEntry] = useState(null);
  const customField = useRef(null);
  const showField = useRef(false);
  const custom = entry !== null || (value != null && !presets.includes(value));
  const { unit, amount } = entry ?? durationEntry(value);
  const max = unit === 'years' ? GOAL_MONTH_LIMIT / 12 : GOAL_MONTH_LIMIT;
  const error = custom && amount !== null && goalDurationMonths(amount, unit) === null
    ? t('Isi angka 1–{max} {unit}.', { max, unit: t(unit === 'years' ? 'tahun' : 'bulan') }) : undefined;

  useEffect(() => {
    if (!showField.current) return;
    showField.current = false;
    customField.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [custom]);

  function change(nextAmount, nextUnit) {
    const months = goalDurationMonths(nextAmount, nextUnit);
    setEntry({ amount: nextAmount, unit: nextUnit });
    onChange(months, { invalid: nextAmount !== null && months === null });
  }

  return <div className="goal-fields goal-duration">
    <ChoicePills label={label} value={custom ? 'custom' : value}
      items={[
        ...presets.map(months => ({
          value: months,
          label: months % 12 === 0 ? t('{n} thn', { n: months / 12 }) : t('{n} bln', { n: months }),
        })),
        { value: 'custom', label: 'Atur sendiri' },
      ]}
      onChange={choice => {
        if (choice === 'custom') {
          showField.current = true;
          setEntry(durationEntry(value));
        } else {
          setEntry(null);
          onChange(choice);
        }
      }}/>
    {custom && <div className="goal-duration-custom" ref={customField}>
      <Num label={unit === 'years' ? 'Jumlah tahun' : 'Jumlah bulan'} unit="" value={amount}
        example={unit === 'years' ? 2 : 18} error={error} onChange={next => change(next, unit)}/>
      <ChoicePills label="Satuan waktu" value={unit} items={durationUnits} onChange={next => {
        const months = goalDurationMonths(amount, unit);
        change(next === 'months' ? months : months !== null && months % 12 === 0 ? months / 12 : null, next);
      }}/>
    </div>}
  </div>;
}
