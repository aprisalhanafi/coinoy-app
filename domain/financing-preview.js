import {cashDate} from './cash-calendar.js';
import {monthlyCommitment} from './decisions.js';
import {loan} from './finance.js';
import {monthAfter} from './preview/values.js';

export const financingExamples={
  ev:{price:125_000_000,down:20,years:4,rate:5},
  home:{price:500_000_000,down:20,years:15,rate:8,fixedYears:3,floatingRate:11},
};
export const financingSource={
  ev:'https://www.bca.co.id/id/Individu/produk/pinjaman/KKB/KKB-Finance',
  home:'https://www.bca.co.id/id/individu/produk/pinjaman/kpr/kpr-first',
};
export const financingYears={ev:15,home:40};

export function financingDraft(summary,kind) {
  const plan=summary.plan,example=financingExamples[kind];
  return {
    price:plan[kind+'Price']??example.price,down:plan[kind+'Down']??example.down,
    years:plan[kind+'Years']??example.years,rate:plan[kind+'Rate']??example.rate,
    fees:plan[kind+'Fees']??0,
    running:kind==='ev'&&Number.isFinite(plan.evRunning)?plan.evRunning-plan.evSavings:plan[kind+'Running']??null,
    fixedYears:kind==='home'?plan.fixedYears??Math.min(example.fixedYears,(plan.homeYears??example.years)-1):null,
    floatingRate:kind==='home'?plan.floatingRate??example.floatingRate:null,
    prepaid:false,firstDue:null,
  };
}

const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

export function financingRoom(summary,{payment,after,running}) {
  const worst=Math.ceil(Math.max(payment,after??0));
  const saving=summary.plan.savingTarget??0;
  const monthlyCost=worst+(running??0);
  return monthlyCommitment(monthlyCost<0?{...summary,available:summary.available-monthlyCost}:summary,Math.max(0,monthlyCost),saving);
}

export function financingSchedule(terms,{buyOn,firstDue,prepaid}) {
  const advance=prepaid&&terms.principal>0?Math.ceil(terms.payment):0;
  const upfront=terms.upfront+advance;
  if(!buyOn||terms.principal===0)return {advance,upfront,firstDue:null,lastDue:null};
  try {
    const due=prepaid?cashDate(buyOn):cashDate(firstDue??monthAfter(buyOn,1));
    if(due<cashDate(buyOn))return null;
    return {advance,upfront,firstDue:due,lastDue:monthAfter(due,terms.term-1)};
  } catch {return null;}
}

export function estimateFinancing(summary,kind,draft,{today,months}) {
  const {price,down,years,rate,fees,running,fixedYears,floatingRate,prepaid}=draft;
  if(!Object.hasOwn(financingYears,kind)||!bounded(price,1,1e12)||!bounded(down,0,100)||
    !Number.isInteger(years)||!bounded(years,1,financingYears[kind])||!bounded(rate,0,100)||
    !bounded(fees??0,0,1e12)||!bounded(running??0,-1e12,1e12))return null;
  const floating=kind==='home'&&fixedYears>0;
  if(floating&&(!Number.isInteger(fixedYears)||fixedYears>years||
    (fixedYears<years&&!bounded(floatingRate,0,100))))return null;
  const config={
    [kind+'Price']:price,[kind+'Down']:down,[kind+'Years']:years,[kind+'Rate']:rate,
    [kind+'Fees']:fees??0,[kind+'Running']:running,evSavings:0,
    fixedYears:floating?fixedYears:null,floatingRate:floating?floatingRate:null,
  };
  const terms=loan(summary,kind,config);
  if(!terms)return null;
  const payment=Math.ceil(terms.payment),later=terms.after===null?null:Math.ceil(terms.after);
  const worst=Math.max(payment,later??0);
  const savingFloor=summary.plan.savingTarget??0;
  const budget=financingRoom(summary,terms);
  const buyOn=Number.isInteger(months)&&months>0?monthAfter(today,months):null;
  const schedule=financingSchedule(terms,{buyOn,prepaid,firstDue:draft.firstDue});
  if(!schedule)return null;
  const ratioOver=terms.debtRatio!==null&&terms.debtRatio>terms.ratioLimit;
  let maximumPrice=null,neededDown=null;
  if(budget&&worst>0&&(budget.flexibility<0||ratioOver)) {
    const room=Math.max(0,Math.min(summary.available-savingFloor-(running??0),
      summary.income*terms.ratioLimit-summary.debt));
    const principal=terms.principal*Math.min(1,room/worst);
    maximumPrice=Math.floor(principal/(1-down/100)/100_000)*100_000;
    if(!Number.isFinite(maximumPrice))maximumPrice=null;
    neededDown=Math.min(100,Math.max(0,Math.ceil((1-principal/price)*100)));
  }
  return {...terms,...schedule,payment,later,worst,buyOn,budget,ratioOver,maximumPrice,neededDown,config};
}
