import {CashCalendarError,comparePurchase} from './cash-calendar.js';
import {monthlyCommitment,testCommitment} from './decisions.js';

export function homePriority(s,runway,cash) {
  const reliable=cash?.projection?.issues?.length===0;
  if(reliable&&runway.shortfall>0&&!runway.balanceZero)return {id:'bridge',amount:runway.shortfall,date:runway.lowestDate,
    choices:cash.recovery?.choices??[]};
  const saved=s.plan.savingTarget??0;
  if(s.configured&&s.available<0) {
    const amount=-s.available;
    let remaining=amount;
    const cuts=[];
    for(const item of [...(s.flexibleItems??[])].sort((a,b)=>b.amount-a.amount).slice(0,3)) {
      if(remaining<=0)break;
      const shift=Math.min(item.amount,remaining);
      cuts.push({label:item.label,amount:shift});
      remaining-=shift;
    }
    return {id:'deficit',amount,cuts,remaining};
  }
  if(s.configured&&saved>s.available)return {id:'protect',amount:saved-s.available,available:s.available};
  if(s.configured&&s.available>0) {
    const room=Math.max(0,s.available-saved);
    const spendable=reliable&&!runway.balanceZero&&Number.isFinite(runway.spendable)?Math.min(room,runway.spendable):null;
    return {id:'room',amount:room,saved,spendable,hasPayday:runway.state==='ready'};
  }
  return null;
}

export function previewHomeDecision({s,cash,kind,amount,date,projection}) {
  if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)return null;
  if(kind==='once') {
    if(!cash?.calendar||!cash.today||cash.projection?.issues?.length!==0)return {state:'cash-needed'};
    if(!date||date<cash.today||date>cash.projection.end)return {state:'date-needed'};
    let result;
    try {result=comparePurchase(cash.calendar,cash.today,{label:'Rencana belanja',amount,date});}
    catch(error) {if(error instanceof CashCalendarError)return {state:'date-needed'};throw error;}
    if(!result.ready)return {state:'cash-needed'};
    return {state:result.proposal.breach?'risk':'fits',type:kind,limit:result.limit,alternative:result.alternative,
      lowest:result.proposal.minimum,on:result.proposal.minimumDate,short:Math.max(0,result.proposal.reserve-result.proposal.minimum)};
  }
  const saved=s.plan.savingTarget??0;
  const budget=kind==='monthly'&&projection?testCommitment(s,projection,'recurring',amount,saved):
    monthlyCommitment(s,kind==='monthly'?amount:0,kind==='save'?amount:saved);
  return budget?{state:budget.verdict==='fits'?'fits':'risk',type:kind,budget,limit:Math.max(0,s.available-(kind==='monthly'?saved:0))}
    :{state:'budget-needed'};
}
