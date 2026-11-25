import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, setHouseholdMode, sharedPot, summarize, validateState } from '../domain/finance.js';
import { hiddenFrom, mergeFromViewer, PrivacyError, redactFor } from '../domain/privacy.js';

function couple() {
  let state = newState();
  state.members.owner.name = 'Afi';
  state.members.owner.income = 12_000_000;
  state.members.owner.budget.housing = 3_000_000;
  state.members.partner.name = 'Mira';
  state.members.partner.income = 8_000_000;
  state.members.partner.budget.housing = 2_000_000;
  state.plans.partner.homePrice = 500_000_000;
  state.positions.partner['2026-10'] = { emergency: 4_000_000 };
  state = setHouseholdMode(state, 'shared');
  state.joint.items = [{ id: 'c'.repeat(32), name: 'Makan bareng', amount: 1_000_000 }];
  state.plans.joint.savingTarget = 1_500_000;
  return validateState(state);
}

test('details stay visible until their owner turns privacy on', () => {
  const state = couple();
  assert.equal(hiddenFrom(state, 'owner'), false);
  assert.equal(redactFor(state, 'owner'), state);
});

test('a private profile reaches the other person without amounts, goals, or records', () => {
  const state = couple();
  state.members.partner.private = true;
  const view = validateState(redactFor(state, 'owner'));
  const mira = view.members.partner;
  assert.equal(mira.name, 'Mira');
  assert.equal(mira.income, null);
  assert.equal(mira.hidden, true);
  assert.equal(mira.budget.housing, 0);
  assert.equal(view.plans.partner.homePrice, null);
  assert.deepEqual(view.positions.partner, {});
  // The viewer's own data and the shared pot are untouched.
  assert.equal(view.members.owner.budget.housing, 3_000_000);
  assert.deepEqual(sharedPot(view).contributions, sharedPot(state).contributions);
  assert.equal(summarize(view, 'owner').available, summarize(state, 'owner').available);
  // Mira still sees everything of her own.
  assert.equal(redactFor(state, 'partner'), state);
});

test('saving from a redacted copy keeps the hidden data and the other person\'s choice', () => {
  const stored = couple();
  stored.members.partner.private = true;
  const incoming = validateState(redactFor(stored, 'owner'));
  incoming.members.owner.budget.housing = 3_500_000;
  incoming.members.partner.private = false;
  incoming.members.partner.income = 1;
  const merged = validateState(mergeFromViewer(stored, incoming, 'owner'));
  assert.equal(merged.members.owner.budget.housing, 3_500_000);
  assert.equal(merged.members.partner.income, 8_000_000);
  assert.equal(merged.members.partner.private, true);
  assert.equal(merged.members.partner.hidden, false);
  assert.equal(merged.plans.partner.homePrice, 500_000_000);
  assert.equal(merged.positions.partner['2026-10'].emergency, 4_000_000);
  assert.equal(merged.joint.lockedShare, undefined);
});

test('each person can only switch their own privacy, and combined plans need both open', () => {
  const stored = couple();
  const incoming = structuredClone(stored);
  incoming.members.partner.private = true;
  incoming.members.owner.private = true;
  const merged = mergeFromViewer(stored, incoming, 'owner');
  assert.equal(merged.members.owner.private, true);
  assert.equal(merged.members.partner.private, false);

  const combined = structuredClone(merged);
  combined.joint.mode = 'combined';
  assert.throws(() => mergeFromViewer(merged, combined, 'owner'), PrivacyError);
});
