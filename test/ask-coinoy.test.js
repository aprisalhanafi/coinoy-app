import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readAsk} from '../domain/ask-coinoy.js';
import {applyPersonalLedger,newPersonalLedger} from '../domain/personal-ledger.js';
import {stage} from './fixtures/staging.js';

const today='2026-12-02';
function ledger() {
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'BCA',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:'2026-11-01',cash:true});
  run({type:'account',name:'Jago',kind:'Bank',currency:'IDR',opening:500_000,openingDate:'2026-11-01',cash:true});
  const bca=state.ledger.accounts[0].id;
  run({type:'transaction',kind:'expense',date:'2026-11-20',account:bca,label:'Grab ke kantor',amount:25_000,category:'lain'});
  run({type:'transaction',kind:'expense',date:'2026-12-01',account:bca,label:'GRAB food',amount:40_000,category:'makan'});
  run({type:'transaction',kind:'expense',date:'2026-12-01',account:bca,label:'Gramedia',amount:90_000,category:'belanja'});
  return state.ledger;
}

test('a spoken expense becomes a draft with the amount, account and category read from the sentence',()=>{
  const book=ledger();
  const jago=book.accounts.find(row=>row.name==='Jago').id;
  const draft=readAsk('catat kopi 25rb pakai Jago',book,today);
  assert.equal(draft.intent,'record');
  assert.deepEqual({...draft.transaction,category:undefined},{kind:'expense',amount:25_000,label:'Kopi',account:jago,category:undefined,date:today});
  const income=readAsk('gajian masuk 8 juta kemarin',book,today,{intent:'record'});
  assert.equal(income.transaction.kind,'income');
  assert.equal(income.transaction.amount,8_000_000);
  assert.equal(income.transaction.category,'gaji');
});

test('the model hint cannot invent an amount and a recategorize request lists the matching rows',()=>{
  const book=ledger();
  assert.equal(readAsk('catat makan siang',book,today,{intent:'record',amount:'50 ribu'}).transaction.amount,null);
  const move=readAsk('pindahkan semua Grab ke Transportasi',book,today);
  assert.equal(move.intent,'recategorize');
  assert.equal(move.category,'bensin');
  assert.equal(move.ids.length,2);
  assert.equal(readAsk('pindahkan grab bulan ini ke transportasi',book,today).ids.length,1);
  const afford=readAsk('bisa nggak aku beli HP 4 juta tanggal 20 desember?',book,today);
  assert.deepEqual([afford.intent,afford.amount,afford.date],['afford',4_000_000,'2026-12-20']);
  assert.equal(readAsk('halo',book,today).intent,'unknown');
});

test('the ask endpoint drafts from the owner ledger, ignores invented amounts, and usage counts keep no identity',async t=>{
  const {request,owner,env,sql}=await stage(t);
  let ledger=(await request('/api/personal-ledger',owner)).body;
  const send=async action=>{ledger=(await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),action})).body;};
  await send({type:'account',name:'Jago',kind:'Bank',currency:'IDR',opening:100_000,openingDate:ledger.today,cash:true});
  let seen=null;
  env.AI={async run(_model,options){seen=options.messages[1].content;return {response:JSON.stringify({intent:'record',label:'kopi',match:'',amount:'99 ribu',kind:'expense',category:'makan'})};}};
  assert.equal((await request('/api/ask-coinoy',null,{text:'catat kopi 25rb'})).status,401);
  assert.equal((await request('/api/ask-coinoy',owner,{text:''})).status,422);
  const result=await request('/api/ask-coinoy',owner,{text:'catat kopi 25rb pakai Jago'});
  assert.equal(result.status,200);
  assert.ok(seen.includes('catat kopi 25rb'));
  assert.equal(result.body.draft.transaction.amount,25_000);
  assert.equal(result.body.draft.transaction.category,'makan');
  assert.equal(result.body.draft.transaction.account,ledger.state.ledger.accounts[0].id);
  assert.equal(ledger.state.ledger.transactions.length,0);
  assert.equal((await request('/api/usage',owner,{event:'not-real'})).status,422);
  assert.equal((await request('/api/usage',owner,{event:'ask.apply'})).status,200);
  await request('/api/usage',owner,{event:'ask.apply'});
  const rows=sql.prepare('SELECT * FROM usage_counts').all();
  assert.deepEqual(rows.map(row=>[row.event,row.count]),[['ask.apply',2]]);
  assert.deepEqual(Object.keys(rows[0]).sort(),['count','day','event']);
});
