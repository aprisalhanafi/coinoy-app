import assert from 'node:assert/strict';
import test from 'node:test';
import {guidedCash,guidedPlan,guidedPurchase,guidedTransaction,monthlyGuideAmount,verifiedGuide} from '../domain/ai-guide.js';
import {newState} from '../domain/finance.js';
import {guideModel} from '../worker/ai-guide.js';
import {stage} from './fixtures/staging.js';

const today='2026-11-25';
const fact=(kind,quote,amount='',when='',label='')=>({kind,quote,amount,when,label});
const picked=(kind,amount,values={})=>({id:kind,kind,amount,use:true,label:'',...values});
const result=(story,facts,task='plan')=>verifiedGuide({task,facts},story,today);

test('guided amounts retain the original wording and convert confirmed frequencies',()=>{
  const story='Gaji bersih 8,8 juta sebulan. Makan 50 ribu tiap hari kerja. Kafe dua kali seminggu 100 ribu per kunjungan. Bensin 90 ribu per minggu.';
  const {facts}=result(story,[
    fact('monthlyIncome','Gaji bersih 8,8 juta sebulan','8,8 juta'),
    fact('expense','Makan 50 ribu tiap hari kerja','50 ribu','','Makan'),
    fact('expense','Kafe dua kali seminggu 100 ribu per kunjungan','100 ribu','','Kafe'),
    fact('expense','Bensin 90 ribu per minggu','90 ribu','','Bensin'),
  ]);
  assert.deepEqual(facts.map(monthlyGuideAmount),[8800000,1083333,866667,390000]);
  assert.equal(facts[2].count,2);
  const unclear='Kafe dua kali seminggu 100 ribu';
  assert.equal(monthlyGuideAmount(result(unclear,[fact('expense',unclear,'100 ribu')]).facts[0]),null);
  const english='I take home 8 million a month';
  assert.equal(monthlyGuideAmount(result(english,[fact('monthlyIncome',english,'8 million')]).facts[0]),8000000);
});

test('unsupported amount evidence stays blank and fabricated excerpts are removed',()=>{
  const story='Makan antara 50–100 ribu per hari kerja. Gajian tanggal 25. Bunga 10%. Saldo minus 400 ribu.';
  const {facts}=result(story,[
    fact('expense','100 ribu per hari kerja','100 ribu'),
    fact('expense','Makan antara 50–100 ribu per hari kerja','50'),
    fact('nextIncome','Gajian tanggal 25','25','tanggal 25'),
    fact('payment','Bunga 10%','10'),
    fact('balance','Saldo minus 400 ribu','400 ribu'),
    fact('expense','Bensin 90 ribu per minggu','90 ribu'),
  ]);
  assert.deepEqual(facts.map(row=>row.amount),[null,null,null,null,null]);
  assert.equal(facts[2].date,today);
});

test('guided budget updates only chosen values, preserves the current plan and warns on a replaced goal',()=>{
  const state=newState();
  state.members.owner.income=8800000;
  state.members.owner.budget.workMeals=2100000;
  state.plans.owner.goalName='Nikah';
  state.plans.owner.weddingPrice=60000000;
  const rows=[
    picked('monthlyIncome',10200000,{cadence:'monthly'}),
    picked('expense',1200000,{label:'Makan',position:'workMeals',cadence:'monthly'}),
    picked('savingTarget',2000000,{cadence:'monthly',use:false}),
    picked('goal',15000000,{label:'Pindahan'}),
  ];
  const reviewed=guidedPlan(state,'owner',rows);
  assert.deepEqual(reviewed.changes.get('expense'),{before:2100000,amount:1200000});
  assert.deepEqual(reviewed.pending,['goal']);
  assert.equal(reviewed.replacements.get('goal'),'Nikah');
  assert.equal(reviewed.candidate.plans.owner.goalName,'Nikah');
  assert.equal(reviewed.candidate.plans.owner.savingTarget,null);
  assert.equal(state.members.owner.income,8800000);
  assert.equal(guidedPlan(state,'owner',rows.map(row=>({...row,replaceGoal:true}))).candidate.plans.owner.goalName,'Pindahan');
});

test('cash, purchase and transaction drafts leave unspecified inputs open',()=>{
  const story='Saldo -300 ribu. Gajian tiap tanggal 28. Tagihan listrik 350 ribu besok. Rencana beli meja 900 ribu.';
  const read=result(story,[
    fact('balance','Saldo -300 ribu','-300 ribu'),
    fact('nextIncome','Gajian tiap tanggal 28','','tanggal 28'),
    fact('bill','Tagihan listrik 350 ribu besok','350 ribu','besok','listrik'),
    fact('buy','Rencana beli meja 900 ribu','900 ribu','','meja'),
  ],'cash');
  const draft=guidedCash(read.facts.map((row,id)=>({...row,id:String(id),use:true})),today);
  assert.deepEqual(draft.balance,{amount:-300000,date:today});
  assert.deepEqual(draft.entries.map(row=>[row.date,row.amount,row.recurrence,row.reliable]),[
    ['2026-11-28',null,'monthly',false],['2026-11-26',350000,'once',false],
  ]);
  assert.deepEqual(draft.purchase,{label:'meja',amount:900000,date:null});
  assert.deepEqual(guidedTransaction([picked('spent',35000,{label:'kopi'})]),{kind:'expense',label:'kopi',amount:35000,date:undefined});
  assert.equal(guidedTransaction([picked('spent',35000),picked('received',80000)]),null);
  const quote='Cicilan 4 juta per bulan, tenor 5 tahun';
  const terms=result(quote,[fact('payment','Cicilan 4 juta per bulan','4 juta'),fact('term','tenor 5 tahun','5 tahun')],'purchase');
  const comparison=guidedPurchase(terms.facts.map(row=>({...row,use:true})));
  assert.deepEqual(comparison.terms,{price:null,down:null,fees:null,payment:4000000,ownership:null,months:60,mode:'fixed'});
});

test('the Worker requires the active private session, sends only the submitted text, and makes no vault writes',async t=>{
  const {env,owner,other,request}=await stage(t,{separate:true,configured:true});
  const story='Gaji bersih 8 juta sebulan';
  let calls=0;
  env.AI={async run(model,options){
    calls+=1;
    assert.equal(model,guideModel);
    assert.deepEqual(JSON.parse(options.messages[1].content),{selectedTask:'plan',story});
    assert.equal(options.response_format.type,'json_schema');
    return {response:JSON.stringify({task:'plan',facts:[fact('monthlyIncome',story,'8 juta')]})};
  }};
  const payload={story,task:'plan'};
  const before=await request('/api/state',owner);
  assert.equal((await request('/api/ai-guide',null,payload)).status,401);
  assert.equal((await request('/api/ai-guide',{...owner,space:other.space},payload)).status,409);
  assert.equal((await request('/api/ai-guide',owner,{...payload,task:'anything'})).status,422);
  assert.equal(calls,0);
  const draft=await request('/api/ai-guide',owner,payload);
  assert.equal(draft.status,200);
  assert.match(draft.cacheControl,/no-store/);
  assert.equal(draft.body.facts[0].amount,8000000);
  const after=await request('/api/state',owner);
  assert.deepEqual(after.body,before.body);
  env.ENTRY_LIMIT={limit:async()=>({success:false})};
  assert.equal((await request('/api/ai-guide',owner,payload)).status,429);
  assert.equal(calls,1);
  delete env.ENTRY_LIMIT;
  env.AI={run:async()=>({response:'not structured'})};
  assert.equal((await request('/api/ai-guide',owner,payload)).status,503);
});

test('"tambahkan" adds to the saved amount and "kurangi" lowers it, from the person\'s own sentence',()=>{
  const story='Tambahkan gaji gue sebesar Rp1.000.000 karena ada tunjangan rumah. Kurangi makan 500 ribu per bulan. Kos jadi 2 juta sebulan.';
  const read=result(story,[fact('monthlyIncome','gaji gue sebesar Rp1.000.000','Rp1.000.000'),
    fact('expense','makan 500 ribu per bulan','500 ribu','','makan'),fact('expense','Kos jadi 2 juta sebulan','2 juta','','Kos')]);
  assert.deepEqual(read.facts.map(row=>row.change),['add','subtract','set']);
  // An added amount without a stated frequency changes the monthly value, so it reads as monthly.
  assert.deepEqual(read.facts.map(row=>row.cadence),['monthly','monthly','monthly']);
  const state=newState();
  state.members.owner.income=8_000_000;
  state.members.owner.budget.workMeals=1_200_000;
  state.members.owner.budget.housing=1_250_000;
  const rows=[picked('monthlyIncome',1_000_000,{cadence:'monthly',change:'add'}),
    picked('expense',500_000,{label:'makan',position:'workMeals',cadence:'monthly',change:'subtract'}),
    picked('expense',2_000_000,{label:'Kos',position:'housing',cadence:'monthly',change:'set'})];
  rows[1].id='meals';rows[2].id='rent';
  const reviewed=guidedPlan(state,'owner',rows);
  assert.deepEqual(reviewed.changes.get('monthlyIncome'),{before:8_000_000,amount:9_000_000});
  assert.deepEqual(reviewed.changes.get('meals'),{before:1_200_000,amount:700_000});
  assert.deepEqual(reviewed.changes.get('rent'),{before:1_250_000,amount:2_000_000});
  assert.equal(reviewed.candidate.members.owner.income,9_000_000);
});
