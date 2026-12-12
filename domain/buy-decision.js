// Cash or installments for one purchase. Everything is computed from the plan and the offer the person types in, so
// the advice is the same every time; AI only helps fill the fields. Installments use a flat annual rate, which is how
// most Indonesian dealers and pay-later offers quote them.

export const debtRatioLimit=.3;

const finite=value=>Number.isFinite(value);
const positive=value=>finite(value)&&value>0;

// An offer is quoted either as a monthly installment or as a flat annual rate; a quoted installment wins.
export function installmentTerms({price,down=0,months,rate=0,admin=0,monthly=null}) {
  if(!positive(price)||!Number.isInteger(months)||months<1||months>360||!finite(down)||down<0||down>=price||
    !finite(admin)||admin<0)return null;
  const principal=price-down;
  let payment,interest;
  if(positive(monthly)) {
    // A quote below the principal itself is a typo, not a discount.
    if(monthly*months<principal)return null;
    payment=Math.ceil(monthly);
    interest=payment*months-principal;
  } else {
    if(!finite(rate)||rate<0||rate>100)return null;
    interest=Math.round(principal*rate/100*months/12);
    payment=Math.ceil((principal+interest)/months);
  }
  return {principal,interest,monthly:payment,months,down,admin,upfront:down+admin,total:down+admin+payment*months};
}

// facts: {price, fees, cash, emergency:{balance,target}, income, available, debt}
// offer: {down, months, rate, admin} or null when there is no installment offer.
export function buyDecision(facts,offer=null) {
  const price=facts.price;
  if(!positive(price))return null;
  const fees=Math.max(0,facts.fees??0);
  const needed=price+fees;
  const cash=Math.max(0,facts.cash??0);
  const balance=Math.max(0,facts.emergency?.balance??0);
  const target=Math.max(0,facts.emergency?.target??0);
  const spareEmergency=Math.max(0,balance-target);
  // Money that can go to the purchase without touching the emergency fund the plan wants to keep.
  const usable=cash+spareEmergency;
  const room=finite(facts.available)?facts.available:null;
  const income=positive(facts.income)?facts.income:null;
  const debt=Math.max(0,facts.debt??0);

  const cashGap=Math.max(0,needed-usable);
  // Paying cash spends ready cash first, then the emergency fund.
  const emergencyAfterCash=balance-Math.max(0,needed-cash);
  const cashOption={
    needed,ready:cashGap===0,gap:cashGap,
    // Paying anyway by dipping below the emergency target.
    drainsEmergency:cashGap>0&&cash+balance>=needed,emergencyAfter:Math.max(0,emergencyAfterCash),
    months:cashGap>0&&room>0?Math.ceil(cashGap/room):cashGap>0?null:0,
  };

  const terms=offer?installmentTerms({price,...offer}):null;
  let credit=null;
  if(terms) {
    const ratio=income?(debt+terms.monthly)/income:null;
    const left=room===null?null:room-terms.monthly;
    const upfrontNeeded=terms.upfront+fees;
    credit={...terms,fees,ratio,left,extra:terms.total-price,upfrontNeeded,
      upfrontReady:usable>=upfrontNeeded,upfrontGap:Math.max(0,upfrontNeeded-usable),
      fits:left!==null&&left>=0&&(ratio===null||ratio<=debtRatioLimit),
      upfrontMonths:usable>=upfrontNeeded?0:room>0?Math.ceil((upfrontNeeded-usable)/room):null};
  }

  const reasons=[];
  let verdict;
  if(cashOption.ready) {
    if(credit&&credit.extra<=0&&credit.fits&&credit.upfrontReady) {
      verdict='credit';
      reasons.push({id:'zero-cost',values:{}});
      reasons.push({id:'keep-cash',values:{amount:needed-credit.upfrontNeeded}});
    } else {
      verdict='cash';
      reasons.push({id:'cash-ready',values:{amount:needed}});
      if(credit&&credit.extra>0)reasons.push({id:'saves-interest',values:{amount:credit.extra}});
      if(target>0)reasons.push({id:'emergency-kept',values:{amount:balance-Math.max(0,needed-cash)}});
    }
  } else if(credit&&credit.fits&&credit.upfrontReady) {
    verdict='credit';
    reasons.push(cashOption.drainsEmergency?{id:'cash-drains',values:{amount:cashOption.emergencyAfter,target}}:
      {id:'cash-short',values:{amount:cashGap}});
    reasons.push({id:'installment-fits',values:{amount:credit.monthly,left:credit.left}});
    if(credit.ratio!==null)reasons.push({id:'ratio-ok',values:{ratio:credit.ratio}});
    reasons.push(credit.extra>0?{id:'credit-costs',values:{amount:credit.extra}}:{id:'zero-cost',values:{}});
  } else {
    verdict='wait';
    if(cashOption.drainsEmergency)reasons.push({id:'cash-drains',values:{amount:cashOption.emergencyAfter,target}});
    else reasons.push({id:'cash-short',values:{amount:cashGap}});
    if(credit&&!credit.upfrontReady)reasons.push({id:'upfront-short',values:{amount:credit.upfrontGap}});
    if(credit&&credit.left!==null&&credit.left<0)reasons.push({id:'installment-over',values:{amount:credit.monthly,over:-credit.left}});
    else if(credit&&credit.ratio!==null&&credit.ratio>debtRatioLimit)reasons.push({id:'ratio-over',values:{ratio:credit.ratio}});
    if(cashOption.months)reasons.push({id:'save-months',values:{months:cashOption.months}});
    else if(room!==null&&room<=0)reasons.push({id:'no-room',values:{}});
  }
  return {verdict,reasons,cash:cashOption,credit,usable,room};
}
