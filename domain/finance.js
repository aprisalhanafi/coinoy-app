import { expenseCategoryById } from './expense-categories.js';

export const ROLES = ['owner', 'partner'];
// solo: one profile. shared: separate budgets plus a shared pot. combined: two incomes, one budget.
export const HOUSEHOLD_MODES = ['solo', 'shared', 'combined'];
export const SHARE_SPLITS = ['income', 'equal', 'custom'];
export const MAX_SHARED_ITEMS = 24;
const LEGACY_SHARED_ID = '0'.repeat(32);
export const GOALS = ['emergency', 'wedding', 'investment', 'ev', 'home', 'cash'];
export const GOAL_NAMES = {
  emergency: 'Dana darurat', wedding: 'Target tabungan', investment: 'Investasi',
  ev: 'Dana awal kendaraan', home: 'Dana awal rumah', cash: 'Tabungan fleksibel',
};

export const EXPENSES = [
  ['housing', 'Tempat tinggal', 'needs'], ['health', 'Kesehatan', 'needs'],
  ['phone', 'Komunikasi dan internet', 'needs'], ['smoke', 'Rokok', 'lifestyle'], ['date', 'Hiburan dan rekreasi', 'lifestyle'],
  ['cafe', 'Kafe dan camilan', 'lifestyle'], ['workMeals', 'Makan dan belanja harian', 'needs'],
  ['fuel', 'Transportasi', 'needs'], ['weekendMeals', 'Pengeluaran makan lain', 'needs'],
  ['parking', 'Parkir dan tol', 'needs'], ['service', 'Perawatan dan pajak kendaraan', 'needs'],
  ['utilities', 'Listrik, air, dan gas', 'needs'], ['bills', 'Tagihan dan langganan', 'needs'],
  ['debtPayment', 'Cicilan berjalan', 'debt'], ['unlisted', 'Pengeluaran lain', 'reserve'],
  ['buffer', 'Cadangan bulanan', 'reserve'],
];

export const BASIC_EXPENSES = ['housing','workMeals','fuel','bills','debtPayment','date'];
export const MAX_EXTRA_EXPENSES = 24;
export const LEGACY_EXPENSE_NAMES = {
  health:'Kesehatan pribadi',phone:'Pulsa',date:'Date',cafe:'Kafe di luar date',workMeals:'Makan kerja dan bekal',
  fuel:'Bensin',weekendMeals:'Makan akhir pekan',service:'Servis dan pajak kendaraan',utilities:'Utilitas dan laundry',
  bills:'Langganan dan tagihan',unlisted:'Cadangan biaya belum dirinci',buffer:'Buffer',
};

// A name stored for a built-in line counts as the person's own only when it is neither the current nor an older
// built-in name; older plans saved those names, and they should still follow the app language.
export function customExpenseName(id,name) {
  if(!name)return false;
  const builtIn=EXPENSES.find(([key])=>key===id)?.[1];
  return name!==builtIn&&name!==LEGACY_EXPENSE_NAMES[id];
}

export const BUDGET_FIELDS = [
  ['income', 'Pemasukan setelah potongan per bulan', 'Rp'], ['siblingRate', 'Transfer rutin dari pemasukan', '%'],
  ['essential', 'Kebutuhan pokok saat darurat per bulan', 'Rp'],
];

export const PLAN_GROUPS = [
  ['Pembagian setoran', [
    ['savingTarget', 'Setoran yang dipilih', 'Rp'], ['emergencyTarget', 'Jumlah dana darurat', 'Rp'],
    ['emergencyFirst', 'Darurat tahap awal', 'bulan'], ['emergencyInvest', 'Darurat sebelum investasi', 'bulan'],
    ['emergencyFull', 'Darurat lanjutan', 'bulan'], ['emergencyShare', 'Bagian darurat tahap kedua', '%'],
    ['emergencyLaterShare', 'Bagian darurat tahap lanjutan', '%'],
    ['investBefore', 'Bagian investasi selama mengejar target tabungan', '%'], ['investAfter', 'Bagian investasi setelah target tabungan', '%'],
    ['rounding', 'Kelipatan setoran', 'Rp'], ['evShare', 'Bagian kendaraan jika juga menabung untuk rumah', '%'],
  ]],
  ['Target dan perubahan biaya', [
    ['weddingPrice', 'Jumlah target tabungan', 'Rp'], ['weddingMonths', 'Waktu menuju target tabungan', 'bulan'],
    ['afterWedding', 'Tambahan biaya rutin setelah target tercapai', 'Rp'],
    ['weddingInflation', 'Perubahan biaya target / tahun', '%'], ['evInflation', 'Perubahan harga kendaraan / tahun', '%'],
    ['homeInflation', 'Kenaikan harga rumah / tahun', '%'], ['inflation', 'Inflasi daya beli / tahun', '%'],
    ['savingsYield', 'Imbal hasil tabungan bersih / tahun', '%'],
    ['investmentYield', 'Imbal hasil investasi bersih / tahun', '%'],
    ['bonus', 'THR atau bonus yang ditabung / tahun', 'Rp'], ['bonusMonth', 'Bulan setoran THR atau bonus', 'bulan'],
  ]],
  ['Kendaraan', [
    ['evPrice', 'Harga kendaraan', 'Rp'], ['evDown', 'DP kendaraan', '%'], ['evFees', 'Biaya awal kendaraan selain DP', 'Rp'],
    ['evYears', 'Tenor kendaraan', 'tahun'], ['evRate', 'Bunga flat / tahun', '%'],
    ['evRunning', 'Operasional kendaraan / bulan', 'Rp'], ['evSavings', 'Biaya transportasi yang tergantikan / bulan', 'Rp'],
  ]],
  ['Rumah', [
    ['homePrice', 'Harga rumah', 'Rp'], ['homeDown', 'DP KPR', '%'], ['homeFees', 'Biaya awal KPR selain DP', 'Rp'],
    ['homeYears', 'Tenor KPR', 'tahun'], ['homeRate', 'Bunga efektif / tahun', '%'],
    ['homeRunning', 'Tambahan biaya tinggal / bulan', 'Rp'], ['fixedYears', 'Masa bunga awal', 'tahun'],
    ['floatingRate', 'Skenario bunga setelah masa awal', '%'], ['debtLimit', 'Batas rasio cicilan personal', '%'],
  ]],
];

export const blankPosition = () => Object.fromEntries([...GOALS, 'other', 'debt'].map(key => [key, null]));
export const blankActual = () => ({ income: null, spent: null, saved: null, planned: null, note: '' });

function newProfile(name) {
  return { name, income: null, siblingRate: 0, supportName:'', essential: null, noExpenses:false,
    budget: Object.fromEntries(EXPENSES.map(([key]) => [key, 0])),
    expenseNames: {}, extraExpenses: [],
    opening: Object.fromEntries(GOALS.map(key => [key, null])) };
}

export function newPlan() {
  return {
    goalName:'', vehicleName:'', weddingPrice: null, weddingMonths: null, afterWedding: 0, evPrice: null, homePrice: null,
    evShare: 50, weddingInflation: 0, evInflation: 0, homeInflation: 0, inflation: 0,
    savingsYield: 0, investmentYield: 0, savingTarget:null, emergencyTarget:null, evDown: null, evFees: 0, evYears: null,
    evRate: null, evRunning: null, evSavings: 0, homeDown: null, homeFees: 0, homeYears: null,
    homeRate: null, homeRunning: null, debtLimit: 30, fixedYears: null, floatingRate: null,
    emergencyFirst: 1, emergencyInvest: 3, emergencyFull: 6, emergencyShare: 62.5,
    emergencyLaterShare: 20, investBefore: 0, investAfter: 0, rounding: 1, bonus: 0, bonusMonth: 12,
  };
}

export const WORKBOOK_ASSUMPTIONS = {
  weddingMonths:36,evShare:0,weddingInflation:3,evInflation:3,homeInflation:3,inflation:3,
  savingsYield:2.5,investmentYield:6,evDown:30,evYears:5,evRate:4.5,evRunning:0,
  homeDown:20,homeYears:20,homeRate:9,investBefore:15,investAfter:25,rounding:100000,
};

export function newState() {
  return {
    schema: 1,
    onboarded: false,
    members: { owner: newProfile('Pribadi'), partner: newProfile('Anggota') },
    plans: { owner: newPlan(), partner: newPlan(), joint: newPlan() },
    joint: { mode: 'solo', enabled: false, split: 'income', extra: 0, ownerShare: 50, items: [] },
    actual: { owner: {}, partner: {} },
    positions: { owner: {}, partner: {} },
  };
}

const validMonth = /^20\d{2}-(0[1-9]|1[0-2])$/;
const limit = 10_000_000_000_000;
const expenseId = /^[a-f\d]{32}$/;
const nullable = new Set(['savingTarget','emergencyTarget','weddingPrice','weddingMonths','evPrice','evDown','evYears','evRate','evRunning',
  'homePrice','homeDown','homeYears','homeRate','homeRunning','fixedYears','floatingRate']);
const shares = new Set(['evShare','evDown','homeDown','debtLimit','emergencyShare','emergencyLaterShare','investBefore','investAfter']);
const growth = new Set(['weddingInflation','evInflation','homeInflation','inflation','savingsYield','investmentYield']);
const wholeSettings = {
  weddingMonths: [1, 180], evYears: [1, 15], homeYears: [1, 40], fixedYears: [0, 40],
  emergencyFirst: [1, 60], emergencyInvest: [1, 60], emergencyFull: [1, 60],
  rounding: [1, 10_000_000], bonusMonth: [1, 12],
};

function numeric(value, min = 0, max = limit, allowNull = false, integral = true) {
  if (value == null && allowNull) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integral && !Number.isInteger(value))) {
    throw new Error('Ada jumlah atau persentase di luar rentang yang bisa dihitung.');
  }
  return value;
}

const shortName = value => typeof value === 'string' ? value.trim().slice(0, 45) : '';

function normalizeExtras(items = []) {
  if (!Array.isArray(items) || items.length > MAX_EXTRA_EXPENSES) throw new Error('Maksimal 24 pos tambahan per profil.');
  const seen = new Set();
  return items.map(item => {
    if (!item || typeof item.id !== 'string' || !expenseId.test(item.id) || seen.has(item.id) || !Object.hasOwn(expenseCategoryById,item.group)) {
      throw new Error('Pos tambahan tidak dikenali atau muncul dua kali.');
    }
    const name = shortName(item.name);
    if (!name) throw new Error('Beri nama pada setiap pos tambahan.');
    seen.add(item.id);
    return {id:item.id,name,group:item.group,amount:numeric(item.amount ?? 0)};
  });
}

function normalizeJoint(raw) {
  const mode = HOUSEHOLD_MODES.includes(raw?.mode) ? raw.mode : raw?.enabled === true ? 'shared' : 'solo';
  const legacyExtra = numeric(raw?.extra ?? 0);
  let items;
  if (Array.isArray(raw?.items)) {
    if (raw.items.length > MAX_SHARED_ITEMS) throw new Error('Maksimal 24 biaya bersama.');
    const seen = new Set();
    items = raw.items.map(item => {
      if (!item || typeof item.id !== 'string' || !expenseId.test(item.id) || seen.has(item.id)) throw new Error('Biaya bersama tidak dikenali atau muncul dua kali.');
      seen.add(item.id);
      return { id: item.id, name: shortName(item.name), amount: numeric(item.amount ?? 0) };
    });
  } else items = legacyExtra > 0 ? [{ id: LEGACY_SHARED_ID, name: 'Biaya bersama', amount: legacyExtra }] : [];
  return {
    mode, enabled: mode !== 'solo',
    // Plans saved before modes existed keep their fixed percentage.
    split: SHARE_SPLITS.includes(raw?.split) ? raw.split : raw && !raw.mode ? 'custom' : 'income',
    ownerShare: numeric(raw?.ownerShare ?? 50, 0, 100, false, false),
    items, extra: items.length ? sum(items.map(item => item.amount)) : legacyExtra,
    // Sent by the server when an income behind an income-based split is private.
    ...(Number.isFinite(raw?.lockedShare) ? { lockedShare: numeric(raw.lockedShare, 0, 100, false, false) } : {}),
  };
}

function normalizeProfile(raw, profile) {
  const budget = Object.fromEntries(EXPENSES.map(([key]) => [key, numeric(raw?.budget?.[key] ?? 0)]));
  const siblingRate = numeric(raw?.siblingRate ?? profile.siblingRate, 0, 100, false, false);
  const names = raw?.expenseNames ?? Object.fromEntries(Object.entries(LEGACY_EXPENSE_NAMES).filter(([key]) => budget[key]>0));
  const expenseNames = Object.fromEntries(EXPENSES.flatMap(([key])=>shortName(names[key])?[[key,shortName(names[key])]]:[]));
  return {
    name: shortName(raw?.name) || profile.name,
    income: numeric(raw?.income ?? null, 0, limit, true),
    siblingRate,
    supportName:shortName(raw?.supportName ?? (siblingRate>0?'Transfer ke adik':'')),
    essential: numeric(raw?.essential ?? null, 0, limit, true),
    noExpenses:raw?.noExpenses===true,
    budget,expenseNames,extraExpenses:normalizeExtras(raw?.extraExpenses),
    opening: Object.fromEntries(GOALS.map(key => [key, numeric(raw?.opening?.[key] ?? null, 0, limit, true)])),
    // private: this person hides their own details from the other person. hidden: details were withheld in this copy.
    private: raw?.private === true,
    hidden: raw?.hidden === true,
  };
}

function normalizePlan(raw) {
  const defaults = newPlan();
  const result = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = raw?.[key] ?? fallback;
    if (key==='goalName') result[key] = shortName(raw?.goalName ?? (raw?.weddingPrice>0?'Dana nikah':''));
    else if (key==='vehicleName') result[key] = shortName(raw?.vehicleName ?? (raw?.evPrice>0?'Mobil listrik':''));
    else if (shares.has(key)) result[key] = numeric(value, 0, 100, nullable.has(key), false);
    else if (growth.has(key)) result[key] = numeric(value, -90, 100, false, false);
    else if (key === 'evRate' || key === 'homeRate' || key === 'floatingRate') result[key] = numeric(value, 0, 100, nullable.has(key), false);
    else if (wholeSettings[key]) result[key] = numeric(value, ...wholeSettings[key], nullable.has(key));
    else result[key] = numeric(value, 0, limit, nullable.has(key));
  }
  if (result.emergencyFirst > result.emergencyInvest || result.emergencyInvest > result.emergencyFull) {
    throw new Error('Target dana darurat harus berurutan dari tahap awal sampai lanjutan.');
  }
  if (result.fixedYears !== null && result.homeYears !== null && result.fixedYears >= result.homeYears) {
    throw new Error('Masa bunga awal harus lebih pendek dari tenor KPR. Kosongkan jika belum tahu.');
  }
  return result;
}

function normalizeHistory(raw, kind) {
  const pairs = Object.entries(raw ?? {});
  if (pairs.length > 360) throw new Error('Catatan per profil maksimal 360 bulan.');
  return Object.fromEntries(pairs.map(([month, rec]) => {
    if (!validMonth.test(month)) throw new Error('Periode bulanan tidak valid.');
    if (kind === 'positions') {
      return [month, Object.fromEntries(Object.keys(blankPosition()).map(key =>
        [key, numeric(rec?.[key] ?? null, 0, limit, true)]))];
    }
    return [month, {
      income: numeric(rec?.income ?? null, 0, limit, true),
      spent: numeric(rec?.spent ?? null, 0, limit, true),
      saved: numeric(rec?.saved ?? null, -limit, limit, true),
      planned: numeric(rec?.planned ?? null, 0, limit, true),
      note: typeof rec?.note === 'string' ? rec.note.trim().slice(0, 300) : '',
    }];
  }));
}

export function validateState(raw) {
  if (!raw || raw.schema !== 1 || !raw.members || !raw.plans) throw new Error('Format data Ruang Dana tidak didukung.');
  const seed = newState();
  const blanksBeforeDefaults = raw.onboarded===false && raw.members.owner?.income==null && raw.members.partner?.income==null;
  const plans = Object.fromEntries([...ROLES, 'joint'].map(role => {
    const original = raw.plans[role];
    const legacyDefaults = {...seed.plans[role],...WORKBOOK_ASSUMPTIONS};
    const priorBlank = blanksBeforeDefaults && original && !Object.hasOwn(original,'goalName')
      && Object.entries(original).every(([key,value])=>Object.hasOwn(legacyDefaults,key)&&value===legacyDefaults[key]);
    return [role,normalizePlan(priorBlank?undefined:original)];
  }));
  return {
    schema: 1,
    onboarded: raw.onboarded === true || (raw.onboarded === undefined && Number.isFinite(raw.members.owner?.income)),
    members: Object.fromEntries(ROLES.map(role => [role, normalizeProfile(raw.members?.[role], seed.members[role])])),
    plans,
    joint: normalizeJoint(raw.joint),
    actual: Object.fromEntries(ROLES.map(role => [role, normalizeHistory(raw.actual?.[role], 'actual')])),
    positions: Object.fromEntries(ROLES.map(role => [role, normalizeHistory(raw.positions?.[role], 'positions')])),
  };
}

const sum = values => values.reduce((all, n) => all + n, 0);
const allNumbers = (record, keys) => record && keys.every(key => Number.isFinite(record[key]));
const POSITION_FIELDS = [...GOALS,'other','debt'];
const ACTUAL_FIELDS = ['income','spent','saved'];
export const currentMonth = () => {
  const parts = new Intl.DateTimeFormat('en', { timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit' }).formatToParts();
  return parts.find(part => part.type === 'year').value + '-' + parts.find(part => part.type === 'month').value;
};

export function jointAvailable(state) {
  return state.joint.enabled;
}

export function householdMode(state) {
  return state.joint.mode;
}

// Percentage of shared money that the owner covers.
export function ownerShareOf(state) {
  const { split, ownerShare } = state.joint;
  if (split === 'equal') return 50;
  if (split === 'income') {
    if (Number.isFinite(state.joint.lockedShare)) return state.joint.lockedShare;
    const [owner, partner] = ROLES.map(role => state.members[role].income);
    return owner > 0 && partner > 0 ? owner / (owner + partner) * 100 : owner > 0 && !(partner > 0) ? 100 : partner > 0 ? 0 : 50;
  }
  return ownerShare;
}

// Shared mode: what goes into the shared pot each month and who pays how much.
export function sharedPot(state) {
  const plan = state.plans.joint;
  const costs = sum(state.joint.items.map(item => item.amount));
  const suggested = plan.weddingPrice > 0 && plan.weddingMonths > 0 ? Math.ceil(plan.weddingPrice / plan.weddingMonths) : 0;
  const saving = plan.savingTarget ?? suggested;
  const pot = costs + saving;
  const share = ownerShareOf(state);
  const ownerPart = Math.round(pot * share / 100), ownerCost = Math.round(costs * share / 100);
  return {
    costs, saving, suggested, pot, share,
    contributions: { owner: ownerPart, partner: pot - ownerPart },
    costShare: { owner: ownerCost, partner: costs - ownerCost },
  };
}

// Combined plans keep one budget: the partner's lines are added to the owner's list.
export function mergeIntoHousehold(state) {
  const next = structuredClone(state);
  const owner = next.members.owner, partner = next.members.partner;
  for (const [key] of EXPENSES) owner.budget[key] += partner.budget[key];
  const room = MAX_EXTRA_EXPENSES - owner.extraExpenses.length;
  const moved = partner.extraExpenses.slice(0, Math.max(0, room));
  const overflow = partner.extraExpenses.slice(moved.length);
  const taken = new Set(owner.extraExpenses.map(item => item.id));
  owner.extraExpenses.push(...moved.filter(item => !taken.has(item.id)));
  owner.budget.unlisted += sum(overflow.map(item => item.amount)) + sum(moved.filter(item => taken.has(item.id)).map(item => item.amount));
  for (const [key, label] of Object.entries(partner.expenseNames ?? {})) owner.expenseNames[key] ??= label;
  partner.budget = Object.fromEntries(EXPENSES.map(([key]) => [key, 0]));
  partner.extraExpenses = [];
  partner.noExpenses = true;
  return next;
}

export function partnerBudgetTotal(state) {
  const partner = state.members.partner;
  return sum(Object.values(partner.budget)) + sum(partner.extraExpenses.map(item => item.amount));
}

export function setHouseholdMode(state, mode) {
  if (!HOUSEHOLD_MODES.includes(mode)) throw new Error('Status keuangan tidak dikenali.');
  const next = structuredClone(state);
  next.joint.mode = mode;
  next.joint.enabled = mode !== 'solo';
  // Starting a household plan from a personal one keeps the goals that were already set.
  if (mode === 'combined' && plannedGoals(next.plans.joint).length === 0 && next.plans.joint.savingTarget === null) {
    next.plans.joint = structuredClone(next.plans.owner);
  }
  return next;
}

export function showMemberProfile(state) {
  const member = state.members.partner;
  return state.joint.enabled || member.income!==null || member.siblingRate>0 || member.extraExpenses.length>0
    || Object.values(member.budget).some(Boolean) || Object.keys(state.actual.partner).length>0
    || Object.keys(state.positions.partner).length>0 || GOALS.some(key=>member.opening[key]!==null)
    || plannedGoals(state.plans.partner).some(key=>key!=='investment');
}

export function goalNames(plan) {
  return {...GOAL_NAMES,wedding:plan.goalName||GOAL_NAMES.wedding,
    ev:plan.vehicleName?'Dana awal '+plan.vehicleName:GOAL_NAMES.ev};
}

export function plannedGoals(plan) {
  const enabled={
    wedding:plan.weddingPrice>0||Boolean(plan.goalName),investment:plan.investBefore>0||plan.investAfter>0,
    ev:plan.evPrice>0||Boolean(plan.vehicleName),home:plan.homePrice>0,
  };
  return GOALS.filter(key=>enabled[key]);
}

function latestOf(hist) {
  const month = Object.keys(hist).sort().at(-1);
  return month ? { month, ...hist[month] } : null;
}

export function historyFor(state, scope, kind) {
  const ledger = kind === 'actual' ? state.actual : state.positions;
  const required = role => {
    if (kind==='actual') return ACTUAL_FIELDS;
    const member=state.members[role];
    const active=new Set([...plannedGoals(state.plans[role]),...plannedGoals(state.plans[scope])]);
    if (member.essential!==null || spendingGroup(member,'needs')+spendingGroup(member,'debt')>0) active.add('emergency');
    for (const key of GOALS) {
      if (member.opening[key]>0 || Object.values(ledger[role]).some(row=>row[key]>0)) active.add(key);
    }
    return kind==='positions'?[...active,'other','debt']:[...active];
  };
  const isComplete = (row,keys) => allNumbers(row,keys) && (keys.length>0 || GOALS.some(key=>Number.isFinite(row[key])));
  if (scope !== 'joint') {
    const keys=required(scope);
    return Object.fromEntries(Object.entries(ledger[scope]).filter(([,row]) => isComplete(row,keys)));
  }
  const ownerKeys=required('owner'), partnerKeys=required('partner');
  const keys=kind==='actual'?ACTUAL_FIELDS:kind==='goals'?GOALS:POSITION_FIELDS;
  const merged = {};
  for (const [month, a] of Object.entries(ledger.owner)) {
    const b = ledger.partner[month];
    if (isComplete(a,ownerKeys) && isComplete(b,partnerKeys)) {
      merged[month] = Object.fromEntries(keys.map(key => [key,
        a[key]===null&&b[key]===null?null:(a[key]??0)+(b[key]??0)]));
      if (kind === 'actual') merged[month].planned = Number.isFinite(a.planned) && Number.isFinite(b.planned) ? a.planned + b.planned : null;
    }
  }
  return merged;
}

function expenseLines(member,group) {
  return EXPENSES.filter(([, , bucket])=>bucket===group)
    .map(([key,label])=>({key,label,amount:member.budget[key]}))
    .concat((member.extraExpenses??[]).filter(item=>expenseCategoryById[item.group]?.bucket===group)
      .map(item=>({key:item.id,label:item.name,amount:item.amount})));
}

function spendingGroup(member,group) {
  return sum(expenseLines(member,group).map(item=>item.amount));
}

export function flexibleBudgetItems(state,scope) {
  if(scope==='joint'&&state.joint.mode==='shared')return [];
  const roles=scope==='joint'?ROLES:[scope];
  return roles.flatMap(role=>{
    const member=state.members[role];
    return expenseLines(member,'lifestyle').filter(item=>item.amount>0).map(({key,...item})=>({
      ...item,id:role+'-'+key,profile:scope==='joint'?member.name:null,
    }));
  });
}

function budgetsFor(state, scope) {
  const mode = state.joint.mode;
  if (scope === 'joint' && mode === 'shared') {
    // The shared view only holds the pot: each person's contribution pays shared costs and shared goals.
    const pot = sharedPot(state);
    return ROLES.map(role => {
      const member = state.members[role];
      const income = pot.contributions[role], shared = pot.costShare[role];
      return { role, name:member.name, income, sibling:0, needs:0, lifestyle:0, debt:0, unlisted:0, buffer:0, shared,
        committed:shared, budgetReady:true, essential:shared, supportName:'', available:income - shared };
    });
  }
  const roles = scope === 'joint' ? ROLES : [scope];
  const pot = mode === 'shared' && scope !== 'joint' ? sharedPot(state) : null;
  return roles.map(role => {
    const member = state.members[role];
    const income = member.income;
    const sibling = income === null ? 0 : Math.round(income * member.siblingRate / 100);
    const shared = pot ? pot.contributions[role] : 0;
    const needs = spendingGroup(member,'needs'), lifestyle = spendingGroup(member,'lifestyle'), debt = spendingGroup(member,'debt');
    const unlisted = member.budget.unlisted, buffer = member.budget.buffer;
    const committed = needs + lifestyle + debt + unlisted + buffer + sibling + shared;
    const combinedPartner = mode === 'combined' && scope === 'joint' && role === 'partner';
    const budgetReady = needs+lifestyle+debt+unlisted+sibling+shared > 0 || member.noExpenses===true || combinedPartner;
    const essential = member.essential ?? (needs+debt>0 ? needs+debt : member.noExpenses ? 0 : null);
    return { role, name:member.name, income, sibling, needs, lifestyle, debt, unlisted, buffer, shared,
      committed, budgetReady, essential, supportName:member.supportName,
      available:income === null || !budgetReady ? null : income - committed };
  });
}

const roundDown = (n, step) => Math.floor(Math.max(0, n) / step) * step;
const roundShare = (n, percent, step) => Math.round(Math.max(0, n) * percent / 100 / step) * step;
const nextRate = annual => Math.pow(1 + annual / 100, 1 / 12);

export function summarize(state, scope) {
  const plan = state.plans[scope];
  const people = budgetsFor(state, scope);
  const incomeKnown = people.every(p => p.income !== null) && (scope !== 'joint' || jointAvailable(state));
  const income = incomeKnown ? sum(people.map(p => p.income)) : null;
  const budgetReady = people.every(person=>person.budgetReady);
  const configured = incomeKnown && budgetReady;
  const buckets = Object.fromEntries(['needs','lifestyle','debt','unlisted','buffer','sibling','shared','committed'].map(key => [key, sum(people.map(p => p[key]))]));
  const available = configured ? income - buckets.committed : null;
  const suggestedContribution=configured?roundDown(available,plan.rounding):null;
  const contribution=configured?plan.savingTarget??suggestedContribution:null;
  const rolling = latestOf(historyFor(state, scope, 'goals'));
  const position = latestOf(historyFor(state, scope, 'positions'));
  const asOf = currentMonth();
  const activity = latestOf(Object.fromEntries(Object.entries(historyFor(state,scope,'actual')).filter(([month])=>month<=asOf)));
  const roles = scope === 'joint' ? ROLES : [scope];
  const before = roles.map(role => state.members[role].opening);
  const start = Object.fromEntries(GOALS.map(key => [key, rolling?.[key] ?? sum(before.map(x => x[key] ?? 0))]));
  const emergencyMonth=Object.keys(state.positions[roles[0]]).filter(month=>month<=asOf
    &&roles.every(role=>Number.isFinite(state.positions[role][month]?.emergency))).sort().at(-1);
  const recordedEmergency=emergencyMonth?roles.map(role=>state.positions[role][emergencyMonth].emergency):before.map(opening=>opening.emergency);
  const emergencyBalance=recordedEmergency.every(Number.isFinite)?sum(recordedEmergency):null;
  if(emergencyBalance!==null) start.emergency=emergencyBalance;
  const essentials = people.map(person=>person.essential);
  const essential = essentials.every(n => n !== null) ? sum(essentials) + buckets.shared : null;
  const currentTargets = targetAmounts(plan, essential);
  const assets = position ? sum(POSITION_FIELDS.filter(k => k !== 'debt').map(k => position[k]??0)) : null;
  const names=goalNames(plan);
  const planned=plannedGoals(plan);
  const activeGoals=GOALS.filter(key=>planned.includes(key)||currentTargets[key]>0||start[key]>0);
  const person=state.members[scope];
  const budgetLines=person?[
    // `custom` marks names the person typed, which are shown as written in every language.
    ...EXPENSES.filter(([key])=>key!=='buffer').map(([id,label])=>({id,label:person.expenseNames?.[id]??label,amount:person.budget[id],
      ...(customExpenseName(id,person.expenseNames?.[id])?{custom:true}:{})})),
    ...(person.extraExpenses??[]).map(({id,name,amount})=>({id,label:name,amount,custom:true})),
  ]:[];
  return { configured, scope, income, available, contribution, suggestedContribution, ...buckets, people, start, rolling, position, budgetReady,
    budgetLines,
    goalNames:names, activeGoals, supportName:scope==='joint'?'Transfer rutin':people[0].supportName||'Transfer rutin',
    assets, netWorth: position ? assets - position.debt : null, activity, essential, emergencyBalance, targets:currentTargets,
    spare: configured ? available - contribution : null,
    savingRatio: configured && income > 0 ? contribution / income : null, plan };
}

function targetAmounts(plan, essential) {
  return {
    emergency: plan.emergencyTarget>0?plan.emergencyTarget:essential===null?null:essential*plan.emergencyInvest,
    wedding: plan.weddingPrice > 0 ? plan.weddingPrice : null,
    ev: plan.evPrice > 0 && plan.evDown!==null ? Math.round(plan.evPrice * plan.evDown / 100 + plan.evFees) : null,
    home: plan.homePrice > 0 && plan.homeDown!==null ? Math.round(plan.homePrice * plan.homeDown / 100 + plan.homeFees) : null,
  };
}

export function project(summary, months = 180, {monthlyCost,untilGoal} = {}) {
  const { plan, start, essential, targets } = summary;
  const fixedEmergency=plan.emergencyTarget>0?plan.emergencyTarget:null;
  const first = Math.min(essential===null?Infinity:essential*plan.emergencyFirst,fixedEmergency??Infinity);
  const investing = fixedEmergency??(essential===null?Infinity:essential*plan.emergencyInvest);
  const full = fixedEmergency??(essential===null?Infinity:essential*plan.emergencyFull);
  const rates = [plan.weddingInflation, plan.evInflation, plan.homeInflation].map(nextRate);
  const monthlyCashRate = nextRate(plan.savingsYield), investRate = nextRate(plan.investmentYield);
  const opening = { ...start };
  let balances = { ...start }, weddingPaid = 0, investPrincipal = opening.investment, deposited = 0;
  let currentTargets = targets;
  const firstHit = {};
  const rows = [{ month: 0, balances: { ...balances }, invested: investPrincipal, deposited: 0,
    total: sum(Object.values(balances)), weddingPaid, targets, returns: 0, realValue:sum(Object.values(balances)) }];
  function capture(month) {
    for (const key of ['emergency','wedding','ev','home']) {
      const target = currentTargets[key];
      if (target !== null && firstHit[key] === undefined && (key === 'wedding' ? weddingPaid > 0 : balances[key] + 0.001 >= target)) firstHit[key] = month;
    }
  }
  capture(0);
  for (let month = 1; month <= months && !(untilGoal&&Object.hasOwn(firstHit,untilGoal)); month++) {
    const noWedding = !targets.wedding || weddingPaid > 0;
    const phase = essential===null&&!fixedEmergency ? 0 : balances.emergency < first ? 1 : balances.emergency < investing ? 2 : noWedding ? 4 : 3;
    const available = (summary.available ?? 0) - (weddingPaid ? plan.afterWedding : 0) - (monthlyCost?.(month) ?? 0);
    const bonus = summary.configured && ((month - 1) % 12) + 1 === plan.bonusMonth ? plan.bonus : 0;
    const recurring=plan.savingTarget==null?roundDown(available,plan.rounding):Math.max(0,Math.min(plan.savingTarget,available));
    const capacity = Math.max(0, recurring + bonus + Math.min(0, available));
    const allocations = Object.fromEntries(GOALS.map(key => [key, 0]));
    const cash = Object.fromEntries(GOALS.map(key => [key, balances[key] * (key === 'investment' ? investRate : monthlyCashRate)]));
    const step = plan.rounding;
    if (phase === 1) allocations.emergency = capacity;
    else if (phase === 2) allocations.emergency = noWedding
      ? Math.min(capacity, Math.max(0, investing - cash.emergency))
      : Math.min(capacity, roundShare(capacity - bonus, plan.emergencyShare, step));
    else if (phase>=3) allocations.emergency = Math.min(capacity, roundShare(capacity - bonus, plan.emergencyLaterShare, step), Math.max(0, full - cash.emergency));
    if(fixedEmergency)allocations.emergency=Math.min(allocations.emergency,Math.max(0,fixedEmergency-cash.emergency));
    if (phase >= 3) allocations.investment = Math.min(capacity - allocations.emergency,
      roundShare(capacity - bonus, phase === 3 ? plan.investBefore : plan.investAfter, step));
    currentTargets = { emergency:targets.emergency, ...Object.fromEntries(['wedding','ev','home'].map((key,i) =>
      [key, targets[key] === null ? null : targets[key] * Math.pow(rates[i],month)])) };
    if (!noWedding && phase>=2) {
      allocations.wedding = Math.min(Math.max(0, currentTargets.wedding - cash.wedding), Math.max(0, capacity - allocations.emergency - allocations.investment));
    }
    const paidNow = !noWedding && cash.wedding + allocations.wedding + 0.001 >= currentTargets.wedding ? currentTargets.wedding : 0;
    const afterGoals = Math.max(0, capacity - allocations.emergency - allocations.investment - allocations.wedding);
    if (phase>0 && (noWedding || paidNow)) {
      const evGap = currentTargets.ev === null ? 0 : Math.max(0, currentTargets.ev - cash.ev);
      const homeGap = currentTargets.home === null ? 0 : Math.max(0, currentTargets.home - cash.home);
      allocations.ev = Math.min(evGap, Math.max(afterGoals * plan.evShare / 100, afterGoals - homeGap));
      allocations.home = Math.min(homeGap, Math.max(0, afterGoals - allocations.ev));
    }
    allocations.cash = Math.max(0, afterGoals - allocations.ev - allocations.home);
    balances = Object.fromEntries(GOALS.map(key => [key, Math.max(0, cash[key] + allocations[key] - (key === 'wedding' ? paidNow : 0))]));
    investPrincipal += allocations.investment;
    weddingPaid += paidNow;
    deposited += capacity;
    const total = sum(Object.values(balances));
    rows.push({ month, balances, allocations, capacity, bonus, phase, targets:currentTargets, weddingPaid, invested:investPrincipal,
      returns: balances.investment - investPrincipal, total, realValue:total / Math.pow(nextRate(plan.inflation),month), deposited });
    capture(month);
  }
  const weddingDeadline = plan.weddingMonths===null?null:rows[Math.min(months,plan.weddingMonths)];
  return { rows, firstHit, weddingGap: targets.wedding === null || !weddingDeadline ? null
    : weddingDeadline.weddingPaid > 0 ? 0 : Math.max(0, weddingDeadline.targets.wedding - weddingDeadline.balances.wedding) };
}

function annuity(principal, rate, periods) {
  return rate === 0 ? principal / periods : principal * rate / (1 - Math.pow(1 + rate, -periods));
}

export function loan(summary, kind, overrides = {}) {
  const plan = { ...summary.plan, ...overrides };
  const price = plan[kind + 'Price'];
  const downRate=plan[kind+'Down'];
  if (!(price > 0)) return null;
  const down = Object.hasOwn(overrides,'downAmount') ? overrides.downAmount
    : Number.isFinite(downRate) ? Math.round(price * downRate / 100) : null;
  if (!Number.isFinite(down) || down<0 || down>price) return null;
  const principal = price - down;
  const fees = plan[kind + 'Fees'];
  const term = plan[kind + 'Years'] * 12;
  if (principal>0 && (!(term>0) || !Number.isFinite(plan[kind+'Rate']))) return null;
  const monthlyRate = plan[kind + 'Rate'] / 1200;
  const payment = principal===0 ? 0 : kind === 'ev' ? principal * (1 + monthlyRate * term) / term : annuity(principal, monthlyRate, term);
  let after = null;
  if (kind === 'home' && principal > 0 && plan.fixedYears !== null && plan.floatingRate !== null && plan.fixedYears * 12 < term) {
    const fixed = plan.fixedYears * 12;
    const factor = Math.pow(1 + monthlyRate, fixed);
    const paidFactor = monthlyRate === 0 ? fixed : (factor - 1) / monthlyRate;
    const outstanding = Math.max(0, principal * factor - payment * paidFactor);
    after = annuity(outstanding, plan.floatingRate / 1200, term - fixed);
  }
  const running = kind === 'ev' ? (plan.evRunning===null?null:plan.evRunning-plan.evSavings) : plan.homeRunning;
  const checkedPayment = Math.max(payment, after ?? 0);
  const baseAfterWedding = summary.configured ? summary.available - plan.afterWedding : null;
  const keep = baseAfterWedding === null ? null : plan.savingTarget??roundDown(baseAfterWedding, plan.rounding);
  const spare = keep === null ? null : baseAfterWedding - keep - checkedPayment - (running ?? 0);
  const totalInterest = after === null ? payment * term - principal : payment * plan.fixedYears * 12 + after * (term - plan.fixedYears * 12) - principal;
  return { kind, price, down, fees, upfront:down + fees, principal, term, payment, after, running, spare,
    totalInterest, totalPaid:price + fees + totalInterest,
    debtRatio: summary.income > 0 ? (summary.debt + checkedPayment) / summary.income : null,
    ratioLimit: plan.debtLimit / 100 };
}

export function purchase(summary, upfront, monthly) {
  if (!summary.configured || (upfront === null && monthly === null)) return null;
  const first = summary.spare - (upfront ?? 0) - (monthly ?? 0);
  const next = summary.spare - (monthly ?? 0);
  const capacity=summary.available-(monthly??0);
  const saving=summary.plan.savingTarget==null?roundDown(capacity,summary.plan.rounding):Math.max(0,Math.min(capacity,summary.plan.savingTarget));
  return { first, next, saving, status:first + summary.contribution < 0 ? 'Arus kas minus' : first < 0 ? 'Setoran perlu turun' : 'Setoran dan buffer terjaga' };
}

export function insightsFor(s, projection) {
  if (s.income===null) return [{tone:'neutral',title:'Mulai dari pemasukan setelah potongan',text:'Isi uang yang rutin diterima setiap bulan. Untuk pemasukan berubah-ubah, gunakan perkiraan yang konservatif.'}];
  if (!s.budgetReady) return [{tone:'neutral',title:'Catat biaya bulanan',text:'Isi kebutuhan, cicilan, dan pengeluaran fleksibel agar ruang tabungan bisa dihitung.'}];
  const notes = [];
  if (s.available < 0) notes.push({tone:'warn',title:'Anggaran melebihi pemasukan',text:'Cek pengeluaran yang bisa disesuaikan sebelum menetapkan setoran rutin.',amount:-s.available});
  else if (s.essential===null) notes.push({tone:'neutral',title:'Perkirakan biaya wajib',text:'Isi kebutuhan dan cicilan yang tetap dibayar saat pemasukan terhenti untuk menghitung dana darurat.'});
  else if (s.targets.emergency>s.start.emergency) notes.push({tone:'good',title:'Target dana darurat',
    text:'Setara {months} bulan biaya yang perlu ditanggung saat pemasukan terhenti. Jumlah bulan bisa diubah di Rencana.',
    values:{months:s.plan.emergencyInvest},amount:s.targets.emergency});
  else if (s.contribution>0) notes.push({tone:'good',title:'Setoran bulanan yang muat',text:'Atur tujuan untuk menentukan ke mana setoran dialokasikan.',amount:s.contribution});
  else notes.push({tone:'neutral',title:'Ruang setoran terbatas',text:'Tinjau biaya fleksibel atau kelipatan setoran untuk membuka ruang tabungan.'});
  if (s.income>0 && s.debt/s.income>s.plan.debtLimit/100) notes.push({tone:'warn',title:'Cicilan di atas batas rencana',text:'Tinjau cicilan berjalan dan pengeluaran bulanan sebelum menambah komitmen.'});
  if (!s.rolling&&s.activeGoals.length) notes.push({tone:'neutral',title:'Catat saldo tujuan',text:'Isi saldo akhir bulan untuk tujuan aktif agar perkiraan memakai posisi terkini.'});
  if (projection.weddingGap > 0) notes.push({ tone:'warn', title:'Setoran belum cukup untuk '+s.goalNames.wedding, text:'Bandingkan penyesuaian target biaya, jangka waktu, atau setoran.', amount:projection.weddingGap });
  for (const kind of ['ev','home']) {
    const check = loan(s, kind);
    if (check?.spare < 0) notes.push({ tone:'warn', title:kind === 'ev' ? 'Cicilan kendaraan menekan kas' : 'KPR menekan kas',
      text:'Uji DP lebih besar, harga lebih rendah, atau setoran yang masih bisa dijaga sebelum membandingkan penawaran.', amount:-check.spare });
  }
  return notes;
}
