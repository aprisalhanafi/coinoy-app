import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeSection,featureCategories,findFeatures,mainSections,workspaceTrail } from '../src/navigation.js';
import { workspaceTarget } from '../src/journeys.js';

const invited={privateStage:true,staging:true,role:'owner'};

test('the five workspace tabs and deep links share a clear active section',()=>{
  assert.deepEqual(mainSections(true).map(([,label])=>label),['Beranda','Transaksi','Anggaran','Simulasi','Lainnya']);
  assert.equal(activeSection('harian',true,'#harian/patungan'),'data');
  assert.equal(activeSection('catatan',true,'#harian/bulanan/realisasi'),'harian');
  assert.equal(activeSection('simulasi',true,'#keputusan/cicilan/kpr'),'keputusan');
  assert.equal(workspaceTarget('ringkasan','decision-test',invited),'keputusan/anggaran');
});

test('a subpage points back to its direct parent without losing the selected month',()=>{
  const cash=workspaceTrail('#keputusan/kalender/beli','keputusan',true);
  assert.deepEqual(cash.map(item=>item.href),['keputusan','keputusan/kalender']);
  const month=workspaceTrail('#harian/bulanan/saldo?bulan=2026-11','catatan',true);
  assert.deepEqual(month.map(item=>item.href),['harian','harian/bulanan?bulan=2026-11']);
  assert.equal(workspaceTrail('#data/dokumen?doc=abc','data',true).at(-1).href,'data/dokumen');
  assert.equal(workspaceTrail('#data/akses/impor','akses',true).at(-1).href,'data/arsip');
  assert.equal(workspaceTrail('#data/akses/impor?dari=pengaturan','akses',true).at(-1).href,'data/akses');
  assert.equal(workspaceTrail('#data/akses/profil','akses',true).at(-1).href,'data/akses');
  assert.equal(workspaceTrail('#rencana/tujuan','rencana',true).at(-1).href,'rencana/target');
  assert.deepEqual(workspaceTrail('#harian/mutasi','harian',true),[{label:'Transaksi'}]);
  assert.deepEqual(workspaceTrail('#rencana','rencana',true),[{label:'Anggaran'}]);
  assert.deepEqual(workspaceTrail('','ringkasan',true),[{label:'Beranda'}]);
});

test('the home menu opens distinct categories and keeps private destinations out of legacy access',()=>{
  const privateRoutes=featureCategories(true).map(([path])=>path);
  assert.equal(new Set(privateRoutes).size,10);
  assert.ok(privateRoutes.includes('rencana/target'));
  assert.ok(privateRoutes.includes('data/arsip'));
  const standard=featureCategories(false).map(([path])=>path);
  assert.ok(standard.includes('rencana/target'));
  assert.ok(!standard.some(path=>path.startsWith('harian/')||path.startsWith('data/')));
});

test('feature search understands everyday language and respects access',()=>{
  assert.equal(findFeatures('gaji',invited)[0].href,'harian/laporan/gajian');
  assert.equal(findFeatures('KPR',invited)[0].href,'keputusan/cicilan/kpr');
  assert.equal(findFeatures('cara impor Excel',invited)[0].href,'data/akses/impor');
  assert.equal(findFeatures('expense',invited)[0].href,'harian/mutasi/catat');
  assert.equal(findFeatures('refund',invited)[0].href,'keputusan/kalender/klaim');
  assert.equal(findFeatures('impor excel',{...invited,role:'partner'}).length,0);
  assert.equal(findFeatures('patungan',{privateStage:false}).length,0);
  assert.equal(findFeatures('data contoh',{privateStage:false,staging:false}).length,0);
});

test('the Notifications page belongs to the toolbar bell, not to a main section',()=>{
  assert.equal(activeSection('data',true,'data/notifikasi'),'');
  assert.deepEqual(workspaceTrail('data/notifikasi','data',true),[{label:'Beranda',href:'ringkasan'}]);
  assert.equal(activeSection('data',true,'data/integrasi/jago'),'data');
});

test('every bank opens inside the single Notifikasi bank page under Integrasi',()=>{
  assert.deepEqual(workspaceTrail('data/integrasi/bank','data',true).slice(-1),[{label:'Integrasi',href:'data/integrasi'}]);
  assert.deepEqual(workspaceTrail('data/integrasi/mandiri','data',true).slice(-2),
    [{label:'Integrasi',href:'data/integrasi'},{label:'Notifikasi bank',href:'data/integrasi/bank'}]);
  assert.equal(findFeatures('notifikasi bank',{privateStage:true})[0].href,'data/integrasi/bank');
});
