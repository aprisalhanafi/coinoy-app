import {
  CashCalendarError, cashAmount, cashCalendarSettings, cashDate, cashLabel, cashProjection,
  cashRecovery, comparePurchase, remainingFor,
} from './cash-calendar.js';
import {applyClaimAction} from './cash-claims.js';

function supported(option, message) {
  if (!option) throw new CashCalendarError(message);
}

function saveCheck(calendar,action,today,label,amount) {
  const result = comparePurchase(calendar,today,{label,amount,date:action.date});
  supported(result.ready,'Lengkapi saldo, batas, dan jadwal sebelum menyimpan keputusan.');
  supported(!result.proposal.breach || action.acknowledge===true,'Tinjau risiko saldo sebelum menyimpan keputusan.');
  return {
    date:action.date, checkedOn:today, amount, limit:result.limit,
    minimum:result.proposal.minimum, minimumDate:result.proposal.minimumDate,
    firstShortfall:result.proposal.breach,
  };
}

function changeLog(decision,type,today,fields={}) {
  return [...decision.history,{type,day:today,...fields}];
}

function schedule(calendar,action,today) {
  supported(calendar.decisions.length<120,'Batas jumlah keputusan pada kalender ini telah tercapai.');
  const label = cashLabel(action.label);
  const amount = cashAmount(action.amount,{positive:true});
  const evaluation = saveCheck(calendar,action,today,label,amount);
  const decision = {
    id:crypto.randomUUID(),label,amount,date:evaluation.date,flexible:action.flexible===true,
    status:'scheduled',payments:[],evaluation,history:[{type:'scheduled',day:today,date:evaluation.date,evaluation}],
  };
  return {...calendar,decisions:[...calendar.decisions,decision]};
}

function move(calendar,decision,action,today) {
  supported(['scheduled','paused'].includes(decision.status),'Keputusan ini sudah ditutup.');
  const alternatives = {...calendar,decisions:calendar.decisions.map(item=>
    item.id===decision.id?{...item,status:'paused'}:item)};
  const evaluation = saveCheck(alternatives,action,today,decision.label,remainingFor(decision));
  return {...decision,date:evaluation.date,status:'scheduled',evaluation,
    history:changeLog(decision,'moved',today,{date:evaluation.date,evaluation})};
}

function paid(decision,action,today) {
  supported(['scheduled','paused'].includes(decision.status),'Keputusan ini sudah ditutup.');
  supported(decision.payments.length<20,'Batas jumlah pembayaran pada keputusan ini telah tercapai.');
  const date = cashDate(action.date);
  supported(date<=today,'Realisasi belum bisa dicatat pada tanggal mendatang.');
  const amount = cashAmount(action.amount,{positive:true});
  supported(amount<=remainingFor(decision)||action.acknowledgeOverage===true,'Konfirmasi nominal yang melebihi sisa rencana.');
  const payment = {id:crypto.randomUUID(),date,amount,final:action.final===true,priorStatus:decision.status,
    includedInBalance:action.includedInBalance===true};
  const next = {...decision,payments:[...decision.payments,payment]};
  const status = action.final===true || remainingFor(next)===0 ? 'paid' : decision.status;
  return {...next,status,history:changeLog(decision,'payment',today,{date,amount})};
}

function voidPayment(decision,action,today) {
  const payment=decision.payments.find(item=>item.id===action.paymentId&&!item.voided);
  supported(payment,'Catatan pembayaran sudah berubah atau tidak tersedia.');
  const payments=decision.payments.map(item=>item===payment?{...item,voided:true}:item);
  const next={...decision,payments};
  const settled = remainingFor(next)===0 || payments.some(item=>item.final&&!item.voided);
  const restored = decision.payments.at(-1)?.priorStatus==='paused'?'paused':'scheduled';
  const status = decision.status==='paid'&&!settled ? restored : decision.status;
  return {...next,status,history:changeLog(decision,'void-payment',today,{date:payment.date,amount:payment.amount})};
}

function decide(calendar,decision,action,today) {
  supported(decision.history.length<48,'Batas riwayat pada keputusan ini telah tercapai.');
  if (action.type==='move') return move(calendar,decision,action,today);
  if (action.type==='payment') return paid(decision,action,today);
  if (action.type==='void-payment') return voidPayment(decision,action,today);
  if (action.type==='pause' || action.type==='cancel') {
    supported(['scheduled','paused'].includes(decision.status),'Keputusan ini sudah ditutup.');
    const status = action.type==='pause'?'paused':'cancelled';
    return {...decision,status,history:changeLog(decision,action.type,today)};
  }
  throw new CashCalendarError('Tindakan keputusan tidak dikenal.');
}

export function applyCashAction(calendar,action,today) {
  supported(action && typeof action==='object','Tindakan tidak valid.');
  if(typeof action.type==='string'&&action.type.startsWith('claim-')) return applyClaimAction(calendar,action,today);
  if (action.type==='settings') return {...calendar,settings:cashCalendarSettings(action.settings,today)};
  if (action.type==='schedule') return schedule(calendar,action,today);
  if (action.type==='recover') {
    const recovery = cashRecovery(calendar,today);
    const choices = recovery?.choices.map(row=>[row.source,row.id,row.sourceDate]);
    supported(recovery && action.expectedDate===today && JSON.stringify(action.choices)===JSON.stringify(choices),
      'Rencana ulang sudah berubah. Periksa kalender.');
    const selected = new Set(recovery.choices.filter(row=>row.source==='decision').map(row=>row.id));
    const decisions = recovery.state.decisions.map(decision=>selected.has(decision.id)
      ? decide(calendar,decision,{type:'pause'},today) : decision);
    return {...recovery.state,decisions};
  }
  const current = calendar.decisions.find(item=>item.id===action.id);
  supported(current,'Keputusan sudah berubah atau tidak tersedia.');
  const updated = decide(calendar,current,action,today);
  return {...calendar,decisions:calendar.decisions.map(item=>item.id===current.id?updated:item)};
}

export function cashCalendarResult(calendar,today) {
  const projection = cashProjection(calendar,today);
  const recovery = projection.breach ? cashRecovery(calendar,today) : null;
  return {calendar,today,projection,recovery:recovery?{
    choices:recovery.choices,
    before:recovery.before.minimum,
    after:recovery.after.minimum,
    afterDate:recovery.after.minimumDate,
  }:null};
}
