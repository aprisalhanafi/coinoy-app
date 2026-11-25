import {cashDate,cashProjection,dayAfter} from './cash-calendar.js';
import {project,purchase} from './finance.js';
import {offerNumbers} from './preview/decisions.js';
import {choice,dated,integer,monthAfter,number,requireValue,text} from './preview/values.js';

const maximumMoney=1_000_000_000_000;
export const purchaseGoals=['emergency','wedding','ev','home'];
export const purchaseOptions={now:'Sesuai penawaran',delay:'Tunda pembelian',down:'Ubah uang muka'};
export const purchaseCashLabels={
  fits:'Saldo memenuhi batas',below:'Saldo di bawah batas',missing:'Kalender perlu diperbarui',
  outside:'Di luar kalender 45 hari',past:'Tanggal sudah lewat',offline:'Kalender belum tersedia',
};

export function scenarioInput(draft) {
  const terms=draft?.terms;
  const kind=choice(terms?.kind,['ev','home','other']);
  const mode=choice(terms.mode,['fixed','rate']);
  const down=integer(terms.down);
  const fees=integer(terms.fees,0,maximumMoney-down);
  const months=integer(terms.months,1,360);
  const price=terms.price==null&&mode==='fixed'?null:integer(terms.price,down+1);
  const ownership=integer(terms.ownership);
  const fixedMonths=mode==='rate'?integer(terms.fixedMonths,1,months):months;
  const rate=mode==='rate'?number(terms.rate,0,80):0;
  const floating=mode==='rate'&&terms.floating!=null?number(terms.floating,0,80):null;
  const payment=mode==='fixed'?integer(terms.payment,1):null;
  const hasAlternative=draft.alternative?.down!=null||mode==='fixed'&&draft.alternative?.payment!=null;
  const alternative=!hasAlternative?null:{
    down:integer(draft.alternative.down,0,Math.min(maximumMoney-fees,price==null?maximumMoney:price-1)),
    payment:mode==='fixed'?integer(draft.alternative.payment,1):null,
  };
  const date=cashDate(draft.date);
  return {
    label:text(draft.label),terms:{kind,mode,down,fees,months,price,ownership,fixedMonths,rate,floating,payment},
    date,delay:dated(draft.delay,dayAfter(date),monthAfter(date,24)),alternative,
    goal:choice(draft.goal??null,[null,...purchaseGoals]),roomLimit:integer(draft.roomLimit??0),
  };
}

function monthsBetween(start,end) {
  return (Number(end.slice(0,4))-Number(start.slice(0,4)))*12+Number(end.slice(5,7))-Number(start.slice(5,7));
}

function checkCash(calendar,today,date,amount,label,base) {
  if(date<today)return {status:'past',minimum:null};
  if(date>dayAfter(today,44))return {status:'outside',minimum:null};
  if(!calendar)return {status:'offline',minimum:null};
  if(base.issues.length)return {status:'missing',minimum:null};
  const trial=amount===0?base:cashProjection(calendar,today,{date,amount,label});
  return {status:trial.breach?'below':'fits',minimum:trial.minimum,minimumDate:trial.minimumDate};
}

export function comparePurchaseScenario(input,{summary,calendar,today}) {
  const hasGoal=summary.configured&&input.goal&&summary.targets[input.goal]>0;
  const baseHit=hasGoal?project(summary,180,{untilGoal:input.goal}).firstHit[input.goal]??null:null;
  const baseCash=calendar?cashProjection(calendar,today):null;
  const terms=input.terms;
  const options=[['now',input.date,terms],['delay',input.delay,terms]];
  if(input.alternative)options.push(['down',input.date,{...terms,...input.alternative}]);
  const rows=options.map(([id,date,offer])=>{
    const prices=offerNumbers(offer);
    const monthly=prices.first+offer.ownership;
    const budget=purchase(summary,prices.upfront,monthly);
    const remaining=budget===null?null:summary.available-monthly;
    const lateMonthly=prices.later===null?null:prices.later+offer.ownership;
    const lowestRoom=remaining===null?null:summary.available-Math.max(monthly,lateMonthly??monthly);
    const firstMonth=Math.max(1,monthsBetween(today,date)+1);
    const result={id,date,upfront:prices.upfront,monthly,lateMonthly,total:prices.ownershipTotal,
      remaining,lowestRoom,saving:budget?.saving??null,
      budgetStatus:lowestRoom===null?'unknown':lowestRoom<0?'deficit':lowestRoom<input.roomLimit?'under-limit':'within-limit',
      cash:checkCash(calendar,today,date,prices.upfront,input.label,baseCash),
      goalStatus:!hasGoal?'unknown':date<today?'past':lateMonthly===null?'missing-rate':'projected',
      goalHit:null,goalDate:null};
    if(result.goalStatus==='projected') {
      function monthlyCost(month) {
        const elapsed=month-firstMonth;
        if(elapsed<0)return 0;
        if(elapsed>=offer.months)return offer.ownership;
        return elapsed<prices.fixed?monthly:lateMonthly;
      }
      const hit=project(summary,180,{monthlyCost,untilGoal:input.goal}).firstHit[input.goal]??null;
      result.goalHit=hit;
      result.goalDate=hit===null?null:monthAfter(today,hit).slice(0,7);
    }
    return result;
  });
  return {rows,baseHit,baseGoalDate:baseHit===null?null:monthAfter(today,baseHit).slice(0,7),
    baseCash:baseCash?.issues.length===0?{minimum:baseCash.minimum,reserve:baseCash.reserve}:null};
}

export function purchaseChanges(before,after) {
  for(const next of after.rows) {
    const saved=before.rows.find(row=>row.id===next.id);
    if(!saved)continue;
    if(saved.budgetStatus!==next.budgetStatus&&saved.budgetStatus!=='unknown'&&next.budgetStatus!=='unknown')
      return {option:next.id,metric:'budget',before:saved.lowestRoom,after:next.lowestRoom};
    if(saved.cash.status!==next.cash.status&&['fits','below'].includes(saved.cash.status)&&['fits','below'].includes(next.cash.status))
      return {option:next.id,metric:'cash',before:saved.cash.minimum,after:next.cash.minimum};
    if(saved.goalStatus==='projected'&&next.goalStatus==='projected'&&saved.goalHit!==next.goalHit)
      return {option:next.id,metric:'goal',before:saved.goalDate,after:next.goalDate};
  }
  return null;
}

export function purchaseHref(query={}) {
  const search=new URLSearchParams(query).toString();
  return 'keputusan/penawaran/uji'+(search?'?'+search:'');
}
