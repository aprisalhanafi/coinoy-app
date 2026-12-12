import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetChoices,decisionSignals,progressFor,testBudgetChoice,testCommitment } from '../domain/decisions.js';
import { blankPosition,currentMonth,flexibleBudgetItems,newState,project,summarize } from '../domain/finance.js';
import { parseBrief } from '../worker/brief.js';

function planned() {
  const state=newState();
  state.members.owner.income=8_000_000;
  state.members.owner.budget.housing=4_000_000;
  state.members.owner.budget.date=1_200_000;
  state.plans.owner.rounding=1_000_000;
  return state;
}

test('a new plan distinguishes missing input from a recorded zero',()=>{
  const state=newState();
  let summary=summarize(state,'owner');
  assert.deepEqual(decisionSignals(summary,project(summary)).map(x=>x.id),['add-income']);
  state.members.owner.income=4_000_000;
  summary=summarize(state,'owner');
  assert.equal(decisionSignals(summary,project(summary))[0].id,'add-expenses');
  state.members.owner.noExpenses=true;
  state.members.owner.opening.emergency=0;
  summary=summarize(state,'owner');
  assert.deepEqual(progressFor(state,summary).map(x=>x.done),[true,true,false,true]);
});

test('a partially recorded emergency balance updates the next action and projection',()=>{
  const state=planned();
  state.plans.owner.weddingPrice=10_000_000;
  const month=currentMonth();
  let summary=summarize(state,'owner');
  assert.equal(summary.emergencyBalance,null);
  assert.ok(decisionSignals(summary,project(summary)).some(x=>x.id==='record-emergency'));
  state.positions.owner[month]={...blankPosition(),emergency:0};
  summary=summarize(state,'owner');
  assert.equal(summary.emergencyBalance,0);
  assert.equal(summary.rolling,null);
  assert.equal(decisionSignals(summary,project(summary)).find(x=>x.id==='build-emergency').coverage,0);
  state.positions.owner[month].emergency=4_000_000;
  summary=summarize(state,'owner');
  assert.equal(project(summary).rows[0].balances.emergency,4_000_000);
});

test('decision tests separate remaining cash from a shortfall in planned savings',()=>{
  const state=planned();
  const original=structuredClone(state);
  const summary=summarize(state,'owner');
  const projection=project(summary);
  const fits=testCommitment(summary,projection,'recurring',500_000);
  assert.deepEqual([fits.verdict,fits.flexibility],['fits',300_000]);
  const adjust=testCommitment(summary,projection,'one-off',900_000);
  assert.deepEqual([adjust.verdict,adjust.gap,Object.hasOwn(adjust,'goal')],['savings-change',100_000,false]);
  const deficit=testCommitment(summary,projection,'recurring',3_500_000,0);
  assert.deepEqual([deficit.verdict,deficit.gap],['cash-deficit',700_000]);
  assert.equal(testCommitment(summary,projection,'income',8_000_001).invalid,true);
  const slower=testCommitment(summary,projection,'recurring',1_100_000);
  assert.equal(slower.goal,'emergency');
  assert.ok(slower.scenarioMonth>slower.baseMonth);
  assert.deepEqual(state,original);
});

test('choices show how a lower cost, reallocation or reduced saving changes the same shortfall',()=>{
  const state=planned();
  const original=structuredClone(state);
  const s=summarize(state,'owner');
  const projection=project(s);
  const outcome=testBudgetChoice(s,projection,{mode:'recurring',amount:900_000});
  assert.equal(outcome.gap,100_000);
  const [shift,price,saving]=budgetChoices(s,outcome,'recurring',0);
  assert.deepEqual([shift.id,shift.shifted,price.id,price.amount,saving.id,saving.floor],
    ['shift',100_000,'price',800_000,'saving',1_900_000]);
  for(const option of [shift,price,saving])assert.equal(testBudgetChoice(s,projection,option).flexibility,0);
  assert.deepEqual(state,original);
});

test('a reallocation cannot exceed flexible costs or make a deficit look affordable',()=>{
  const s=summarize(planned(),'owner');
  const projection=project(s);
  const outcome=testBudgetChoice(s,projection,{mode:'income',amount:5_000_000});
  const choices=budgetChoices(s,outcome,'income',0);
  assert.deepEqual(choices.map(choice=>choice.id),['shift']);
  assert.equal(choices[0].shifted,1_200_000);
  const result=testBudgetChoice(s,projection,{...choices[0],shifted:1_500_000});
  assert.equal(result.verdict,'cash-deficit');
  assert.equal(result.gap,3_000_000);
});

test('reallocation sources include flexible categories and keep joint ownership visible',()=>{
  const state=planned();
  state.members.owner.extraExpenses=[
    {id:'1'.repeat(32),name:'Kelas musik',group:'entertainment',amount:250_000},
    {id:'2'.repeat(32),name:'Paket data',group:'internet',amount:150_000},
  ];
  state.members.partner.budget.date=350_000;
  const personal=flexibleBudgetItems(state,'owner');
  assert.deepEqual(personal.map(item=>item.label),['Hiburan dan rekreasi','Kelas musik']);
  assert.equal(personal.reduce((sum,item)=>sum+item.amount,0),summarize(state,'owner').lifestyle);
  const joint=flexibleBudgetItems(state,'joint');
  assert.deepEqual(joint.map(item=>item.profile),['Pribadi','Pribadi','Anggota']);
  assert.equal(joint.at(-1).amount,350_000);
});

test('the brief uses the recorded month and the financing route for actionable findings',()=>{
  const state=planned();
  const month=currentMonth();
  state.actual.owner[month]={income:8_000_000,spent:7_600_000,saved:800_000,planned:1_000_000,note:''};
  Object.assign(state.plans.owner,{homePrice:500_000_000,homeDown:20,homeRate:9,homeYears:15});
  const summary=summarize(state,'owner');
  const signals=decisionSignals(summary,project(summary),month);
  assert.deepEqual([signals[0].id,signals[0].amount,signals[0].month],['actual-gap',400_000,month]);
  assert.equal(signals.find(x=>x.id==='home-pressure')?.mode,'home');
  assert.ok(signals.some(x=>x.id==='saving-shortfall'));
});

test('AI briefs can only use approved actions and omit figures or links',()=>{
  const allowed=['record-month','build-emergency'];
  const note='Review your last monthly record before changing the plan.';
  assert.deepEqual(parseBrief(JSON.stringify({focus:'record-month',note}),allowed),{focus:'record-month',note});
  assert.equal(parseBrief({focus:'take-loan',note},allowed),null);
  assert.deepEqual(parseBrief({focus:'record-month',note:'You need to save 2 million this month.'},allowed),{focus:'record-month',note:null});
  assert.deepEqual(parseBrief({focus:'record-month',note:'Review the guide at https://example.test.'},allowed),{focus:'record-month',note:null});
});
