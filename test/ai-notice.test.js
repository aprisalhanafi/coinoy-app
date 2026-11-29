import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyFormat,noticeForAI,verifiedNotice} from '../domain/ai-notice.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const clock='2026-11-28T10:00:00+07:00';
const sent='2026-11-28T03:00:00.000Z';
// A synthetic layout no built-in reader knows. Names, numbers and amounts are invented.
const sample=(payee,amount,when)=>`Hai CONTOH NASABAH,
Dana kamu sudah terkirim ya!
Penerima: ${payee}
Total: ${amount}
Kapan: ${when}
Akun: 1234567890123`;
const odd=sample('TOKO CONTOH JAYA','Rp 45.500','28 November 2026 09:12');
const answer={transaction:true,kind:'expense',marker:'Dana kamu sudah terkirim',amountLabel:'Total',amount:'Rp 45.500',
  dateLabel:'Kapan',date:'28 November 2026',time:'09:12',partyLabel:'Penerima',party:'TOKO CONTOH JAYA'};

test('AI learns a layout from one sample, and the engine reads later emails of that layout without AI',()=>{
  const masked=noticeForAI(odd+'\nhubungi cs@contoh.test');
  assert.ok(!masked.includes('1234567890123')&&!masked.includes('cs@contoh.test')&&masked.includes('Rp 45.500'));
  const {transaction,format}=verifiedNotice(answer,odd,sent);
  assert.deepEqual([transaction.kind,transaction.amountMinor,transaction.party,transaction.occurredAt,transaction.reader,transaction.toSelf],
    ['expense',4_550_000,'TOKO CONTOH JAYA','2026-11-28T02:12:00.000Z','ai',false]);
  assert.deepEqual(format,{kind:'expense',marker:'Dana kamu sudah terkirim',amount:'Total',date:'Kapan',party:'Penerima'});
  // The next email of the same layout, pasted from Gmail with tabs or flattened to one line, is read by the format.
  const next=applyFormat(format,{text:'Hai CONTOH NASABAH,\nDana kamu sudah terkirim ya!\nPenerima\tWARUNG CONTOH\nTotal\tRp 12.000\nKapan\t29 Nov 2026 07:05',date:sent});
  assert.deepEqual([next.amountMinor,next.party,next.occurredAt,next.reader],[1_200_000,'WARUNG CONTOH','2026-11-29T00:05:00.000Z','format']);
  assert.equal(applyFormat(format,{text:'Promo! Total diskon Rp 50.000',date:sent}),null);
  // Numbers the email does not contain, non-transactions, and a marker that names a person are not trusted.
  assert.equal(verifiedNotice({...answer,amount:'Rp 54.500'},odd,sent),null);
  assert.equal(verifiedNotice({...answer,transaction:false,kind:'none'},odd,sent),null);
  assert.equal(verifiedNotice('not json',odd,sent),null);
  assert.equal(verifiedNotice({...answer,marker:'Hai CONTOH NASABAH'},odd,sent).format,undefined);
  assert.equal(verifiedNotice({...answer,amountLabel:'Akun'},odd,sent).format,undefined);
});

function mail(to,{from='Jago <noreply@jago.com>',text,id}) {
  const domain=from.match(/@([^>]+)>?$/)[1];
  const headers=new Headers({From:from,'Authentication-Results':`mx.cloudflare.net; dkim=pass; dmarc=pass header.from=${domain}`});
  const html=text.split('\n').map(line=>`<p>${line}</p>`).join('');
  const raw=new TextEncoder().encode(`From: ${from}\r\nTo: ${to}\r\nSubject: Info transaksi\r\nDate: Sat, 28 Nov 2026 09:59:00 +0700\r\n`+
    `Message-ID: <${id}@${domain}>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${html}`);
  const rejected=[];
  return {to,headers,rawSize:raw.length,raw:new Response(raw).body,setReject:why=>rejected.push(why),rejected};
}

test('an unreadable email teaches its layout on arrival, and later emails of that layout are read by the engine without AI',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const {request,owner,env}=await stage(t);
  env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  let calls=0;
  env.AI={run:async()=>{calls++;return {response:answer};}};
  let ledger=(await request('/api/personal-ledger',owner)).body;
  ledger=(await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'Jago',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}})).body;
  const jago=ledger.state.ledger.accounts.at(-1).id;
  await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago,mode:'auto'});
  const address=(await request('/api/bca',owner,{type:'bank-address',bank:'jago'})).body.emailAddress;

  // First email of a new layout: AI reads it once, the format is saved, and this one notice waits for a check.
  await worker.email(mail(address,{text:odd,id:'first'}),env);
  const first=(await request('/api/bca',owner)).body;
  assert.deepEqual([calls,first.banks.jago.formats,first.notices[0].status,first.notices[0].reason,first.notices[0].amountMinor],
    [1,1,'review','ai_read',4_550_000]);
  assert.equal((await request('/api/personal-ledger',owner)).body.state.ledger.transactions.length,0);

  // The next email of that layout is read by the engine and, in automatic mode, booked at once.
  await worker.email(mail(address,{text:sample('WARUNG CONTOH','Rp 12.000','28 November 2026 09:40'),id:'second'}),env);
  assert.equal(calls,1);
  const booked=(await request('/api/personal-ledger',owner)).body.state.ledger.transactions;
  assert.deepEqual(booked.map(row=>[row.account,row.amount,row.label]),[[jago,12_000,'WARUNG CONTOH']]);
  assert.equal((await request('/api/bca',owner,{type:'preview',bank:'jago',text:odd})).body.preview.transaction.reader,'format');

  // Cek format email can still teach a layout by hand: proposed by AI, saved only on "Pakai format ini" when it reads the sample.
  const other=`Halo CONTOH NASABAH,
Uang masuk ke rekeningmu
Dari: BUDI CONTOH
Nominal: Rp 75.000
Waktu: 28 November 2026 08:00`;
  env.AI={run:async()=>{calls++;return {response:{transaction:true,kind:'income',marker:'Uang masuk ke rekeningmu',amountLabel:'Nominal',
    amount:'Rp 75.000',dateLabel:'Waktu',date:'28 November 2026',time:'08:00',partyLabel:'Dari',party:'BUDI CONTOH'}};}};
  const preview=(await request('/api/bca',owner,{type:'preview',bank:'jago',text:other})).body.preview;
  assert.deepEqual([calls,preview.transaction.reader,preview.format.marker],[2,'ai','Uang masuk ke rekeningmu']);
  assert.equal((await request('/api/bca',owner,{type:'format-save',bank:'jago',text:'unrelated',format:preview.format})).status,422);
  assert.equal((await request('/api/bca',owner,{type:'format-save',bank:'jago',text:other,format:{...preview.format,marker:'x'}})).status,422);
  assert.equal((await request('/api/bca',owner,{type:'format-save',bank:'jago',text:other,format:preview.format})).body.banks.jago.formats,2);
});

test('when AI was unavailable on arrival, a screenshot on the unreadable notice teaches the layout',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const {request,owner,env}=await stage(t);
  env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  delete env.AI;
  let ledger=(await request('/api/personal-ledger',owner)).body;
  ledger=(await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'Jago',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}})).body;
  const jago=ledger.state.ledger.accounts.at(-1).id;
  await request('/api/bca',owner,{type:'bank-configure',bank:'jago',account:jago});
  const address=(await request('/api/bca',owner,{type:'bank-address',bank:'jago'})).body.emailAddress;
  await worker.email(mail(address,{text:odd,id:'first'}),env);
  // AI was unavailable when it arrived, so it waits as unreadable until a screenshot or the pasted text is given.
  const unread=(await request('/api/bca',owner)).body.notices.find(row=>row.status==='unreadable');
  env.AI={run:async()=>({response:answer})};
  const view=(await request('/api/bca',owner,{type:'reread',id:unread.id,text:odd})).body;
  const read=view.notices.find(row=>row.id===unread.id);
  assert.deepEqual([read.status,read.reason,read.reader,view.banks.jago.formats],['review','ai_read','ai',1]);
  // "Accept all" leaves an AI reading for a person to check.
  assert.equal((await request('/api/bca',owner,{type:'approve-all',ids:[read.id]})).body.posted,0);
});
