import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dayAfter,newCashCalendar} from '../domain/cash-calendar.js';
import {readWorkspaceQuestion} from '../domain/cash-question.js';
import {newState,summarize} from '../domain/finance.js';
import {monthAfter} from '../domain/preview/values.js';
import {offerFromText} from '../domain/preview/decisions.js';
import {comparePurchaseScenario,purchaseChanges,scenarioInput} from '../domain/purchase-scenarios.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const today='2026-11-25';
function plan(income=7_000_000) {
  const state=newState();
  state.members.owner.income=income;
  state.members.owner.budget.workMeals=2_000_000;
  state.plans.owner.weddingPrice=40_000_000;
  return summarize(state,'owner');
}

function input(date=today) {
  return {label:'Penawaran uji',terms:{kind:'ev',mode:'fixed',down:3_000_000,fees:200_000,
    payment:1_500_000,ownership:250_000,months:24},date,delay:monthAfter(date,3),
    alternative:{down:4_000_000,payment:1_250_000},roomLimit:3_000_000,goal:'wedding'};
}

test('a supported question opens the relevant form and preserves explicit terms',()=>{
  const offer=readWorkspaceQuestion('Bandingkan mobil listrik, DP Rp20 juta, cicilan Rp3 juta, tenor 4 tahun',today);
  assert.deepEqual(offer,{kind:'offer',terms:{kind:'ev',mode:'fixed',down:20_000_000,payment:3_000_000,months:48}});
  const english=readWorkspaceQuestion('Compare an EV, down payment IDR 20 million, payment IDR 3 million, term 4 years',today);
  assert.deepEqual(english,offer);
  assert.deepEqual(readWorkspaceQuestion('Gaji turun Rp500 ribu per bulan',today),{kind:'budget',mode:'income',amount:500_000});
  assert.deepEqual(readWorkspaceQuestion('Cek belanja Rp350 ribu besok',today),{kind:'date',amount:350_000,date:dayAfter(today)});
  assert.deepEqual(readWorkspaceQuestion('Kapan target nikah bisa tercapai?',today),{kind:'goals'});
});

test('document drafts retain OCR source lines and withhold conflicting figures',()=>{
  const source='[Halaman 2]\nHarga OTR Rp180.000.000\nUang muka\nRp20.000.000\nTenor 4 tahun\nBiaya kepemilikan Rp350.000\nCicilan: Rp3.500.000\nCicilan: Rp3.700.000';
  const result=offerFromText(source);
  assert.deepEqual(result.values,{price:180_000_000,down:20_000_000,months:48,ownership:350_000,mode:'fixed'});
  assert.deepEqual(result.sources.down,{page:2,text:'Uang muka Rp20.000.000'});
  assert.deepEqual(result.conflicting,['payment']);
});

test('purchase options separate the cash window, financing term, and projected goal',()=>{
  const calendar=newCashCalendar();
  Object.assign(calendar.settings,{balance:5_000_000,balanceDate:today,reserve:1_000_000,confirmed:true});
  const saved=scenarioInput(input());
  const result=comparePurchaseScenario(saved,{today,summary:plan(),calendar});
  const [now,delay,down]=result.rows;
  assert.equal(now.upfront,3_200_000);
  assert.equal(now.monthly,1_750_000);
  assert.equal(now.remaining,3_250_000);
  assert.equal(now.cash.minimum,1_800_000);
  assert.equal(now.cash.status,'fits');
  assert.equal(delay.cash.status,'outside');
  assert.equal(delay.cash.minimum,null);
  assert.equal(delay.remaining,now.remaining);
  assert.ok(delay.goalHit<=now.goalHit);
  assert.equal(down.monthly,1_500_000);
  assert.equal(down.cash.status,'below');
  assert.ok(now.goalHit>=result.baseHit);
  const latest=comparePurchaseScenario(saved,{today,summary:plan(6_000_000),calendar});
  assert.deepEqual(purchaseChanges(result,latest),{option:'now',metric:'budget',before:3_250_000,after:2_250_000});
  assert.equal(purchaseChanges(result,result),null);
  assert.equal(comparePurchaseScenario(saved,{today,summary:plan(),calendar:newCashCalendar()}).rows[0].cash.status,'missing');
});

test('incomplete alternative payments and unknown floating rates stay explicit',()=>{
  const value=input();
  assert.throws(()=>scenarioInput({...value,alternative:{payment:1_250_000}}),RangeError);
  assert.throws(()=>scenarioInput({...value,alternative:{down:8_000_000}}),RangeError);
  const data=scenarioInput({...value,alternative:null,terms:{...value.terms,mode:'rate',price:120_000_000,fixedMonths:12,rate:5}});
  const {rows}=comparePurchaseScenario(data,{today,summary:plan(),calendar:null});
  assert.ok(rows[0].monthly>0);
  assert.equal(rows[0].lateMonthly,null);
  assert.equal(rows[0].goalStatus,'missing-rate');
  assert.equal(rows[0].total,null);
});

test('private scenarios save atomically with their source, preserve versions, and respect account access',async t=>{
  const env=await stage(t,{configured:true,separate:true});
  const {owner,partner,request,today}=env;
  const path='/api/private-workspace?view=purchases';
  const initial=(await request(path,owner)).body;
  const file={name:'penawaran.txt',type:'text/plain',bytes:btoa('DP: Rp3.000.000')};
  const id=crypto.randomUUID();
  const command={requestId:crypto.randomUUID(),revision:initial.revision,action:{
    type:'purchase-scenario',id,version:0,confirmed:false,watch:true,input:input(today),
    upload:{title:'Penawaran uji',note:'DP: Rp3.000.000',file},checkedOn:today,
    planRevision:initial.context.planRevision,calendarRevision:initial.context.calendarRevision,
  }};
  assert.equal((await request(path,owner,command)).status,422);
  assert.equal((await request(path,owner)).body.state.evidence.length,0);
  command.action.confirmed=true;
  const created=await request(path,owner,command);
  assert.equal(created.status,200);
  const saved=created.body.state.purchaseScenarios[0];
  assert.equal(saved.current.version,1);
  assert.equal(saved.current.refs.down.text,'DP: Rp3.000.000');
  assert.equal(saved.current.doc,created.body.state.evidence[0].id);
  assert.deepEqual((await request('/api/workspace-file?id='+saved.current.doc,owner)).body,file);
  assert.equal((await request('/api/workspace-file?id='+saved.current.doc,partner)).status,404);
  assert.deepEqual((await request(path,partner)).body.state.purchaseScenarios,[]);
  assert.equal((await request(path,owner,command)).body.state.evidence.length,1);
  assert.equal((await request('/api/private-workspace?view=attention',owner)).body.purchaseReview,undefined);

  const model=(await request('/api/state',owner)).body;
  model.state.members.owner.income=6_000_000;
  const serialized=new Request('https://coinoy.test/api/state',{method:'PUT',headers:{
    Cookie:owner.cookies.join('; '),'X-Ruang-Space':owner.space,Origin:'https://coinoy.test','Content-Type':'application/json',
  },body:JSON.stringify(model)});
  assert.equal((await worker.fetch(serialized,env.env)).status,200);
  const {purchaseReview}= (await request('/api/private-workspace?view=attention',owner)).body;
  assert.equal(purchaseReview.id,id);
  const latest=comparePurchaseScenario(purchaseReview.current.input,purchaseReview.context);
  assert.equal(purchaseChanges(purchaseReview.current.output,latest).after,2_250_000);
  const revision={requestId:crypto.randomUUID(),revision:created.body.revision,action:{
    ...command.action,upload:null,doc:saved.current.doc,version:1,
  }};
  assert.equal((await request(path,owner,revision)).status,422);
  revision.action.planRevision=purchaseReview.context.planRevision;
  const result=await request(path,owner,revision);
  assert.equal(result.status,200);
  assert.equal(result.body.state.purchaseScenarios[0].current.version,2);
  assert.equal(result.body.state.purchaseScenarios[0].history[0].version,1);
  assert.equal(result.body.state.evidence.length,1);
  assert.equal((await request('/api/private-workspace?view=attention',owner)).body.purchaseReview,undefined);
});
