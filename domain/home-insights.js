// Answers the three questions the home screen leads with:
// 1. Will my cash last until payday?  2. Is this month's plan healthy?  3. Are my goals on schedule?
import { currentMonth } from './finance.js';

const DAY = 86400000;
const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);

export function addMonths(period, count) {
  const [year, month] = period.split('-').map(Number);
  const index = year * 12 + month - 1 + count;
  return Math.floor(index / 12) + '-' + String(index % 12 + 1).padStart(2, '0');
}

// `projection` is the cash calendar projection returned by /api/cash-calendar.
export function paydayRunway(projection, today) {
  if (!projection || projection.opening === null || projection.issues?.includes('balance-missing')) return { state: 'setup' };
  const reserve = projection.reserve ?? 0;
  const payday = projection.income?.[0] ?? null;
  const until = payday?.date ?? projection.end;
  let lowest = projection.opening, lowestDate = today;
  for (const row of projection.rows ?? []) {
    if (row.date >= until) break;
    if (row.balance < lowest) { lowest = row.balance; lowestDate = row.date; }
  }
  const days = Math.max(1, daysBetween(today, until));
  const spendable = Math.max(0, lowest - reserve);
  // Nothing left to spend is never "safe", even when the balance does not go below zero.
  const status = lowest < 0 ? 'short' : lowest < reserve || spendable <= 0 ? 'tight' : 'safe';
  return {
    state: payday ? 'ready' : 'no-payday', status, payday, days, until,
    lowest, lowestDate, reserve, spendable, perDay: Math.floor(spendable / days),
    shortfall: Math.max(0, reserve - lowest),
    stale: Boolean(projection.issues?.includes('balance-old')),
    unconfirmed: Boolean(projection.issues?.includes('schedule-unconfirmed')),
    reserveMissing: Boolean(projection.issues?.includes('reserve-missing')),
    // A balance of exactly zero is far more often "not updated yet" than a truly empty account, so it asks for an
    // update instead of raising an alarm.
    balanceZero: projection.opening === 0,
  };
}

// Plan-only fallback when the cash calendar is not available: what the budget allows per day for flexible spending.
export function flexibleDaily(s, today = new Date()) {
  if (!s.configured || !(s.lifestyle > 0)) return null;
  const year = today.getUTCFullYear(), month = today.getUTCMonth();
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const left = length - today.getUTCDate() + 1;
  return { perDay: Math.floor(s.lifestyle / length), daysLeft: left, monthly: s.lifestyle };
}

export function planHealth(s) {
  if (s.income === null) return { state: 'setup', missing: 'income' };
  if (!s.configured) return { state: 'setup', missing: 'budget' };
  const committedRatio = s.income > 0 ? s.committed / s.income : null;
  if (s.available < 0) return { state: 'deficit', amount: -s.available, committedRatio };
  const contribution = Math.max(0, Math.min(s.contribution ?? 0, s.available));
  const ratio = s.income > 0 ? contribution / s.income : 0;
  if (contribution <= 0) return { state: 'no-saving', committedRatio, available: s.available };
  return { state: ratio < 0.1 ? 'thin' : 'healthy', contribution, ratio, committedRatio, spare: Math.max(0, s.available - contribution) };
}

const TRACKED = ['emergency', 'wedding', 'ev', 'home'];

export function goalTrack(s, projection, month = currentMonth()) {
  const goals = TRACKED.filter(key => s.targets[key] > 0).map(key => {
    const target = s.targets[key];
    const recorded = key === 'emergency' ? s.emergencyBalance ?? s.start.emergency ?? 0 : s.rolling?.[key] ?? s.start[key] ?? 0;
    const hit = s.configured ? projection.firstHit[key] ?? null : null;
    const late = key === 'wedding' && projection.weddingGap > 0;
    return {
      key, name: s.goalNames[key], target, recorded, ratio: Math.max(0, Math.min(1, recorded / target)),
      hit, reachedOn: hit === null || hit === 0 ? null : addMonths(month, hit), reached: hit === 0 || recorded >= target,
      late, gap: late ? Math.ceil(projection.weddingGap) : 0,
    };
  });
  if (!goals.length) return { state: 'setup' };
  const focus = goals.find(goal => goal.late) ?? goals.find(goal => !goal.reached) ?? goals[0];
  const state = focus.reached ? 'reached' : focus.late ? 'late' : focus.hit === null ? 'stalled' : 'on-track';
  return { state, focus, goals, others: goals.length - 1 };
}

export function homeVerdict(runway, health, goals) {
  const tone = {
    cash: runway.state === 'setup' ? 'unknown' : runway.status === 'safe' ? 'good' : runway.status === 'tight' ? 'watch' : 'bad',
    plan: health.state === 'setup' ? 'unknown' : health.state === 'healthy' ? 'good' : health.state === 'deficit' ? 'bad' : 'watch',
    goals: goals.state === 'setup' ? 'unknown' : ['on-track', 'reached'].includes(goals.state) ? 'good' : goals.state === 'late' ? 'bad' : 'watch',
  };
  const values = Object.values(tone);
  const known = values.filter(value => value !== 'unknown').length;
  const good = values.filter(value => value === 'good').length;
  const overall = values.includes('bad') ? 'bad' : values.includes('watch') ? 'watch' : known === 0 ? 'unknown' : known < values.length ? 'partial' : 'good';
  return { tone, known, good, overall };
}
