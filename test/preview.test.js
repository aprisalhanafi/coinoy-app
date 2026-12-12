import assert from 'node:assert/strict';
import {test} from 'node:test';
import {unzipSync,strFromU8} from 'fflate';
import {holdingNumbers} from '../domain/preview/assets.js';
import {offerNumbers,longProjection,offerFromText} from '../domain/preview/decisions.js';
import {activity,balances,exportActivity,previewImport,sumActivity} from '../domain/preview/ledger.js';
import {applyPreview,samplePreview} from '../domain/preview/model.js';
import {budgetView,contributions,goalView} from '../domain/preview/planning.js';
import {csvText} from '../domain/preview/values.js';
import {exportWorkbook} from '../src/preview/workbook.js';

const today='2026-11-24';
const apply=(state,action)=>applyPreview(state,action,today);
const prepare=()=>samplePreview(today);
const tx=(extra={})=>({type:'transaction',label:'Pembelian contoh',date:today,amount:120000,kind:'expense',account:'bank',...extra});

test('an internal transfer leaves net cash unchanged and a split reconciles the expense',()=>{
  const baseline=prepare();
  const before=balances(baseline.ledger).reduce((sum,row)=>sum+row.rupiah,0);
  const moved=apply(baseline,tx({kind:'transfer',destination:'ewallet'}));
  assert.equal(balances(moved.ledger).reduce((sum,row)=>sum+row.rupiah,0),before);
  assert.deepEqual(sumActivity(activity(moved.ledger)),sumActivity(activity(baseline.ledger)));
  assert.throws(()=>apply(moved,tx({splits:[{category:'makan',amount:1000}]})),/Jumlah split/);
  const split=apply(moved,tx({splits:[{category:'makan',amount:50000},{category:'rumah',amount:70000}]}));
  const totals=sumActivity([split.ledger.transactions.at(-1)]);
  assert.equal(totals.expense,120000);
  assert.deepEqual(totals.byCategory,{makan:50000,rumah:70000});
  assert.equal(sumActivity([split.ledger.transactions.at(-1)],'makan').expense,50000);
});

test('CSV import remaps columns, skips duplicates, and undo preserves independently edited rows',()=>{
  const csv='When;Memo;Value\n'+today+';Kedai baru;-52000\n'+today+';Kas kecil;150000';
  const mapping={date:0,label:1,amount:2};
  const initial=prepare();
  const action={type:'ledger-import',account:'bank',csv,mapping,label:'file.csv'};
  assert.equal(previewImport(initial.ledger,csv,'bank',{},today).needsMapping,true);
  const imported=apply(initial,action);
  assert.equal(imported.ledger.transactions.length,initial.ledger.transactions.length+2);
  assert.equal(imported.ledger.transactions.at(-2).category,'makan');
  assert.equal(apply(imported,action).ledger.transactions.length,imported.ledger.transactions.length);
  const row=imported.ledger.transactions.at(-2);
  const edited=apply(imported,tx({...row,note:'dicek',tags:''}));
  const undone=apply(edited,{type:'ledger-undo',id:imported.ledger.batches[0].id});
  assert.equal(undone.ledger.transactions.length,initial.ledger.transactions.length+1);
  assert.equal(undone.ledger.transactions.at(-1).note,'dicek');
  assert.ok(csvText([['=2+2','aman',-10]]).includes('"\'=2+2","aman","-10"'));
});

test('Coinoy activity CSV keeps original IDs, transfers, tags, and split amounts',()=>{
  const baseline=prepare();
  let state=apply(baseline,tx({kind:'transfer',destination:'ewallet'}));
  state=apply(state,tx({label:'=sample',tags:'uji, acara',splits:[{category:'makan',amount:50000},{category:'rumah',amount:70000}]}));
  const original=state.ledger.transactions.slice(-2);
  const csv=exportActivity(state.ledger,original);
  const imported=apply(baseline,{type:'ledger-import',account:'bank',csv,label:'original.csv'});
  const restored=imported.ledger.transactions.slice(-2).map(({batch,...row})=>row);
  assert.deepEqual(restored,original);
  assert.equal(previewImport(imported.ledger,csv,'bank',{},today).rows.every(item=>item.duplicate),true);
});

test('payday cannot over-allocate and confirmed partner amounts stay separate from cash received',()=>{
  const initial=prepare();
  const available=budgetView(initial,today).available;
  const allocations=[{goal:'reserve-goal',amount:1000000}];
  assert.throws(()=>apply(initial,{type:'payday',allocations:[{goal:'reserve-goal',amount:available+1}]}),/melebihi/);
  let state=apply(initial,{type:'payday',allocations});
  assert.equal(goalView(state.goals[0],state.paydays,today).balance,8500000);
  const payday={type:'payday-post',id:state.paydays[0].id,goal:'reserve-goal'};
  state=apply(state,payday);
  assert.equal(goalView(state.goals[0],state.paydays,today).balance,9500000);
  assert.throws(()=>apply(state,payday),/sudah tercatat/);
  const item=state.shared[0];
  assert.deepEqual(contributions(item),{confirmed:1800000,paid:0,gap:1200000});
  state=apply(state,{type:'shared-approve',id:item.id,role:'partner',version:1});
  assert.deepEqual(contributions(state.shared[0]),{confirmed:2700000,paid:0,gap:300000});
  assert.throws(()=>apply(state,{type:'shared-post',id:item.id,role:'partner',version:0}),/berubah/);
});

test('quote comparison reproduces the electric vehicle case and leaves unknown floating interest open',()=>{
  const [a,b,kpr]=prepare().offers;
  const first=offerNumbers(a), second=offerNumbers(b);
  assert.equal(first.total,234000000);
  assert.equal(second.total,246000000);
  assert.equal(second.first-first.first,-500000);
  assert.equal(offerNumbers({...kpr,floating:null}).total,null);
  assert.ok(offerNumbers(kpr,16).later>offerNumbers(kpr,12).later);
  const text=offerFromText('DP: Rp60.000.000\nTenor: 20 tahun\nBunga tetap: 5,5%\nCicilan: Rp75,2');
  assert.deepEqual(text.values,{down:60000000,months:240,rate:5.5,mode:'rate'});
});

test('a 60-year horizon and FIFO investments use amounts from independently checkable fixtures',()=>{
  const base=prepare().scenarios[0];
  const rows=longProjection({...base,opening:100000,income:10000,expense:5000,years:60,returnRate:0,incomeGrowth:0,inflation:0});
  assert.equal(rows.length,60);
  assert.equal(rows.at(-1).balance,3700000);
  const values=holdingNumbers(prepare().holdings[0],today);
  assert.equal(values.units,6300);
  assert.equal(values.realized,55000);
  assert.equal(values.value,8316000);
});

test('a simulated feed changes pending to posted once, and retrying a payment never posts twice',()=>{
  const initial=prepare();
  let state=apply(initial,{type:'provider-connect',provider:'bank',consent:true});
  const sync={type:'provider-sync',provider:'bank'};
  state=apply(state,sync);
  assert.equal(state.providers.bank.added,2);
  state=apply(state,sync);
  assert.equal(state.providers.bank.updated,1);
  state=apply(state,sync);
  assert.equal(state.providers.bank.skipped,2);
  assert.equal(state.ledger.transactions.length,initial.ledger.transactions.length+2);
  state=apply(state,{type:'provider-disconnect',provider:'bank'});
  assert.throws(()=>apply(state,sync),/harus aktif/);
  state=apply(state,{type:'service-create',service:'transfer',recipient:'Tujuan uji',amount:100000,
    date:today,account:'bank',confirmed:true});
  const id=state.services[0].id;
  state=apply(state,{type:'service-resolve',id,success:false});
  assert.equal(state.ledger.transactions.length,initial.ledger.transactions.length+2);
  state=apply(state,{type:'service-retry',id});
  const resolve={type:'service-resolve',id,success:true};
  state=apply(state,resolve);
  assert.equal(state.ledger.transactions.filter(row=>row.providerRef==='service:'+id).length,1);
  assert.equal(state.ledger.transactions.at(-1).amount,102500);
  assert.throws(()=>apply(state,resolve),/tidak sedang menunggu/);
});

test('the simulated spreadsheet sync keeps an existing formula and the XLSX stores user strings as text',()=>{
  let state=apply(prepare(),{type:'sheet-add',label:'Uji',platform:'Excel'});
  const sheet=state.sheets[0];
  state=apply(state,{type:'sheet-sync',id:sheet.id});
  assert.equal(state.sheets[0].formula,sheet.formula);
  assert.equal(state.sheets[0].rows,4);
  const output=exportWorkbook([['Report',[['Nominal',15000],['=2+2','A & B']]]]);
  const xml=strFromU8(unzipSync(output)['xl/worksheets/sheet1.xml']);
  assert.match(xml,/<v>15000<\/v>/);
  assert.match(xml,/t="inlineStr".*=2\+2.*A &amp; B/);
  assert.ok(!xml.includes('<f>'));
});

test('reports open on the month that just ended during the first quiet days of a new month',async()=>{
  const {openingMonth}=await import('../domain/preview/ledger.js');
  const ledger={transactions:[{date:'2026-11-30'}]};
  assert.equal(openingMonth(ledger,'2026-12-01'),'2026-11');
  assert.equal(openingMonth(ledger,'2026-12-04'),'2026-12');
  assert.equal(openingMonth({transactions:[{date:'2026-11-30'},{date:'2026-12-01'}]},'2026-12-02'),'2026-12');
  assert.equal(openingMonth({transactions:[]},'2026-12-01'),'2026-12');
  assert.equal(openingMonth(ledger,'2027-01-01'),'2027-01');
});
