import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPersonalLedger,newPersonalLedger} from '../domain/personal-ledger.js';
import {newPrivateWorkspace} from '../domain/private-workspace.js';
import {applyAssets} from '../domain/preview/assets.js';
import {balancesOn,taxReturn,taxReturnCsv,taxYear} from '../domain/tax-return.js';

const today='2027-01-15';
function sample() {
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:2_000_000,openingDate:'2026-01-01',cash:true});
  run({type:'account',name:'Kartu uji',kind:'Kartu kredit',currency:'IDR',opening:0,openingDate:'2026-01-01',cash:false});
  run({type:'account',name:'Rekening baru',kind:'Bank',currency:'IDR',opening:500_000,openingDate:'2027-01-05',cash:true});
  const [bank,card]=state.ledger.accounts.map(row=>row.id);
  run({type:'transaction',kind:'income',date:'2026-03-25',account:bank,label:'Gaji',amount:7_000_000,category:'gaji'});
  run({type:'transaction',kind:'expense',date:'2026-12-20',account:card,label:'Belanja',amount:300_000,category:'belanja'});
  run({type:'transaction',kind:'expense',date:'2027-01-03',account:bank,label:'Sesudah tahun pajak',amount:1_000_000,category:'makan'});
  const workspace=newPrivateWorkspace();
  applyAssets(workspace,{type:'holding',name:'Reksa uji',kind:'Reksa dana'},today);
  const holding=workspace.holdings[0].id;
  applyAssets(workspace,{type:'trade',id:holding,trade:'buy',date:'2025-06-01',units:100,price:1_000,fee:0},today);
  applyAssets(workspace,{type:'trade',id:holding,trade:'buy',date:'2027-01-02',units:100,price:1_200,fee:0},today);
  applyAssets(workspace,{type:'price',id:holding,price:1_300,date:'2027-01-10',source:'uji'},today);
  applyAssets(workspace,{type:'asset',label:'Motor',kind:'Kendaraan',value:15_000_000,date:'2026-05-01'},today);
  applyAssets(workspace,{type:'asset',label:'Pinjam saudara',kind:'Utang',value:2_000_000,date:'2026-08-01'},today);
  return {ledger:state.ledger,workspace};
}

test('reporting season prepares the year that ended; later months prepare the running year',()=>{
  assert.equal(taxYear('2027-03-31'),2026);
  assert.equal(taxYear('2026-12-03'),2026);
  assert.equal(taxYear('2027-05-01'),2027);
});

test('balances are taken at the end of 31 December, skipping accounts opened later',()=>{
  const {ledger}=sample();
  const rows=balancesOn(ledger,'2026-12-31');
  assert.deepEqual(rows.map(row=>[row.name,row.rupiah]),[['Bank uji',9_000_000],['Kartu uji',-300_000]]);
});

test('the return lists cash, investments at cost held on 31 December, property and debts',()=>{
  const {ledger,workspace}=sample();
  const report=taxReturn({ledger,workspace,year:2026,today});
  assert.equal(report.final,true);
  assert.deepEqual(report.cash.map(row=>[row.name,row.rupiah]),[['Bank uji',9_000_000]]);
  assert.deepEqual(report.investments.map(row=>[row.label,row.group,row.acquired,row.cost,row.units]),[['Reksa uji','Reksa dana',2025,100_000,100]]);
  assert.deepEqual(report.property.map(row=>[row.label,row.group,row.value]),[['Motor','Kendaraan',15_000_000]]);
  assert.deepEqual(report.debts.map(row=>[row.label,row.kind,row.amount]),[['Kartu uji','Kartu kredit',300_000],['Pinjam saudara','Utang lain',2_000_000]]);
  assert.equal(report.salary.amount,7_000_000);
  assert.equal(report.totals.assets,9_000_000+100_000+15_000_000);
  assert.equal(report.totals.debts,2_300_000);
  const csv=taxReturnCsv(report);
  assert.match(csv,/^bagian,kelompok,nama/);
  assert.match(csv,/harta,Reksa dana,Reksa uji,2025,100000,harga perolehan/);
  assert.equal(csv.trim().split('\n').length,1+1+1+1+2);
});

test('a running year is marked not final and a negative bank balance is flagged, not counted',()=>{
  let state=newPersonalLedger();
  state=applyPersonalLedger(state,{type:'account',name:'Minus',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-01-01',cash:true},'2026-12-03');
  state=applyPersonalLedger(state,{type:'transaction',kind:'expense',date:'2026-11-01',account:state.ledger.accounts[0].id,label:'x',amount:50_000,category:'makan'},'2026-12-03');
  const report=taxReturn({ledger:state.ledger,workspace:null,year:2026,today:'2026-12-03'});
  assert.equal(report.final,false);
  assert.equal(report.cash[0].needsCheck,true);
  assert.equal(report.totals.assets,0);
});
