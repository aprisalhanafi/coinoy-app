import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeIntoHousehold, newState, ownerShareOf, partnerBudgetTotal, setHouseholdMode, sharedPot, summarize, validateState } from '../domain/finance.js';

const id = n => String(n).padStart(32, 'a');

function couple() {
  const state = newState();
  state.members.owner.name = 'Afi';
  state.members.owner.income = 12_000_000;
  state.members.owner.budget.housing = 3_000_000;
  state.members.owner.budget.date = 1_000_000;
  state.members.partner.name = 'Mira';
  state.members.partner.income = 8_000_000;
  state.members.partner.budget.housing = 2_000_000;
  state.members.partner.extraExpenses = [{ id: id(1), name: 'Kursus', group: 'needs', amount: 500_000 }];
  return state;
}

test('older plans without a mode keep working: shared on, solo off', () => {
  assert.equal(validateState({ ...newState(), joint: { enabled: true, extra: 600_000, ownerShare: 60 } }).joint.mode, 'shared');
  const legacy = validateState({ ...newState(), joint: { enabled: true, extra: 600_000, ownerShare: 60 } }).joint;
  assert.equal(legacy.items.length, 1);
  assert.equal(legacy.items[0].amount, 600_000);
  assert.equal(legacy.split, 'custom');
  assert.equal(validateState({ ...newState(), joint: { enabled: false } }).joint.mode, 'solo');
  assert.equal(newState().joint.mode, 'solo');
});

test('shared mode splits the pot by income and deducts each share from personal budgets', () => {
  let state = setHouseholdMode(couple(), 'shared');
  state.joint.items = [{ id: id(2), name: 'Kencan', amount: 1_000_000 }];
  state.plans.joint.savingTarget = 4_000_000;
  state = validateState(state);
  assert.equal(ownerShareOf(state), 60);
  const pot = sharedPot(state);
  assert.equal(pot.pot, 5_000_000);
  assert.deepEqual(pot.contributions, { owner: 3_000_000, partner: 2_000_000 });

  const owner = summarize(state, 'owner');
  assert.equal(owner.shared, 3_000_000);
  assert.equal(owner.available, 12_000_000 - 4_000_000 - 3_000_000);
  const partner = summarize(state, 'partner');
  assert.equal(partner.available, 8_000_000 - 2_500_000 - 2_000_000);

  const together = summarize(state, 'joint');
  assert.equal(together.income, 5_000_000);
  assert.equal(together.committed, 1_000_000);
  assert.equal(together.available, 4_000_000);
  assert.equal(together.configured, true);
});

test('shared goal with a deadline suggests the monthly saving when none is chosen', () => {
  const state = setHouseholdMode(couple(), 'shared');
  state.plans.joint.weddingPrice = 120_000_000;
  state.plans.joint.weddingMonths = 24;
  state.joint.split = 'equal';
  const pot = sharedPot(state);
  assert.equal(pot.saving, 5_000_000);
  assert.deepEqual(pot.contributions, { owner: 2_500_000, partner: 2_500_000 });
});

test('combined mode adds both incomes to one budget and can merge the partner list', () => {
  const state = setHouseholdMode(couple(), 'combined');
  const before = summarize(state, 'joint');
  assert.equal(before.income, 20_000_000);
  assert.equal(before.committed, 6_500_000);
  assert.equal(partnerBudgetTotal(state), 2_500_000);

  const merged = validateState(mergeIntoHousehold(state));
  assert.equal(partnerBudgetTotal(merged), 0);
  assert.equal(merged.members.owner.budget.housing, 5_000_000);
  assert.equal(merged.members.owner.extraExpenses[0].name, 'Kursus');
  const after = summarize(merged, 'joint');
  assert.equal(after.committed, 6_500_000);
  assert.equal(after.configured, true);
});
