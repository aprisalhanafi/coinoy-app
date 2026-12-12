import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bankTextFromHtml,guessCategory,indonesianMinorUnits,parseBcaNotice} from '../domain/bca-notifications.js';
import {applyBcaLedger,reviewCategories} from '../domain/bca-ledger.js';
import {newPersonalLedger,normalizePersonalLedger} from '../domain/personal-ledger.js';
import {applyLedger,matchCategory} from '../domain/preview/ledger.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const clock='2026-11-27T15:00:00+07:00';
const subject='Notifikasi Transaksi myBCA';
const salary=`Nasabah Yth,
Berikut adalah informasi transaksi rekening Anda:
Jenis Transaksi : Transfer Masuk BI-FAST
Tanggal Transaksi : 27/11/2026 09:00:15 WIB
Dari : PT KREATIF DIGITAL INDONESIA
Nominal : IDR 15.500.000,00
Berita : GAJI BULAN NOVEMBER 2026
Nomor Referensi : 20261127090015998877`;
const qris=`Jenis Transaksi : Pembayaran QRIS
Tanggal Transaksi : 27/11/2026 12:34:10 WIB
Nama Merchant : KOPI KENANGAN TEBET
Nominal : IDR 28.000,00
Nomor Referensi : 998811223344`;
// Synthetic copy of the English myBCA "Internet Transaction Journal" layout (numbers and names are invented).
const journalMail=`Hello CONTOH NASABAH,

You just made a transaction through myBCA.
Here are the details of your transaction :

Status : Successful
Transaction Date : 28 Nov 2026 09:15:42
Transfer Type : Transfer to BCA Virtual Account
Source of Fund : 1234xxxx56
BCA Virtual Account No. : 12345678901234567
Name : Cx Nx
Company/Product Name : PT CONTOH DOMPET / E-WALLET TOPUP
Pay Amount : IDR 50,000.00
Admin Fee : IDR 1,000.00
Total Payment : IDR 51,000.00
Description :
Reference No. : 1234520261128091542000TVA0000000001

Note(s):
Fees Include VAT (if any)
Please save this email as your transaction reference.
If you do not recognize this transaction, immediately contact Halo BCA at 1500888.`;
const push='Pembayaran QRIS Rp 28.000,00 di KOPI KENANGAN TEBET pada 27/11/2026 12:34:08';
const pushBody=(body=push)=>({source:'ANDROID_PUSH',app_package:'com.bca',title:'Info Transaksi BCA',body,received_at:clock});
const emailBody=(text=qris)=>({from:'BCA <notifikasi@bca.co.id>',subject,text,date:clock});
const webhook='/api/webhooks/bca-';
const signed=key=>({authorization:'Bearer '+key});

test('one-step setup keeps a reopenable address and isolates pending Gmail confirmation from transactions',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const {request,owner,other,env,sql}=await stage(t);
  env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  const bank=await request('/api/personal-ledger',owner,{revision:0,requestId:crypto.randomUUID(),
    action:{type:'account',name:'BCA',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-26',cash:true}});
  const account=bank.body.state.ledger.accounts[0].id;
  const settings='/api/bca';
  const started=await request(settings,owner,{type:'start',channel:'EMAIL',account});
  assert.equal(started.status,200);
  assert.equal(started.body.mode,'review');
  const address=started.body.credential.address;
  assert.equal((await request(settings,owner)).body.emailAddress,address);
  assert.equal((await request(settings,other)).body.emailAddress,undefined);
  assert.equal((await request(settings,owner,{type:'start',channel:'EMAIL',account})).status,409);
  const url='https://mail-settings.google.com/mail/vf-%5BANGjdJ_example.Token-9~x%5D-AbCdEf12_example';
  const from='forwarding-noreply@google.com';
  const raw=new TextEncoder().encode('From: '+from+'\r\nSubject: (#123456789) Gmail Forwarding Confirmation\r\n\r\n'+
    'To allow forwarding, please click the link below to confirm the request:\r\n\r\n'+url+'\r\n\r\nIf you click the link and it appears to be broken, please copy and paste it into a new browser window.\r\n');
  const rejected=[];
  const send=authentication=>worker.email({to:address,from,raw,rawSize:raw.length,
    headers:new Headers({from,'Authentication-Results':authentication}),setReject:reason=>rejected.push(reason)},env);
  await send('mx.cloudflare.net; dmarc=fail header.from=google.com');
  assert.equal(rejected.length,1);
  assert.equal((await request(settings,owner)).body.verification,null);
  await send('mx.cloudflare.net; dmarc=pass header.from=google.com');
  assert.equal((await request(settings,owner)).body.verification,url);
  assert.equal((await request(settings,other)).body.verification,undefined);
  assert.ok(!sql.prepare('SELECT verification_ciphertext FROM bca_notification_connections').get().verification_ciphertext.includes(url));
  assert.equal((await request('/api/personal-ledger',owner)).body.state.ledger.transactions.length,0);
  assert.equal((await request(settings,owner,{type:'clear-verification'})).body.verification,null);
});

test('a category typed during review is created once, linked to its budget line, and reused by name',()=>{
  const state=newPersonalLedger();
  applyLedger(state.ledger,{type:'account',name:'BCA Uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true},'2026-11-28');
  const account=state.ledger.accounts[0].id;
  const {transaction}=parseBcaNotice({title:'Internet Transaction Journal',text:journalMail,date:clock});
  state.bca={notices:[{...transaction,id:'n1',account,receipts:{},status:'review',reason:'manual_review'}]};
  const line='0123456789abcdef0123456789abcdef';
  const next=applyBcaLedger(state,{type:'bca-approve',id:'n1',newCategory:{name:'Rokok',position:line}},'2026-11-28',{bca:true});
  const created=next.ledger.categories.find(row=>row.name==='Rokok');
  assert.deepEqual([created.parent,created.budgetPosition],[null,line]);
  assert.equal(next.ledger.transactions[0].category,created.id);
  // The same name typed again while recording by hand reuses it instead of adding a duplicate.
  applyLedger(next.ledger,{type:'transaction',kind:'expense',account,amount:30_000,date:'2026-11-28',label:'Warung',newCategory:{name:'rokok'}},'2026-11-28');
  assert.equal(next.ledger.categories.filter(row=>row.name.toLowerCase()==='rokok').length,1);
  assert.equal(next.ledger.transactions.at(-1).category,created.id);
  assert.throws(()=>applyLedger(next.ledger,{type:'transaction',kind:'expense',account,amount:1,date:'2026-11-28',label:'x',
    newCategory:{name:'Baru',position:'bukan-pos'}},'2026-11-28'),/pos anggaran/);
});

// Synthetic copy of the myBCA QRIS journal layout (merchant, numbers and names are invented).
const qrisJournal=`Hello CONTOH NASABAH,

You just made a transaction through myBCA.
Here are the details of your transaction :
Status : Successful
Transaction Date : 30 Nov 2026 12:10:05
Transaction Type : QRIS Payment
Payment to : TOKO CONTOH SENTOSA
Merchant Location : JAKARTA SELATAN, 12345, ID
Acquirer : CONTOH
Merchant PAN : 9360000000000000001
Terminal ID : A01
Source of Fund : CONTOH - 1234****56
Customer PAN : 9360000000000000002
Total Payment : IDR 42,000.00
RRN : 123456789
Reference No. : 1234520261130121005000QRS0000000001`;

test('a QRIS journal names its merchant, books itself in automatic mode, and a corrected category is remembered',()=>{
  const {status,transaction}=parseBcaNotice({title:'Internet Transaction Journal',text:qrisJournal,date:clock});
  assert.equal(status,'parsed');
  assert.deepEqual([transaction.kind,transaction.method,transaction.party,transaction.amountMinor,transaction.timeSource],
    ['expense','QRIS','TOKO CONTOH SENTOSA',4_200_000,'bank']);
  const state=newPersonalLedger();
  applyLedger(state.ledger,{type:'account',name:'BCA Uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true},'2026-11-30');
  const account=state.ledger.accounts[0].id;
  const connection={mode:'auto',ending:'',updated_at:0,ledger_account:account};
  const deliver=(current,id,text)=>{
    const context={bca:true,connection,channel:'EMAIL',notice:parseBcaNotice({title:'Internet Transaction Journal',text,date:clock}),
      receipt:{key:id,generation:'g',receivedAt:'2026-11-30T06:00:00.000Z'}};
    return [applyBcaLedger(current,{type:'bca-delivery',id},'2026-11-30',context),context];
  };
  const [first,context]=deliver(state,'q1',qrisJournal);
  assert.equal(context.outcome,'posted');
  const booked=first.ledger.transactions[0];
  assert.deepEqual([booked.label,booked.category,booked.bank.auto],['Toko Contoh Sentosa','belanja',true]);
  // The person moves it to a category of their own; the next payment at that merchant follows.
  const fixed=applyBcaLedger(first,{type:'bca-recategorize',id:booked.id,newCategory:{name:'Rokok',position:''}},'2026-11-30',{bca:true});
  const rokok=fixed.ledger.categories.find(row=>row.name==='Rokok').id;
  assert.equal(fixed.ledger.transactions[0].category,rokok);
  assert.equal(first.ledger.transactions[0].category,'belanja');
  const again=applyBcaLedger(fixed,{type:'bca-recategorize',id:booked.id,category:rokok},'2026-11-30',{bca:true});
  assert.equal(again.ledger.rules.filter(rule=>rule.match==='Toko Contoh Sentosa').length,1);
  const [second]=deliver(again,'q2',qrisJournal.replace('12:10:05','18:40:00').replace('42,000.00','21,000.00').replace('0000000001','0000000002'));
  assert.equal(second.ledger.transactions.at(-1).category,rokok);
  assert.throws(()=>applyBcaLedger(again,{type:'bca-recategorize',id:booked.id,category:'bukan-kategori'},'2026-11-30',{bca:true}),/kategori/);
});

test('a masked QRIS source confirms the account by its visible last digits',()=>{
  const {transaction}=parseBcaNotice({title:'Internet Transaction Journal',text:qrisJournal,date:clock});
  assert.equal(transaction.accountEnding,undefined);
  assert.equal(transaction.accountTail,'56');
  const outcome=ending=>{
    const state=newPersonalLedger();
    applyLedger(state.ledger,{type:'account',name:'BCA Uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true},'2026-11-30');
    const connection={mode:'auto',ending,updated_at:0,ledger_account:state.ledger.accounts[0].id};
    const context={bca:true,connection,channel:'EMAIL',notice:parseBcaNotice({title:'Internet Transaction Journal',text:qrisJournal,date:clock}),
      receipt:{key:'q',generation:'g',receivedAt:'2026-11-30T06:00:00.000Z'}};
    const next=applyBcaLedger(state,{type:'bca-delivery',id:'q'},'2026-11-30',context);
    return [context.outcome,next.bca?.notices?.[0]?.reason??''];
  };
  assert.equal(outcome('3456')[0],'posted');
  assert.deepEqual(outcome('1111'),['review','account_unconfirmed']);
});

test('approving a wallet top-up adds the Top up category to a ledger created before it existed',()=>{
  const state=newPersonalLedger();
  state.ledger.categories=state.ledger.categories.filter(row=>row.id!=='topup');
  assert.deepEqual(reviewCategories(state.ledger.categories).slice(-2).map(row=>row.id),['topup','lain']);
  assert.equal(reviewCategories(newPersonalLedger().ledger.categories).filter(row=>row.id==='topup').length,1);
  applyLedger(state.ledger,{type:'account',name:'BCA Uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true},'2026-11-28');
  const account=state.ledger.accounts[0].id;
  const {transaction}=parseBcaNotice({title:'Internet Transaction Journal',text:journalMail,date:clock});
  state.bca={notices:[{...transaction,id:'n1',account,receipts:{},status:'review',reason:'manual_review'}]};
  const next=applyBcaLedger(state,{type:'bca-approve',id:'n1'},'2026-11-28',{bca:true});
  assert.equal(next.ledger.transactions[0].category,'topup');
  assert.equal(next.ledger.transactions[0].amount,51_000);
  assert.deepEqual(next.ledger.categories.filter(row=>row.id==='topup'),[{id:'topup',name:'Top up',parent:null}]);
  assert.ok(!state.ledger.categories.some(row=>row.id==='topup'));
  assert.deepEqual(next.ledger.categories.slice(-2).map(row=>row.id),['topup','lain']);
});

test('older ledgers gain the wider default groups once, keep custom names, and map guesses onto them',()=>{
  const legacy=[{id:'gaji',name:'Gaji',parent:null},{id:'makan',name:'Makan',parent:null},{id:'rumah',name:'Rumah',parent:null},
    {id:'tagihan',name:'Tagihan',parent:null},{id:'bensin',name:'Transportasi',parent:null},{id:'hiburan',name:'Hiburan',parent:null},
    {id:'c-sehat',name:'kesehatan',parent:null},{id:'lain',name:'Lainnya',parent:null}];
  const state={ledger:{...newPersonalLedger().ledger,categories:legacy}};
  const normal=normalizePersonalLedger(state);
  const ids=normal.ledger.categories.map(row=>row.id);
  assert.equal(ids.at(-1),'lain');
  assert.ok(['masuk','kebutuhan','belanja','pendidikan','topup','kirim','tunai'].every(id=>ids.includes(id)));
  assert.ok(!ids.includes('kesehatan'));
  assert.equal(new Set(normal.ledger.categories.map(row=>row.name.toLowerCase())).size,ids.length);
  assert.equal(normalizePersonalLedger(normal),normal);
  assert.equal(matchCategory(normal.ledger.categories,'kesehatan'),'c-sehat');
  assert.equal(matchCategory(normal.ledger.categories,'tidak-ada'),'lain');
  assert.deepEqual(legacy.map(row=>row.id),['gaji','makan','rumah','tagihan','bensin','hiburan','c-sehat','lain']);
});

async function setup(t,{mode='auto',inbox=false,ending='',openingDate='2026-11-01'}={}) {
  t.mock.timers.enable({apis:['Date'],now:Date.parse(clock)});
  const data=await stage(t);
  const {request,owner,env}=data;
  if(inbox)env.COINOY_BCA_INBOX='notifikasi@bca-inbox.coinoy.test';
  const bank=await request('/api/personal-ledger',owner,{revision:0,requestId:crypto.randomUUID(),action:{type:'account',name:'BCA Uji',
    kind:'Bank',currency:'IDR',opening:0,openingDate,cash:true}});
  assert.equal(bank.status,200);
  const account=bank.body.state.ledger.accounts[0].id;
  const configured=await request('/api/bca',owner,{type:'configure',account,mode,ending});
  assert.equal(configured.status,200,JSON.stringify(configured.body));
  const enable=async channel=>{
    const result=await request('/api/bca',owner,{type:'enable',channel});
    assert.equal(result.status,200);
    return result.body.credential;
  };
  const mobile=await enable('MOBILE_PUSH'),email=await enable('EMAIL');
  return {...data,account,mobile,email,enable,
    sendPush:(payload=pushBody(),key=mobile.key)=>request(webhook+'push',null,payload,signed(key)),
    sendEmail:(payload=emailBody(),key=email.key)=>request(webhook+'email',null,payload,signed(key)),
    ledger:async()=> (await request('/api/personal-ledger',owner)).body};
}

test('BCA samples parse with exact amounts, direction, methods, categories and WIB timestamps',()=>{
  const parse=(title,text,date=clock)=>parseBcaNotice({title,text,date}).transaction;
  assert.deepEqual(parse(subject,salary),{kind:'income',amountMinor:1_550_000_000,party:'PT KREATIF DIGITAL INDONESIA',
    description:'GAJI BULAN NOVEMBER 2026',method:'BI-FAST',category:'gaji',occurredAt:'2026-11-27T02:00:15.000Z',
    timeSource:'bank',date:'2026-11-27',reference:'20261127090015998877'});
  assert.deepEqual(parse(subject,qris),{kind:'expense',amountMinor:2_800_000,party:'KOPI KENANGAN TEBET',description:'',
    method:'QRIS',category:'makan',occurredAt:'2026-11-27T05:34:10.000Z',timeSource:'bank',date:'2026-11-27',reference:'998811223344'});
  assert.equal(parse('Info Transaksi BCA',push).occurredAt,'2026-11-27T05:34:08.000Z');
  assert.equal(parse('BCA','Pembayaran QRIS Rp45.500 pada 27/11/26 00:01').occurredAt,'2026-11-26T17:01:00.000Z');
  assert.equal(parse('BCA','Transfer masuk IDR 5.000.000,00 dari PT CONTOH',clock).category,'masuk');
  assert.equal(parse('BCA','Transfer BI-FAST ke BUDI CONTOH Rp 500.000,00 pada 28/11/2026 12:00:00').party,'BUDI CONTOH');
  const guess=(text,method='',incoming=false)=>guessCategory({incoming,method,text});
  assert.deepEqual(['INDOMARET TEBET','PLN PREPAID','GOJEK','GOFOOD MIE CONTOH','SHOPEEPAY','SHOPEE','APOTEK K24','CGV','KOS MAWAR']
    .map(text=>guess(text)),['kebutuhan','tagihan','bensin','makan','topup','belanja','kesehatan','hiburan','rumah']);
  assert.deepEqual([guess('BUDI CONTOH','BI-FAST'),guess('','ATM'),guess('PT CONTOH','BI-FAST',true),guess('MERCHANT XYZ','QRIS')],
    ['kirim','tunai','masuk','lain']);
  assert.equal(parse('BCA','Pembayaran auto debet Rp 55.000 di NETFLIX').category,'tagihan');
  assert.equal(parse('BCA','Pembayaran VA Rp 45.500,25').amountMinor,4_550_025);
  assert.equal(indonesianMinorUnits('45.50'),null);
  assert.equal(indonesianMinorUnits('45.500,0'),null);
  assert.equal(parseBcaNotice({text:'Pembayaran Rp45.500 pada 31/11/2026 08:00',date:clock}).reason,'time');
  assert.equal(parseBcaNotice({text:'Pembayaran Rp45.500 dan biaya Rp 2.500',date:clock}).reason,'amount');
  assert.equal(parseBcaNotice({title:'Kode verifikasi',text:qris,date:clock}).status,'ignored');
  assert.equal(parseBcaNotice({title:'Pembayaran gagal',text:'Pembayaran gagal Rp45.500',date:clock}).status,'ignored');
  assert.deepEqual(parse('Internet Transaction Journal',journalMail),{kind:'expense',amountMinor:5_100_000,
    party:'PT CONTOH DOMPET / E-WALLET TOPUP',description:'',method:'VA',category:'topup',occurredAt:'2026-11-28T02:15:42.000Z',
    timeSource:'bank',date:'2026-11-28',reference:'1234520261128091542000TVA0000000001',accountTail:'56',
    feeMinor:100_000,counterpart:'Transfer to BCA Virtual Account'});
  assert.equal(parseBcaNotice({title:'Internet Transaction Journal',text:journalMail.replace('Successful','Failed'),date:clock}).status,'ignored');
  assert.equal(parse('BCA','Payment IDR 1,250,000.50 on 03 Dec 2026 07:05').amountMinor,125_000_050);
  const html='<table>'+qris.split('\n').map(line=>'<tr><td>'+line+'</td></tr>').join('')+'</table>';
  assert.deepEqual(parse(subject,bankTextFromHtml(html)),parse(subject,qris));
});

test('push then email books exactly one ledger entry and keeps both sources and email reference',async t=>{
  const {sendPush,sendEmail,ledger,request,owner}=await setup(t);
  assert.deepEqual((await sendPush()).body,{status:'posted'});
  assert.deepEqual((await sendEmail()).body,{status:'enriched'});
  const version=(await ledger()).revision;
  assert.deepEqual((await sendEmail()).body,{status:'duplicate_ignored'});
  assert.deepEqual((await sendPush()).body,{status:'duplicate_ignored'});
  assert.equal((await ledger()).revision,version);
  const result=await request('/api/transactions?month=2026-11&type=EXPENSE&category=makan&search=kenangan&limit=1',owner);
  assert.equal(result.body.count,1);
  const [row]=result.body.transactions;
  assert.equal(row.amount,28000);
  assert.equal(row.bank.reference,'998811223344');
  assert.deepEqual(row.bank.sources,['MOBILE_PUSH','EMAIL']);
  assert.equal(row.bank.receipts,undefined);
  assert.equal(row.bank.occurredAt,'2026-11-27T05:34:10.000Z');
  assert.deepEqual((await request('/api/summary?month=2026-11',owner)).body,{month:'2026-11',income:0,expense:28000,
    net:-28000,byCategory:{makan:28000},daily:{'2026-11-27':{income:0,expense:28000}},count:1,pending:0});
});

test('the two channels race safely and two known references at identical amounts remain separate',async t=>{
  const {sendPush,sendEmail,ledger}=await setup(t);
  const results=await Promise.all([sendPush(),sendEmail(),sendPush(),sendEmail()]);
  assert.ok(results.every(result=>result.status===200));
  const result=(await ledger()).state.ledger.transactions;
  assert.equal(result.length,1);
  assert.deepEqual(Object.keys(result[0].bank.receipts).sort(),['EMAIL','MOBILE_PUSH']);
  assert.equal((await sendEmail(emailBody(qris.replace('998811223344','998811224455')))).body.status,'posted');
  assert.equal((await ledger()).state.ledger.transactions.length,2);
  // A new push near either of two same-amount candidates goes to review when neither pairing is established.
  const sent=qris.replaceAll('28.000','39.000');
  assert.equal((await sendEmail(emailBody(sent.replace('998811223344','998811226666')))).body.status,'posted');
  assert.equal((await sendEmail(emailBody(sent.replace('998811223344','998811227777')))).body.status,'posted');
  assert.equal((await sendPush(pushBody(push.replace('28.000','39.000')))).body.status,'review');
  assert.equal((await ledger()).state.bca.notices.at(-1).reason,'possible_duplicate');
  assert.equal((await ledger()).state.ledger.transactions.length,4);
});

test('untrusted senders, unauthenticated callers, the wrong channel, and revoked credentials cannot write',async t=>{
  const f=await setup(t);
  const {request,owner,other,pin,mobile,email,sendPush,sendEmail,enable,ledger,sql,env}=f;
  assert.equal((await request(webhook+'push',null,pushBody())).status,401);
  assert.equal((await sendPush(pushBody(),email.key)).status,401);
  assert.equal((await sendEmail({...emailBody(),from:'security@bca.co.id.evil.test'})).status,403);
  const forged=new Request('https://coinoy.test'+webhook+'email',{method:'POST',headers:{...{Authorization:'Bearer '+email.key},
    'X-Test-Mode':'true','Content-Type':'application/json'},body:JSON.stringify({...emailBody(),from:'other@example.test',original_from:'notifikasi@bca.co.id'})});
  assert.equal((await worker.fetch(forged,env)).status,403);
  assert.equal((await sendPush({...pushBody(),app_package:'com.example'})).status,422);
  const before=(await ledger()).revision;
  const preview=await request('/api/bca',owner,{type:'preview',text:push});
  assert.equal(preview.body.preview.status,'parsed');
  assert.equal((await ledger()).revision,before);
  assert.equal((await request('/api/bca',pin)).status,403);
  assert.equal((await request('/api/bca',other)).body.account,'');
  assert.equal((await request('/api/bca',owner)).body.credential,undefined);
  const stored=sql.prepare('SELECT * FROM bca_notification_connections').get();
  assert.notEqual(stored.push_hash,mobile.key);
  assert.notEqual(stored.email_hash,email.key);
  await request('/api/bca',owner,{type:'disable',channel:'MOBILE_PUSH'});
  assert.equal((await sendPush()).status,401);
  const replacement=await enable('MOBILE_PUSH');
  const phone=new Request('https://coinoy.test'+webhook+'push',{method:'POST',headers:{Authorization:'Bearer '+replacement.key,
    'Content-Type':'text/plain;charset=utf-8','X-Coinoy-App-Package':'com.bca'},body:push});
  assert.deepEqual(await (await worker.fetch(phone,env)).json(),{status:'posted'});
  assert.equal((await request('/api/transactions',other)).body.count,0);
});

test('review and manual edits preserve source history, deletion does not resurrect a matching notification',async t=>{
  const {sendPush,sendEmail,request,owner,other,ledger}=await setup(t,{mode:'review'});
  assert.equal((await sendPush()).body.status,'review');
  assert.equal((await sendEmail()).body.status,'enriched');
  const {notices:[item]}=(await request('/api/bca',owner)).body;
  assert.equal((await ledger()).state.ledger.transactions.length,0);
  assert.deepEqual(item.sources,['MOBILE_PUSH','EMAIL']);
  await request('/api/bca',owner,{type:'approve',id:item.id,category:'tagihan'});
  const {state,revision}=await ledger();
  const [row]=state.ledger.transactions;
  assert.equal(row.category,'tagihan');
  const endpoint='/api/transactions/'+row.id;
  assert.equal((await request(endpoint,other,{category:'lain'},{method:'PATCH'})).status,422);
  assert.equal((await request(endpoint,owner,{category:'lain'},{method:'PATCH'})).body.transaction.category,'lain');
  const next=(await ledger()).revision;
  assert.ok(next>revision);
  await request('/api/personal-ledger',owner,{revision:next,requestId:crypto.randomUUID(),action:{type:'transaction-remove',id:row.id}});
  assert.equal((await sendEmail()).body.status,'duplicate_ignored');
  assert.equal((await ledger()).state.ledger.transactions.length,0);
});

test('known salary posts; unclear balances, account mismatch and inbound codes do not change the ledger',async t=>{
  const {sendEmail,sendPush,request,owner,ledger}=await setup(t,{ending:'9876'});
  assert.equal((await sendEmail(emailBody(salary+'\nRekening Anda: xxxxxx9876'))).body.status,'posted');
  assert.equal((await sendEmail(emailBody(qris+'\nRekening Anda: 1234567777'))).body.status,'ignored');
  assert.equal((await sendPush()).body.status,'review');
  assert.equal((await sendPush(pushBody('Kode akses 123456 untuk konfirmasi'))).body.status,'ignored');
  assert.equal((await sendPush(pushBody('Transaksi BCA. Detail tersedia di aplikasi.'))).body.status,'unreadable');
  const {notices}=(await request('/api/bca',owner)).body;
  assert.deepEqual(notices.map(row=>row.reason).sort(),['account_unconfirmed','direction']);
  assert.equal((await ledger()).state.ledger.transactions.length,1);
  assert.equal((await request('/api/personal-ledger?view=payday',owner)).body.salary,15500000);
  assert.ok(!JSON.stringify(await ledger()).includes('1234567777'));
});

test('a similar purchase with a different bank timestamp waits for review instead of merging too early',async t=>{
  const {sendPush,sendEmail,ledger}=await setup(t);
  assert.equal((await sendPush()).body.status,'posted');
  const other=qris.replace('12:34:10','12:36:10');
  assert.equal((await sendEmail(emailBody(other))).body.status,'review');
  const {state}=await ledger();
  assert.equal(state.bca.notices[0].reason,'possible_duplicate');
  assert.equal(state.ledger.transactions[0].bank.reference,'');
});

test('a notification from earlier on the opening-balance day is held to prevent counting it twice',async t=>{
  const {sendPush,ledger}=await setup(t,{openingDate:'2026-11-27'});
  assert.equal((await sendPush()).body.status,'review');
  const {state}=await ledger();
  assert.equal(state.bca.notices[0].reason,'opening_day');
  assert.equal(state.ledger.transactions.length,0);
});

test('review can classify a transfer between the person’s two accounts without inflating monthly expenses',async t=>{
  const {sendPush,request,owner,account,ledger}=await setup(t);
  const added=await request('/api/personal-ledger',owner,{revision:(await ledger()).revision,requestId:crypto.randomUUID(),
    action:{type:'account',name:'Dompet Uji',kind:'Dompet digital',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true}});
  const destination=added.body.state.ledger.accounts.at(-1).id;
  assert.equal((await sendPush(pushBody('Berhasil transfer ke DOMPET UJI sebesar Rp 90.000,00 pada 27/11/2026 13:30:10'))).body.status,'review');
  const {notices:[notice]}=(await request('/api/bca',owner)).body;
  assert.equal(notice.reason,'movement');
  assert.equal((await request('/api/bca',owner,{type:'approve',id:notice.id,destination})).status,200);
  const row=(await ledger()).state.ledger.transactions[0];
  assert.deepEqual([row.kind,row.account,row.destination,row.amount],['transfer',account,destination,90000]);
  assert.equal((await request('/api/summary?month=2026-11',owner)).body.expense,0);
});

test('Cloudflare inbound email checks the first DMARC result and parses a real MIME-formatted input',async t=>{
  const {email,env,ledger,request,owner}=await setup(t,{inbox:true});
  function mime(auth,to=email.address) {
    const headers=new Headers({'From':'BCA <notifikasi@bca.co.id>','Authentication-Results':auth});
    const text=`From: BCA <notifikasi@bca.co.id>\r\nTo: ${to}\r\nSubject: ${subject}\r\nDate: Fri, 27 Nov 2026 12:34:10 +0700\r\nMessage-ID: <fixture-1@bca.co.id>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${qris.replaceAll('\n','\r\n')}`;
    const raw=new TextEncoder().encode(text);
    const rejected=[];
    return {to,headers,rawSize:raw.length,raw:new Response(raw).body,setReject:why=>rejected.push(why),rejected};
  }
  const forged=mime('mx.cloudflare.net; dmarc=fail, mx.cloudflare.net; dmarc=pass');
  await worker.email(forged,env);
  assert.deepEqual(forged.rejected,['Sender authentication required']);
  const authentic=mime('mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass header.from=bca.co.id');
  await worker.email(authentic,env);
  assert.deepEqual(authentic.rejected,[]);
  assert.equal((await ledger()).state.ledger.transactions[0].amount,28000);
  await request('/api/bca',owner,{type:'disable',channel:'EMAIL'});
  const revoked=mime('mx.cloudflare.net; dmarc=pass');
  await worker.email(revoked,env);
  assert.deepEqual(revoked.rejected,['Unknown recipient']);
});

// myBCA mails are HTML tables whose label, colon and value cells sit on separate source lines (values invented).
const journalTable=rows=>'<table>'+rows.map(([label,value])=>`<tr>\n\t\t<td width="200">${label}</td>\n\t\t<td width="5">: </td>\n\t\t<td>${value}</td>\n</tr>`).join('\n')+'</table>';

test('real myBCA journal tables are read, and a transfer without a total includes its fee',()=>{
  const topup=journalTable([['Status','Successful'],['Transaction Date','28 Nov 2026 14:43:21'],['Transfer Type','Transfer to BCA Virtual Account'],
    ['Company/Product Name','PT CONTOH DOMPET / GOPAY TOPUP'],['Pay Amount','IDR 20,000.00'],['Admin Fee','IDR 1,000.00'],
    ['Total Payment','IDR 21,000.00'],['Description',''],['Reference No.','1234520261128144321000TVA0000000001']]);
  const wallet=parseBcaNotice({title:'Internet Transaction Journal',text:'You just made a transaction through myBCA.\n'+bankTextFromHtml(topup),date:clock});
  assert.deepEqual([wallet.status,wallet.transaction.amountMinor,wallet.transaction.category],['parsed',2_100_000,'topup']);
  const transfer=journalTable([['Status','Successful'],['Transaction Date','28 Nov 2026 15:12:40'],['Transfer Type','Transfer to BANK CONTOH'],
    ['Beneficiary Name','CONTOH NASABAH'],['Beneficiary Bank','BANK CONTOH'],['Amount','IDR 20,000.00'],['Fee','IDR 2,500.00'],
    ['Transfer Method','BI FAST'],['Remarks','Tes'],['Reference No.','20261128BCAOID000000000001']]);
  const moved=parseBcaNotice({title:'Internet Transaction Journal',text:'You just made a transaction through myBCA.\n'+bankTextFromHtml(transfer),date:clock}).transaction;
  assert.deepEqual([moved.kind,moved.amountMinor,moved.party,moved.category],['expense',2_250_000,'CONTOH NASABAH','kirim']);
});

test('a cash withdrawal without a party is labelled as such, not as a generic bank expense',async()=>{
  const {labelFor}=await import('../domain/bca-ledger.js');
  assert.equal(labelFor({kind:'expense',method:'ATM',bank:'bca'}),'Tarik tunai ATM');
  assert.equal(labelFor({kind:'expense',method:'ATM',party:'Toko'}),'Toko');
  assert.match(labelFor({kind:'expense',method:'QRIS',bank:'bca'}),/^Pengeluaran /);
});

test('merchant names from bank notices are tidied, and bank bookings never wait in the transaction inbox',async()=>{
  const {labelFor,rawLabelFor}=await import('../domain/bca-ledger.js');
  const {needsCheck}=await import('../domain/preview/ledger.js');
  assert.equal(labelFor({party:'CIRCLE K - JAK0380 - QRIS',kind:'expense'}),'Circle K');
  assert.equal(labelFor({party:'GRAB*A-123XYZ',kind:'expense'}),'Grab');
  assert.equal(labelFor({party:'MyTelkomsel Apps',kind:'expense'}),'MyTelkomsel Apps');
  assert.equal(rawLabelFor({party:'CIRCLE K - JAK0380 - QRIS',kind:'expense'}),'CIRCLE K - JAK0380 - QRIS');
  assert.equal(guessCategory({text:'CIRCLE K - JAK0380'}),'kebutuhan');
  assert.equal(needsCheck({bank:{id:'x',auto:true}}),false);
  assert.equal(needsCheck({batch:'b'}),true);
  assert.equal(needsCheck({batch:'b',reviewed:true}),false);
});
