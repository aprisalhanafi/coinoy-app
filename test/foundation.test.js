import test from 'node:test';
import assert from 'node:assert/strict';
import {dayAfter} from '../domain/cash-calendar.js';
import {bankHealth,quietSources} from '../domain/bank-health.js';
import {accountCash,applyPersonalLedger,budgetFromActual,ledgerParts,liveCashBalance,newPersonalLedger,withAccountBalance} from '../domain/personal-ledger.js';
import {seal,sealPacked,unseal,vaultKeys} from '../worker/crypto.js';
import {usageEvent} from '../worker/usage.js';
import {stage} from './fixtures/staging.js';

const daily='/api/personal-ledger';
const id=()=>crypto.randomUUID();

test('a bank source that has gone quiet for three days is flagged; one never connected is not watched',()=>{
  const now='2026-12-10T08:00:00.000Z';
  const view={channels:{EMAIL:{enabled:true,last:'2026-12-06T07:00:00.000Z'},MOBILE_PUSH:{enabled:false,last:''}},
    banks:{jago:{last:'2026-12-09T20:00:00.000Z'},mandiri:{last:''}}};
  const rows=bankHealth(view,now);
  assert.deepEqual(rows.map(row=>[row.bank,row.days,row.quiet]),[['bca',4,true],['jago',0,false]]);
  assert.deepEqual(quietSources(view,now).map(row=>row.name),['BCA']);
  assert.deepEqual(bankHealth(null,now),[]);
});

test('error counts carry only the kind and the page',()=>{
  assert.equal(usageEvent({event:'error.render.harian'}),'error.render.harian');
  assert.equal(usageEvent({event:'error.chunk'}),'error.chunk');
  assert.equal(usageEvent({event:'error.render.harian/mutasi'}),null);
  assert.equal(usageEvent({event:'error.TypeError: x is undefined'}),null);
});

test('the cash calendar balance comes from accounts unless an account is impossibly below zero',()=>{
  const today='2026-12-02';
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true});
  const account=state.ledger.accounts[0].id;
  run({type:'transaction',kind:'expense',date:today,account,label:'Kopi',amount:30_000,category:'makan'});
  assert.equal(liveCashBalance(state.ledger),null,'a missing opening balance is not trusted');
  run({type:'account-reconcile',id:account,balance:970_000});
  assert.equal(liveCashBalance(state.ledger),970_000);
  const calendar={settings:{balance:5,balanceDate:'2026-11-01',reserve:null,confirmed:true,entries:[]},decisions:[],claims:[]};
  const live=withAccountBalance(calendar,970_000,today);
  assert.equal(live.source,'accounts');
  assert.deepEqual([live.calendar.settings.balance,live.calendar.settings.balanceDate],[970_000,today]);
  assert.equal(withAccountBalance(calendar,null,today).source,'manual');
});

test('splitting transactions by month and joining them restores the exact order',()=>{
  const rows=[['a','2026-11-03'],['b','2026-12-01'],['c','2026-11-30'],['d','2026-12-02'],['e','2026-12-02'],['f','']]
    .map(([id,date])=>({id,date}));
  const state={ledger:{accounts:[],transactions:rows},bca:{notices:[]}};
  const {head,chunks,order}=ledgerParts.split(state);
  assert.deepEqual(head.ledger.transactions,[]);
  assert.deepEqual(Object.keys(chunks).sort(),['2026-11','2026-12','other']);
  assert.deepEqual(ledgerParts.join(head,structuredClone(chunks),order),state);
});

test('compressed sealing round-trips, and rows sealed the old way still open',async()=>{
  const {data}=await vaultKeys('A'.repeat(43));
  const value={rows:Array.from({length:200},(_,index)=>({label:'Kopi '+index,amount:25_000}))};
  const packed=await sealPacked(data,value,3,'personal-ledger:x');
  assert.ok(packed.nonce.startsWith('z.'));
  assert.deepEqual(await unseal(data,{...packed,version:3},'personal-ledger:x'),value);
  const plain=await seal(data,value,3,'personal-ledger:x');
  assert.ok(packed.ciphertext.length<plain.ciphertext.length/4,'repetitive JSON compresses well');
  assert.deepEqual(await unseal(data,{...plain,version:3},'personal-ledger:x'),value);
  await assert.rejects(unseal(data,{...packed,version:4},'personal-ledger:x'),'the revision is still bound to the row');
});

test('the personal ledger is stored per month, rewrites only the month that changed, and reads old single rows',async t=>{
  const {sql,owner,today,request}=await stage(t);
  const send=async(revision,action)=>{
    const result=await request(daily,owner,{revision,requestId:id(),action});
    assert.equal(result.status,200,JSON.stringify(result.body));
    return result.body;
  };
  let body=await send(0,{type:'account',name:'Rekening uji',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:dayAfter(today,-70),cash:true});
  const account=body.state.ledger.accounts[0].id;
  const old=dayAfter(today,-40);
  body=await send(1,{type:'transaction',kind:'expense',date:old,account,label:'Warung lama',amount:10_000,category:'makan'});
  body=await send(2,{type:'transaction',kind:'expense',date:today,account,label:'Warung baru',amount:20_000,category:'makan'});
  const parts=()=>sql.prepare('SELECT part,version,nonce,ciphertext FROM personal_ledgers_parts ORDER BY part').all();
  assert.deepEqual(parts().map(row=>row.part),[old.slice(0,7),today.slice(0,7)].sort());
  const head=sql.prepare('SELECT nonce,ciphertext FROM personal_ledgers').get();
  assert.ok(head.nonce.startsWith('z.'));
  for(const row of [head,...parts()])assert.ok(!row.ciphertext.includes('Warung'));
  const before=Object.fromEntries(parts().map(row=>[row.part,row.nonce]));
  body=await send(3,{type:'transaction',kind:'expense',date:today,account,label:'Warung ketiga',amount:5_000,category:'makan'});
  const after=Object.fromEntries(parts().map(row=>[row.part,row.nonce]));
  assert.equal(after[old.slice(0,7)],before[old.slice(0,7)],'the untouched month is not written again');
  assert.notEqual(after[today.slice(0,7)],before[today.slice(0,7)]);
  assert.equal(parts().length,2,'replaced month rows are removed');
  const read=(await request(daily,owner)).body;
  assert.equal(read.revision,4);
  assert.deepEqual(read.state.ledger.transactions.map(row=>row.label),['Warung lama','Warung baru','Warung ketiga']);
});

test('a ledger saved in the old single-row format is read unchanged and moved to months on the next write',async t=>{
  const {sql,env,owner,today,request}=await stage(t);
  const keys=await vaultKeys(env.VAULT_KEY);
  // Build the old format by hand: one row holding the whole state, sealed without compression.
  let state=newPersonalLedger();
  state=applyPersonalLedger(state,{type:'account',name:'Rekening lama',kind:'Bank',currency:'IDR',opening:500_000,openingDate:dayAfter(today,-5),cash:true},today);
  state=applyPersonalLedger(state,{type:'transaction',kind:'expense',date:today,account:state.ledger.accounts[0].id,label:'Lama',amount:1_000,category:'makan'},today);
  const box=await seal(keys.data,{state,requests:[]},7,'personal-ledger:'+owner.identity);
  sql.prepare('INSERT INTO personal_ledgers (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)')
    .run(owner.identity,7,box.nonce,box.ciphertext,1);
  const read=(await request(daily,owner)).body;
  assert.equal(read.revision,7);
  assert.deepEqual(read.state.ledger.transactions.map(row=>row.label),['Lama']);
  const write=await request(daily,owner,{revision:7,requestId:id(),action:{type:'transaction',kind:'expense',date:today,
    account:state.ledger.accounts[0].id,label:'Baru',amount:2_000,category:'makan'}});
  assert.equal(write.status,200);
  assert.equal(sql.prepare('SELECT COUNT(*) AS total FROM personal_ledgers_parts').get().total,1);
  assert.deepEqual((await request(daily,owner)).body.state.ledger.transactions.map(row=>row.label),['Lama','Baru']);
});

test('a write that loses the race leaves the stored months intact',async t=>{
  const {sql,owner,today,request}=await stage(t);
  const first=await request(daily,owner,{revision:0,requestId:id(),action:{type:'account',name:'Rekening',kind:'Bank',currency:'IDR',
    opening:100_000,openingDate:today,cash:true}});
  const account=first.body.state.ledger.accounts[0].id;
  const tx=label=>({type:'transaction',kind:'expense',date:today,account,label,amount:1_000,category:'makan'});
  assert.equal((await request(daily,owner,{revision:1,requestId:id(),action:tx('Pertama')})).status,200);
  // Two devices write at the same time from the same revision: exactly one wins, and the stored months match it.
  const results=await Promise.all([request(daily,owner,{revision:2,requestId:id(),action:tx('Kiri')}),
    request(daily,owner,{revision:2,requestId:id(),action:tx('Kanan')})]);
  assert.deepEqual(results.map(row=>row.status).sort(),[200,409]);
  const winner=results.find(row=>row.status===200).body.state.ledger.transactions.at(-1).label;
  assert.deepEqual((await request(daily,owner)).body.state.ledger.transactions.map(row=>row.label),['Pertama',winner]);
  // The loser may leave a row nobody points at until the next write; the next write removes it.
  assert.equal((await request(daily,owner,{revision:3,requestId:id(),action:tx('Sesudah')})).status,200);
  assert.equal(sql.prepare('SELECT COUNT(*) AS total FROM personal_ledgers_parts').get().total,1);
});

test('rotating the vault key keeps every account signed in and old rows readable, and re-seals what is written',async t=>{
  const {env,owner,today,request}=await stage(t);
  const first=await request(daily,owner,{revision:0,requestId:id(),action:{type:'account',name:'Rekening',kind:'Bank',currency:'IDR',
    opening:100_000,openingDate:today,cash:true}});
  assert.equal(first.status,200);
  const old=env.VAULT_KEY;
  const {randomToken}=await import('../worker/crypto.js');
  // The procedure in docs/rotasi-kunci.md: identity hashes stay on the old secret, data opens with either key.
  Object.assign(env,{IDENTITY_KEY:old,VAULT_KEY_PREVIOUS:old,VAULT_KEY:randomToken()});
  const read=await request(daily,owner);
  assert.equal(read.status,200,'the session is still recognised');
  assert.equal(read.body.state.ledger.accounts[0].name,'Rekening');
  assert.equal((await request(daily,owner,{revision:1,requestId:id(),action:{type:'account',name:'Dompet',kind:'Bank',currency:'IDR',
    opening:0,openingDate:today,cash:true}})).status,200);
  // Only rows written since the rotation are on the new key; this ledger has been written, so it opens without the old one.
  delete env.VAULT_KEY_PREVIOUS;
  assert.deepEqual((await request(daily,owner)).body.state.ledger.accounts.map(row=>row.name),['Rekening','Dompet']);
});

test('the export holds the plan, ledger and cash calendar in one file',async t=>{
  const {owner,today,request}=await stage(t);
  await request(daily,owner,{revision:0,requestId:id(),action:{type:'account',name:'Rekening ekspor',kind:'Bank',currency:'IDR',
    opening:100_000,openingDate:today,cash:true}});
  const result=await request('/api/export',owner);
  assert.equal(result.status,200);
  assert.equal(result.body.format,'coinoy-export-v1');
  assert.equal(result.body.ledger.ledger.accounts[0].name,'Rekening ekspor');
  assert.ok(result.body.plan.members);
  assert.ok(result.body.cashCalendar.settings);
  assert.equal((await request('/api/export',owner,{})).status,405);
});

test('accounts that need comparing send the cash calendar to the balance check instead of a typed balance',()=>{
  const today='2026-12-02';
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  assert.equal(accountCash(state.ledger),null);
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true});
  run({type:'transaction',kind:'expense',date:today,account:state.ledger.accounts[0].id,label:'Kopi',amount:30_000,category:'makan'});
  const calendar={settings:{balance:0,balanceDate:'2026-11-01',reserve:null,confirmed:true,entries:[]},decisions:[],claims:[]};
  assert.deepEqual(accountCash(state.ledger),{unchecked:true});
  const result=withAccountBalance(calendar,accountCash(state.ledger),today);
  assert.equal(result.source,'accounts-unchecked');
  assert.equal(result.calendar,calendar,'the typed balance is left as it is');
  assert.equal(withAccountBalance(calendar,{amount:5_000},today).calendar.settings.balance,5_000);
});

test('API responses report Worker and database time without any query or user detail',async t=>{
  const {owner,request}=await stage(t);
  const result=await request(daily,owner);
  assert.equal(result.status,200);
  assert.match(result.timing,/^app;dur=\d+(\.\d)?, db;dur=\d+(\.\d)?;desc="\d+ calls"(, cold)?$/);
  assert.ok(Number(/(\d+) calls/.exec(result.timing)[1])>0);
});

test('page visits are counted only for known pages and sections',()=>{
  assert.equal(usageEvent({event:'page.harian'}),'page.harian');
  assert.equal(usageEvent({event:'page.harian.mutasi'}),'page.harian.mutasi');
  assert.equal(usageEvent({event:'page.rencana.anggaran'}),'page.rencana.anggaran');
  assert.equal(usageEvent({event:'page.harian.budi'}),null);
  assert.equal(usageEvent({event:'pageXharian'}),null);
  assert.equal(usageEvent({event:'page.harian.mutasi.extra'}),null);
  assert.equal(usageEvent({event:'budget.from-actual'}),'budget.from-actual');
});

test('a budget proposal averages the last complete months with spending and counts unlinked categories as other',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,'2026-12-02');};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:5_000_000,openingDate:'2026-08-01',cash:true});
  const account=state.ledger.accounts[0].id;
  const spend=(date,amount,category)=>run({type:'transaction',kind:'expense',date,account,label:'Uji',amount,category});
  spend('2026-09-05',300_000,'makan');spend('2026-10-05',600_000,'makan');spend('2026-11-05',301_500,'makan');
  spend('2026-11-07',90_000,'lain');
  spend('2026-12-01',999_000,'makan'); // the running month is left out
  const lines=[{id:'workMeals',label:'Makan',amount:250_000},{id:'unlisted',label:'Lain',amount:0},{id:'housing',label:'Rumah',amount:1_000_000}];
  const proposal=budgetFromActual(state.ledger,lines,'2026-12-02');
  assert.deepEqual(proposal.months,['2026-09','2026-10','2026-11']);
  assert.deepEqual(proposal.lines.map(row=>[row.id,row.current,row.suggested]),
    [['workMeals',250_000,401_000],['unlisted',0,30_000],['housing',1_000_000,0]]);
  assert.equal(budgetFromActual(newPersonalLedger().ledger,lines,'2026-12-02'),null);
});
