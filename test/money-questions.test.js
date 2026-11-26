import test from 'node:test';
import assert from 'node:assert/strict';
import { customSplit, dreamCheck, emergencyRange, monthlyPicture, ruleCheck, splitFor, startSteps } from '../domain/money-questions.js';
import { newState, summarize, validateState } from '../domain/finance.js';

function plan(income, budget) {
  const state = newState();
  state.members.owner.income = income;
  Object.assign(state.members.owner.budget, budget);
  return summarize(validateState(state), 'owner');
}

test('the monthly picture says what is left and waits for missing numbers', () => {
  assert.equal(monthlyPicture(summarize(newState(), 'owner')).state, 'no-income');
  const onlyIncome = newState(); onlyIncome.members.owner.income = 2_000_000;
  assert.equal(monthlyPicture(summarize(validateState(onlyIncome), 'owner')).state, 'no-spending');
  const picture = monthlyPicture(plan(6_000_000, { housing: 1_500_000, workMeals: 1_500_000, cafe: 600_000 }));
  assert.equal(picture.left, 2_400_000);
  assert.equal(picture.needs, 3_000_000);
  assert.equal(picture.wants, 600_000);
  assert.equal(picture.state, 'ok');
});

test('a rule of thumb names the target saving and the line that is over', () => {
  const picture = monthlyPicture(plan(5_000_000, { housing: 2_000_000, workMeals: 1_000_000, cafe: 1_800_000 }));
  const check = ruleCheck(picture, '50/30/20');
  assert.equal(check.saveTarget, 1_000_000);
  assert.equal(check.saveGap, 800_000);
  assert.equal(check.biggest.key, 'needs');
  assert.equal(check.biggest.excess, 500_000);
  assert.equal(check.fits, false);
});

test('a dream check gives the monthly saving, the income that would make it work, and a later date', () => {
  const picture = monthlyPicture(plan(6_000_000, { housing: 2_000_000, workMeals: 2_000_000 }));
  const yes = dreamCheck({ amount: 12_000_000, months: 12, picture });
  assert.equal(yes.state, 'yes');
  assert.equal(yes.perMonth, 1_000_000);
  assert.equal(yes.leftover, 1_000_000);
  const no = dreamCheck({ amount: 80_000_000, months: 24, saved: 8_000_000, picture });
  assert.equal(no.state, 'not-yet');
  assert.equal(no.perMonth, 3_000_000);
  assert.equal(no.gap, 1_000_000);
  assert.equal(no.incomeNeeded, 7_000_000);
  assert.equal(no.monthsAtSpare, 36);
  assert.equal(dreamCheck({ amount: 5, months: 2, saved: 9, picture }).state, 'ready');
  assert.equal(dreamCheck({ amount: 5, months: 2, picture: { state: 'no-income' } }).state, 'needs-plan');
});

test('the split follows the mode, the common rule, or the person own numbers', () => {
  assert.deepEqual(['needs', 'wants', 'save'].map(key => splitFor('recommended', 'student')[key]), [.6, .3, .1]);
  assert.equal(splitFor('recommended', 'unknown').save, .2);
  assert.equal(splitFor('50/30/20', 'family').needs, .5);
  const own = splitFor('custom', 'worker', { needs: 70, save: 15 });
  assert.equal(Math.round(own.wants * 100), 15);
  // Needs and savings never add up past 100%.
  const capped = customSplit({ needs: 90, save: 40 });
  assert.equal(Math.round(capped.save * 100), 10);
  assert.equal(capped.wants, 0);
});

test('a rule check flags instalments above 30% and sizes the emergency fund by mode', () => {
  const picture = monthlyPicture(plan(10_000_000, { housing: 2_000_000, debtPayment: 3_500_000 }));
  const check = ruleCheck(picture, splitFor('recommended', 'worker'));
  assert.equal(check.debt.ok, false);
  assert.equal(Math.round(check.debt.share * 100), 35);
  const range = emergencyRange(picture, 'family');
  assert.deepEqual([range.low, range.high, range.from], [6, 12, picture.spending * 6]);
  assert.equal(emergencyRange({ state: 'no-income' }, 'family'), null);
});

test('start steps differ by mode and skip the cash step without a connected account', () => {
  const facts = { ready: true, cashEnabled: false, cashReady: false, hasGoal: false, hasEmergencyGoal: false, detailed: false, logged: false, shared: false };
  const student = startSteps('student', facts);
  assert.deepEqual(student.map(step => step.id), ['monthly', 'log', 'goal']);
  assert.equal(student[0].done, true);
  const family = startSteps('family', { ...facts, cashEnabled: true });
  assert.deepEqual(family.map(step => step.id), ['monthly', 'shared', 'bills', 'emergency']);
  assert.deepEqual(family[3].values, { low: 6, high: 12 });
});
