import {CashCalendarError,cashAmount,cashDate,cashLabel} from './cash-calendar.js';

export function claimReceived(claim) {
  return claim.receipts.reduce((sum,receipt)=>sum+(receipt.voided?0:receipt.amount),0);
}

export function claimRemaining(claim) {
  return claim.amount-claimReceived(claim);
}

function actualDate(value,today) {
  const date=cashDate(value);
  if(date>today) throw new CashCalendarError('Pemakaian belum bisa dicatat pada tanggal mendatang.');
  return date;
}

function revise(claim,action,today) {
  if(action.type==='claim-correct-receipt') {
    const receipt=claim.receipts.find(item=>item.id===action.receiptId&&!item.voided);
    if(!receipt) throw new CashCalendarError('Catatan pencairan tidak tersedia.');
    return {...claim,receipts:claim.receipts.map(item=>item===receipt?{...item,voided:true}:item)};
  }
  if(claim.closed || claimRemaining(claim)===0) throw new CashCalendarError('Penggantian biaya ini sudah ditutup.');
  if(action.type==='claim-close') return {...claim,closed:true};
  if(action.type==='claim-review') {
    const expectedDate=action.expectedDate?cashDate(action.expectedDate):null;
    if(expectedDate&&expectedDate<claim.date) throw new CashCalendarError('Jadwal pencairan harus pada atau setelah tanggal pengeluaran.');
    return {...claim,approved:action.approved===true,expectedDate};
  }
  if(action.type==='claim-receive') {
    const amount=cashAmount(action.amount,{positive:true});
    const date=actualDate(action.date,today);
    if(amount>claimRemaining(claim)) throw new CashCalendarError('Pencairan melebihi sisa penggantian biaya.');
    if(claim.receipts.length>=24) throw new CashCalendarError('Batas catatan pencairan telah tercapai.');
    if(date<claim.date) throw new CashCalendarError('Tanggal pencairan harus pada atau setelah tanggal pengeluaran.');
    return {...claim,receipts:[...claim.receipts,{id:crypto.randomUUID(),amount,date,
      includedInBalance:action.includedInBalance===true}]};
  }
  throw new CashCalendarError('Tindakan penggantian biaya tidak dikenal.');
}

export function applyClaimAction(calendar,action,today) {
  const claims=calendar.claims??[];
  if(action.type==='claim-add') {
    if(claims.length>=120) throw new CashCalendarError('Batas penggantian biaya pada kalender telah tercapai.');
    const date=actualDate(action.date,today);
    const expectedDate=action.expectedDate?cashDate(action.expectedDate):null;
    if(expectedDate&&expectedDate<date) throw new CashCalendarError('Jadwal pencairan harus pada atau setelah tanggal pengeluaran.');
    const claim={id:crypto.randomUUID(),label:cashLabel(action.label),date,
      amount:cashAmount(action.amount,{positive:true}),includedInBalance:action.includedInBalance===true,
      expectedDate,approved:false,closed:false,receipts:[]};
    return {...calendar,claims:[...claims,claim]};
  }
  const current=claims.find(claim=>claim.id===action.id);
  if(!current) throw new CashCalendarError('Penggantian biaya ini sudah berubah atau tidak tersedia.');
  const updated=revise(current,action,today);
  return {...calendar,claims:claims.map(claim=>claim===current?updated:claim)};
}
