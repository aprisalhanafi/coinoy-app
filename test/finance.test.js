import assert from 'node:assert/strict';
import test from 'node:test';
import { GOALS,newState,validateState,summarize,project,loan,purchase,historyFor } from '../domain/finance.js';
import { stateFromWorkbook } from '../domain/workbook.js';
import { randomToken,vaultKeys,seal,unseal,hash,matches } from '../worker/crypto.js';

function fixture() {
  const source = {
    C7:8809380,C8:.1,C14:110000,C15:1200000,C16:1500000,C17:500000,C18:1200000,C19:500000,C26:1000000,C27:500000,
    C29:3500000,C30:55000000,C31:36,C32:199000000,C33:500000000,C50:.3,C51:10000000,C53:.045,C54:830640,C57:.2,C58:20000000,C60:.09,
  };
  return stateFromWorkbook({input:source});
}

test('payday split, projection timing, and loan amounts reconcile with the pricing inputs',()=>{
  const s=summarize(fixture(),'owner');
  assert.equal(s.sibling,880938);
  assert.equal(s.available,1418442);
  assert.equal(s.contribution,1400000);
  assert.equal(s.spare,18442);
  const model=project(s);
  assert.equal(model.rows[1].allocations.emergency,1400000);
  assert.equal(model.firstHit.emergency,10);
  assert.equal(model.firstHit.wedding,66);
  assert.equal(Math.round(model.weddingGap),32372188);
  assert.equal(Math.round(loan(s,'ev').payment),2844042);
  assert.equal(Math.round(loan(s,'home').payment),3598904);
  assert.deepEqual(purchase(s,1000000,200000),{first:-1181558,next:-181558,saving:1200000,status:'Setoran perlu turun'});
});

test('joint accounts keep ownership and only aggregate complete same-month balances',()=>{
  const x=fixture();x.members.partner.income=4200000;x.joint=validateState({...x,joint:{enabled:true,extra:900000,ownerShare:70}}).joint;
  assert.equal(x.joint.mode,'shared');
  assert.equal(x.joint.split,'custom');
  x.positions.owner['2026-12']={...Object.fromEntries(GOALS.map(k=>[k,1000000])),other:0,debt:500000};
  x.positions.partner['2027-01']={...Object.fromEntries(GOALS.map(k=>[k,200000])),other:0,debt:0};
  assert.equal(summarize(x,'joint').netWorth,null);
  assert.equal(summarize(x,'joint').people[0].shared,630000);
  assert.equal(summarize(x,'joint').people[1].shared,270000);
  x.positions.partner['2026-12']=x.positions.partner['2027-01'];
  assert.equal(summarize(x,'joint').netWorth,6700000);
  assert.deepEqual(Object.keys(historyFor(x,'joint','positions')),['2026-12']);
  assert.equal(summarize(x,'owner').netWorth,5500000);
});

test('new plans wait for expenses and derive an adjustable target from the categories entered',()=>{
  const x=newState();
  x.members.owner.income=5_500_000;
  assert.equal(summarize(x,'owner').available,null);
  assert.equal(project(summarize(x,'owner')).rows[1].capacity,0);
  x.members.owner.budget.housing=1_200_000;
  x.members.owner.budget.workMeals=1_500_000;
  x.members.owner.extraExpenses=[{id:'1234567890abcdef1234567890abcdef',name:'Pendidikan',group:'needs',amount:300_000}];
  x.plans.owner.goalName='Dana kursus';
  x.plans.owner.weddingPrice=4_500_000;
  const s=summarize(validateState(x),'owner');
  assert.equal(s.available,2_500_000);
  assert.equal(s.targets.emergency,9_000_000);
  assert.equal(s.goalNames.wedding,'Dana kursus');
  assert.equal(project(s).weddingGap,null);
  assert.equal(project(s).rows[1].allocations.emergency,2_500_000);
  x.members.owner.essential=2_000_000;
  assert.equal(summarize(x,'owner').targets.emergency,6_000_000);
});

test('only active goals need a balance, and financing requires applicable terms',()=>{
  const x=newState();
  x.members.owner.income=4_000_000;
  x.members.owner.budget.workMeals=2_000_000;
  x.plans.owner.goalName='Pendidikan';
  x.plans.owner.weddingPrice=8_000_000;
  x.positions.owner['2026-11']={emergency:3_000_000,wedding:100_000,other:2_000_000,debt:200_000};
  const s=summarize(validateState(x),'owner');
  assert.equal(s.rolling.month,'2026-11');
  assert.equal(s.netWorth,4_900_000);
  assert.equal(loan(s,'ev',{evPrice:25_000_000}),null);
  assert.equal(loan(s,'ev',{evPrice:25_000_000,evDown:25}),null);
  assert.equal(loan(s,'ev',{evPrice:25_000_000,evDown:100}).payment,0);
});

test('detailed expense categories keep the existing budget and emergency-fund buckets',()=>{
  const x=newState();
  x.members.owner.income=5_000_000;
  x.members.owner.extraExpenses=[
    {id:'11111111111111111111111111111111',name:'Kos',group:'housing',amount:1_250_000},
    {id:'22222222222222222222222222222222',name:'Streaming',group:'subscriptions',amount:120_000},
    {id:'33333333333333333333333333333333',name:'Cicilan motor',group:'debt',amount:400_000},
    {id:'44444444444444444444444444444444',name:'Pos lama',group:'needs',amount:50_000},
  ];
  const s=summarize(validateState(x),'owner');
  assert.equal(s.needs,1_300_000);
  assert.equal(s.lifestyle,120_000);
  assert.equal(s.debt,400_000);
  assert.equal(s.available,3_180_000);
  assert.equal(s.targets.emergency,5_100_000);
});

test('recurring and one-time debt costs, phase reset, and vault encryption guardrails',async()=>{
  const s=summarize(fixture(),'owner');
  assert.equal(loan(s,'home',{homeDown:100}).payment,0);
  const adjusted=loan(s,'home',{fixedYears:3,floatingRate:12});
  assert.ok(adjusted.after>adjusted.payment);
  const x=newState(); x.members.owner.income=-1;
  assert.throws(()=>validateState(x));
  const keys=await vaultKeys(randomToken());
  const row=await seal(keys.data,{state:'private test'},1);
  assert.ok(!row.ciphertext.includes('private test'));
  assert.deepEqual(await unseal(keys.data,{...row,version:1}),{state:'private test'});
  await assert.rejects(unseal(keys.data,{...row,version:2}));
  const otherSpace=await seal(keys.data,{state:'isolated'},1,'room-a');
  assert.deepEqual(await unseal(keys.data,{...otherSpace,version:1},'room-a'),{state:'isolated'});
  await assert.rejects(unseal(keys.data,{...otherSpace,version:1},'room-b'));
  const sig=await hash(keys.auth,'device test');
  assert.equal(await matches(keys.auth,sig,'device test'),true);
  assert.equal(await matches(keys.auth,sig,'another device'),false);
});

test('names saved for built-in budget lines are only custom when the person typed something else',async()=>{
  const {customExpenseName}=await import('../domain/finance.js');
  assert.equal(customExpenseName('workMeals','Makan kerja dan bekal'),false);
  assert.equal(customExpenseName('workMeals','Makan dan belanja harian'),false);
  assert.equal(customExpenseName('workMeals','Makan siang kantor'),true);
  assert.equal(customExpenseName('workMeals',undefined),false);
});
