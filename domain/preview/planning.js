import {activity,sumActivity} from './ledger.js';
import {choice,dated,integer,monthAfter,number,requireValue,rowById,text,upsert,workMonth} from './values.js';

export function budgetView(state, today) {
  const {cycle,income,fixed,envelopes} = state.plan;
  const period=workMonth(today,cycle);
  const previous=workMonth(monthAfter(period.from,-1),cycle);
  const actual=sumActivity(activity(state.ledger,period));
  const previousSpend=sumActivity(activity(state.ledger,previous)).byCategory;
  const lines=envelopes.map(entry=>{
    const rollover=entry.rollover ? Math.max(0,entry.amount-(previousSpend[entry.category]??0)) : 0;
    const spent=actual.byCategory[entry.category]??0;
    return {...entry,rolloverAmount:rollover,spent,left:entry.amount+rollover-spent};
  });
  const envelopeTotal=lines.reduce((sum,line)=>sum+line.amount+line.rolloverAmount,0);
  const committed=fixed+envelopeTotal;
  const window=state.paydays.find(row=>row.period===period.from);
  return {period,lines,actual,committed,available:income-committed,window};
}

export function goalView(goal,paydays,today) {
  const recorded=paydays.reduce((sum,row)=>{
    return sum+row.allocations.reduce((subtotal,part)=>subtotal+(part.goal===goal.id&&part.paid?part.amount:0),0);
  },0);
  const balance=goal.balance+recorded;
  const remaining=Math.max(0,goal.target-balance);
  const estimate=remaining===0 ? 0 : goal.contribution>0 ? Math.ceil(remaining/goal.contribution) : null;
  let months=null;
  if (goal.deadline) {
    const start=new Date(today+'T00:00:00Z'), end=new Date(goal.deadline+'T00:00:00Z');
    months=Math.max(0,(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth());
    if (months>0 && monthAfter(today,months)>goal.deadline) months--;
  }
  const suggested=months>0 ? Math.ceil(remaining/months/10_000)*10_000 : null;
  return {balance,remaining,estimate,months,suggested,gap:months===null?null:Math.max(0,remaining-goal.contribution*months)};
}

export function suggestedAllocations(goals, available) {
  let remaining=Math.max(0,available);
  return goals.map(goal=>{
    const amount = Math.min(remaining,goal.contribution);
    remaining-=amount;
    return {goal:goal.id,amount};
  }).filter(row=>row.amount>0);
}

export function contributions(plan) {
  const confirmed = ['owner','partner'].reduce((sum,role)=>sum+(plan.approved[role]?plan.parts[role]:0),0);
  const paid = ['owner','partner'].reduce((sum,role)=>sum+(plan.paid[role]?plan.parts[role]:0),0);
  return {confirmed,paid,gap:Math.max(0,plan.target-confirmed)};
}

export function splitSuggestion(target, mode, portion) {
  const amount=integer(target,1);
  const owner=mode==='equal' ? Math.ceil(amount/2) : mode==='percent'
    ? Math.round(amount*number(portion,0,100)/100) : integer(portion,0,amount);
  return {owner,partner:amount-owner};
}

export function billHighlights(bills, today) {
  return bills.map(bill=>{
    const due=bill.paid===bill.date&&bill.recurring?monthAfter(bill.date,1):bill.date;
    return {...bill,due,overdue:due<today,change:bill.previous?bill.amount-bill.previous:0};
  }).filter(bill=>bill.recurring || !bill.paid).sort((a,b)=>a.due.localeCompare(b.due));
}

export function applyPlanning(state,command,today) {
  switch(command.type) {
    case 'budget': {
      state.plan={...state.plan,cycle:integer(command.cycle,1,28),income:integer(command.income),fixed:integer(command.fixed)};
      return true;
    }
    case 'envelope': {
      const category=rowById(state.ledger.categories,command.category).id;
      const current=state.plan.envelopes.find(row=>row.category===category);
      state.plan.envelopes=upsert(state.plan.envelopes,{id:current?.id,category,amount:integer(command.amount),
        rollover:command.rollover===true},100);
      return true;
    }
    case 'goal': {
      const current=command.id ? rowById(state.goals,command.id) : null;
      state.goals=upsert(state.goals,{id:current?.id,label:text(command.label),target:integer(command.target,1),
        balance:integer(command.balance),contribution:integer(command.contribution),
        deadline:command.deadline?dated(command.deadline):null},50);
      return true;
    }
    case 'payday': {
      const view=budgetView(state,today);
      requireValue(!view.window?.allocations.some(part=>part.paid),'Pembagian ini sudah mencatat setoran.');
      requireValue(Array.isArray(command.allocations)&&command.allocations.length<=state.goals.length,'Periksa pembagian gaji.');
      const allocations=command.allocations.map(part=>({goal:rowById(state.goals,part.goal).id,amount:integer(part.amount,1),paid:false}));
      requireValue(new Set(allocations.map(part=>part.goal)).size===allocations.length,'Setiap tujuan hanya boleh muncul sekali.');
      requireValue(allocations.length && allocations.reduce((sum,part)=>sum+part.amount,0)<=Math.max(0,view.available),
        'Jumlah setoran melebihi sisa gaji setelah anggaran.');
      state.paydays=upsert(state.paydays,{id:view.window?.id,period:view.period.from,allocations},120);
      return true;
    }
    case 'payday-post': {
      const window=rowById(state.paydays,command.id);
      const part=window.allocations.find(entry=>entry.goal===command.goal);
      requireValue(part && !part.paid,'Setoran untuk tujuan ini sudah tercatat.');
      part.paid=true;
      return true;
    }
    case 'bill': {
      const current=command.id ? rowById(state.bills,command.id) : null;
      const amount=integer(command.amount,1);
      const date=dated(command.date);
      state.bills=upsert(state.bills,{id:current?.id,label:text(command.label),amount,
        previous:current&&current.amount!==amount?current.amount:current?.previous??null,
        date,recurring:command.recurring===true,trial:command.trial===true,paid:current?.date===date?current.paid:null},100);
      return true;
    }
    case 'bill-paid': {
      const bill=rowById(state.bills,command.id);
      requireValue(!bill.paid || bill.recurring,'Tagihan sudah tercatat lunas.');
      if (bill.paid&&bill.recurring) bill.date=monthAfter(bill.date,1);
      bill.paid=bill.date;
      return true;
    }
    case 'shared-plan': {
      const current=command.id ? rowById(state.shared,command.id) : null;
      requireValue(!current||!current.paid.owner&&!current.paid.partner,'Patungan sudah memiliki setoran.');
      const mode=choice(command.mode,['equal','percent','manual']);
      const target=integer(command.target,1);
      const parts=mode==='manual'
        ? {owner:integer(command.owner),partner:integer(command.partner)}
        : splitSuggestion(target,mode,command.owner);
      state.shared=upsert(state.shared,{id:current?.id,label:text(command.label),target,mode,parts,
        date:dated(command.date),approved:{owner:false,partner:false},paid:{owner:false,partner:false},
        version:(current?.version??0)+1},50);
      return true;
    }
    case 'shared-approve':
    case 'shared-post': {
      const item=rowById(state.shared,command.id);
      const role=choice(command.role,['owner','partner']);
      requireValue(item.version===command.version,'Usulan patungan berubah. Periksa angka yang baru.');
      if(command.type==='shared-approve') item.approved[role]=true;
      else {
        requireValue(item.approved[role] && item.parts[role]>0 && !item.paid[role],'Setujui porsi dulu sebelum mencatat setoran.');
        item.paid[role]=true;
      }
      return true;
    }
    default: return false;
  }
}
