import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bankTextFromHtml} from '../domain/bca-notifications.js';
import {isJagoSender,parseJagoNotice} from '../domain/jago-notifications.js';
import {ownDestination} from '../domain/own-transfer.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const clock='2026-11-28T10:00:00+07:00';
const sent='2026-11-28T02:59:00.000Z';
// Synthetic copies of Jago's sentence layouts; names, amounts and account numbers are invented.
const debitHtml='<p class="compact"><span class="title">Hello CONTOH NASABAH,</span><br/><br/>You have recently made a transaction of '+
  '<span class="param">Rp1.234.567</span> using your Jago debit card.<br/><br/>You can view the transaction history in your Pocket Details inside the Jago app.</p>';
const reversed='Hello CONTOH NASABAH,\n\n    Your outgoing transfer of Rp10.000 to CONTOH*LAYANAN     CC CONTOH.COM  SG has been reversed.\n\n    You can view the transaction history.';
const interest='You have received interest Rp22.181 from your mature Term Deposit account 300000000001 with pot name Term Deposit.';

// Synthetic copy of Jago's "Transaction Summary" transfer layout (label and value cells, an image cell beside them).
const summaryHtml=(payee,{intro='You have transferred some money and here are the details:',bank='BCA'}={})=>
  `<h1>Hello CONTOH NASABAH,</h1><p>Thank you for trusting Jago! ${intro}</p><table><tr><td><table>
  <tr><td colspan="2">Transaction Summary</td></tr>
  <tr><td>From</td><td>MA &bull; 100000000001</td></tr>
  <tr><td>To</td><td>${payee}<br>${bank} &bull; 3400000001</td></tr>
  <tr><td>Amount</td><td>Rp10.000</td></tr>
  <tr><td>Transaction Date</td><td>29 November 2026 15:36 WIB</td></tr>
  </table></td><td><img src="x.png"></td></tr></table>
  <p>You can view the transaction history in your Pocket Details inside the Jago app.</p><p>From saving, transacting, to investing, do it all your way.</p>`;

test('a Jago transfer summary is read with the bank time, payee bank and whether it went to the holder',()=>{
  const self=parseJagoNotice({title:'Transfer successful',text:bankTextFromHtml(summaryHtml('CONTOH NASABAH')),date:sent});
  assert.equal(self.status,'parsed');
  const row=self.transaction;
  assert.deepEqual([row.kind,row.amountMinor,row.party,row.counterpart,row.toSelf,row.occurredAt,row.timeSource,row.date,row.method],
    ['expense',1_000_000,'CONTOH NASABAH','Transfer · BCA',true,'2026-11-29T08:36:00.000Z','bank','2026-11-29','Transfer']);
  assert.ok(!JSON.stringify(row).includes('3400000001'));
  assert.equal(row.accountEnding,'0001');
  const accounts=[{id:'j',name:'Jago',currency:'IDR'},{id:'b',name:'BCA',currency:'IDR'}];
  assert.equal(ownDestination(accounts,{...row,account:'j'}),'b');
  const other=parseJagoNotice({title:'',text:bankTextFromHtml(summaryHtml('SITI CONTOH')),date:sent}).transaction;
  assert.deepEqual([other.party,other.toSelf,other.category,ownDestination(accounts,{...other,account:'j'})],['SITI CONTOH',false,'kirim','']);
  const plain=parseJagoNotice({title:'',text:'Hello CONTOH NASABAH, You have transferred some money. Transaction Summary From MA • 100000000001 To SITI CONTOH BCA • 3400000001 Amount Rp25.000 Transaction Date 29 Nov 2026 09:05 WIB',date:sent}).transaction;
  assert.deepEqual([plain.amountMinor,plain.party,plain.occurredAt],[2_500_000,'SITI CONTOH','2026-11-29T02:05:00.000Z']);
  const pocket=parseJagoNotice({title:'',text:bankTextFromHtml(summaryHtml('CONTOH NASABAH',{bank:'Jago'})),date:sent});
  assert.equal(pocket.status,'ignored');
  const received=parseJagoNotice({title:'',text:bankTextFromHtml(summaryHtml('CONTOH NASABAH',{intro:'You have received some money and here are the details:'})),date:sent});
  assert.deepEqual([received.transaction.kind,received.transaction.party,received.transaction.category],['income','MA','masuk']);
  const unknown=parseJagoNotice({title:'',text:bankTextFromHtml(summaryHtml('SITI CONTOH',{intro:'Here are the details:'})),date:sent});
  assert.deepEqual(unknown,{status:'unreadable',reason:'direction'});
});

test('Jago sentences become review notices with the email time; pocket moves, security mail and promotions do not',()=>{
  const debit=parseJagoNotice({title:'You have made a transaction using your debit card',text:bankTextFromHtml(debitHtml),date:sent});
  assert.deepEqual([debit.status,debit.transaction.kind,debit.transaction.amountMinor,debit.transaction.method,debit.transaction.bank,
    debit.transaction.timeSource,debit.transaction.date],['parsed','expense',123_456_700,'Kartu debit','jago','received','2026-11-28']);
  const refund=parseJagoNotice({title:'Money has been reversed',text:reversed,date:sent}).transaction;
  assert.deepEqual([refund.kind,refund.amountMinor,refund.party,refund.category],['income',1_000_000,'CONTOH*LAYANAN CC CONTOH.COM SG','masuk']);
  const bunga=parseJagoNotice({title:'Interest',text:interest,date:sent}).transaction;
  assert.deepEqual([bunga.kind,bunga.party,bunga.amountMinor],['income','Bunga deposito Jago',2_218_100]);
  assert.ok(!JSON.stringify(bunga).includes('300000000001'));
  const transfer=parseJagoNotice({title:'Money sent',text:'You have sent Rp50.000 to SITI CONTOH via BI-FAST.',date:sent}).transaction;
  assert.deepEqual([transfer.kind,transfer.party,transfer.category],['expense','SITI CONTOH','kirim']);
  const incoming=parseJagoNotice({title:'Money received',text:'Kamu menerima Rp75.000 dari BUDI CONTOH pada 28 Nov.',date:sent}).transaction;
  assert.deepEqual([incoming.kind,incoming.party,incoming.category],['income','BUDI CONTOH','masuk']);
  for(const [title,text] of [['Term Deposit Mature Principal Payment','Rp1.000.000 returned to your main pocket'],
    ['You have made a gold purchase','You bought gold worth Rp100.000'],['Your OTP Code','Your OTP is 123456 for Rp10.000'],
    ['You have placed Rp2.000.000 in Jago Term Deposit!','You have opened a Term Deposit and placed a principal of Rp2.000.000.'],
    ['Your Term Deposit has matured!','Your deposit plus interest of Rp1.000.000 has been moved to your Main Pocket.'],
    ['Jago detected a sign in from a new device','New device']])
    assert.equal(parseJagoNotice({title,text,date:sent}).status,'ignored',title);
  assert.deepEqual(parseJagoNotice({title:'Something new',text:'Rp10.000 happened',date:sent}),{status:'unreadable',reason:'direction'});
  assert.ok(isJagoSender('noreply@jago.com'));
  assert.ok(!isJagoSender('info@jago.com'));
  assert.ok(!isJagoSender('noreply@jago.com.evil.test'));
});

async function setup(t) {
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const staged=await stage(t);
  staged.env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  const add=name=>staged.request('/api/personal-ledger',staged.owner,{revision:undefined,requestId:crypto.randomUUID(),
    action:{type:'account',name,kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}});
  return {...staged,add};
}

async function accountsOf(request,owner) {
  return (await request('/api/personal-ledger',owner)).body;
}

function jagoMail(to,{from='Jago <noreply@jago.com>',auth='mx.cloudflare.net; dkim=pass; dmarc=pass header.from=jago.com',id='1',html=debitHtml}={}) {
  const headers=new Headers({From:from,'Authentication-Results':auth});
  const text=`From: ${from}\r\nTo: ${to}\r\nSubject: You have made a transaction using your debit card\r\nDate: Sat, 28 Nov 2026 09:59:00 +0700\r\n`+
    `Message-ID: <jago-${id}@jago.com>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${html}`;
  const raw=new TextEncoder().encode(text);
  const rejected=[];
  return {to,headers,rawSize:raw.length,raw:new Response(raw).body,setReject:why=>rejected.push(why),rejected};
}

test('Jago mail through the shared BCA address lands on the Jago account for review',async t=>{
  const {request,owner,env}=await setup(t);
  let ledger=await accountsOf(request,owner);
  const open=async name=>{
    const result=await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
      action:{type:'account',name,kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}});
    ledger=result.body;
    return ledger.state.ledger.accounts.at(-1).id;
  };
  const bca=await open('BCA'),jago=await open('Jago');
  const address=(await request('/api/bca',owner,{type:'start',channel:'EMAIL',account:bca})).body.credential.address;

  const early=jagoMail(address,{id:'early'});
  await worker.email(early,env);
  assert.deepEqual(early.rejected,[]);
  assert.equal((await request('/api/bca',owner)).body.notices.length,0);

  assert.equal((await request('/api/bca',owner,{type:'jago-configure',account:bca})).status,422);
  const configured=await request('/api/bca',owner,{type:'jago-configure',account:jago});
  assert.deepEqual([configured.body.jago.account,configured.body.account,configured.body.emailAddress],[jago,bca,address]);

  const promo=jagoMail(address,{from:'Jago <info@jago.com>',id:'promo'});
  await worker.email(promo,env);
  const forged=jagoMail(address,{auth:'mx.cloudflare.net; dmarc=fail header.from=jago.com',id:'forged'});
  await worker.email(forged,env);
  assert.deepEqual(forged.rejected,['Sender authentication required']);

  const real=jagoMail(address);
  await worker.email(real,env);
  assert.deepEqual(real.rejected,[]);
  const view=(await request('/api/bca',owner)).body;
  assert.equal(view.notices.length,1);
  const [notice]=view.notices;
  assert.deepEqual([notice.bank,notice.account,notice.status,notice.amountMinor,notice.kind],['jago',jago,'review',123_456_700,'expense']);
  assert.ok(view.jago.last);
  assert.equal(view.channels.EMAIL.last,'');
  assert.equal((await accountsOf(request,owner)).state.ledger.transactions.length,0);

  assert.equal((await request('/api/bca',owner,{type:'approve',id:notice.id,category:'belanja'})).status,200);
  const row=(await accountsOf(request,owner)).state.ledger.transactions[0];
  assert.deepEqual([row.account,row.amount,row.label,row.category],[jago,1_234_567,'Pengeluaran Jago','belanja']);

  // A Jago email no reader understands keeps its bank, so pasting it later is read as Jago, not as myBCA.
  const odd=jagoMail(address,{id:'odd',html:'<p>Hello CONTOH NASABAH, something new happened for Rp10.000.</p>'});
  await worker.email(odd,env);
  const unread=(await request('/api/bca',owner)).body.notices.find(row=>row.status==='unreadable');
  assert.deepEqual([unread.bank,unread.account],['jago',jago]);
  const pasted=['Hello CONTOH NASABAH,','You have transferred some money and here are the details:','Transaction Summary','From MA • ••••0001',
    'To CONTOH NASABAH','BCA • ••••0002','Amount Rp10.000','Transaction Date 28 November 2026 09:30 WIB'].join(String.fromCharCode(10));
  const reread=await request('/api/bca',owner,{type:'reread',id:unread.id,text:pasted});
  assert.equal(reread.status,200);
  const read=reread.body.notices.find(row=>row.id===unread.id);
  assert.deepEqual([read.status,read.bank,read.kind,read.amountMinor,read.suggestedDestination],['review','jago','expense',1_000_000,bca]);
  await request('/api/bca',owner,{type:'dismiss',id:unread.id});

  // Record automatically, as on the BCA page: a clear transfer to the holder's own BCA is booked as a move at once,
  // while a debit card payment (no shop name, no bank time) still waits for review.
  assert.equal((await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago,mode:'fast'})).status,422);
  const auto=(await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago,mode:'auto'})).body;
  assert.deepEqual([auto.banks.jago.mode,auto.banks.mandiri.mode,auto.mode],['auto','review','review']);
  const move=jagoMail(address,{id:'move',html:summaryHtml('CONTOH NASABAH').replace('29 November 2026 15:36','28 November 2026 09:30')});
  await worker.email(move,env);
  const booked=(await accountsOf(request,owner)).state.ledger.transactions.find(row=>row.kind==='transfer');
  assert.deepEqual([booked.account,booked.destination,booked.amount,booked.date],[jago,bca,10_000,'2026-11-28']);
  // The Notifications page lists bank bookings, the automatic one marked, and changes a category in place.
  const listed=(await request('/api/bca',owner)).body.recorded;
  assert.deepEqual(listed.map(item=>[item.id,item.kind,item.auto]).sort((a,b)=>a[1].localeCompare(b[1])),
    [[row.id,'expense',false],[booked.id,'transfer',true]]);
  assert.ok(listed.every(item=>item.receipts===undefined));
  assert.equal((await request('/api/bca',owner,{type:'recategorize',id:booked.id,category:'makan'})).status,422);
  const changed=await request('/api/bca',owner,{type:'recategorize',id:row.id,newCategory:{name:'Rokok',position:''}});
  assert.equal(changed.status,200);
  const rokok=changed.body.categories.find(item=>item.name==='Rokok');
  assert.equal(changed.body.recorded.find(item=>item.id===row.id).category,rokok.id);
  // Without a named party there is nothing to recognise later, so no rule is kept.
  assert.ok(!(await accountsOf(request,owner)).state.ledger.rules.some(rule=>rule.category===rokok.id));
  await worker.email(jagoMail(address,{id:'card'}),env);
  const held=(await request('/api/bca',owner)).body;
  // Automatic mode books a card payment without a named party instead of asking about it.
  assert.deepEqual(held.notices.filter(row=>row.status==='review').map(row=>[row.bank,row.reason]),[]);
  assert.ok(held.recorded.some(item=>item.bank==='jago'&&item.auto&&!item.party));
  assert.equal(held.toCheck,0);
  for(const row of held.notices.filter(row=>row.status==='review'))await request('/api/bca',owner,{type:'dismiss',id:row.id});
  // The account check works as on BCA: a summary from another Jago account number is dropped, a card payment without one is held.
  const checked=(await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago,ending:'9999'})).body;
  assert.deepEqual([checked.banks.jago.ending,checked.banks.jago.mode,checked.ending],['9999','auto','']);
  assert.equal((await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago,ending:'12'})).status,422);
  const before=(await request('/api/bca',owner)).body.notices.length;
  await worker.email(jagoMail(address,{id:'other-pocket',html:summaryHtml('SITI CONTOH').replace('29 November 2026 15:36','28 November 2026 09:40')}),env);
  await worker.email(jagoMail(address,{id:'card-2'}),env);
  const later=(await request('/api/bca',owner)).body.notices;
  assert.deepEqual(later.slice(before).map(row=>[row.status,row.reason]),[['review','account_unconfirmed']]);
  for(const row of later.filter(row=>row.status==='review'))await request('/api/bca',owner,{type:'dismiss',id:row.id});

  await request('/api/bca',owner,{type:'jago-disconnect'});
  const after=jagoMail(address,{id:'after'});
  await worker.email(after,env);
  assert.deepEqual(after.rejected,[]);
  const final=(await request('/api/bca',owner)).body;
  assert.deepEqual([final.jago.account,final.notices.length,final.emailAddress],['',0,address]);
  // Reconnecting starts in review again.
  assert.equal((await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago})).body.banks.jago.mode,'review');
});

test('a Jago-only setup creates the forwarding address and still lets BCA be set up later',async t=>{
  const {request,owner}=await setup(t);
  const ledger=await accountsOf(request,owner);
  const created=await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'Jago',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}});
  const jago=created.body.state.ledger.accounts[0].id;
  assert.equal((await request('/api/bca',owner,{type:'jago-address'})).status,422);
  await request('/api/bca',owner,{type:'jago-configure',account:jago});
  const view=(await request('/api/bca',owner,{type:'jago-address'})).body;
  assert.match(view.emailAddress,/^notifikasi\+[0-9a-f]{32}@bca-inbox\.coinoy\.test$/);
  assert.equal(view.account,'');
  const again=(await request('/api/bca',owner,{type:'jago-address'})).body;
  assert.equal(again.emailAddress,view.emailAddress);
  const more=await request('/api/personal-ledger',owner,{revision:created.body.revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'BCA',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}});
  const bca=more.body.state.ledger.accounts.at(-1).id;
  const bcaSet=await request('/api/bca',owner,{type:'configure',account:bca,mode:'review',ending:''});
  assert.equal(bcaSet.status,200);
  assert.deepEqual([bcaSet.body.account,bcaSet.body.jago.account,bcaSet.body.emailAddress],[bca,jago,view.emailAddress]);
});
