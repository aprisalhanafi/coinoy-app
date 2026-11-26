import {splitSuggestion} from './preview/planning.js';
import {choice,dated,integer,requireValue,rowById,text,upsert} from './preview/values.js';

export const sharedRoles=['owner','partner'];
const blankApprovals=()=>({owner:null,partner:null});
const blankPayments=()=>({owner:[],partner:[]});

export function paymentTotal(proposal,role) {
  return proposal.payments[role].reduce((total,row)=>total+(row.voided?0:row.amount),0);
}

export function sharedProgress(proposal) {
  const agreed=sharedRoles.reduce((total,role)=>total+(proposal.approvals[role]?proposal.parts[role]:0),0);
  const paid=sharedRoles.reduce((total,role)=>total+paymentTotal(proposal,role),0);
  return {agreed,paid,agreementGap:Math.max(0,proposal.target-agreed),remaining:Math.max(0,proposal.target-paid)};
}

export function sharedBillProgress(bill) {
  const owes=bill.payer==='owner'?'partner':'owner';
  const repaid=bill.repayments.reduce((total,row)=>total+(row.voided?0:row.amount),0);
  return {owes,repaid,remaining:bill.parts[owes]-repaid};
}

function updateBill(state,action,actor,today) {
  state.bills??=[];
  const previous=action.id?rowById(state.bills,action.id):null;
  if(action.type==='bill') {
    requireValue(!previous||(previous.by===actor&&!previous.repayments.some(row=>!row.voided)),
      'Setelah ada penggantian, koreksi penggantian dulu sebelum mengubah pengeluaran.');
    const amount=integer(action.amount,1);
    const mode=choice(action.mode,['equal','percent','manual']);
    const parts=mode==='manual'?{owner:integer(action.owner),partner:integer(action.partner)}:splitSuggestion(amount,mode,action.owner);
    requireValue(parts.owner+parts.partner===amount,'Total bagian harus sama dengan pengeluaran.');
    const bill={id:previous?.id,label:text(action.label),date:dated(action.date,null,today),amount,mode,
      payer:choice(action.payer,sharedRoles),parts,by:actor,repayments:previous?.repayments??[]};
    state.bills=upsert(state.bills,bill,80);
    return;
  }
  requireValue(previous,'Pengeluaran bersama tidak ditemukan.');
  if(action.type==='bill-repay') {
    const amount=integer(action.amount,1);
    requireValue(amount<=sharedBillProgress(previous).remaining,'Penggantian melebihi sisa yang harus dibayar.');
    previous.repayments=upsert(previous.repayments,{amount,by:actor,date:dated(action.date,previous.date,today),voided:null},40);
    return;
  }
  const row=rowById(previous.repayments,action.repayment);
  requireValue(row.by===actor&&!row.voided,'Hanya pencatat yang bisa mengoreksi penggantian ini.');
  row.voided=today;
}

function propose(state,action,actor,today) {
  const previous=action.id?rowById(state.proposals,action.id):null;
  if(previous) {
    requireValue(previous.version===action.version,'Usulan patungan sudah berubah. Periksa versi terbaru.');
    requireValue(sharedRoles.every(role=>!previous.payments[role].length),'Gunakan usulan baru untuk patungan yang sudah mencatat setoran.');
    requireValue(previous.history.length<20,'Batas revisi usulan ini sudah tercapai.');
  }
  const mode=choice(action.mode,['equal','percent','manual']);
  const target=integer(action.target,1);
  const parts=mode==='manual'?{owner:integer(action.owner),partner:integer(action.partner)}:splitSuggestion(target,mode,action.owner);
  requireValue(parts.owner+parts.partner<=target,'Total bagian melebihi target patungan.');
  const history=previous?[...previous.history,{
    version:previous.version,label:previous.label,target:previous.target,date:previous.date,
    parts:previous.parts,approvals:previous.approvals,by:previous.by,created:previous.created,
  }]:[];
  state.proposals=upsert(state.proposals,{id:previous?.id,label:text(action.label),date:dated(action.date,today),
    target,parts,mode,version:(previous?.version??0)+1,approvals:blankApprovals(),payments:blankPayments(),
    history,by:actor,created:today},50);
}

export function updateContributions(state,action,actor,today) {
  requireValue(action&&typeof action.type==='string','Permintaan patungan tidak valid.');
  if(['bill','bill-repay','bill-correct-repay'].includes(action.type)){updateBill(state,action,actor,today);return;}
  if(action.type==='propose'){propose(state,action,actor,today);return;}
  const proposal=rowById(state.proposals,action.id);
  requireValue(proposal.version===action.version,'Usulan patungan sudah berubah. Periksa versi terbaru.');
  if(action.type==='approve') {
    requireValue(!proposal.approvals[actor],'Bagian ini sudah disetujui.');
    proposal.approvals[actor]=today;
    return;
  }
  if(action.type==='record') {
    requireValue(proposal.approvals[actor],'Setujui bagian sendiri sebelum mencatat setoran.');
    const amount=integer(action.amount,1);
    requireValue(amount<=proposal.parts[actor]-paymentTotal(proposal,actor),'Setoran melebihi sisa bagian yang disetujui.');
    proposal.payments[actor]=upsert(proposal.payments[actor],{date:dated(action.date,null,today),
      amount,note:text(action.note,120,true),voided:null},60);
    return;
  }
  if(action.type==='correct') {
    const row=rowById(proposal.payments[actor],action.payment);
    requireValue(!row.voided,'Setoran ini sudah dikoreksi.');
    row.voided=today;
    return;
  }
  throw new RangeError('Tindakan patungan tidak tersedia.');
}
