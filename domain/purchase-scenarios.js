import {cashDate,cashProjection,dayAfter} from './cash-calendar.js';
import {project,purchase} from './finance.js';
import {offerNumbers} from './preview/decisions.js';
import {choice,dated,integer,monthAfter,number,requireValue,text} from './preview/values.js';

const maximumMoney=1_000_000_000_000;
export const purchaseGoals=['emergency','wedding','ev','home'];
export const purchaseOptions={now:'Sesuai penawaran',delay:'Tunda pembelian',down:'Ubah uang muka',cash:'Bayar tunai'};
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
  const prepaid=integer(terms.prepaid??0,0,Math.min(1,fixedMonths));
  const rate=mode==='rate'?number(terms.rate,0,80):0;
  const floating=mode==='rate'&&terms.floating!=null?number(terms.floating,0,80):null;
  const payment=mode==='fixed'?integer(terms.payment,1):null;
  const hasAlternative=draft.alternative?.down!=null||mode==='fixed'&&draft.alternative?.payment!=null;
  let alternative=null;
  if(hasAlternative) {
    const downAmount=integer(draft.alternative.down,0,price==null?maximumMoney:price-1);
    const alternateFees=prepaid?integer(draft.alternative.fees,0,maximumMoney-downAmount):fees;
    requireValue(downAmount+alternateFees<=maximumMoney,'Total uang di awal melampaui batas simulasi.');
    const estimate=mode==='fixed'&&draft.alternative.estimate===true;
    requireValue(!estimate||price!==null,'Isi harga aset untuk memperkirakan cicilan dari pokok yang berubah.');
    alternative={down:downAmount,fees:alternateFees,estimate,payment:mode!=='fixed'?null:estimate
      ?Math.max(1,Math.round(payment*(price-downAmount)/(price-down))):integer(draft.alternative.payment,1)};
  }
  const cash=draft.cash?.price>0?{price:integer(draft.cash.price,1),fees:integer(draft.cash.fees,0,maximumMoney-draft.cash.price)}:null;
  const date=cashDate(draft.date);
  return {
    label:text(draft.label),terms:{kind,mode,down,fees,months,price,ownership,fixedMonths,rate,floating,payment,prepaid},
    date,delay:dated(draft.delay,dayAfter(date),monthAfter(date,24)),alternative,cash,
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
  return {status:trial.breach?'below':'fits',minimum:trial.minimum,minimumDate:trial.minimumDate,
    breach:trial.breach,shortfall:trial.breach?Math.max(0,trial.reserve-trial.minimum):null};
}

export function comparePurchaseScenario(input,{summary,calendar,today}) {
  const hasGoal=summary.configured&&input.goal&&summary.targets[input.goal]>0;
  const baseHit=hasGoal?project(summary,180,{untilGoal:input.goal}).firstHit[input.goal]??null:null;
  const baseCash=calendar?cashProjection(calendar,today):null;
  const terms=input.terms;
  const options=[['now',input.date,terms],['delay',input.delay,terms]];
  if(input.alternative)options.push(['down',input.date,{...terms,...input.alternative}]);
  if(input.cash)options.push(['cash',input.date,{...terms,mode:'fixed',price:input.cash.price,down:input.cash.price,
    fees:input.cash.fees,payment:0,prepaid:0}]);
  const rows=options.map(([id,date,offer])=>{
    const prices=offerNumbers(offer);
    const monthly=prices.first+offer.ownership;
    const budget=purchase(summary,prices.upfront,monthly);
    const remaining=budget===null?null:summary.available-monthly;
    const lateMonthly=prices.later===null?null:prices.later+offer.ownership;
    const lowestRoom=remaining===null?null:summary.available-Math.max(monthly,lateMonthly??monthly);
    const firstMonth=Math.max(1,monthsBetween(today,date)+1);
    const cash=checkCash(calendar,today,date,prices.upfront,input.label,baseCash);
    const budgetStatus=lowestRoom===null?'unknown':lowestRoom<0?'deficit':lowestRoom<input.roomLimit?'under-limit':'within-limit';
    const outcome=cash.status==='below'||budgetStatus==='deficit'||budgetStatus==='under-limit'?'below':
      cash.status!=='fits'||budgetStatus==='unknown'||lateMonthly===null?'review':'fits';
    const result={id,date,down:id==='cash'?null:offer.down,fees:offer.fees,upfront:prices.upfront,
      payment:prices.first,ownership:offer.ownership,monthly,lateMonthly,termTotal:prices.total,total:prices.ownershipTotal,
      remaining,lowestRoom,saving:budget?.saving??null,
      budgetStatus,cash,outcome,estimated:id==='down'&&offer.estimate===true,
      goalStatus:!hasGoal?'unknown':date<today?'past':lateMonthly===null?'missing-rate':'projected',
      goalHit:null,goalDate:null};
    if(result.goalStatus==='projected') {
      function monthlyCost(month) {
        const elapsed=month-firstMonth;
        if(elapsed<0)return 0;
        if(elapsed< (offer.prepaid??0)||elapsed>=offer.months)return offer.ownership;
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
