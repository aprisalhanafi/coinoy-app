import { GOALS, EXPENSES, LEGACY_EXPENSE_NAMES, WORKBOOK_ASSUMPTIONS, newState, validateState } from './finance.js';

const workbookPlan = {
  9:'bonus',10:'bonusMonth',30:'weddingPrice',31:'weddingMonths',32:'evPrice',33:'homePrice',34:'evShare',35:'afterWedding',
  43:'weddingInflation',44:'evInflation',45:'homeInflation',46:'inflation',47:'savingsYield',48:'investmentYield',
  50:'evDown',51:'evFees',52:'evYears',53:'evRate',54:'evRunning',55:'evSavings',57:'homeDown',58:'homeFees',59:'homeYears',
  60:'homeRate',61:'debtLimit',63:'emergencyFirst',64:'emergencyInvest',65:'emergencyFull',66:'emergencyShare',
  67:'emergencyLaterShare',68:'investBefore',69:'investAfter',70:'rounding',77:'homeRunning',
};
const fractionalCells = new Set([34,43,44,45,46,47,48,50,53,57,60,61,66,67,68,69]);
const amount = value => typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;

function sheetMonth(value) {
  if (typeof value !== 'number' || value < 36526 || value > 73050) return null;
  return new Date(Date.UTC(1899,11,30) + Math.round(value)*86400000).toISOString().slice(0,7);
}

export function stateFromWorkbook({input, actual = {}, position = {}}) {
  if (!input || amount(input.C7) === null) throw new Error('Workbook perlu tab Input Ruang Dana dengan nominal pemasukan di sel C7.');
  const state = newState();
  state.onboarded = true;
  const owner = state.members.owner;
  owner.income = amount(input.C7);
  owner.siblingRate = typeof input.C8 === 'number' ? input.C8 * 100 : 0;
  owner.supportName = owner.siblingRate>0?'Transfer ke adik':'';
  owner.essential = amount(input.C29);
  for (const [i,[key]] of EXPENSES.entries()) owner.budget[key] = amount(input['C'+(12+i)]) ?? 0;
  owner.expenseNames = Object.fromEntries(Object.entries(LEGACY_EXPENSE_NAMES).filter(([key])=>owner.budget[key]>0));
  for (const [i,key] of GOALS.entries()) owner.opening[key] = amount(input['C'+(36+i)]);
  Object.assign(state.plans.owner,WORKBOOK_ASSUMPTIONS);
  for (const [row,key] of Object.entries(workbookPlan)) {
    const value = input['C'+row];
    if (typeof value === 'number' && Number.isFinite(value)) {
      state.plans.owner[key] = fractionalCells.has(Number(row)) ? Math.round(value*1000000)/10000 : Math.round(value);
    }
  }
  if (state.plans.owner.weddingPrice>0) state.plans.owner.goalName='Dana nikah';
  if (state.plans.owner.evPrice>0) state.plans.owner.vehicleName='Mobil listrik';
  for (let row = 10; row <= 369; row++) {
    const activityMonth = sheetMonth(actual['B'+row]);
    const ledgerMonth = sheetMonth(position['B'+row]);
    if (activityMonth) {
      const rec = {income:amount(actual['C'+row]),spent:amount(actual['D'+row]),saved:amount(actual['E'+row]),
        planned:amount(actual['F'+row]),note:typeof actual['J'+row] === 'string' ? actual['J'+row] : ''};
      if (Object.values(rec).some(n => n !== null && n !== '')) state.actual.owner[activityMonth] = rec;
    }
    if (ledgerMonth) {
      const rec = Object.fromEntries([...GOALS,'other','debt'].map((key,i)=>[key,amount(position['CDEFGHIJ'[i]+row])]));
      if (Object.values(rec).some(n => n !== null)) state.positions.owner[ledgerMonth] = rec;
    }
  }
  return validateState(state);
}

export function mergeWorkbookPlan(current,imported) {
  const next=structuredClone(current);
  const {name,extraExpenses}=next.members.owner;
  const {savingTarget,emergencyTarget}=next.plans.owner;
  next.members.owner={...imported.members.owner,name,extraExpenses};
  next.plans.owner={...imported.plans.owner,savingTarget,emergencyTarget};
  next.actual.owner={...imported.actual.owner,...next.actual.owner};
  next.positions.owner={...imported.positions.owner,...next.positions.owner};
  next.onboarded=true;
  return validateState(next);
}
