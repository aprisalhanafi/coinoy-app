import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {dayAfter,jakartaDate} from '../domain/cash-calendar.js';
import {cashFromAccounts,personalMonth,repeatExpenses} from '../domain/personal-ledger.js';
import {sharedProgress} from '../domain/shared-contributions.js';
import worker from '../worker/index.js';
import {hash,randomToken,vaultKeys} from '../worker/crypto.js';
import {contactHash} from '../worker/shared-finances.js';

const daily='/api/personal-ledger', shared='/api/shared-finances';
const recordId=()=>crypto.randomUUID();

async function stage(t) {
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  const migrations=new URL('../migrations/',import.meta.url);
  for(const name of readdirSync(migrations).sort())sql.exec(readFileSync(new URL(name,migrations),'utf8'));
  const db={prepare(query){
    const statement=sql.prepare(query);
    return {bind(...values){return {
      first:async column=>{
        const row=statement.get(...values);
        return (column?row?.[column]:row)??null;
      },
      all:async()=>({results:statement.all(...values)}),
      run:async()=>({meta:{changes:Number(statement.run(...values).changes)}}),
    };}};
  }};
  const env={DB:db,VAULT_KEY:randomToken(),OWNER_RECOVERY_KEY:randomToken(),COINOY_STAGING:'1'};
  const keys=await vaultKeys(env.VAULT_KEY);
  const now=Math.floor(Date.now()/1000), today=jakartaDate(new Date(now*1000));
  // The isolation must hold even if accounts share an older plan space.
  const space='same-plan-space';
  sql.prepare('INSERT INTO spaces (id,created_at) VALUES(?,?)').run(space,now);
  async function account(label,verified=true) {
    const device='v2.'+randomToken(), session=randomToken(), email=label+'@example.test';
    const identity=verified?await hash(keys.auth,'identity:'+label):null;
    if(identity) {
      sql.prepare('INSERT INTO login_identities VALUES(?,?,?)').run(identity,space,now);
      sql.prepare('INSERT INTO verified_identity_contacts VALUES(?,?)').run(identity,await contactHash(keys.auth,email));
    }
    sql.prepare(`INSERT INTO space_devices (device_hash,role,pin_hash,label,expires_at,created_at,last_seen,
      session_hash,session_until,space_id,identity_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .run(await hash(keys.auth,'device:'+device),'owner','disabled',label,now+3600,now,now,
        await hash(keys.auth,'session:'+session),now+3600,space,identity);
    return {cookie:'__Host-rd-device='+device+'; __Host-rd-session='+session,email};
  }
  const [owner,partner,other,pin]=await Promise.all([account('owner'),account('partner'),account('other'),account('pin',false)]);
  async function request(path,actor,payload,{isStage=true}={}) {
    const origin='https://coinoy.test';
    const response=await worker.fetch(new Request(origin+path,{
      method:payload?'POST':'GET',
      headers:{Cookie:actor?.cookie??'','X-Ruang-Space':space,Origin:origin,'Content-Type':'application/json'},
      body:payload?JSON.stringify(payload):undefined,
    }),isStage?env:{...env,COINOY_STAGING:'0'});
    return {status:response.status,body:await response.json()};
  }
  return {sql,now,today,owner,partner,other,pin,request};
}

test('actual ledger is empty, private, replay-safe, and separate from the calendar and sample ledger',async t=>{
  const {sql,owner,partner,pin,today,request}=await stage(t);
  assert.equal((await request(daily,null)).status,401);
  assert.equal((await request(daily,pin)).status,403);
  assert.equal((await request(daily,owner,undefined,{isStage:false})).status,404);
  const blank=(await request(daily,owner)).body;
  assert.deepEqual(blank.state.ledger.accounts,[]);
  assert.ok((await request('/api/preview',owner)).body.state.ledger.accounts.length>0);
  const begin=dayAfter(today,-5);
  const create={type:'account',name:'Payroll account',kind:'Bank',currency:'IDR',opening:300_000,openingDate:begin,cash:true};
  const first={revision:0,requestId:recordId(),action:create};
  let result=await request(daily,owner,first);
  assert.equal(result.status,200);
  const source=result.body.state.ledger.accounts[0].id;
  assert.equal((await request(daily,owner,first)).body.state.ledger.accounts.length,1);
  assert.equal((await request(daily,owner,{...first,requestId:recordId()})).body.code,'daily_changed');
  const tx={type:'transaction',label:'Payroll',account:source,category:'gaji',kind:'income',amount:5_000_000,date:today};
  const send=(revision,action)=>request(daily,owner,{revision,requestId:recordId(),action});
  assert.equal((await send(1,{...tx,date:dayAfter(begin,-1)})).status,422);
  result=await send(1,tx);
  assert.equal(result.status,200);
  result=await send(2,{...tx,label:'Pending groceries',kind:'expense',category:'makan',amount:240_000,pending:true});
  assert.equal(result.status,200);
  const lateAccount=await send(3,{...create,name:'Pocket',opening:0,openingDate:today,cash:false});
  assert.equal(lateAccount.status,200);
  const destination=lateAccount.body.state.ledger.accounts[1].id;
  const transfer={...tx,label:'Move funds',kind:'transfer',destination,amount:100_000};
  assert.equal((await send(4,{...transfer,date:dayAfter(today,-1)})).status,422);
  assert.equal((await send(4,transfer)).status,200);
  const csv=`tanggal,keterangan,nominal,jenis\n${today},Lunch,45000,expense\n`;
  const imported={type:'ledger-import',label:'CSV example',account:source,csv,mapping:{}};
  assert.equal((await send(5,imported)).status,200);
  result=await send(6,imported);
  assert.equal(result.status,200);
  const ledger=result.body.state.ledger;
  assert.equal(ledger.transactions.length,4);
  assert.equal(ledger.batches.length,1);
  assert.equal(cashFromAccounts(ledger).amount,5_155_000);
  assert.equal(cashFromAccounts(ledger).pending,1);
  const month=today.slice(0,7);
  const values=personalMonth(ledger,month,today);
  assert.equal(values.income,5_000_000);
  assert.equal(values.expense,45_000);
  assert.equal(values.salary,5_000_000);
  assert.deepEqual((await request(daily+'?view=payday',owner)).body,{month,salary:5_000_000});
  assert.deepEqual((await request(daily+'?view=payday',partner)).body,{month,salary:0});
  assert.deepEqual((await request(daily,partner)).body.state.ledger.transactions,[]);
  assert.equal((await request('/api/cash-calendar',owner)).body.calendar.settings.balance,null);
  const row=sql.prepare('SELECT ciphertext FROM personal_ledgers').get();
  assert.ok(!row.ciphertext.includes('Payroll'));
});

test('monthly bill suggestions exclude pending, multiple charges, unstable amounts, and expired patterns',()=>{
  const base={account:'a',kind:'expense',amount:250_000,currency:'IDR',rate:1,note:'',tags:[],splits:[]};
  const rows=(label,dates,amounts=[250_000,250_000,250_000])=>dates.map((date,index)=>({...base,label,date,amount:amounts[index]??250_000}));
  const ledger={transactions:[
    ...rows('Internet',['2026-10-26','2026-09-25','2026-08-26'],[250_000,252_000,250_000]),
    ...rows('Multiple charges',['2026-10-26','2026-09-26','2026-08-26','2026-09-29']),
    ...rows('Stale',['2026-09-26','2026-08-26','2026-07-26']),
    ...rows('Unstable',['2026-10-26','2026-09-26','2026-08-26'],[90_000,250_000,250_000]),
    ...rows('Pending',['2026-10-26','2026-09-26','2026-08-26']).map((row,index)=>({...row,pending:index===0})),
  ]};
  assert.deepEqual(repeatExpenses(ledger,'2026-11-24').map(({label,amount,date})=>({label,amount,date})),[
    {label:'Internet',amount:250_000,date:'2026-11-26'},
  ]);
});

test('private contributions require the invited contact and each account’s own approval',async t=>{
  const {sql,owner,partner,other,pin,now,today,request}=await stage(t);
  assert.equal((await request(shared,null)).status,401);
  assert.equal((await request(shared,pin)).status,403);
  const run=(actor,action)=>request(shared,actor,{action});
  const create=await run(owner,{type:'create',label:'Private event'});
  assert.equal(create.status,200);
  let room=create.body.room;
  const send=(actor,action,requestId=recordId())=>request(shared,actor,{room:room.id,revision:room.revision,requestId,action});
  const proposal={type:'propose',label:'Trip',target:3_000_000,mode:'manual',owner:1_800_000,partner:900_000,date:dayAfter(today,14)};
  assert.equal((await send(owner,{...proposal,partner:1_300_000})).status,422);
  const proposed=await send(owner,proposal);
  assert.equal(proposed.status,200);
  room=proposed.body.room;
  const {id,version}=room.proposals[0];
  assert.deepEqual((await request(shared,partner)).body.rooms,[]);
  assert.equal((await send(partner,{type:'approve',id,version})).status,404);
  room=(await send(owner,{type:'approve',id,version,role:'partner'})).body.room;
  assert.ok(room.proposals[0].approvals.owner);
  assert.equal(room.proposals[0].approvals.partner,null);

  const expired=await send(owner,{type:'invite',email:partner.email});
  room=expired.body.room;
  sql.prepare('UPDATE shared_finances SET expires_at=? WHERE id=?').run(now-1,room.id);
  assert.equal((await run(partner,{type:'join',token:expired.body.inviteToken})).status,422);
  const invite=await send(owner,{type:'invite',email:partner.email.toUpperCase()});
  assert.equal(invite.status,200);
  const token=invite.body.inviteToken;
  assert.equal((await run(other,{type:'join',token})).status,422);
  const join=await run(partner,{type:'join',token});
  assert.equal(join.status,200);
  assert.equal(join.body.room.role,'partner');
  room=join.body.room;
  assert.equal((await run(partner,{type:'join',token})).status,422);
  assert.equal((await send(partner,{type:'record',id,version,date:today,amount:100_000})).status,422);
  const approved=await send(partner,{type:'approve',id,version,role:'owner'});
  assert.equal(approved.status,200);
  room=approved.body.room;
  assert.ok(room.proposals[0].approvals.partner);
  const payment={type:'record',id,version,date:today,amount:350_000,note:'First transfer'};
  const paymentId=recordId();
  assert.equal((await send(partner,{...payment,amount:900_001})).status,422);
  const paid=await send(partner,payment,paymentId);
  assert.equal(paid.status,200);
  const replay=await send(partner,payment,paymentId);
  assert.equal(replay.body.room.revision,paid.body.room.revision);
  room=paid.body.room;
  assert.deepEqual(sharedProgress(room.proposals[0]),{agreed:2_700_000,paid:350_000,agreementGap:300_000,remaining:2_650_000});
  assert.equal((await send(owner,{...proposal,id,version})).status,422);
  const ownerView=(await request(shared,owner)).body.rooms[0];
  assert.equal(ownerView.role,'owner');
  assert.deepEqual(ownerView.proposals,room.proposals);
  assert.ok(!Object.hasOwn(ownerView,'owner_hash')&&!Object.hasOwn(ownerView,'ledger'));
  assert.ok(!sql.prepare('SELECT ciphertext FROM shared_finances').get().ciphertext.includes('First transfer'));
  const archived=await send(owner,{type:'archive',confirmed:true});
  assert.equal(archived.status,200);
  assert.equal(archived.body.room.active,false);
  assert.deepEqual((await request(shared,partner)).body.rooms,[]);
  assert.equal((await send(partner,{type:'record',id,version,date:today,amount:100_000})).status,404);
});
