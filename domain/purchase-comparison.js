import {debtRatioLimit} from './buy-decision.js';
import {comparePurchase} from './cash-calendar.js';

const finite=Number.isFinite;

export function purchaseCashWindow(calendar,today,cash,confirmZero,price) {
  if(cash?.status==='zero'&&confirmZero)return {limit:0,date:null};
  if(!calendar||cash?.status!=='recorded')return {limit:null,date:null};
  const settings={...calendar.settings,balance:cash.amount,balanceDate:cash.date??today};
  const check=comparePurchase({...calendar,settings},today,{amount:price,date:today,label:'Purchase'});
  return {limit:check.ready?Math.min(check.limit,Math.max(0,cash.amount-settings.reserve)):null,date:check.alternative};
}

export function comparePurchaseOptions({price,quote,quotedMonthly,plan={},cash,calendar,today,confirmZero,deadline,setAside,urgent}) {
  const cashPaid=Number.isSafeInteger(price)&&price>0?price:null;
  const room=finite(plan.monthlyRoom)?plan.monthlyRoom:null;
  const reserved=finite(plan.plannedContribution)?Math.max(0,plan.plannedContribution):0;
  const available=room===null?null:Math.max(0,room-reserved);
  const income=finite(plan.monthlyIncome)&&plan.monthlyIncome>0?plan.monthlyIncome:null;
  const debt=finite(plan.monthlyDebt)&&plan.monthlyDebt>=0?plan.monthlyDebt:null;
  const debtRoom=income!==null&&debt!==null?Math.max(0,Math.floor(income*debtRatioLimit)-debt):null;
  const installmentCap=available===null||debtRoom===null?null:Math.min(available,debtRoom);
  const {limit,date}=cashPaid?purchaseCashWindow(calendar,today,cash,confirmZero,cashPaid):{limit:null,date:null};
  const cashGap=cashPaid===null||limit===null?null:Math.max(0,cashPaid-limit);
  const recorded=cash?.status==='recorded'?cash.amount:null;
  const minimumCashGap=cashPaid!==null&&limit===null&&finite(recorded)&&recorded<cashPaid?cashPaid-Math.max(0,recorded):null;
  const savingsBase=cashGap??cashPaid;
  const pace=setAside??available;
  const horizons=[...new Set([deadline??12,24,36])].sort((a,b)=>a-b);
  const savings=savingsBase===null?null:{basis:cashGap===null?'full':'remaining',amount:savingsBase,pace,
    paceGap:available!==null&&pace>available?pace-available:null,
    months:savingsBase===0?0:pace>0?Math.ceil(savingsBase/pace):null,
    targets:savingsBase>0?horizons.map(months=>({months,monthly:Math.ceil(savingsBase/months)})):[]};
  let credit=null;
  const payment=quote?.monthly??quotedMonthly??null;
  const possibleCaps=[available,debtRoom].filter(finite);
  const over=payment!==null&&possibleCaps.length?Math.max(0,payment-Math.min(...possibleCaps)):null;
  const tight=payment!==null&&available!==null&&payment>=available&&over===0;
  if(quote&&cashPaid!==null) {
    const commitments=finite(plan.monthlyExpenses)?plan.monthlyExpenses:room!==null&&income!==null?income-room:null;
    const budgetIncome=commitments!==null?Math.ceil(commitments+reserved+quote.monthly):null;
    const ratioIncome=debt===null?null:Math.ceil((debt+quote.monthly)/debtRatioLimit);
    const minimumIncome=budgetIncome!==null&&ratioIncome!==null?Math.max(budgetIncome,ratioIncome):null;
    const complete=quote.admin!==null&&quote.down!==null&&!quote.illustrative;
    const upfrontGap=limit===null?null:Math.max(0,quote.upfront-limit);
    credit={...quote,complete,over,upfrontGap,extra:quote.total-cashPaid,minimumIncome,
      incomeGap:minimumIncome!==null&&income!==null?Math.max(0,minimumIncome-income):null,
      fits:complete&&over===0&&!tight&&installmentCap!==null&&upfrontGap===0};
  }
  let verdict='wait';
  if(cashGap===0)verdict='cash';
  else if(credit?.fits&&(credit.extra<=0||urgent))verdict='credit';
  else if(date)verdict='later';
  else if(cashPaid===null)verdict='price';
  else if(over>0||tight||credit?.upfrontGap>0||minimumCashGap>0||cashGap>0)verdict='save';
  const exampleMonths=deadline??24;
  const creditExample=payment===null&&cashPaid!==null?{months:exampleMonths,monthly:Math.ceil(cashPaid/exampleMonths)}:null;
  return {verdict,price:cashPaid,cash:{limit,gap:cashGap,minimumGap:minimumCashGap,date},savings,credit,creditExample,
    monthly:{available,installmentCap,debtRatioLimit,payment,over,tight}};
}
