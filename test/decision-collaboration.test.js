import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cashCalendarSettings,cashProjection,newCashCalendar} from '../domain/cash-calendar.js';
import {sharedPlanFields} from '../domain/collaboration-sharing.js';
import {estimateFinancing,financingDraft} from '../domain/financing-preview.js';
import {newState,project,summarize} from '../domain/finance.js';
import {homePriority,previewHomeDecision} from '../domain/home-decisions.js';
import {paydayRunway} from '../domain/home-insights.js';
import {stage} from './fixtures/staging.js';

const today='2026-11-30';
const operations=(room,action)=>({room:room.id,revision:room.revision,requestId:crypto.randomUUID(),action});

function budget() {
  const state=newState();
  Object.assign(state.members.owner,{income:9_000_000,budget:{...state.members.owner.budget,housing:3_000_000}});
  state.plans.owner.savingTarget=2_000_000;
  return summarize(state,'owner');
}

test('upfront payment, flat installments and due dates use the same vehicle assumptions',()=>{
  const s=budget();
  const draft={...financingDraft(s,'ev'),price:120_000_000,down:20,years:3,rate:6,fees:3_000_000,
    running:300_000,prepaid:true};
  const terms=estimateFinancing(s,'ev',draft,{today,months:3});
  assert.equal(terms.payment,3_146_667);
  assert.equal(terms.advance,terms.payment);
  assert.equal(terms.upfront,30_146_667);
  assert.equal(terms.firstDue,'2027-02-28');
  assert.equal(terms.lastDue,'2030-01-28');
  assert.equal(Math.round(terms.totalInterest),17_280_000);
  assert.equal(terms.budget.flexibility,553_333);
  assert.equal(terms.ratioOver,true);
  assert.ok(terms.maximumPrice<terms.price);
  assert.equal(estimateFinancing(s,'ev',{...draft,down:101},{today,months:3}),null);
});

test('mortgage resets on the outstanding balance and tests the more expensive payment',()=>{
  const s=budget();
  const draft={...financingDraft(s,'home'),price:500_000_000,down:20,years:15,rate:5,
    fixedYears:3,floatingRate:11,running:300_000};
  const terms=estimateFinancing(s,'home',draft,{today,months:6});
  assert.ok(terms.later>terms.payment);
  assert.equal(terms.firstDue,'2027-06-30');
  assert.equal(terms.worst,terms.later);
  assert.equal(terms.budget.flexibility,s.available-s.plan.savingTarget-300_000-terms.later);
  assert.equal(estimateFinancing(s,'home',{...draft,fixedYears:15,floatingRate:null},{today,months:6}).later,null);
  assert.equal(estimateFinancing(s,'home',{...draft,firstDue:'2027-03-01'},{today,months:6}),null);
});

test('home distinguishes a monthly plan from cash available on the date and can suggest waiting',()=>{
  const s=budget();
  const cash=newCashCalendar();
  cash.settings=cashCalendarSettings({balance:600_000,balanceDate:today,reserve:500_000,confirmed:true,entries:[
    {id:crypto.randomUUID(),label:'Gaji contoh',kind:'income',date:'2026-12-02',recurrence:'once',amount:4_000_000,reliable:true},
  ]},today);
  const projection=cashProjection(cash,today);
  const context={calendar:cash,today,projection};
  const runway=paydayRunway(projection,today);
  assert.equal(homePriority(s,runway,context).spendable,100_000);
  const purchase=previewHomeDecision({s,cash:context,kind:'once',amount:350_000,date:today});
  assert.equal(purchase.state,'risk');
  assert.equal(purchase.short,250_000);
  assert.equal(purchase.alternative,'2026-12-03');
  assert.equal(previewHomeDecision({s,cash:null,kind:'once',amount:350_000,date:today}).state,'cash-needed');
  assert.equal(previewHomeDecision({s,kind:'monthly',amount:350_000,projection:project(s)}).budget.flexibility,3_650_000);
  assert.equal(homePriority({...s,available:-900_000,flexibleItems:[{label:'Contoh pos',amount:450_000}]},{},null).remaining,450_000);
});

test('only the invited account can join and each side controls exactly what its own account shares',async t=>{
  const preview=newState();
  preview.plans.owner.goalName='Nama privat contoh';
  preview.plans.owner.weddingPrice=40_000_000;
  preview.members.owner.opening.wedding=2_000_000;
  assert.deepEqual(sharedPlanFields(preview,'owner',['goalBalances']).goalBalances,[{position:1,amount:2_000_000}]);
  assert.equal(sharedPlanFields(preview,'owner',['goalBalances','goalTargets']).goalBalances[0].label,'Nama privat contoh');
  const {request,owner,partner,other}=await stage(t,{separate:true,configured:true});
  const path='/api/shared-finances';
  const created=await request(path,owner,{action:{type:'create',label:'Ruang Uji',email:partner.email}});
  assert.equal(created.status,200);
  assert.equal((await request(path,other,{action:{type:'join',token:created.body.inviteToken}})).status,422);
  const joined=await request(path,partner,{action:{type:'join',token:created.body.inviteToken}});
  assert.equal(joined.status,200);
  let ownerRoom=(await request(path,owner)).body.rooms[0];
  assert.deepEqual(ownerRoom.sharedPlan,{owner:{},partner:{}});
  const partnerEpoch=(await request('/api/session',partner)).body.profileEpoch;
  const ownerEpoch=(await request('/api/session',owner)).body.profileEpoch;
  assert.equal((await request(path,partner,operations(ownerRoom,{type:'share-plan',fields:['income']}),{profileEpoch:ownerEpoch})).status,409);
  const shared=await request(path,partner,operations(ownerRoom,{type:'share-plan',fields:['income'],role:'owner'}),{profileEpoch:partnerEpoch});
  assert.equal(shared.status,200);
  assert.deepEqual(shared.body.room.mySharing,['income']);
  ownerRoom=(await request(path,owner)).body.rooms[0];
  assert.deepEqual(ownerRoom.sharedPlan,{owner:{},partner:{income:7_000_000}});
  assert.deepEqual(ownerRoom.mySharing,[]);
  const custom=await request(path,owner,operations(ownerRoom,{type:'share-plan',fields:['budget','transactions']}),{profileEpoch:ownerEpoch});
  assert.equal(custom.status,422);
  const revoked=await request(path,partner,operations(ownerRoom,{type:'share-plan',fields:[]}),{profileEpoch:partnerEpoch});
  assert.equal(revoked.status,200);
  assert.deepEqual((await request(path,owner)).body.rooms[0].sharedPlan.partner,{});
  assert.deepEqual((await request(path,other)).body.rooms,[]);
});

test('workspace plans only return and update the signed-in member, even for an existing two-member vault',async t=>{
  const {request,sql,owner,partner}=await stage(t,{configured:true});
  sql.prepare("UPDATE space_devices SET role='partner' WHERE label='partner'").run();
  const partnerPlan=(await request('/api/state',partner)).body;
  assert.equal(partnerPlan.state.members.owner.income,null);
  partnerPlan.state.members.partner.income=6_100_000;
  partnerPlan.state.members.owner.income=1;
  partnerPlan.state.joint.mode='combined';
  const saved=await request('/api/state',partner,partnerPlan,{method:'PUT'});
  assert.equal(saved.status,200);
  assert.equal(saved.body.state.members.owner.income,null);
  assert.equal(saved.body.state.joint.mode,'solo');
  const ownerPlan=(await request('/api/state',owner)).body.state;
  assert.equal(ownerPlan.members.owner.income,7_000_000);
  assert.equal(ownerPlan.members.partner.income,null);
  assert.equal((await request('/api/state',partner)).body.state.members.partner.income,6_100_000);
});

test('verified recipients can see and accept inbox invitations and combined income needs both approvals',async t=>{
  const {request,owner,partner,other}=await stage(t,{separate:true,configured:true});
  const path='/api/shared-finances';
  const auth=async actor=>({profileEpoch:(await request('/api/session',actor)).body.profileEpoch});
  const ownerOptions=await auth(owner),partnerOptions=await auth(partner),otherOptions=await auth(other);
  const invite=await request(path,owner,{action:{type:'create',label:'Dana rumah contoh',mode:'combined',email:partner.email}});
  assert.equal(invite.status,200);
  const {id}=invite.body.room;
  const inbox=await request(path+'?view=invitations',partner);
  assert.equal(inbox.body.invitations[0].id,id);
  assert.equal(inbox.body.invitations[0].mode,'combined');
  assert.deepEqual(Object.keys(inbox.body.invitations[0]).sort(),['expiresAt','id','label','mode']);
  assert.deepEqual((await request(path+'?view=invitations',other)).body.invitations,[]);
  const response={action:{type:'respond-invite',id}};
  assert.equal((await request(path,other,response,otherOptions)).status,422);
  assert.equal((await request(path,partner,response,ownerOptions)).status,409);
  assert.equal((await request(path,partner,response,partnerOptions)).status,200);
  assert.equal((await request(path,partner,response,partnerOptions)).status,422);
  let room=(await request(path,owner)).body.rooms[0];
  assert.equal(room.mode,'shared');
  assert.equal(room.household,null);
  assert.equal((await request(path,partner,operations(room,{type:'combined-budget',amount:2_000_000}),partnerOptions)).status,403);
  room=(await request(path,owner,operations(room,{type:'approve-combined'}),ownerOptions)).body.room;
  assert.equal(room.household,null);
  room=(await request(path,partner,operations(room,{type:'approve-combined'}),partnerOptions)).body.room;
  assert.equal(room.mode,'combined');
  assert.deepEqual(room.household,{incomes:[7_000_000,7_000_000],income:14_000_000,monthlyBudget:null});
  assert.deepEqual(room.sharedPlan,{owner:{},partner:{}});
  room=(await request(path,partner,operations(room,{type:'combined-budget',amount:5_000_000}),partnerOptions)).body.room;
  assert.equal((await request(path,owner)).body.rooms[0].household.monthlyBudget,5_000_000);
  assert.equal((await request(path,partner,operations(room,{type:'use-shared'}),partnerOptions)).body.room.household,null);
  assert.equal((await request(path,owner)).body.rooms[0].mode,'shared');
});
