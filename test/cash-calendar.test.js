import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync} from 'node:fs';
import {cashProjection, cashRecovery, comparePurchase, jakartaDate, newCashCalendar} from '../domain/cash-calendar.js';
import {applyCashAction} from '../domain/cash-decisions.js';
import {readCashQuestion,readDecisionQuestion} from '../domain/cash-question.js';
import {claimRemaining} from '../domain/cash-claims.js';
import {hash, randomToken, vaultKeys} from '../worker/crypto.js';
import worker from '../worker/index.js';

const today = '2026-11-24';
const entry = (id,date,amount,options={})=>({
  id,date,amount,label:id,kind:'expense',recurrence:'once',...options,
});

function testedCalendar(entries=[
  entry('living','2026-11-25',300_000),entry('rent','2026-11-27',1_600_000),
  entry('invoice','2026-11-30',100_000),entry('salary','2026-12-04',4_000_000,{kind:'income',reliable:true}),
], settings={}) {
  return applyCashAction(newCashCalendar(),{type:'settings',settings:{
    balance:3_200_000,balanceDate:today,reserve:1_000_000,confirmed:true,entries,...settings,
  }},today);
}

test('purchase limit and suggested date preserve all dated expenses before payday',()=>{
  const calendar=testedCalendar();
  const ask={label:'Course',amount:750_000,date:'2026-11-28'};
  const result=comparePurchase(calendar,today,ask);
  assert.equal(jakartaDate(new Date('2026-11-23T17:01:00Z')),today);
  assert.equal(result.limit,200_000);
  assert.equal(result.proposal.minimum,450_000);
  assert.equal(result.proposal.minimumDate,'2026-11-30');
  assert.equal(result.proposal.breach,'2026-11-28');
  assert.equal(result.alternative,'2026-12-05');
  assert.equal(comparePurchase(calendar,today,{...ask,date:result.alternative}).proposal.breach,null);
  assert.throws(()=>comparePurchase(calendar,today,{...ask,date:'2026-12-54'}),/tanggal/);
});

test('plain-language purchase drafts preserve explicit dates and Indonesian money units',()=>{
  assert.deepEqual(readCashQuestion('beli kursus Rp750.000 Sabtu',today),{amount:750_000,date:'2026-11-28'});
  assert.deepEqual(readCashQuestion('Bayar 0,75 juta 28 November',today),{amount:750_000,date:'2026-11-28'});
  assert.deepEqual(readCashQuestion('Pay IDR 750,000 on Dec 5',today),{amount:750_000,date:'2026-12-05'});
  assert.throws(()=>readCashQuestion('Kalau 750 ribu minggu depan?',today),/satu nominal dan satu tanggal/);
  assert.throws(()=>readCashQuestion('Rp100.000 besok atau Rp750.000 Sabtu?',today),/satu nominal dan satu tanggal/);
});

test('decision questions use a stated period or date and leave unclear periods to the user',()=>{
  const today='2026-11-24';
  assert.deepEqual(readDecisionQuestion('tambah budget date Rp350 ribu per bulan',today),{kind:'budget',mode:'recurring',amount:350_000});
  assert.deepEqual(readDecisionQuestion('what if my income drops by IDR 500,000 a month?',today),{kind:'budget',mode:'income',amount:500_000});
  assert.deepEqual(readDecisionQuestion('biaya sekali bayar 900rb',today),{kind:'budget',mode:'one-off',amount:900_000});
  assert.deepEqual(readDecisionQuestion('beli kursus Rp750.000 Sabtu',today),{kind:'date',amount:750_000,date:'2026-11-28'});
  assert.deepEqual(readDecisionQuestion('perlu keluar 350 ribu',today),{kind:'period',amount:350_000});
  assert.throws(()=>readDecisionQuestion('bayar 350rb minggu depan',today),/Pilih tanggal pembelian/);
  assert.throws(()=>readDecisionQuestion('Rp350.000 per bulan mulai Sabtu',today),/Pisahkan perubahan bulanan/);
  assert.throws(()=>readDecisionQuestion('Rp150.000 atau Rp350.000?',today),/Tulis satu nominal/);
});

test('unconfirmed, stale and same-day amounts keep a conservative forecast',()=>{
  const entries=[
    entry('rent','2026-11-26',2_500_000),entry('salary','2026-11-26',5_000_000,{kind:'income',reliable:true}),
    entry('bonus','2026-11-25',7_000_000,{kind:'income',reliable:false}),
  ];
  const calendar=testedCalendar(entries,{balanceDate:'2026-11-16'});
  const report=comparePurchase(calendar,today,{label:'Test',amount:10_000,date:'2026-11-26'});
  assert.equal(report.limit,null);
  assert.deepEqual(report.base.issues,['balance-old']);
  assert.equal(report.base.minimum,700_000);
  assert.equal(report.base.breach,'2026-11-26');
  assert.equal(report.alternative,null);
});

test('monthly recurrence uses the last available day without permanently shifting the schedule',()=>{
  const start='2026-01-30';
  const data=applyCashAction(newCashCalendar(),{type:'settings',settings:{
    balance:1_000_000,balanceDate:start,reserve:0,confirmed:true,
    entries:[entry('monthly','2026-01-31',20_000,{recurrence:'monthly'})],
  }},start);
  assert.deepEqual(cashProjection(data,start).rows.map(row=>row.date),['2026-01-31','2026-02-28']);
});

test('booking, rescheduling and payment preserve the original check and avoid counting an actual twice',()=>{
  const input={type:'schedule',label:'Course',amount:750_000,date:'2026-11-28'};
  const original=testedCalendar();
  assert.throws(()=>applyCashAction(original,input,today),/Tinjau risiko/);
  const booked=applyCashAction(original,{...input,acknowledge:true},today);
  const id=booked.decisions[0].id;
  const moved=applyCashAction(booked,{type:'move',id,date:'2026-12-05'},today);
  assert.equal(moved.decisions[0].history[0].evaluation.minimum,450_000);
  assert.equal(cashProjection(moved,today).rows.filter(row=>row.source==='decision').length,1);
  assert.equal(cashProjection(moved,today).breach,null);
  const partial=applyCashAction(moved,{type:'payment',id,amount:200_000,date:today,includedInBalance:true},today);
  assert.equal(cashProjection(partial,today).rows.find(row=>row.source==='decision').amount,-550_000);
  const larger={type:'payment',id,amount:580_000,date:today,final:true};
  assert.throws(()=>applyCashAction(partial,larger,today),/melebihi sisa/);
  const final=applyCashAction(partial,{...larger,acknowledgeOverage:true},today);
  const rows=cashProjection(final,today).rows;
  assert.equal(final.decisions[0].status,'paid');
  assert.equal(rows.filter(row=>row.source==='decision').length,0);
  assert.deepEqual(rows.filter(row=>row.source==='payment').map(row=>row.amount),[-580_000]);
  assert.equal(final.decisions[0].payments.reduce((sum,row)=>sum+row.amount,0),780_000);
  const corrected=applyCashAction(final,{type:'void-payment',id,paymentId:final.decisions[0].payments[1].id},today);
  assert.equal(corrected.decisions[0].status,'scheduled');
  assert.equal(cashProjection(corrected,today).rows.find(row=>row.source==='decision').amount,-550_000);
  assert.ok(corrected.decisions[0].payments[1].voided);
});

test('recovery applies the exact flexible dates confirmed by the user',()=>{
  const calendar=testedCalendar([
    entry('booking','2026-11-25',450_000,{flexible:true}),
    entry('extra','2026-11-25',200_000,{flexible:true}),
    entry('essential','2026-11-26',2_150_000),
  ]);
  const recovery=cashRecovery(calendar,today);
  assert.equal(recovery.before.minimum,400_000);
  assert.equal(recovery.after.minimum,1_050_000);
  const choices=recovery.choices.map(row=>[row.source,row.id,row.sourceDate]);
  assert.throws(()=>applyCashAction(calendar,{type:'recover',expectedDate:today,choices:choices.slice(0,1)},today),/sudah berubah/);
  const updated=applyCashAction(calendar,{type:'recover',expectedDate:today,choices},today);
  assert.deepEqual(cashProjection(updated,today).rows.map(row=>row.id),['essential']);
});

test('a reimbursement is cash only when received, including partial credits and corrections',()=>{
  const prior=testedCalendar([]);
  const filed=applyCashAction(prior,{type:'claim-add',label:'Travel',amount:650_000,date:today,expectedDate:'2026-12-01'},today);
  const claim=filed.claims[0];
  const approved=applyCashAction(filed,{type:'claim-review',id:claim.id,approved:true,expectedDate:'2026-12-01'},today);
  assert.equal(cashProjection(approved,today).endBalance,2_550_000);
  assert.ok(!cashProjection(approved,today).rows.some(row=>row.amount>0));
  assert.throws(()=>applyCashAction(approved,{type:'claim-receive',id:claim.id,date:'2026-11-25',amount:400_000},today),/tanggal mendatang/);
  const partial=applyCashAction(approved,{type:'claim-receive',id:claim.id,date:today,amount:400_000},today);
  assert.equal(cashProjection(partial,today).endBalance,2_950_000);
  assert.equal(claimRemaining(partial.claims[0]),250_000);
  const corrected=applyCashAction(partial,{type:'claim-correct-receipt',id:claim.id,receiptId:partial.claims[0].receipts[0].id},today);
  assert.equal(claimRemaining(corrected.claims[0]),650_000);
  assert.equal(cashProjection(corrected,today).endBalance,2_550_000);
});

test('private calendar and preview routes isolate two accounts in one room and retry a write once',async t=>{
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  const migrations=new URL('../migrations/',import.meta.url);
  for(const name of readdirSync(migrations).sort()) sql.exec(readFileSync(new URL(name,migrations),'utf8'));
  const db={prepare(query){
    const statement=sql.prepare(query);
    return {bind(...values){
      return {
        first:async()=>statement.get(...values)??null,
        run:async()=>({meta:{changes:Number(statement.run(...values).changes)}}),
      };
    }};
  }};
  const env={DB:db,VAULT_KEY:randomToken(),OWNER_RECOVERY_KEY:randomToken()};
  const keys=await vaultKeys(env.VAULT_KEY);
  const now=Math.floor(Date.now()/1000);
  const date=jakartaDate(new Date(now*1000));
  const room='isolated-room';
  sql.prepare('INSERT INTO spaces (id,created_at) VALUES(?,?)').run(room,now);
  async function account(kind,verified) {
    const device='v2.'+randomToken(), session=randomToken();
    const identity=verified?await hash(keys.auth,'test-identity:'+kind):null;
    if (identity) sql.prepare('INSERT INTO login_identities VALUES(?,?,?)').run(identity,room,now);
    sql.prepare(`INSERT INTO space_devices(device_hash,role,pin_hash,label,expires_at,created_at,last_seen,
      session_hash,session_until,space_id,identity_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .run(await hash(keys.auth,'device:'+device),kind==='owner'?'owner':'partner','disabled',kind,now+1000,now,now,
        await hash(keys.auth,'session:'+session),now+1000,room,identity);
    return '__Host-rd-device='+device+'; __Host-rd-session='+session;
  }
  const owner=await account('owner',true), partner=await account('partner',true), pin=await account('pin',false);
  function request(cookie,payload,space=room,path='/api/cash-calendar',bindings=env) {
    const origin='https://coinoy.test';
    return worker.fetch(new Request(origin+path,{
      method:payload?'POST':'GET',headers:{Cookie:cookie??'','X-Ruang-Space':space,Origin:origin,'Content-Type':'application/json'},
      body:payload?JSON.stringify(payload):undefined,
    }),bindings);
  }
  const update={revision:0,requestId:'sample-operation-1',action:{type:'settings',settings:{
    balance:3_200_000,balanceDate:date,reserve:1_000_000,confirmed:true,entries:[],
  }}};
  const first=await request(owner,update);
  assert.equal(first.status,200);
  assert.equal((await first.json()).revision,1);
  assert.equal((await (await request(owner,update)).json()).revision,1);
  assert.equal((await request(owner,{...update,requestId:'different-action-2'})).status,409);
  assert.equal((await (await request(partner)).json()).calendar.settings.balance,null);
  assert.equal((await request(owner,undefined,'different-room')).status,409);
  assert.equal((await request(pin)).status,403);
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM cash_calendars').get().count,1);
  assert.ok(!sql.prepare('SELECT ciphertext FROM cash_calendars').get().ciphertext.includes('3200000'));
  const stagingOrigin='https://coinoy-staging.test';
  const legacyAttempt=await worker.fetch(new Request(stagingOrigin+'/api/signup',{
    method:'POST',headers:{Origin:stagingOrigin,'Content-Type':'application/json'},body:'{}',
  }),{...env,COINOY_STAGING:'1'});
  assert.equal(legacyAttempt.status,403);
  assert.match((await legacyAttempt.json()).error,/diundang/);
  const stagingSession=await worker.fetch(new Request(stagingOrigin+'/api/session'),{...env,COINOY_STAGING:'1'});
  assert.deepEqual(await stagingSession.json(),{access:'new',identityAuth:null,staging:true});
  const stage={...env,COINOY_STAGING:'1'};
  const preview=(who,command)=>request(who,command,room,'/api/preview',stage);
  assert.equal((await preview(null)).status,401);
  assert.equal((await preview(pin)).status,403);
  assert.equal((await request(owner,undefined,room,'/api/preview')).status,404);
  const input={revision:0,requestId:'preview-action-0001',action:{type:'business',kind:'Usaha',label:'Catatan ruang uji privat'}};
  const previewSaved=await (await preview(owner,input)).json();
  assert.equal(previewSaved.revision,1);
  assert.equal((await (await preview(owner,input)).json()).state.businesses.length,2);
  assert.equal((await (await preview(partner)).json()).state.businesses.length,1);
  assert.equal((await preview(owner,{...input,requestId:'preview-action-0002'})).status,409);
  assert.ok(!sql.prepare('SELECT ciphertext FROM feature_previews').get().ciphertext.includes('Catatan ruang uji privat'));
  const previewCalendar=await (await request(partner,undefined,room,'/api/preview/calendar',stage)).json();
  assert.equal(previewCalendar.calendar.settings.balance,3_200_000);
  assert.equal((await (await request(partner)).json()).calendar.settings.balance,null);
});
