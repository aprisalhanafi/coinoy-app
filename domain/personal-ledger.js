import {activity,applyLedger,balances,defaults,refundStatus,rupiahSplits,sumActivity,toRupiah,transactionAmount,withDefaultCategories} from './preview/ledger.js';
import {monthAfter,requireValue} from './preview/values.js';
import {applyBcaLedger,keepBcaRemoval} from './bca-ledger.js';

export function newPersonalLedger() {
  return {ledger:{accounts:[],categories:structuredClone(defaults),transactions:[],rules:[],batches:[]}};
}

// Ledgers saved before the wider category set gain the missing default groups when they are read.
export function normalizePersonalLedger(state) {
  const categories=state?.ledger?.categories&&withDefaultCategories(state.ledger.categories);
  return !categories||categories===state.ledger.categories?state:{...state,ledger:{...state.ledger,categories}};
}

export function applyPersonalLedger(current,command,today,context) {
  requireValue(command && typeof command.type==='string','Permintaan Harian tidak valid.');
  if(command.type.startsWith('bca-'))return applyBcaLedger(current,command,today,context);
  const next=structuredClone(current);
  const ids=command.type==='transaction-remove'?new Set(command.ids??[command.id]):null;
  const removed=ids?next.ledger.transactions.filter(row=>ids.has(row.id)):[];
  requireValue(applyLedger(next.ledger,command,today,{requireOpeningDate:true}),'Tindakan Harian tidak tersedia.');
  removed.forEach(row=>keepBcaRemoval(next,row));
  return next;
}

export function cashFromAccounts(ledger) {
  const included=balances(ledger).filter(account=>account.cash);
  if(!included.length)return null;
  return {amount:included.reduce((total,row)=>total+row.rupiah,0),included,
    pending:ledger.transactions.filter(row=>row.pending&&included.some(account=>
      account.id===row.account||account.id===row.destination)).length};
}

// The cash calendar starts from what the accounts hold, so Beranda shows one balance instead of three. A non-credit
// account below zero that was never compared means its opening balance is missing; then the accounts are not trusted.
export function liveCashBalance(ledger) {
  const snapshot=ledger?cashFromAccounts(ledger):null;
  if(!snapshot)return null;
  if(snapshot.included.some(row=>row.rupiah<0&&row.kind!=='Kartu kredit'&&!row.reconciled))return null;
  return snapshot.amount;
}

// What the cash calendar can take from the accounts: a balance, `unchecked` when cash accounts exist but one needs
// comparing first (so the page can send the person there instead of asking for a typed balance), or nothing.
export function accountCash(ledger) {
  const amount=liveCashBalance(ledger);
  if(amount!==null)return {amount};
  return ledger&&cashFromAccounts(ledger)?{unchecked:true}:null;
}

export function withAccountBalance(calendar,cash,today) {
  const amount=typeof cash==='number'?cash:cash?.amount;
  if(amount===null||amount===undefined)return {calendar,source:cash?.unchecked?'accounts-unchecked':'manual'};
  return {calendar:{...calendar,settings:{...calendar.settings,balance:amount,balanceDate:today}},source:'accounts'};
}

export function personalMonth(ledger,month,today) {
  const rows=activity(ledger,{from:month+'-01',to:[month+'-31',today].sort()[0]});
  const totals=sumActivity(rows);
  const posted=rows.filter(row=>!row.pending&&row.kind!=='transfer');
  return {...totals,posted:posted.length,hasIncome:posted.some(row=>row.kind==='income'),
    hasExpense:posted.some(row=>row.kind==='expense'),
    refunds:sumActivity(posted.filter(row=>row.refundFor)).income,
    salary:sumActivity(posted.filter(row=>row.category==='gaji'&&!row.refundFor)).income};
}

const defaultLinks={makan:'workMeals',kebutuhan:'workMeals',rumah:'housing',tagihan:'bills',bensin:'fuel',hiburan:'date',kesehatan:'health'};
export function ledgerBudgetPosition(category,categories) {
  if(!category)return '';
  if(category.budgetPosition!=null)return category.budgetPosition;
  const parent=categories.find(row=>row.id===category.parent);
  return (parent?ledgerBudgetPosition(parent,categories):defaultLinks[category.id])??'';
}

export function personalBudget(ledger,lines,period,today) {
  const budgets=new Map(lines.map(line=>[line.id,{...line,spent:0}]));
  const unassigned=new Map();
  const seen=new Set();
  for(const row of activity(ledger,{from:period+'-01',to:[period+'-31',today].sort()[0]})) {
    if(row.kind!=='expense'||row.pending||row.adjustment)continue;
    const refunded=row.refundExpected?refundStatus(ledger,row,today).received:0;
    const net=toRupiah(row.amount-refunded,row.currency,row.rate);
    for(const part of rupiahSplits(row,refunded>0?net:undefined)) {
      seen.add(part.category);
      const category=ledger.categories.find(item=>item.id===part.category);
      const line=budgets.get(ledgerBudgetPosition(category,ledger.categories));
      if(line)line.spent+=part.amount;
      else unassigned.set(part.category,(unassigned.get(part.category)??0)+part.amount);
    }
  }
  return {lines:[...budgets.values()].filter(row=>row.amount||row.spent).map(row=>({...row,left:row.amount-row.spent})),
    unassigned:[...unassigned].map(([id,amount])=>({id,amount})),categories:ledger.categories.filter(row=>seen.has(row.id))};
}

export const scheduleName=label=>label.trim().toLocaleLowerCase('id-ID').replace(/\s+/g,' ');

export function repeatExpenses(ledger,today,months=3) {
  const groups=new Map();
  for(const row of activity(ledger,{from:monthAfter(today,-4).slice(0,7)+'-01',to:today})) {
    if(row.kind!=='expense'||row.pending||row.refundExpected||row.adjustment)continue;
    const key=row.account+':'+scheduleName(row.label);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  const matches=[];
  for(const [key,rows] of groups) {
    const byMonth=Array.from({length:months},(_,index)=>-index).map(offset=>{
      const period=monthAfter(rows[0].date,offset).slice(0,7);
      return rows.filter(row=>row.date.startsWith(period));
    });
    if(byMonth.some(hits=>hits.length!==1))continue;
    const recent=byMonth.map(([row])=>row);
    const last=recent[0], date=monthAfter(last.date,1);
    const amounts=recent.map(transactionAmount);
    if(date<today||recent.some((row,index)=>
      Math.abs(Date.parse(monthAfter(last.date,-index))-Date.parse(row.date))>3*86_400_000)||
      Math.min(...amounts)<Math.max(...amounts)*.8)continue;
    matches.push({key,label:last.label,amount:amounts[0],date,last:last.date,history:recent.map((row,index)=>({
      date:row.date,amount:amounts[index],
    }))});
  }
  return matches.sort((a,b)=>a.date.localeCompare(b.date));
}

// Monthly bills seen in the last two months that the cash calendar does not schedule yet, ready to add with one tap.
export function unscheduledBills(ledger,today,entries=[]) {
  const scheduled=new Set(entries.filter(entry=>entry.kind==='expense').map(entry=>scheduleName(entry.label)));
  return repeatExpenses(ledger,today,2).filter(bill=>!scheduled.has(scheduleName(bill.label)));
}

// Budget lines that are usually paid on a set day each month. The cash calendar offers them before the ledger has two
// months of history, so a new person sees their rent and bills coming instead of an empty calendar.
const DATED_BUDGET_LINES=['housing','utilities','phone','bills','debtPayment'];
export function budgetBills(budgetLines=[],entries=[]) {
  const scheduled=new Set(entries.filter(entry=>entry.kind==='expense').map(entry=>scheduleName(entry.label)));
  return budgetLines.filter(line=>DATED_BUDGET_LINES.includes(line.id)&&line.amount>0&&line.label&&!scheduled.has(scheduleName(line.label)))
    .map(line=>({key:'budget:'+line.id,id:line.id,label:line.label,amount:line.amount,custom:Boolean(line.custom)}));
}

// The next date on day `dayOfMonth` (1-31) from today, moved to the month's last day in shorter months.
export function nextMonthDay(today,dayOfMonth) {
  const at=(year,month)=>{
    const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
    return new Date(Date.UTC(year,month,Math.min(dayOfMonth,last))).toISOString().slice(0,10);
  };
  const [year,month]=today.split('-').map(Number);
  const here=at(year,month-1);
  return here>=today?here:at(year,month);
}

// Storage split for the personal ledger: transactions are kept per month of their date, and `order` records the
// original sequence as runs of months so the joined list comes back in exactly the order it was saved.
export const ledgerParts={
  split(state) {
    const chunks={},order=[];
    for(const row of state.ledger.transactions) {
      const name=/^\d{4}-\d{2}/.test(row.date??'')?row.date.slice(0,7):'other';
      (chunks[name]??=[]).push(row);
      if(order.at(-1)?.[0]===name)order.at(-1)[1]++;
      else order.push([name,1]);
    }
    return {head:{...state,ledger:{...state.ledger,transactions:[]}},chunks,order};
  },
  join(head,chunks,order=[]) {
    const queues=Object.fromEntries(Object.entries(chunks).map(([name,rows])=>[name,[...rows]]));
    const transactions=[];
    for(const [name,count] of order)transactions.push(...(queues[name]??[]).splice(0,count));
    // Anything the order did not account for is kept rather than lost.
    for(const rows of Object.values(queues))transactions.push(...rows);
    return {...head,ledger:{...head.ledger,transactions}};
  },
};

// A budget proposal from what was actually spent: the average per budget line over the last complete months that have
// recorded spending (up to `months`). Categories not linked to any line count toward "Pengeluaran lain" (`unlisted`),
// so the proposed total matches real spending. Amounts round up to the nearest thousand.
export function budgetFromActual(ledger,lines,today,months=3) {
  if(!ledger||!lines?.length)return null;
  const used=[];
  for(let back=1;back<=12&&used.length<months;back++) {
    const period=monthAfter(today.slice(0,7)+'-01',-back).slice(0,7);
    const summary=personalBudget(ledger,lines.map(line=>({...line,amount:0})),period,period+'-31');
    const spent=summary.lines.reduce((total,row)=>total+row.spent,0)+summary.unassigned.reduce((total,row)=>total+row.amount,0);
    if(spent>0)used.push({period,summary});
  }
  if(!used.length)return null;
  const totals=new Map(lines.map(line=>[line.id,0]));
  let unassigned=0;
  for(const {summary} of used) {
    for(const row of summary.lines)totals.set(row.id,(totals.get(row.id)??0)+row.spent);
    unassigned+=summary.unassigned.reduce((total,row)=>total+row.amount,0);
  }
  if(totals.has('unlisted'))totals.set('unlisted',totals.get('unlisted')+unassigned);
  const round=amount=>Math.ceil(amount/used.length/1000)*1000;
  return {months:used.map(row=>row.period).reverse(),unassigned:round(unassigned),
    lines:lines.map(line=>({id:line.id,label:line.label,current:line.amount??0,suggested:round(totals.get(line.id)??0)}))};
}
