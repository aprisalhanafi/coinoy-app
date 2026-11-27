// The everyday money questions Coinoy answers first, in plain numbers:
// 1. How much is left from my income each month, and how much can I save?
// 2. How should my money be split? A recommendation for my situation, a common rule, or my own split.
// 3. Can I afford a dream (wedding, house, car...) by a date, and what income would make it possible?

// How someone uses Coinoy, picked by where their money mainly comes from and who it is for
// (not by school or job status). It changes the words, the recommended split, the emergency-fund
// target, the first steps, and which features show first.
export const PERSONAS = {
  student: {
    label: 'Uang saku', blurb: 'Uang utama dari kiriman orang tua, uang jajan, atau beasiswa.',
    income: 'Uang saku atau kiriman per bulan', incomeExample: 2000000, spendingExample: 1600000,
    payday: 'kiriman berikutnya', simple: true,
    split: { needs: .6, wants: .3, save: .1 },
    splitNote: 'Untuk uang saku: kos, makan, dan transport maksimal 60%, jajan dan hiburan 30%, tabungan mulai 10%. Yang penting rutin dulu, jumlahnya bisa naik nanti.',
    emergency: [1, 3],
    fits: ['Kuliah atau sekolah dan dapat kiriman rutin', 'Dapat beasiswa atau uang jajan bulanan', 'Belum punya gaji tetap atau cicilan'],
    focus: ['Jatah jajan per hari sampai kiriman berikutnya', 'Catat jajan dengan cepat', 'Tabungan kecil, misalnya laptop atau liburan'],
    hidden: 'Portofolio, Usaha, dan Dokumen disembunyikan dulu. Tetap bisa dibuka kapan saja.',
    menu: ['cash', 'transactions', 'budget', 'goals', 'split', 'accounts', 'simulation'],
    menuHints: { cash: 'Cukup sampai kiriman?', budget: 'Sisa uang sakuku berapa?' },
    dreams: [['laptop', 'Laptop baru', 9000000, 12], ['trip', 'Liburan', 3000000, 6], ['emergency', 'Dana darurat', 3000000, 12]],
  },
  worker: {
    label: 'Penghasilan sendiri', blurb: 'Gaji, freelance, atau usaha sendiri, diatur untuk dirimu.',
    income: 'Gaji bersih per bulan', incomeExample: 6000000, spendingExample: 4200000,
    payday: 'gajian', simple: false,
    split: { needs: .5, wants: .3, save: .2 },
    splitNote: 'Untuk penghasilan sendiri, perencana keuangan umumnya memakai 50/30/20: kebutuhan 50%, keinginan 30%, tabungan dan dana darurat 20%.',
    emergency: [3, 6],
    fits: ['Fresh graduate atau karyawan', 'Kuliah sambil kerja, dan gajimu yang paling besar', 'Freelance atau punya usaha kecil'],
    focus: ['Sisa gaji dan berapa yang bisa ditabung', 'Dana darurat dan tujuan besar seperti nikah atau DP', 'Cek dulu sebelum beli barang besar atau ambil cicilan'],
    hidden: null,
    menu: ['budget', 'transactions', 'goals', 'cash', 'simulation', 'accounts', 'split'],
    dreams: [['wedding', 'Nikah', 80000000, 24], ['vehicle', 'Kendaraan (DP)', 25000000, 24], ['home','Rumah (DP)',100000000,36],
      ['emergency', 'Dana darurat', 18000000, 12], ['trip', 'Liburan', 8000000, 12]],
  },
  family: {
    label: 'Rumah tangga', blurb: 'Mengatur uang satu rumah: pasangan, anak, orang tua, atau ART.',
    income: 'Total pemasukan rumah per bulan', incomeExample: 15000000, spendingExample: 11000000,
    payday: 'gajian', simple: false,
    split: { needs: .6, wants: .2, save: .2 },
    splitNote: 'Untuk rumah tangga: kebutuhan rumah maksimal 60%, keinginan 20%, tabungan 20% untuk dana darurat dan tujuan seperti sekolah anak.',
    emergency: [6, 12],
    fits: ['Mengatur pengeluaran rumah bersama orang lain', 'Ada tanggungan: anak, orang tua, atau ART', 'Pemasukan dari lebih dari satu orang'],
    focus: ['Anggaran rumah dan tagihan rutin', 'Berbagi biaya dan tabungan bersama', 'Tujuan besar seperti rumah, mobil, atau sekolah anak'],
    hidden: null,
    menu: ['budget', 'split', 'cash', 'goals', 'transactions', 'accounts', 'simulation'],
    dreams: [['home', 'Rumah (DP)', 100000000, 36], ['vehicle', 'Mobil (DP)', 60000000, 24], ['school', 'Biaya sekolah anak', 30000000, 24], ['emergency', 'Dana darurat', 60000000, 24]],
  },
};
export const DEFAULT_PERSONA = 'worker';
export const GOAL_MONTH_LIMIT = 180;

export function goalDurationMonths(value, unit) {
  if (!Number.isInteger(value)) return null;
  const months = unit === 'years' ? value * 12 : value;
  return Number.isInteger(months) && months >= 1 && months <= GOAL_MONTH_LIMIT ? months : null;
}

// The common rule, kept by id so older callers still work.
export const BUDGET_RULES = {
  '50/30/20': { needs: .5, wants: .3, save: .2, note: 'Patokan umum: kebutuhan 50%, keinginan 30%, tabungan dan dana darurat 20%.' },
};

// Monthly instalments above this share of income are risky; OJK uses the same cap for online loans from 2026.
export const DEBT_LIMIT = .3;

const positive = value => Math.max(0, value ?? 0);

// A split the person sets: needs and savings in whole percents, wants is whatever is left.
export function customSplit({ needs = 50, save = 20 } = {}) {
  const clamp = value => Math.min(90, Math.max(0, Math.round(Number(value) || 0)));
  let n = clamp(needs), s = clamp(save);
  if (n + s > 100) s = 100 - n;
  return { needs: n / 100, wants: (100 - n - s) / 100, save: s / 100 };
}

// The split to compare against: the persona's recommendation, the common rule, or the person's own.
export function splitFor(choice, persona, custom) {
  const profile = PERSONAS[persona] ?? PERSONAS[DEFAULT_PERSONA];
  if (choice === 'custom') return { id: 'custom', ...customSplit(custom), note: 'Pembagian yang kamu atur sendiri.' };
  if (choice === '50/30/20') return { id: '50/30/20', ...BUDGET_RULES['50/30/20'] };
  return { id: 'recommended', ...profile.split, note: profile.splitNote };
}

// Income, spending and what is left, from the plan summary.
export function monthlyPicture(s) {
  if (s.income === null || s.income === undefined) return { state: 'no-income' };
  if (!s.configured) return { state: 'no-spending', income: s.income };
  const spending = s.committed;
  const left = s.income - spending;
  return {
    state: left < 0 ? 'short' : 'ok', income: s.income, spending, left,
    needs: positive(s.needs) + positive(s.debt) + positive(s.sibling) + positive(s.shared) + positive(s.unlisted) + positive(s.buffer),
    wants: positive(s.lifestyle),
    debt: positive(s.debt),
    saveRatio: s.income > 0 ? Math.max(0, left) / s.income : 0,
  };
}

// Compare the month with a split (an id such as '50/30/20' or a split object) and name the one change that matters most.
export function ruleCheck(picture, rule = '50/30/20') {
  const split = typeof rule === 'string' ? { id: rule, ...(BUDGET_RULES[rule] ?? BUDGET_RULES['50/30/20']) } : rule;
  if (picture.state !== 'ok' && picture.state !== 'short') return null;
  const income = picture.income;
  if (!(income > 0)) return null;
  const rows = [
    { key: 'needs', label: 'Kebutuhan', actual: picture.needs, target: income * split.needs, limit: true },
    { key: 'wants', label: 'Keinginan', actual: picture.wants, target: income * split.wants, limit: true },
    { key: 'save', label: 'Bisa ditabung', actual: Math.max(0, picture.left), target: income * split.save, limit: false },
  ].map(row => ({ ...row, share: row.actual / income, goal: row.target / income,
    ok: row.limit ? row.actual <= row.target + 1 : row.actual + 1 >= row.target }));
  const save = rows[2];
  const over = rows.filter(row => row.limit && !row.ok).sort((a, b) => (b.actual - b.target) - (a.actual - a.target))[0];
  const debtShare = picture.debt > 0 ? picture.debt / income : 0;
  return {
    rule: split.id, note: split.note, rows, fits: rows.every(row => row.ok),
    saveTarget: Math.round(save.target), saveGap: Math.max(0, Math.round(save.target - save.actual)),
    biggest: over ? { key: over.key, label: over.label, excess: Math.round(over.actual - over.target) } : null,
    debt: picture.debt > 0 ? { share: debtShare, ok: debtShare <= DEBT_LIMIT, limit: DEBT_LIMIT } : null,
  };
}

// Emergency fund worth a range of months of spending, by persona.
export function emergencyRange(picture, persona) {
  if (picture.state !== 'ok' && picture.state !== 'short') return null;
  const [low, high] = (PERSONAS[persona] ?? PERSONAS[DEFAULT_PERSONA]).emergency;
  return { low, high, from: picture.spending * low, to: picture.spending * high };
}

// "Can I afford it?" for a target amount by a number of months.
export function dreamCheck({ amount, months, saved = 0, picture, savingFloor = 0 }) {
  if (!Number.isFinite(amount) || amount < 0) return { state: 'incomplete' };
  const remaining = Math.max(0, amount - positive(saved));
  if (remaining === 0) return { state: 'ready', remaining };
  if (goalDurationMonths(months, 'months') === null) return { state: 'incomplete' };
  // Rounded up to the next thousand so the advice reads like a real transfer amount.
  const perMonth = Math.ceil(remaining / months / 1000) * 1000;
  if (!picture || (picture.state !== 'ok' && picture.state !== 'short')) return { state: 'needs-plan', remaining, perMonth };
  const room = picture.left - savingFloor;
  const spare = Math.max(0, room);
  const monthsAtSpare = spare > 0 ? Math.ceil(remaining / spare) : null;
  const gap = Math.max(0, perMonth - room);
  return {
    state: gap === 0 ? 'yes' : 'not-yet', remaining, perMonth, spare, gap, monthsAtSpare,
    leftover: Math.max(0, spare - perMonth),
    incomeNeeded: picture.spending + savingFloor + perMonth,
    // Or keep income and trim spending by the gap.
    trim: gap,
  };
}

// The first few things worth doing in Coinoy for each persona, with whether each is already done.
// facts: { ready, cashReady, cashEnabled, hasGoal, hasEmergencyGoal, detailed, logged, shared }
export function startSteps(persona, facts) {
  const profile = PERSONAS[persona] ?? PERSONAS[DEFAULT_PERSONA];
  const [low, high] = profile.emergency;
  const emergency = { id: 'emergency', label: 'Siapkan dana darurat {low}–{high}× pengeluaran', values: { low, high }, done: facts.hasEmergencyGoal, go: 'goals' };
  const cash = { id: 'cash', label: persona === 'student' ? 'Isi saldo dan tanggal kiriman' : 'Isi saldo dan tanggal gajian', done: facts.cashReady, go: 'cash', skip: !facts.cashEnabled };
  const steps = {
    student: [
      { id: 'monthly', label: 'Isi uang saku dan pengeluaran', done: facts.ready, go: 'monthly' },
      cash,
      { id: 'log', label: 'Catat jajan hari ini', done: facts.logged, go: 'log' },
      { id: 'goal', label: 'Mulai satu tabungan kecil', done: facts.hasGoal, go: 'goals' },
    ],
    worker: [
      { id: 'monthly', label: 'Hitung sisa gaji', done: facts.ready, go: 'monthly' },
      { id: 'detail', label: 'Rinci pengeluaran per pos', done: facts.detailed, go: 'budget' },
      cash,
      emergency,
    ],
    family: [
      { id: 'monthly', label: 'Hitung pemasukan dan pengeluaran rumah', done: facts.ready, go: 'monthly' },
      { id: 'shared', label: 'Atur cara berbagi uang di rumah', done: facts.shared, go: 'budget' },
      { id: 'bills', label: 'Masukkan tagihan rutin dan saldo', done: facts.cashReady, go: 'cash', skip: !facts.cashEnabled },
      emergency,
    ],
  }[persona] ?? [];
  return steps.filter(step => !step.skip);
}
