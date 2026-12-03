import {activity,sumActivity} from './preview/ledger.js';
import {categorySpend,firstMonth} from './insights.js';
import {scheduleName} from './personal-ledger.js';

// The year a review is offered for: through December the running year, through January the one that just ended.
export function reviewYear(today) {
  const month=Number(today.slice(5,7)), year=Number(today.slice(0,4));
  return month===12?year:month===1?year-1:null;
}

// Fewer months than this make a thin review (one bar, a saving rate swung by a single month), so it is not promoted
// on Beranda or Transaksi yet, and the page leaves the rate out.
export const REVIEW_MIN_MONTHS=3;
export function reviewReady(ledger,today) {
  const year=today?reviewYear(today):null;
  return Boolean(year&&ledger&&(yearReview(ledger,year,today)?.recorded??0)>=REVIEW_MIN_MONTHS);
}

const topCategory=(categories,id)=>{
  let row=categories.find(item=>item.id===id), guard=0;
  while(row?.parent&&guard++<8)row=categories.find(item=>item.id===row.parent)??null;
  return row??{id,name:id};
};

// One year of recorded money in the same terms as the Grafik page: money in and out per month (own transfers,
// unfinished rows and balance adjustments left out), spending per top-level category net of refunds received, and a
// few highlights. Months before the first record are skipped. Returns null when the year has no posted transactions.
export function yearReview(ledger,year,today) {
  if(!ledger)return null;
  const first=firstMonth(ledger), end=[year+'-12-31',today].sort()[0];
  const months=[];
  for(let index=1;index<=12;index++) {
    const month=year+'-'+String(index).padStart(2,'0');
    if(month>end.slice(0,7)||(first&&month<first))continue;
    const rows=activity(ledger,{from:month+'-01',to:[month+'-31',end].sort()[0]});
    const totals=sumActivity(rows);
    const posted=rows.filter(row=>!row.pending&&row.kind!=='transfer'&&!row.adjustment).length;
    months.push({month,income:totals.income,expense:totals.expense,net:totals.net,posted,partial:month===today.slice(0,7)});
  }
  // A running month with nothing recorded yet would read as a sudden drop to zero, so it is left off.
  if(months.at(-1)?.partial&&!months.at(-1).posted)months.pop();
  // Months between an account's opening and its first transaction are empty, not quiet; the year starts at the first.
  while(months.length&&!months[0].posted)months.shift();
  const recorded=months.filter(row=>row.posted>0);
  if(!recorded.length)return null;
  const income=recorded.reduce((sum,row)=>sum+row.income,0), expense=recorded.reduce((sum,row)=>sum+row.expense,0);

  const spend=new Map();
  for(const [id,amount] of categorySpend(ledger,year+'-01-01',end,today)) {
    const top=topCategory(ledger.categories,id);
    const entry=spend.get(top.id)??{id:top.id,name:top.name,amount:0};
    entry.amount+=amount;
    spend.set(top.id,entry);
  }
  const spent=[...spend.values()].reduce((sum,row)=>sum+row.amount,0);
  const categories=[...spend.values()].sort((a,b)=>b.amount-a.amount)
    .map(row=>({...row,share:spent>0?row.amount/spent:0}));

  // Highlights compare whole months only, so a running December is not called the lightest month.
  const whole=recorded.filter(row=>!row.partial&&row.expense>0);
  const byExpense=[...whole].sort((a,b)=>b.expense-a.expense);

  // The category whose monthly average moved most between the first and second half of the recorded whole months.
  let change=null;
  if(whole.length>=4) {
    const half=Math.floor(whole.length/2), early=whole.slice(0,half), late=whole.slice(-half);
    const average=list=>{
      const totals=new Map();
      for(const row of list)for(const [id,amount] of categorySpend(ledger,row.month+'-01',row.month+'-31',today)) {
        const top=topCategory(ledger.categories,id).id;
        totals.set(top,(totals.get(top)??0)+amount/list.length);
      }
      return totals;
    };
    const before=average(early), after=average(late);
    const floor=whole.reduce((sum,row)=>sum+row.expense,0)/whole.length*.05;
    for(const id of new Set([...before.keys(),...after.keys()])) {
      const from=before.get(id)??0, to=after.get(id)??0;
      if(Math.max(from,to)<floor||from===0)continue;
      const ratio=(to-from)/from;
      if(Math.abs(ratio)>=.2&&(!change||Math.abs(ratio)>Math.abs(change.ratio))) {
        change={id,name:topCategory(ledger.categories,id).name,ratio,from:early[0].month,to:late.at(-1).month};
      }
    }
  }

  // The place paid most often, by count only.
  const visits=new Map();
  for(const row of activity(ledger,{from:year+'-01-01',to:end})) {
    if(row.kind!=='expense'||row.pending||row.adjustment)continue;
    const key=scheduleName(row.label??'');
    if(!key)continue;
    const entry=visits.get(key)??{label:row.label.trim(),count:0};
    entry.count++;
    visits.set(key,entry);
  }
  const habit=[...visits.values()].sort((a,b)=>b.count-a.count)[0];

  const postedRows=activity(ledger,{from:year+'-01-01',to:end}).filter(row=>!row.pending&&row.kind!=='transfer'&&!row.adjustment);
  return {year,months,recorded:recorded.length,income,expense,net:income-expense,
    savingRate:income>0?(income-expense)/income:null,categories,
    heaviest:byExpense.length>1?byExpense[0]:null,lightest:byExpense.length>1?byExpense.at(-1):null,
    change,habit:habit&&habit.count>=3?habit:null,
    count:postedRows.length,days:new Set(postedRows.map(row=>row.date)).size};
}

// The share card carries no money amounts: only the year, how much was recorded, the top categories by name and a
// spoken summary of the saving rate.
export function shareSummary(review) {
  if(!review)return null;
  const rate=review.savingRate;
  const saving=rate===null?'unknown':rate>=.2?'strong':rate>=.05?'some':rate>=0?'even':'over';
  return {year:review.year,months:review.recorded,days:review.days,saving,
    top:review.categories.slice(0,3).map(row=>row.name),change:review.change&&{name:review.change.name,up:review.change.ratio>0}};
}
