import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { stage } from './fixtures/staging.js';

async function call(env, actor, method, path, payload) {
  const origin = 'https://coinoy.test';
  const response = await worker.fetch(new Request(origin + path, {
    method,
    headers: { Cookie: actor.cookies.join('; '), 'X-Ruang-Space': actor.space, Origin: origin, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
  }), env);
  return { status: response.status, body: await response.json() };
}

test('legacy plan privacy still redacts the other member and preserves their fields', async t => {
  const { sql, env:staging, owner, partner } = await stage(t);
  const env={...staging,COINOY_STAGING:'0'};
  sql.prepare("UPDATE space_devices SET role='partner' WHERE label='partner'").run();

  // The partner fills in their own budget and turns privacy on.
  let mine = await call(env, partner, 'GET', '/api/state');
  assert.equal(mine.status, 200);
  const state = mine.body.state;
  state.joint.mode = 'shared';
  state.members.partner.name = 'Mira';
  state.members.partner.income = 9_000_000;
  state.members.partner.budget.housing = 2_500_000;
  state.members.partner.private = true;
  state.members.owner.private = true; // not theirs to change
  const saved = await call(env, partner, 'PUT', '/api/state', { state, revision: mine.body.revision });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.state.members.partner.income, 9_000_000);
  assert.equal(saved.body.state.members.owner.private, false);

  // The owner sees a name but no amounts.
  const view = await call(env, owner, 'GET', '/api/state');
  const mira = view.body.state.members.partner;
  assert.equal(mira.name, 'Mira');
  assert.equal(mira.income, null);
  assert.equal(mira.budget.housing, 0);
  assert.equal(mira.hidden, true);

  // Saving from the redacted copy keeps the partner's numbers.
  const edit = view.body.state;
  edit.members.owner.income = 11_000_000;
  edit.members.partner.income = 1;
  edit.members.partner.private = false;
  const ownerSave = await call(env, owner, 'PUT', '/api/state', { state: edit, revision: view.body.revision });
  assert.equal(ownerSave.status, 200);
  mine = await call(env, partner, 'GET', '/api/state');
  assert.equal(mine.body.state.members.partner.income, 9_000_000);
  assert.equal(mine.body.state.members.partner.budget.housing, 2_500_000);
  assert.equal(mine.body.state.members.partner.private, true);
  assert.equal(mine.body.state.members.owner.income, 11_000_000);

  // A combined budget is refused while someone keeps details private.
  const combined = mine.body.state;
  combined.joint.mode = 'combined';
  const refused = await call(env, partner, 'PUT', '/api/state', { state: combined, revision: mine.body.revision });
  assert.equal(refused.status, 422);
});
