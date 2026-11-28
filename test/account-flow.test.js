import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newPersonalLedger} from '../domain/personal-ledger.js';
import {accountFlow,applyLedger,dailyBalance} from '../domain/preview/ledger.js';

test('cash flow per account counts moves between own accounts; the combined view leaves them out',()=>{
  const {ledger}=newPersonalLedger();
  const today='2026-11-28';
  const open=name=>{
    applyLedger(ledger,{type:'account',name,kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:'2026-11-01',cash:true},today);
    return ledger.accounts.at(-1).id;
  };
  const bca=open('BCA'),jago=open('Jago');
  const add=command=>applyLedger(ledger,{date:'2026-11-10',label:'x',...command,type:'transaction'},today);
  add({kind:'income',category:'gaji',account:bca,amount:5_000_000});
  add({kind:'expense',category:'makan',account:bca,amount:200_000});
  add({kind:'expense',category:'belanja',account:jago,amount:50_000});
  add({kind:'transfer',account:bca,destination:jago,amount:1_000_000});
  add({kind:'expense',category:'makan',account:bca,amount:30_000,date:'2026-10-31'});

  const month={from:'2026-11-01',to:'2026-11-31'};
  const all=accountFlow(ledger,month);
  assert.deepEqual([all.income,all.expense,all.movedIn,all.movedOut,all.net],[5_000_000,250_000,0,0,4_750_000]);
  assert.equal(all.balance,2_000_000+4_750_000-30_000);

  const fromBca=accountFlow(ledger,{...month,account:bca});
  assert.deepEqual([fromBca.income,fromBca.expense,fromBca.movedIn,fromBca.movedOut,fromBca.net],[5_000_000,200_000,0,1_000_000,3_800_000]);
  assert.equal(fromBca.balance,1_000_000+5_000_000-200_000-1_000_000-30_000);

  const toJago=accountFlow(ledger,{...month,account:jago});
  assert.deepEqual([toJago.income,toJago.expense,toJago.movedIn,toJago.movedOut,toJago.net],[0,50_000,1_000_000,0,950_000]);
  assert.equal(toJago.balance,1_950_000);
  assert.equal(fromBca.balance+toJago.balance,all.balance);

  const range={from:'2026-11-01',to:today};
  const total=dailyBalance(ledger,range);
  assert.equal(total.length,28);
  assert.equal(total[0].balance,2_000_000-30_000);
  assert.deepEqual(total.find(day=>day.date==='2026-11-10'),{date:'2026-11-10',balance:all.balance,income:5_000_000,expense:250_000});
  assert.equal(total.at(-1).balance,all.balance);
  const jagoDays=dailyBalance(ledger,{...range,account:jago});
  assert.deepEqual([jagoDays[8].balance,jagoDays[9].balance,jagoDays.at(-1).balance],[1_000_000,toJago.balance,toJago.balance]);
  assert.equal(dailyBalance(ledger,{...range,account:bca}).at(-1).balance,fromBca.balance);
});
