import {activity,refundStatus,rupiahSplits,sumActivity,toRupiah} from './preview/ledger.js';

// Month arithmetic on "YYYY-MM" keys.
export function shiftMonth(month,offset) {
  const at=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+offset,1));
  return at.toISOString().slice(0,7);
}
const lastDay=month=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
const pad=day=>String(day).padStart(2,'0');

// The last day counted in a month. While `period` is the running month, every compared month stops at the same day,
// so "so far this month" is never weighed against whole months.
function monthEnd(month,cut,today) {
  const end=month+'-'+pad(cut?Math.min(cut,lastDay(month)):lastDay(month));
  return end<today?end:today;
}

// The first month with any money recorded: an account's opening (or balance-check) date or the oldest transaction.
export function firstMonth(ledger) {
  const dates=[...ledger.accounts.map(row=>row.openingDate??row.checked).filter(Boolean),...ledger.transactions.map(row=>row.date)].sort();
  return dates[0]?.slice(0,7)??null;
}

// Months from `count` back to the running one, starting no earlier than the first month with data.
function recentMonths(ledger,today,count) {
  const current=today.slice(0,7), first=firstMonth(ledger)??current;
  return Array.from({length:count},(_,index)=>shiftMonth(current,index-count+1)).filter(month=>month>=first);
}

// Money in and out per month for the last `count` months, oldest first. Transfers between one's own accounts and
// unfinished transactions are left out. The running month is marked `partial`.
export function monthlySeries(ledger,today,count=6) {
  const current=today.slice(0,7);
  return recentMonths(ledger,today,count).map(month=>{
    const totals=sumActivity(activity(ledger,{from:month+'-01',to:monthEnd(month,0,today)}));
    return {month,income:totals.income,expense:totals.expense,net:totals.net,partial:month===current};
  });
}

// Spending per category between two dates, net of refunds already received, split transactions counted per part.
export function categorySpend(ledger,from,to,today=to) {
  const spend=new Map();
  for(const row of activity(ledger,{from,to})) {
    if(row.kind!=='expense'||row.pending)continue;
    const refunded=row.refundExpected?refundStatus(ledger,row,today).received:0;
    const net=toRupiah(row.amount-refunded,row.currency,row.rate);
    for(const part of rupiahSplits(row,refunded>0?net:undefined)) {
      if(part.amount>0)spend.set(part.category,(spend.get(part.category)??0)+part.amount);
    }
  }
  return spend;
}

export const compareModes=['last','avg2','avg3','year'];

// The months a comparison looks at: last month, the average of the last two or three, the same month last year,
// or one chosen month ("YYYY-MM").
export function baselineMonths(period,compare) {
  if(/^\d{4}-\d{2}$/.test(compare??''))return compare<period?[compare]:[];
  if(compare==='avg2')return [shiftMonth(period,-1),shiftMonth(period,-2)];
  if(compare==='avg3')return [shiftMonth(period,-1),shiftMonth(period,-2),shiftMonth(period,-3)];
  if(compare==='year')return [shiftMonth(period,-12)];
  return [shiftMonth(period,-1)];
}

const minChange=20_000, minShare=10;

// Spending per category in `period` against a baseline, with the changes worth reading first. Everything is computed
// here from recorded transactions (including ones booked from bank notifications); copy and AI only phrase it.
export function compareCategories(ledger,today,{period=today.slice(0,7),compare='last'}={}) {
  const cut=period===today.slice(0,7)?Number(today.slice(8,10)):0;
  const months=baselineMonths(period,compare);
  const current=categorySpend(ledger,period+'-01',monthEnd(period,cut,today),today);
  const recorded=months.filter(month=>ledger.transactions.some(row=>!row.pending&&row.date.startsWith(month)));
  const baseline=new Map();
  for(const month of recorded) {
    for(const [id,amount] of categorySpend(ledger,month+'-01',monthEnd(month,cut,today),today)) {
      baseline.set(id,(baseline.get(id)??0)+amount/recorded.length);
    }
  }
  const names=new Map(ledger.categories.map(row=>[row.id,row.name]));
  const rows=[...new Set([...current.keys(),...baseline.keys()])].map(id=>{
    const now=current.get(id)??0, before=Math.round(baseline.get(id)??0);
    return {id,name:names.get(id)??'Lainnya',current:now,baseline:before,diff:now-before,
      pct:before>0?Math.round((now-before)/before*100):null};
  }).sort((a,b)=>b.current-a.current||b.baseline-a.baseline);
  const total={current:rows.reduce((sum,row)=>sum+row.current,0),baseline:rows.reduce((sum,row)=>sum+row.baseline,0)};
  total.diff=total.current-total.baseline;
  total.pct=total.baseline>0?Math.round(total.diff/total.baseline*100):null;
  const notable=row=>Math.abs(row.diff)>=minChange&&(row.pct===null||Math.abs(row.pct)>=minShare);
  const available=recorded.length>0;
  return {period,compare,months,recorded,partial:cut>0,through:cut,available,rows,total,
    up:available?rows.filter(row=>row.diff>0&&notable(row)).sort((a,b)=>b.diff-a.diff).slice(0,3):[],
    down:available?rows.filter(row=>row.diff<0&&row.current>0&&notable(row)).sort((a,b)=>a.diff-b.diff).slice(0,3):[]};
}

// Monthly spending of the categories that cost the most over the last `count` months, oldest month first.
// Months before the first recorded money are left out.
export function categoryTrend(ledger,today,{count=6,top=6}={}) {
  const months=recentMonths(ledger,today,count);
  const spend=months.map(month=>categorySpend(ledger,month+'-01',monthEnd(month,0,today),today));
  const totals=new Map();
  for(const map of spend)for(const [id,amount] of map)totals.set(id,(totals.get(id)??0)+amount);
  const names=new Map(ledger.categories.map(row=>[row.id,row.name]));
  return {months,categories:[...totals].sort((a,b)=>b[1]-a[1]).slice(0,top).map(([id,total])=>({
    id,name:names.get(id)??'Lainnya',total,values:spend.map(map=>map.get(id)??0),
  }))};
}

// The facts an AI may phrase advice about: changed categories only, with numbers it must not repeat.
export function adviceFacts(comparison) {
  return [...comparison.up.map(row=>({...row,change:'up'})),...comparison.down.slice(0,1).map(row=>({...row,change:'down'}))]
    .map(({id,name,current,baseline,diff,pct,change})=>({id,name,current,baseline,diff,pct,change}));
}
