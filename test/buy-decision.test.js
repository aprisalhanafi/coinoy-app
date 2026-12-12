import test from 'node:test';
import assert from 'node:assert/strict';
import {buyDecision,installmentTerms} from '../domain/buy-decision.js';

const plan={income:10_000_000,available:2_000_000,debt:0,emergency:{balance:30_000_000,target:30_000_000}};

test('installment terms use a flat annual rate',()=>{
  const terms=installmentTerms({price:20_000_000,down:4_000_000,months:12,rate:6,admin:500_000});
  assert.equal(terms.principal,16_000_000);
  assert.equal(terms.interest,960_000);
  assert.equal(terms.monthly,1_413_334);
  assert.equal(terms.upfront,4_500_000);
  assert.equal(installmentTerms({price:10,down:10,months:12}),null);
});

test('ready cash pays outright and names the interest it saves',()=>{
  const result=buyDecision({...plan,price:15_000_000,cash:20_000_000},{down:3_000_000,months:12,rate:8,admin:0});
  assert.equal(result.verdict,'cash');
  assert.deepEqual(result.reasons.map(reason=>reason.id),['cash-ready','saves-interest','emergency-kept']);
  assert.equal(result.reasons[1].values.amount,960_000);
});

test('a free 0% plan keeps cash liquid even when cash is ready',()=>{
  const result=buyDecision({...plan,price:12_000_000,cash:20_000_000},{down:0,months:12,rate:0,admin:0});
  assert.equal(result.verdict,'credit');
  assert.equal(result.reasons[0].id,'zero-cost');
});

test('paying cash that would drain the emergency fund points to an affordable installment',()=>{
  const result=buyDecision({...plan,price:25_000_000,cash:5_000_000},{down:5_000_000,months:24,rate:5,admin:0});
  assert.equal(result.cash.drainsEmergency,true);
  assert.equal(result.cash.emergencyAfter,10_000_000);
  assert.equal(result.verdict,'credit');
  assert.equal(result.reasons[0].id,'cash-drains');
  assert.ok(result.credit.ratio<=.3);
});

test('an installment above the monthly room or the debt limit means waiting',()=>{
  const result=buyDecision({...plan,price:200_000_000,cash:5_000_000},{down:40_000_000,months:36,rate:5,admin:0});
  assert.equal(result.verdict,'wait');
  assert.ok(result.reasons.some(reason=>reason.id==='upfront-short'));
  assert.ok(result.reasons.some(reason=>reason.id==='installment-over'));
  assert.ok(result.reasons.some(reason=>reason.id==='save-months'));
});

test('without an offer only cash is judged',()=>{
  assert.equal(buyDecision({...plan,price:1_000_000,cash:2_000_000}).verdict,'cash');
  const wait=buyDecision({...plan,price:9_000_000,cash:1_000_000});
  assert.equal(wait.verdict,'wait');
  assert.equal(wait.cash.months,4);
});

test('a quoted monthly installment sets the cost of credit',()=>{
  const terms=installmentTerms({price:12_000_000,down:2_000_000,months:10,monthly:1_100_000});
  assert.equal(terms.interest,1_000_000);
  assert.equal(terms.total,13_000_000);
  assert.equal(installmentTerms({price:12_000_000,months:10,monthly:100_000}),null);
});
