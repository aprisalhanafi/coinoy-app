import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyBcaLedger,bulkApprovable} from '../domain/bca-ledger.js';
import {bankTextFromHtml,parseBcaNotice} from '../domain/bca-notifications.js';
import {ownDestination} from '../domain/own-transfer.js';
import {newPersonalLedger} from '../domain/personal-ledger.js';
import {accountFlow,applyLedger} from '../domain/preview/ledger.js';

const today='2026-11-28';
// Invented values in the real myBCA table layout.
const table=rows=>'<table>'+rows.map(([label,value])=>`<tr>\n<td>${label}</td>\n<td>: </td>\n<td>${value}</td>\n</tr>`).join('\n')+'</table>';
const journal=rows=>parseBcaNotice({title:'Internet Transaction Journal',
  text:'You just made a transaction through myBCA.\n'+bankTextFromHtml(table([['Status','Successful'],['Transaction Date','28 Nov 2026 15:12:40'],...rows])),
  date:'2026-11-28T08:12:52Z'}).transaction;
const toJago=()=>journal([['Transfer Type','Transfer to BANK JAGO'],['Beneficiary Name','CONTOH NASABAH'],['Beneficiary Bank','BANK JAGO'],
  ['Amount','IDR 20,000.00'],['Fee','IDR 2,500.00'],['Transfer Method','BI FAST'],['Remarks','Tes'],['Reference No.','20261128BCAOID000000000001']]);
const gopay=()=>journal([['Transfer Type','Transfer to BCA Virtual Account'],['Company/Product Name','PT CONTOH DOMPET / GOPAY TOPUP'],
  ['Pay Amount','IDR 20,000.00'],['Admin Fee','IDR 1,000.00'],['Total Payment','IDR 21,000.00'],['Reference No.','1234520261128144321000TVA0000000001']]);

function ledgerWith(...names) {
  const state=newPersonalLedger();
  const ids=names.map(name=>{
    applyLedger(state.ledger,{type:'account',name,kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:'2026-11-01',cash:true},today,{requireOpeningDate:true});
    return state.ledger.accounts.at(-1).id;
  });
  return {state,ids};
}
const notice=(state,item,account,extra={})=>({...item,id:crypto.randomUUID(),account,receipts:{},status:'review',reason:'manual_review',...extra});

test('the journal keeps the fee and where the money went, and own accounts are recognised by name',()=>{
  const jago=toJago();
  assert.deepEqual([jago.amountMinor,jago.feeMinor,jago.counterpart,jago.description],[2_250_000,250_000,'Transfer to BANK JAGO · BANK JAGO','Tes']);
  const wallet=gopay();
  assert.deepEqual([wallet.amountMinor,wallet.feeMinor,wallet.category],[2_100_000,100_000,'topup']);
  const {state:{ledger},ids:[bca,ownJago,ownGopay]}=ledgerWith('BCA','Bank Jago','GoPay');
  assert.equal(ownDestination(ledger.accounts,{...jago,account:bca}),ownJago);
  assert.equal(ownDestination(ledger.accounts,{...wallet,account:bca}),ownGopay);
  assert.equal(ownDestination(ledger.accounts,{...jago,account:bca,kind:'income'}),'');
  assert.equal(ownDestination(ledger.accounts,{...jago,account:bca,counterpart:'Transfer to BANK CONTOH',description:''}),'');
  // The source bank's own name ("BCA Virtual Account") never points at a second BCA-named account.
  const two=ledgerWith('BCA','BCA Tabungan');
  assert.equal(ownDestination(two.state.ledger.accounts,{...wallet,account:two.ids[0]}),'');
});

test('approving a move books a transfer without the fee, a fee expense, and settles the receiving notice',()=>{
  const {state,ids:[bca,jago]}=ledgerWith('BCA','Jago');
  const out=notice(state,toJago(),bca,{reason:'manual_review'});
  const incoming={kind:'income',amountMinor:2_000_000,party:'CONTOH NASABAH',description:'',method:'Transfer',category:'masuk',
    occurredAt:'2026-11-28T08:13:00.000Z',timeSource:'received',date:today,reference:'',bank:'jago'};
  const waiting=notice(state,incoming,jago,{reason:'movement'});
  state.bca={notices:[out,waiting]};
  const next=applyBcaLedger(state,{type:'bca-approve',id:out.id},today,{bca:true});
  const [move,fee]=next.ledger.transactions;
  assert.deepEqual([move.kind,move.account,move.destination,move.amount,move.received],['transfer',bca,jago,20_000,20_000]);
  assert.deepEqual([fee.kind,fee.amount,fee.label,fee.category],['expense',2_500,'Biaya transfer','tagihan']);
  assert.equal(next.bca.notices.find(row=>row.id===waiting.id).status,'ignored');
  const month={from:'2026-11-01',to:'2026-11-31'};
  assert.equal(accountFlow(next.ledger,{...month,account:bca}).net,-22_500);
  assert.equal(accountFlow(next.ledger,{...month,account:jago}).net,20_000);
  assert.equal(accountFlow(next.ledger,month).expense,2_500);

  // Choosing "record as expense" ('') overrides the suggestion and keeps the full amount.
  const again=ledgerWith('BCA','Jago');
  const kept=notice(again.state,toJago(),again.ids[0]);
  again.state.bca={notices:[kept]};
  const expense=applyBcaLedger(again.state,{type:'bca-approve',id:kept.id,destination:''},today,{bca:true}).ledger.transactions;
  assert.deepEqual(expense.map(row=>[row.kind,row.amount]),[['expense',22_500]]);
});

test('accept all books the suggestions, skips doubtful notices, and keeps going past one that fails',()=>{
  const {state,ids:[bca,jago]}=ledgerWith('BCA','Jago');
  const food={kind:'expense',amountMinor:2_800_000,party:'KOPI CONTOH',description:'',method:'QRIS',category:'makan',
    occurredAt:'2026-11-28T05:00:00.000Z',timeSource:'bank',date:today,reference:''};
  const rows=[notice(state,food,bca),notice(state,toJago(),bca),notice(state,food,bca,{reason:'possible_duplicate'}),
    notice(state,{...food,date:'2026-10-01'},bca),{...notice(state,food,bca),status:'unreadable'}];
  state.bca={notices:rows};
  assert.deepEqual(rows.map(bulkApprovable),[true,true,false,true,false]);
  const context={bca:true};
  const next=applyBcaLedger(state,{type:'bca-approve-many',ids:rows.map(row=>row.id)},today,context);
  assert.equal(context.posted,2);
  assert.deepEqual(next.ledger.transactions.map(row=>[row.kind,row.category,row.amount]),
    [['expense','makan',28_000],['transfer','lain',20_000],['expense','tagihan',2_500]]);
  assert.deepEqual(next.bca.notices.map(row=>row.status).sort(),['review','review','unreadable']);
  assert.equal(next.ledger.transactions[1].destination,jago);
  assert.equal(state.ledger.transactions.length,0);
  const none={bca:true};
  assert.equal(applyBcaLedger(next,{type:'bca-approve-many',ids:[rows[2].id]},today,none),next);
  assert.equal(none.posted,0);
});

test('an unreadable notice is read again from pasted email text, keeping its receipt and gaining the suggestion',()=>{
  const {state,ids:[bca,jago]}=ledgerWith('BCA','Jago');
  const receipt={EMAIL:{key:'k',generation:'g',receivedAt:'2026-11-28T08:12:57.000Z'}};
  const old={id:crypto.randomUUID(),account:bca,receipts:receipt,status:'unreadable',reason:'amount'};
  state.bca={notices:[old]};
  const text='You just made a transaction through myBCA.\n'+bankTextFromHtml(table([['Status','Successful'],['Transaction Date','28 Nov 2026 15:12:40'],
    ['Transfer Type','Transfer to BANK JAGO'],['Beneficiary Bank','BANK JAGO'],['Beneficiary Name','CONTOH NASABAH'],
    ['Amount','IDR 20,000.00'],['Fee','IDR 2,500.00'],['Reference No.','20261128BCAOID000000000009']]));
  assert.throws(()=>applyBcaLedger(state,{type:'bca-reread',id:old.id,text:'halo'},today,{bca:true}),/belum terbaca/);
  const next=applyBcaLedger(state,{type:'bca-reread',id:old.id,text},today,{bca:true});
  const item=next.bca.notices.find(row=>row.id===old.id);
  assert.deepEqual([item.status,item.reason,item.kind,item.amountMinor,item.feeMinor,item.receipts.EMAIL.key],
    ['review','manual_review','expense',2_250_000,250_000,'k']);
  assert.equal(ownDestination(next.ledger.accounts,item),jago);
  assert.equal(state.bca.notices[0].status,'unreadable');
  const booked=applyBcaLedger(next,{type:'bca-approve',id:old.id},today,{bca:true}).ledger.transactions;
  assert.deepEqual(booked.map(row=>[row.kind,row.amount]),[['transfer',20_000],['expense',2_500]]);
  assert.equal(applyBcaLedger(booked.length?next:next,{type:'bca-reread',id:'missing',text},today,{bca:true}),next);
});

test('automatic recording holds only moves that could be to the person’s own account',async()=>{
  const {mightBeOwnMove}=await import('../domain/own-transfer.js');
  const accounts=[{id:'a',name:'BCA',currency:'IDR'},{id:'b',name:'Dompet Uji',currency:'IDR'}];
  const base={account:'a',kind:'expense',method:'BI-FAST',date:'2026-11-28'};
  assert.equal(mightBeOwnMove(accounts,{...base,party:'DOMPET UJI'}),true);
  assert.equal(mightBeOwnMove(accounts,{...base,party:'SITI CONTOH'}),false);
  assert.equal(mightBeOwnMove(accounts,{...base,party:'DOMPET UJI',toSelf:false}),false);
});
