import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bankTextFromHtml} from '../domain/bca-notifications.js';
import {emailBankFor,parseEmailBank} from '../domain/email-banks.js';
import {ownDestination} from '../domain/own-transfer.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const clock='2026-11-28T10:00:00+07:00';
const sent='2026-11-28T03:00:00.000Z';
// Synthetic receipts in the published Livin' layout: label and value cells without a colon, date and time in separate
// rows, the payee's bank on a second line. Names, numbers and amounts are invented.
const livin=(payee,extra='')=>`<p>Halo CONTOH NASABAH,</p><p>Transfer Berhasil</p><p>Berikut adalah detail transaksi Anda:</p>
<table>
  <tr><td>Penerima</td><td>${payee}<br>Bank BCA - ****1234</td></tr>
  <tr><td>Tanggal</td><td>28 Nov 2026</td></tr>
  <tr><td>Jam</td><td>09:41:12 WIB</td></tr>
  <tr><td>Jumlah Transfer</td><td>Rp 100.000,00</td></tr>
  <tr><td>Biaya Transfer</td><td>Rp 2.500,00</td></tr>${extra}
  <tr><td>No. Referensi</td><td>2611280941120000001</td></tr>
  <tr><td>Keterangan</td><td>-</td></tr>
  <tr><td>Rekening Sumber</td><td>CONTOH NASABAH<br>****5678</td></tr>
</table><p>Simpan email ini sebagai referensi transaksi Anda.</p>`;
const seaOut=`Transfer Keluar Berhasil
Nominal : Rp50.000
Waktu Transaksi : 28 Nov 2026 09:15:00
Rekening Tujuan : SITI CONTOH - BANK JAGO ****4321
No. Referensi : SB2026112809150001`;
const seaIn=`Dana Masuk
Nominal : Rp75.000
Waktu Transaksi : 28/11/2026 08:00:00
Pengirim : BUDI CONTOH
No. Referensi : SB2026112808000002`;

test('Mandiri and SeaBank receipts are read; marketing mail is ignored; senders map to banks by domain',()=>{
  assert.deepEqual(['bca.co.id','mail.bankmandiri.co.id','bankmandiri.co.id','seabank.co.id','jago.com','bankmandiri.co.id.evil.test','example.com']
    .map(emailBankFor),['bca','mandiri','mandiri','seabank','jago','','']);
  const out=parseEmailBank('mandiri',{title:'Transfer Berhasil',text:bankTextFromHtml(livin('BUDI CONTOH')),date:sent});
  assert.equal(out.status,'parsed');
  const row=out.transaction;
  assert.deepEqual([row.bank,row.kind,row.amountMinor,row.feeMinor,row.occurredAt,row.timeSource,row.reference,row.accountEnding,row.toSelf],
    ['mandiri','expense',10_250_000,250_000,'2026-11-28T02:41:12.000Z','bank','2611280941120000001','5678',false]);
  assert.match(row.party,/^BUDI CONTOH/);
  const self=parseEmailBank('mandiri',{title:'Transfer Berhasil',text:bankTextFromHtml(livin('CONTOH NASABAH')),date:sent}).transaction;
  assert.equal(self.toSelf,true);
  // A payee who merely banks at BCA is not the person's own BCA account; the holder's own transfer is.
  const accounts=[{id:'m',name:'Mandiri',currency:'IDR'},{id:'b',name:'BCA',currency:'IDR'}];
  assert.equal(ownDestination(accounts,{...row,account:'m'}),'');
  assert.equal(ownDestination(accounts,{...self,account:'m'}),'b');

  const copied=['Transfer Berhasil','Berikut adalah detail transaksi Anda:','Penerima	BUDI CONTOH','Tanggal	28 Nov 2026',
    'Jam	09:41:12 WIB','Jumlah Transfer	Rp 100.000,00','No. Referensi	2611280941120000001'].join(String.fromCharCode(10));
  assert.equal(parseEmailBank('mandiri',{title:'',text:copied,date:sent}).transaction.amountMinor,10_000_000);
  const sea=parseEmailBank('seabank',{title:'Transfer Keluar Berhasil',text:seaOut,date:sent}).transaction;
  assert.deepEqual([sea.bank,sea.kind,sea.amountMinor,sea.date,sea.party],['seabank','expense',5_000_000,'2026-11-28','SITI CONTOH - BANK JAGO ****4321']);
  const received=parseEmailBank('seabank',{title:'Dana Masuk',text:seaIn,date:sent}).transaction;
  assert.deepEqual([received.kind,received.amountMinor,received.party,received.category],['income',7_500_000,'BUDI CONTOH','masuk']);
  for(const [bank,title,text] of [['mandiri','Promo Livin','Dapatkan cashback Rp20.000 untuk transaksi pertama!'],
    ['seabank','Bunga SeaBank naik','Nikmati bunga hingga 6% p.a. untuk saldo mulai Rp1.000.000'],
    ['mandiri','Kode OTP','No. Referensi 123 kode OTP 123456 Rp10.000']])
    assert.equal(parseEmailBank(bank,{title,text,date:sent}).status,'ignored',title);
});

function mail(to,{from,html,subject='Transfer Berhasil',auth,id}) {
  const domain=from.match(/@([^>]+)>?$/)[1];
  const headers=new Headers({From:from,'Authentication-Results':auth??`mx.cloudflare.net; dkim=pass; dmarc=pass header.from=${domain}`});
  const raw=new TextEncoder().encode(`From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\nDate: Sat, 28 Nov 2026 09:42:00 +0700\r\n`+
    `Message-ID: <${id}@${domain}>\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${html}`);
  const rejected=[];
  return {to,headers,rawSize:raw.length,raw:new Response(raw).body,setReject:why=>rejected.push(why),rejected};
}

test('Mandiri and SeaBank mail through the shared address lands on each bank\'s account for review',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const {request,owner,env}=await stage(t);
  env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  let ledger=(await request('/api/personal-ledger',owner)).body;
  const open=async name=>{
    ledger=(await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),
      action:{type:'account',name,kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}})).body;
    return ledger.state.ledger.accounts.at(-1).id;
  };
  const mandiri=await open('Mandiri'),seabank=await open('SeaBank');
  assert.equal((await request('/api/bca',owner,{type:'bank-configure',bank:'mandiri',account:mandiri})).status,200);
  const address=(await request('/api/bca',owner,{type:'bank-address',bank:'mandiri'})).body.emailAddress;
  assert.match(address,/^notifikasi\+[0-9a-f]{32}@bca-inbox\.coinoy\.test$/);
  assert.equal((await request('/api/bca',owner,{type:'bank-configure',bank:'seabank',account:mandiri})).status,422);
  await request('/api/bca',owner,{type:'bank-configure',bank:'seabank',account:seabank});

  const fromMandiri=mail(address,{from:'Livin by Mandiri <noreply.livin@bankmandiri.co.id>',html:livin('BUDI CONTOH'),id:'m1'});
  await worker.email(fromMandiri,env);
  const promo=mail(address,{from:'Bank Mandiri <promo@bankmandiri.co.id>',html:'<p>Cashback Rp20.000 untuk kamu!</p>',subject:'Promo',id:'m2'});
  await worker.email(promo,env);
  const forged=mail(address,{from:'Bank Mandiri <noreply.livin@bankmandiri.co.id>',html:livin('BUDI CONTOH'),id:'m3',
    auth:'mx.cloudflare.net; dmarc=fail header.from=bankmandiri.co.id'});
  await worker.email(forged,env);
  const fromSea=mail(address,{from:'SeaBank <no-reply@seabank.co.id>',html:`<pre>${seaIn}</pre>`,subject:'Dana Masuk',id:'s1'});
  await worker.email(fromSea,env);
  assert.deepEqual([fromMandiri.rejected,promo.rejected,forged.rejected,fromSea.rejected],[[],[],['Sender authentication required'],[]]);

  const view=(await request('/api/bca',owner)).body;
  const byBank=Object.fromEntries(view.notices.map(row=>[row.bank,row]));
  assert.deepEqual(Object.keys(byBank).sort(),['mandiri','seabank']);
  assert.deepEqual([byBank.mandiri.account,byBank.mandiri.amountMinor,byBank.mandiri.status],[mandiri,10_250_000,'review']);
  assert.deepEqual([byBank.seabank.account,byBank.seabank.kind,byBank.seabank.amountMinor],[seabank,'income',7_500_000]);
  assert.deepEqual([view.banks.mandiri.account,Boolean(view.banks.mandiri.last),view.banks.seabank.account,view.banks.jago.account],
    [mandiri,true,seabank,'']);
  const preview=(await request('/api/bca',owner,{type:'preview',bank:'mandiri',text:bankTextFromHtml(livin('BUDI CONTOH'))})).body.preview;
  assert.equal(preview.transaction.amountMinor,10_250_000);

  await request('/api/bca',owner,{type:'bank-disconnect',bank:'seabank'});
  const after=mail(address,{from:'SeaBank <no-reply@seabank.co.id>',html:`<pre>${seaIn.replace('0002','0003')}</pre>`,subject:'Dana Masuk',id:'s2'});
  await worker.email(after,env);
  const final=(await request('/api/bca',owner)).body;
  assert.deepEqual([final.banks.seabank.account,final.banks.mandiri.account,final.notices.length],['',mandiri,2]);
});
