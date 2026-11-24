import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspaceRoute, workspaceTarget } from '../src/journeys.js';

test('deep links reach the intended tool while keeping older addresses usable', () => {
  for (const [address, route, section, detail] of [
    ['#harian/bulanan/saldo?bulan=2026-11', 'catatan', 'bulanan', 'saldo'],
    ['#keputusan/cicilan/kpr', 'simulasi', 'cicilan', 'kpr'],
    ['#keputusan/anggaran/gabungan', 'simulasi', 'anggaran', 'gabungan'],
    ['#keputusan/kalender/beli', 'keputusan', 'kalender', 'beli'],
    ['#data/akses/impor', 'akses', 'akses', 'impor'],
    ['#catatan', 'catatan', '', ''],
    ['#simulasi', 'simulasi', '', ''],
    ['#akses', 'akses', '', ''],
    ['#tidak-ada', 'ringkasan', '', ''],
  ]) {
    const result = workspaceRoute(address);
    assert.deepEqual([result.route, result.section, result.detail], [route, section, detail], address);
  }
  assert.equal(workspaceRoute('#harian/bulanan/saldo?bulan=2026-11').params.get('bulan'), '2026-11');
});

test('contextual actions open precise plan, calendar, and monthly-record steps', () => {
  assert.equal(workspaceTarget('rencana', 'plan-income'), 'rencana/anggaran');
  assert.equal(workspaceTarget('rencana', 'plan-goals'), 'rencana/tujuan');
  assert.equal(workspaceTarget('keputusan', 'cash-settings'), 'keputusan/kalender/jadwal');
  assert.equal(workspaceTarget('keputusan', 'cash-purchase'), 'keputusan/kalender/beli');
  assert.equal(workspaceTarget('keputusan', 'cash-claims'), 'keputusan/kalender/klaim');
  assert.equal(workspaceTarget('catatan', 'ledger-actual', { privateStage: true, month: '2026-11' }), 'harian/bulanan/realisasi?bulan=2026-11');
  assert.equal(workspaceTarget('simulasi', 'sim-financing', { privateStage: true, mode: 'home' }), 'keputusan/cicilan/kpr');
  assert.equal(workspaceTarget('catatan', 'ledger-balances'), 'catatan/saldo');
});
