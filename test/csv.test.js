import test from 'node:test';
import assert from 'node:assert/strict';
import { csvTemplate, exportCsv, importCsv } from '../domain/csv.js';
import { blankPosition, newState, validateState } from '../domain/finance.js';

test('CSV with Unicode, quoted notes, profiles, months and zeros round-trips',()=>{
  const state=newState();
  state.onboarded=true;
  state.members.owner.name='=Nama, uji';
  state.members.owner.income=7800000;
  state.members.owner.budget.date=1300000;
  state.members.owner.extraExpenses=[{id:'00112233445566778899aabbccddeeff',name:'=Buku, kelas',group:'education',amount:175000}];
  state.members.owner.expenseNames.date='Kegiatan akhir pekan';
  state.plans.owner.goalName='Belajar bahasa';
  state.members.partner.income=5200000;
  state.joint.enabled=true;
  state.joint.ownerShare=63.4;
  state.plans.owner.homeRunning=0;
  state.plans.joint.homeRate=9.5;
  state.actual.owner['2026-11']={income:7800000,spent:0,saved:-12300,planned:null,note:'Belanja, "darurat"\nNovember'};
  state.positions.owner['2026-11']={...blankPosition(),emergency:2000000,debt:0};
  const checked=validateState(state);
  const out=exportCsv(checked);
  assert.match(out,/"'=Nama, uji"/);
  assert.deepEqual(importCsv(out).state,checked);
});

test('existing category labels and identifiers import alongside the expanded categories',()=>{
  const text=[
    'bagian,profil,bulan,pos,nilai',
    'pos_tambahan,pemilik,,00112233445566778899aabbccddeeff.nama,Pos lama',
    'pos_tambahan,pemilik,,00112233445566778899aabbccddeeff.kelompok,Pengeluaran fleksibel',
    'pos_tambahan,pemilik,,00112233445566778899aabbccddeeff.nominal,350000',
  ].join('\n');
  const result=importCsv(text);
  assert.equal(result.state.members.owner.extraExpenses[0].group,'lifestyle');
  assert.equal(result.state.members.owner.extraExpenses[0].amount,350000);
  assert.match(exportCsv(result.state),/Pengeluaran lain/);
});

test('blank values preserve existing data and localized amounts import from spreadsheets',()=>{
  const existing=newState();
  existing.members.owner.budget.date=1600000;
  existing.members.partner.income=7100000;
  const text='bagian;profil;bulan;pos;nilai\nprofil;pemilik;;Gaji bersih bulanan;Rp 8.500.000\nbudget;pemilik;;Date;\nprofil;pemilik;;Transfer ke adik (%);7,5%';
  const out=importCsv(text,existing);
  assert.equal(out.count,2);
  assert.equal(out.state.members.owner.income,8500000);
  assert.equal(out.state.members.owner.siblingRate,7.5);
  assert.equal(out.state.members.owner.supportName,'Transfer ke adik');
  assert.equal(out.state.members.owner.budget.date,1600000);
  assert.equal(out.state.members.partner.income,7100000);
});

test('CSV rejects invalid or duplicate rows before anything is applied',()=>{
  const head='bagian,profil,bulan,pos,nilai\n';
  const row='budget,pemilik,,Date,200000';
  assert.throws(()=>importCsv(head+row+'\n'+row),/dua kali/);
  assert.throws(()=>importCsv(head+'realisasi,pemilik,2026-13,Uang masuk,100000'),/YYYY-MM/);
  assert.throws(()=>importCsv(head+'profil,bersama,,Gaji bersih bulanan,200000'),/tidak cocok/);
  assert.throws(()=>importCsv(csvTemplate()),/Belum ada nilai/);
});
