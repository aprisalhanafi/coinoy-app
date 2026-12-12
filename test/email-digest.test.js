import test from 'node:test';
import assert from 'node:assert/strict';
import {alertLines,digestFacts,dueAlerts,pruneSent,renderEmail,weeklyLines} from '../domain/email-digest.js';
import {mimeMessage,runDigests} from '../worker/email-digest.js';
import {workerKeys} from '../worker/crypto.js';
import {stage} from './fixtures/staging.js';

const path='/api/email-digest';
const facts={today:'2026-12-07',runway:{status:'short',payday:'2026-12-25',perDay:0,lowest:-150_000,lowestDate:'2026-12-20'},
  bills:[{id:'b1',label:'Listrik',date:'2026-12-08',amount:450_000},{id:'b2',label:'Internet',date:'2026-12-12',amount:350_000}],
  inbox:3,quiet:[{bank:'bca',name:'BCA',days:4}],unchecked:1};

test('the Monday email lists status, bills and checks, with amounts only when turned on',()=>{
  const plain=weeklyLines(facts);
  const text=plain.lines.map(row=>row.text).join('\n');
  assert.match(text,/kurang sebelum gajian/);
  assert.match(text,/Listrik/);
  assert.match(text,/3 transaksi dari impor atau struk/);
  assert.match(text,/BCA tidak masuk 4 hari/);
  assert.doesNotMatch(text,/Rp/);
  const withAmounts=weeklyLines(facts,{amounts:true}).lines.map(row=>row.text).join('\n');
  assert.match(withAmounts,/Rp450\.000/);
  assert.equal(weeklyLines(facts,{language:'en'}).subject,'Your Coinoy week');
});

test('alerts fire once: short before payday, a bill tomorrow, a quiet bank',()=>{
  const alerts=dueAlerts(facts);
  assert.deepEqual(alerts.map(row=>row.key),['short:2026-12-25','bill:b1:2026-12-08','quiet:bca:2026-12-03']);
  const sent=Object.fromEntries(alerts.map(row=>[row.key,facts.today]));
  assert.deepEqual(dueAlerts(facts,sent),[]);
  assert.deepEqual(Object.keys(pruneSent({...sent,'old':'2026-09-01'},facts.today)).sort(),Object.keys(sent).sort());
  assert.equal(alertLines(alerts).lines.length,3);
});

test('the email escapes text and carries both plain and HTML parts in UTF-8',()=>{
  const mail=renderEmail({subject:'Ringkasan',lines:[{kind:'item',text:'Tagihan <Listrik> & air'}]});
  assert.match(mail.html,/&lt;Listrik&gt; &amp; air/);
  assert.match(mail.text,/• Tagihan <Listrik> & air/);
  const raw=mimeMessage({from:'ringkasan@coinoy.id',to:'pemilik@example.com',...mail,subject:'Ringkasan minggu ini — Coinoy',now:1_765_000_000});
  assert.match(raw,/^From: Coinoy <ringkasan@coinoy\.id>\r\n/);
  assert.match(raw,/Subject: =\?UTF-8\?B\?/);
  assert.match(raw,/Content-Type: text\/plain; charset=UTF-8/);
  assert.match(raw,/Content-Type: text\/html; charset=UTF-8/);
  assert.ok(raw.split('\r\n').every(line=>line.length<=998));
});

test('facts come from the ledger, cash projection and bank view without needing every source',()=>{
  const result=digestFacts({ledger:null,today:'2026-12-07',cash:null,bankView:null,now:'2026-12-07T00:00:00.000Z'});
  assert.equal(result.runway.status,'setup');
  assert.deepEqual(result.bills,[]);
  assert.equal(result.inbox,0);
});

test('the settings are sealed per account, the cron sends on Monday once, and stop removes everything',async t=>{
  const {owner,other,env,sql,request}=await stage(t);
  assert.deepEqual((await request(path,owner)).body,{enabled:false});
  assert.equal((await request(path,owner,{type:'save',email:'bukan email'})).status,422);
  const saved=await request(path,owner,{type:'save',email:'pemilik@example.com',amounts:false});
  assert.equal(saved.status,200);
  assert.equal(saved.body.email,'pemilik@example.com');
  assert.equal((await request(path,other)).body.enabled,false);
  const stored=sql.prepare('SELECT * FROM email_digests').all();
  assert.equal(stored.length,1);
  assert.doesNotMatch(JSON.stringify(stored),/pemilik@example\.com/);
  // Without an email binding the test send reports an unverified address instead of failing silently.
  assert.equal((await request(path,owner,{type:'test'})).status,502);

  const keys=await workerKeys(env);
  const sent=[];
  const send=async(_env,message)=>{sent.push(message);};
  const monday=Date.parse('2026-12-07T00:00:00Z')/1000;
  const first=await runDigests(env,keys,monday,send);
  assert.equal(first.weekly,1);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,'pemilik@example.com');
  assert.match(sent[0].raw,/Subject: Ringkasan Coinoy minggu ini/);
  assert.equal((await runDigests(env,keys,monday+3600,send)).weekly,0);
  const tuesday=monday+86400;
  assert.equal((await runDigests(env,keys,tuesday,send)).weekly,0);

  assert.equal((await request(path,owner,{type:'stop'})).body.enabled,false);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM email_digests').get().n,0);
});

test('the monthly report gives last month in words and percentages, amounts only when on',async()=>{
  const {monthFacts,monthlyLines}=await import('../domain/email-digest.js');
  const {applyPersonalLedger,newPersonalLedger}=await import('../domain/personal-ledger.js');
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,'2026-12-01');};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-10-01',cash:true});
  const account=state.ledger.accounts[0].id;
  const tx=(date,kind,amount,category)=>run({type:'transaction',kind,date,account,label:'Uji',amount,category});
  tx('2026-10-01','income',5_000_000,'gaji');tx('2026-10-05','expense',2_000_000,'makan');
  tx('2026-11-01','income',5_000_000,'gaji');tx('2026-11-05','expense',1_500_000,'makan');tx('2026-11-07','expense',500_000,'tagihan');
  const facts=monthFacts(state.ledger,'2026-12-01');
  assert.equal(facts.month,'2026-11');
  assert.equal(facts.current.expense,2_000_000);
  const plain=monthlyLines(facts).lines.map(row=>row.text).join('\n');
  assert.match(plain,/Banyak yang tersisa/);
  assert.match(plain,/hampir sama dengan bulan sebelumnya/);
  assert.match(plain,/Makan · 75% dari pengeluaran/);
  assert.doesNotMatch(plain,/Rp/);
  assert.match(monthlyLines(facts,{amounts:true}).lines.map(row=>row.text).join('\n'),/Rp5\.000\.000/);
  assert.match(monthlyLines(facts).subject,/November 2026/);
});

test('on the 1st the cron sends last month once',async t=>{
  const {owner,env,request}=await stage(t);
  await request(path,owner,{type:'save',email:'pemilik@example.com'});
  const keys=await workerKeys(env);
  const sent=[];
  const first=Date.parse('2026-12-01T00:00:00Z')/1000;
  assert.equal((await runDigests(env,keys,first,async(_env,message)=>{sent.push(message);})).monthly,1);
  assert.match(sent[0].raw,/Subject: Laporan Coinoy November 2026/);
  assert.equal((await runDigests(env,keys,first+600,async(_env,message)=>{sent.push(message);})).monthly,undefined);
  assert.equal((await request(path,owner)).body.monthly,true);
});
