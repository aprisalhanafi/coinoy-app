import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePurchase} from '../domain/cash-calendar.js';
import {cashFromAccounts,personalMonth} from '../domain/personal-ledger.js';
import {sharedProgress} from '../domain/shared-contributions.js';
import {stage} from './fixtures/staging.js';

const daily='/api/personal-ledger';
const calendar='/api/cash-calendar';
const shared='/api/shared-finances';
const preview='/api/preview';
const atNoon=date=>Date.parse(date+'T12:00:00+07:00');
const command=(revision,action)=>({revision,action,requestId:crypto.randomUUID()});

test('two private accounts close a delayed December payday and open the next month',async t=>{
  const start='2026-12-24', payday='2026-12-25', settled='2026-12-28', next='2027-01-25';
  t.mock.timers.enable({apis:['Date'],now:atNoon(start)});
  const {sql,owner,partner,other,request}=await stage(t,{separate:true,configured:true});
  const call=async(path,actor,body)=>{
    const result=await request(path,actor,body);
    assert.equal(result.status,200,result.body.error);
    return result.body;
  };
  const write=async(path,actor,action)=>call(path,actor,command((await call(path,actor)).revision,action));
  const account=(actor,name,opening,cash=true)=>write(daily,actor,{
    type:'account',name,kind:'Bank',currency:'IDR',opening,openingDate:start,cash,
  });
  async function rollTo(date) {
    t.mock.timers.setTime(atNoon(date));
    assert.equal((await request(daily,owner)).status,401);
    const activeUntil=Date.now()/1000+3600;
    sql.prepare('UPDATE space_devices SET expires_at = ?, session_until = ?').run(activeUntil,activeUntil);
    assert.equal((await call(daily,owner)).today,date);
  }

  const ownerBank=(await account(owner,'Rekening uji A',0)).state.ledger.accounts[0].id;
  const savings=(await account(owner,'Tabungan uji A',0,false)).state.ledger.accounts[1].id;
  const partnerBank=(await account(partner,'Rekening uji B',500_000)).state.ledger.accounts[0].id;
  const ownerSalary={type:'transaction',account:ownerBank,label:'Gaji uji Desember',date:payday,
    kind:'income',category:'gaji',amount:6_500_000,pending:true};
  const salaryPlan={id:'expected-payroll',label:'Perkiraan gaji',kind:'income',recurrence:'monthly',
    date:payday,amount:6_500_000,reliable:true};
  const primaryBill={id:'test-bill',label:'Tagihan uji Desember',kind:'expense',
    recurrence:'once',date:settled,amount:200_000};
  const opening={balance:0,balanceDate:start,reserve:500_000,confirmed:true,entries:[salaryPlan,primaryBill]};
  const planned=await write(calendar,owner,{type:'settings',settings:opening});
  assert.equal(planned.projection.opening,0);
  assert.ok(planned.projection.rows.some(row=>row.date===payday&&row.amount===6_500_000));
  assert.equal(comparePurchase(planned.calendar,start,{label:'Belanja sebelum gaji',date:start,amount:100_000}).limit,0);
  assert.deepEqual((await call(daily+'?view=payday',owner)),{month:'2026-12',salary:0});
  await write(calendar,partner,{type:'settings',settings:{...opening,balance:500_000,entries:[]}});

  let {room}=await call(shared,owner,{action:{type:'create',label:'Tujuan bersama uji'}});
  const roomCommand=(actor,action)=>call(shared,actor,{room:room.id,...command(room.revision,action)});
  const invite=await roomCommand(owner,{type:'invite',email:partner.email});
  assert.equal((await request(shared,other,{action:{type:'join',token:invite.inviteToken}})).status,422);
  ({room}=await call(shared,partner,{action:{type:'join',token:invite.inviteToken}}));
  ({room}=await roomCommand(owner,{type:'propose',label:'Setoran bersama uji',target:2_000_000,
    mode:'manual',owner:1_200_000,partner:800_000,date:next}));
  const {id,version}=room.proposals[0];
  ({room}=await roomCommand(owner,{type:'approve',id,version}));
  assert.deepEqual(sharedProgress(room.proposals[0]),{agreed:1_200_000,paid:0,agreementGap:800_000,remaining:2_000_000});

  await rollTo(payday);
  const pending=(await write(daily,owner,ownerSalary)).state.ledger;
  assert.equal(cashFromAccounts(pending).amount,0);
  assert.equal(cashFromAccounts(pending).pending,1);
  assert.equal((await call(daily+'?view=payday',owner)).salary,0);

  await rollTo(settled);
  const delayed=await call(calendar,owner);
  assert.ok(!delayed.projection.rows.some(row=>row.id===salaryPlan.id&&row.sourceDate===payday));
  assert.equal((await call(daily+'?view=payday',owner)).salary,0);
  const {id:salaryId}=pending.transactions[0];
  await write(daily,owner,{...ownerSalary,id:salaryId,date:settled,amount:6_200_000,pending:false});
  const csv='tanggal,keterangan,nominal,jenis\n'
    +settled+',Gaji uji Desember,6200000,income\n'
    +settled+',Tagihan uji Desember,200000,expense\n';
  const importAction={type:'ledger-import',label:'Mutasi uji Desember',account:ownerBank,csv,mapping:{}};
  await write(daily,owner,importAction);
  const afterImport=(await write(daily,owner,importAction)).state.ledger;
  assert.equal(afterImport.transactions.length,2);
  assert.equal(afterImport.batches.length,1);
  assert.equal(cashFromAccounts(afterImport).amount,6_000_000);
  await write(daily,partner,{...ownerSalary,account:partnerBank,label:'Gaji uji B',date:settled,amount:2_800_000,pending:false});
  assert.equal((await call(daily+'?view=payday',owner)).salary,6_200_000);
  assert.equal((await call(daily+'?view=payday',partner)).salary,2_800_000);
  // The cash calendar starts from the recorded accounts, so the salary shows up without retyping the balance.
  const partnerCash=await call(calendar,partner);
  assert.equal(partnerCash.calendar.settings.balance,3_300_000);
  assert.equal(partnerCash.balanceSource,'accounts');

  const reconciled={...opening,balance:6_000_000,balanceDate:settled,entries:[
    {...salaryPlan,clearedThrough:payday},{...primaryBill,clearedThrough:settled},
  ]};
  await write(calendar,owner,{type:'settings',settings:reconciled});
  const booked=await write(calendar,owner,{type:'schedule',label:'Setoran tabungan uji',amount:1_200_000,date:settled});
  const {id:decisionId}=booked.calendar.decisions[0];
  const transfer={type:'transaction',label:'Setoran tabungan uji',account:ownerBank,destination:savings,
    kind:'transfer',amount:600_000,date:settled};
  const afterTransfer=(await write(daily,owner,transfer)).state.ledger;
  assert.equal(cashFromAccounts(afterTransfer).amount,5_400_000);
  await write(calendar,owner,{type:'settings',settings:{...reconciled,balance:5_400_000}});
  const payment=command((await call(calendar,owner)).revision,{
    type:'payment',id:decisionId,date:settled,amount:600_000,includedInBalance:true,
  });
  const reconciledPayment=await call(calendar,owner,payment);
  assert.equal((await call(calendar,owner,payment)).revision,reconciledPayment.revision);
  assert.equal(reconciledPayment.projection.opening,5_400_000);
  assert.deepEqual(reconciledPayment.projection.rows.filter(row=>row.date===settled).map(row=>row.amount),[-600_000]);

  ({room}=await roomCommand(owner,{type:'record',id,version,date:settled,amount:600_000}));
  ({room}=await roomCommand(partner,{type:'approve',id,version}));
  ({room}=await roomCommand(partner,{type:'record',id,version,date:settled,amount:400_000}));
  assert.deepEqual(sharedProgress(room.proposals[0]),{agreed:2_000_000,paid:1_000_000,agreementGap:0,remaining:1_000_000});
  assert.deepEqual((await call(shared,other)).rooms,[]);
  assert.deepEqual((await call(shared,partner)).rooms[0].proposals[0].payments,room.proposals[0].payments);
  const partnerLedger=(await call(daily,partner)).state.ledger;
  assert.deepEqual(partnerLedger.accounts.map(row=>row.id),[partnerBank]);
  assert.equal(cashFromAccounts(partnerLedger).amount,3_300_000);

  await rollTo(next);
  assert.deepEqual(await call(daily+'?view=payday',owner),{month:'2027-01',salary:0});
  // A balance read from the accounts is today's by definition; staleness is asked by the balance check instead.
  const rolled=await call(calendar,owner);
  assert.equal(rolled.balanceSource,'accounts');
  assert.ok(!rolled.projection.issues.includes('balance-old'));
  const january=(await write(daily,owner,{...ownerSalary,label:'Gaji uji Januari',date:next,amount:6_600_000,pending:false})).state.ledger;
  assert.equal(cashFromAccounts(january).amount,12_000_000);
  assert.equal(personalMonth(january,'2026-12',next).salary,6_200_000);
  assert.equal(personalMonth(january,'2026-12',next).expense,200_000);
  assert.equal((await call(daily+'?view=payday',owner)).salary,6_600_000);
  assert.equal((await call(daily+'?view=payday',partner)).salary,0);
  const refreshed=await write(calendar,owner,{type:'settings',settings:{...reconciled,balance:12_000_000,balanceDate:next,
    entries:[{...salaryPlan,clearedThrough:next},{...primaryBill,clearedThrough:settled}]}});
  assert.equal(refreshed.projection.opening,12_000_000);
  assert.deepEqual(refreshed.projection.issues,[]);
  assert.ok(!refreshed.projection.rows.some(row=>row.amount>0&&row.date===next));
  assert.ok(refreshed.projection.rows.some(row=>row.amount===6_500_000&&row.date==='2027-02-25'));
});

test('a staging payment retry cannot affect the personal ledger',async t=>{
  const {today,owner,partner,request}=await stage(t,{separate:true});
  const begin=(await request(preview,owner)).body;
  const ordinary=(await request(daily,owner)).body;
  const action={type:'service-create',service:'transfer',recipient:'Tujuan sintetis',amount:100_000,date:today,
    account:'bank',confirmed:true};
  assert.equal((await request(daily,owner,command(ordinary.revision,action))).status,422);
  let revision=begin.revision;
  async function demo(action) {
    const result=await request(preview,owner,command(revision,action));
    assert.equal(result.status,200,result.body.error);
    revision=result.body.revision;
    return result.body;
  }
  const created=await demo(action);
  const id=created.state.services.at(-1).id;
  const failure=await demo({type:'service-resolve',id,success:false});
  assert.equal(failure.state.ledger.transactions.length,begin.state.ledger.transactions.length);
  await demo({type:'service-retry',id});
  const settle=command(revision,{type:'service-resolve',id,success:true});
  const sent=await request(preview,owner,settle);
  const repeated=await request(preview,owner,settle);
  assert.equal(sent.status,200);
  assert.equal(repeated.status,200);
  assert.equal(repeated.body.revision,sent.body.revision);
  assert.equal(repeated.body.state.ledger.transactions.filter(row=>row.providerRef==='service:'+id).length,1);
  assert.deepEqual((await request(daily,owner)).body,ordinary);
  assert.deepEqual((await request(daily,partner)).body.state.ledger.transactions,[]);
  assert.equal((await request(preview,owner,settle,{isStage:false})).status,404);
});
