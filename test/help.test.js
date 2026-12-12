import test from 'node:test';
import assert from 'node:assert/strict';
import { matchHelp, verifiedHelp } from '../domain/help-intents.js';
import { answerHelp } from '../worker/help.js';
import worker from '../worker/index.js';
import { stage } from './fixtures/staging.js';

const ids = text => matchHelp(text).map(intent => intent.id);

test('everyday requests find the right task without AI', () => {
  assert.equal(ids('gue mau nikah 2 tahun lagi, bisa nggak ya?')[0], 'dream');
  assert.equal(ids('gaji gue 6 juta, sisanya bisa nabung berapa')[0], 'leftover');
  assert.equal(ids('pengen pakai 50/30/20')[0], 'rule');
  assert.equal(ids('tadi jajan kopi mau catat')[0], 'expense');
  assert.equal(ids('kantor belum ganti uang reimburse')[0], 'reimburse');
  assert.equal(ids('mau lunasi pinjol')[0], 'payoff');
  assert.equal(matchHelp('notifikasi BCA mau otomatis')[0].href, 'data/integrasi/bca');
  assert.equal(matchHelp('mau undang anggota dan atur izin berbagi')[0].href, 'rencana/bersama');
  assert.deepEqual(ids('halo'), []);
});

test('only known task ids from the AI are kept', () => {
  assert.deepEqual(verifiedHelp('{"intents":["dream","drop tables","dream","goal"]}'), ['dream', 'goal']);
  assert.deepEqual(verifiedHelp('not json'), []);
});

test('the AI answer is checked and topped up with keyword matches', async () => {
  const fake = { run: async () => ({ response: { intents: ['goal', 'unknown'] } }) };
  assert.deepEqual((await answerHelp(fake, 'mau beli rumah')).intents.slice(0, 2), ['goal', 'dream']);
  const broken = { run: async () => { throw new Error('down'); } };
  assert.deepEqual(await answerHelp(broken, 'mau beli rumah'), { intents: ['dream'], source: 'keywords' });
});

test('the help endpoint answers a signed-in person and rejects empty questions', async t => {
  const { env, owner } = await stage(t);
  const call = async payload => {
    const origin = 'https://coinoy.test';
    const response = await worker.fetch(new Request(origin + '/api/help', { method: 'POST',
      headers: { Cookie: owner.cookies.join('; '), 'X-Ruang-Space': owner.space, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload) }), env);
    return { status: response.status, body: await response.json() };
  };
  const answer = await call({ question: 'gimana cara catat gaji masuk' });
  assert.equal(answer.status, 200);
  assert.equal(answer.body.intents[0], 'salary');
  assert.equal((await call({ question: '' })).status, 422);
});
