import test from 'node:test';
import assert from 'node:assert/strict';
import {dayAfter} from '../domain/cash-calendar.js';
import {receiptDraft} from '../domain/document-import.js';
import {comparePayoff,monthsToUpfront} from '../domain/private-workspace.js';
import {longProjection,offerFromText} from '../domain/preview/decisions.js';
import {businessSummary} from '../domain/preview/records.js';
import {stage} from './fixtures/staging.js';

const workspace='/api/private-workspace', grants='/api/read-access', reader='/api/v1/financial-summary';
const id=()=>crypto.randomUUID();

test('source files are encrypted and isolated while quote revisions keep exact field references',async t=>{
  const {sql,today,request,owner,partner}=await stage(t);
  assert.equal((await request(workspace,null)).status,401);
  assert.equal((await request(workspace,owner,undefined,{isStage:false})).status,404);
  assert.deepEqual((await request(workspace,owner)).body.state.offers,[]);
  const raw='Original supporting offer text. '.repeat(7_000);
  const file={name:'source.txt',type:'text/plain',bytes:btoa(raw)};
  const note='[Halaman 2]\nDP: Rp40.000.000\nCicilan: Rp3.000.000\nTenor: 48 bulan\nBiaya awal: Rp2.000.000';
  const command={requestId:id(),revision:0,action:{type:'evidence',title:'Offer source',kind:'Penawaran',note,file}};
  const created=await request(workspace,owner,command);
  assert.equal(created.status,200);
  const doc=created.body.state.evidence[0];
  assert.deepEqual(doc.file,{name:file.name,type:file.type});
  assert.equal((await request(workspace,owner,command)).body.revision,1);
  const filePath='/api/workspace-file?id='+doc.id;
  assert.equal((await request(filePath,partner)).status,404);
  assert.equal((await request(filePath,owner)).body.bytes,file.bytes);
  const stored=sql.prepare('SELECT ciphertext FROM private_workspace_files').get();
  assert.ok(!stored.ciphertext.includes(file.bytes.slice(0,40)));
  const offer={type:'offer',label:'Vehicle quotation',kind:'ev',mode:'fixed',months:48,down:40_000_000,fees:2_000_000,
    ownership:500_000,payment:3_200_000,doc:doc.id,expires:dayAfter(today,5),sourceStatus:'example'};
  const save=(actor,revision,action)=>request(workspace,actor,{requestId:id(),revision,action});
  assert.equal((await save(partner,0,offer)).status,422);
  const saved=await save(owner,1,offer);
  assert.equal(saved.status,200);
  const original=saved.body.state.offers[0];
  assert.equal(original.sourceStatus,'document');
  assert.deepEqual(Object.keys(original.sourceRefs).sort(),['down','fees','months']);
  assert.equal(original.sourceRefs.down.page,2);
  assert.equal((await request(workspace+'?view=attention',owner)).body.offer.id,original.id);
  assert.equal((await request(workspace+'?view=attention',partner)).body.offer,null);
  assert.equal((await save(owner,2,{type:'evidence-remove',id:doc.id})).status,422);
  const revised=await save(owner,2,{...offer,previous:original.id,payment:3_000_000,expires:dayAfter(today,20)});
  assert.equal(revised.status,200);
  assert.equal(revised.body.state.offers[1].sourceRefs.payment.page,2);
  assert.equal((await request(workspace+'?view=attention',owner)).body.offer,null);
  assert.equal((await save(owner,3,{...offer,previous:original.id})).status,422);
});

test('a failed attachment write leaves no dangling private document',async t=>{
  const {sql,owner,request}=await stage(t);
  sql.exec(`CREATE TRIGGER fail_fixture BEFORE INSERT ON private_workspace_files
    BEGIN SELECT RAISE(ABORT,'synthetic attachment failure'); END;`);
  const command={requestId:id(),revision:0,action:{type:'evidence',title:'Receipt',kind:'Struk',note:'Total: Rp10.000',
    file:{name:'receipt.txt',type:'text/plain',bytes:btoa('Total: Rp10.000')}}};
  assert.equal((await request(workspace,owner,command)).status,503);
  assert.deepEqual((await request(workspace,owner)).body.state.evidence,[]);
  sql.exec('DROP TRIGGER fail_fixture');
  const restored=await request(workspace,owner,command);
  const document=restored.body.state.evidence[0];
  assert.ok(document.file);
  assert.equal((await request(workspace,owner,{requestId:id(),revision:1,action:{type:'evidence-remove',id:document.id}})).status,200);
  assert.equal((await request('/api/workspace-file?id='+document.id,owner)).status,404);
  assert.equal(sql.prepare('SELECT COUNT(*) count FROM private_workspace_files').get().count,0);
});

test('retirement, payoff, delayed purchase, and uncertain extracted numbers are represented explicitly',()=>{
  const inputs={opening:0,income:6_000_000,expense:4_000_000,years:2,returnRate:0,incomeGrowth:0,
    inflation:0,firstYearExpense:0,incomeGapMonths:0,retireAfter:1,retireIncome:2_000_000,retireExpense:3_000_000};
  assert.deepEqual(longProjection(inputs).map(row=>row.balance),[24_000_000,12_000_000]);
  const payoff={balance:12_000_000,annual:0,payment:1_000_000,extra:500_000,upfront:3_000_000,fee:250_000};
  const check=comparePayoff(payoff);
  assert.equal(check.base.months,12);
  assert.equal(check.accelerated.months,6);
  assert.equal(check.netSaving,-250_000);
  assert.equal(comparePayoff({...payoff,annual:12,payment:120_000}).base.status,'stalled');
  assert.equal(monthsToUpfront(70_000_000,18_000_000,4_000_000),13);
  assert.equal(monthsToUpfront(70_000_000,null,null),null);
  const evidence=offerFromText('[Halaman 1]\nCicilan: Rp3.000.000\n[Halaman 2]\nCicilan: Rp4.000.000\nTenor: 4 tahun');
  assert.deepEqual(evidence.conflicting,['payment']);
  assert.equal(evidence.values.payment,undefined);
  assert.equal(evidence.values.months,48);
  assert.deepEqual(receiptDraft('Tanggal: 24/11/2026\nSUBTOTAL 80.000\nTOTAL BAYAR Rp 85.000,00'),{amount:85_000,date:'2026-11-24'});
  assert.deepEqual(receiptDraft('Tanggal: 03/04/2026\nTotal: Rp80.000\nTotal: Rp90.000'),{amount:null,date:null});
});

test('staging read keys enforce scope, expiry, and revocation without returning secrets in the grant list',async t=>{
  const {sql,request,owner,partner,today,now}=await stage(t,{separate:true,configured:true});
  const post={id:id(),type:'issue',label:'Spreadsheet reader',scope:'cash',days:7,confirmed:true};
  const issued=await request(grants,owner,post);
  assert.equal(issued.status,200);
  const token=issued.body.token;
  assert.equal((await request(grants,owner,post)).body.token,token);
  assert.equal((await request(grants,owner,{...post,days:1})).status,409);
  assert.match(token,/^coinoy_/);
  const anonymous=await request(reader,null);
  assert.equal(anonymous.status,401);
  assert.equal((await request(reader,owner)).status,401);
  const listed=await request(grants,owner);
  assert.ok(!JSON.stringify(listed).includes(token));
  assert.ok(!sql.prepare('SELECT label_ciphertext FROM account_read_grants').get().label_ciphertext.includes(post.label));
  const authorized=await request(reader,null,undefined,{authorization:'Bearer '+token});
  assert.equal(authorized.status,200);
  assert.equal(authorized.body.availableCash,null);
  assert.equal(authorized.body.scope,'cash');
  assert.match(authorized.cacheControl,/no-store/);
  assert.equal((await request(reader,null,undefined,{authorization:'Bearer '+token,isStage:false})).status,404);
  assert.deepEqual((await request(grants,partner)).body.grants,[]);
  assert.equal((await request(grants,partner,{type:'revoke',id:post.id})).status,404);
  const newKey=await request(grants,owner,{...post,id:id(),scope:'plan'});
  assert.equal(newKey.status,200);
  const plan=await request(reader,null,undefined,{authorization:'Bearer '+newKey.body.token});
  assert.equal(plan.body.planned.income,7_000_000);
  assert.ok(!Object.hasOwn(plan.body,'transactions'));
  sql.prepare('UPDATE account_read_grants SET issued_at=?,expires_at=? WHERE id=?').run(now-60,now-1,newKey.body.grant.id);
  assert.equal((await request(reader,null,undefined,{authorization:'Bearer '+newKey.body.token})).status,401);
  assert.equal((await request(grants,owner,{type:'revoke',id:post.id})).status,200);
  assert.equal((await request(reader,null,undefined,{authorization:'Bearer '+token})).status,401);
  assert.equal((await request(grants,owner,post)).status,409);
  assert.equal(authorized.body.date,today);
});

test('a personal plan key stops reading when the owner switches to a shared plan',async t=>{
  const {request,owner,partner}=await stage(t,{separate:true,configured:true});
  const issue={id:id(),type:'issue',label:'Personal plan reader',scope:'plan',days:7,confirmed:true};
  assert.equal((await request(grants,owner)).body.planAvailable,true);
  const key=await request(grants,owner,issue);
  assert.equal(key.status,200);
  const read=()=>request(reader,null,undefined,{authorization:'Bearer '+key.body.token});
  assert.equal((await read()).status,200);
  const shared='/api/shared-finances';
  const invitation=await request(shared,owner,{action:{type:'create',label:'Ruang contoh',email:partner.email}});
  assert.equal(invitation.status,200);
  assert.equal((await read()).status,200);
  const joined=await request(shared,partner,{action:{type:'join',token:invitation.body.inviteToken}});
  assert.equal(joined.status,200);
  assert.equal((await request(grants,owner)).body.planAvailable,false);
  assert.equal((await read()).status,401);
  assert.equal((await request(grants,owner,{...issue,id:id()})).status,403);
  assert.equal((await request(grants,owner,{...issue,id:id(),scope:'cash'})).status,200);
});

test('read-key issuance stays limited per account after keys are revoked',async t=>{
  const {sql,request,owner,other,now}=await stage(t,{separate:true});
  const seed=sql.prepare(`INSERT INTO account_read_grants
    (id,account_hash,token_hash,label_nonce,label_ciphertext,scope,issued_at,expires_at,revoked_at)
    VALUES (?,?,?,'fixture','fixture','cash',?,?,?)`);
  for(let index=0;index<19;index++) {
    seed.run('fixture-grant-'+index,owner.identity,'fixture-hash-'+index,now-60,now+3_600,now-5);
  }
  const issue={id:id(),type:'issue',label:'Cash reader',scope:'cash',days:1,confirmed:true};
  const last=await request(grants,owner,issue);
  assert.equal(last.status,200);
  assert.equal((await request(grants,owner,issue)).body.token,last.body.token);
  assert.equal((await request(grants,owner,{type:'revoke',id:issue.id})).status,200);
  const next={...issue,id:id()};
  assert.equal((await request(grants,owner,next)).status,429);
  assert.equal((await request(grants,other,next)).status,200);
  sql.prepare('UPDATE account_read_grants SET issued_at=? WHERE account_hash=? AND id=?')
    .run(now-86_401,owner.identity,'fixture-grant-0');
  assert.equal((await request(grants,owner,next)).status,200);
});

test('manual service follow-ups carry evidence without posting money movements',async t=>{
  const {request,owner,today}=await stage(t);
  const save=(revision,action)=>request(workspace,owner,{revision,requestId:id(),action});
  const added=await save(0,{type:'follow-up',kind:'refund',label:'Refund check',note:'Ask about the refund date',due:dayAfter(today,2)});
  assert.equal(added.status,200);
  const item=added.body.state.serviceNotes[0];
  assert.equal(item.status,'draft');
  assert.equal((await save(1,{type:'follow-up-update',id:item.id,status:'resolved',note:'Wrong transition'})).status,422);
  assert.equal((await save(1,{type:'follow-up-update',id:item.id,status:'submitted',note:'Reference X'})).status,200);
  const complete=await save(2,{type:'follow-up-update',id:item.id,status:'resolved',note:'Provider response received'});
  assert.deepEqual(complete.body.state.serviceNotes[0].history.map(row=>row.status),['draft','submitted','resolved']);
  assert.deepEqual((await request('/api/personal-ledger',owner)).body.state.ledger.transactions,[]);
  assert.equal((await save(3,{type:'provider-connect',provider:'bank',consent:true})).status,422);
});

test('invoice receipts reduce receivables without entering private cash or counting the invoice twice',async t=>{
  const {request,owner,today}=await stage(t);
  const save=(revision,action)=>request(workspace,owner,{revision,requestId:id(),action});
  const {body:created}=await save(0,{type:'business',label:'Rental example',kind:'Properti sewa'});
  const business=created.state.businesses[0].id;
  const {body:billed}=await save(1,{type:'invoice',business,label:'Monthly rent',party:'Client',amount:1_200_000,due:today});
  const invoice=billed.state.businesses[0].invoices[0].id;
  const receive={type:'invoice-payment',business,id:invoice,date:today,note:'Bank receipt'};
  const part=await save(2,{...receive,amount:300_000});
  assert.deepEqual(businessSummary(part.body.state.businesses[0]),{income:300_000,expense:0,receivables:900_000,profit:300_000});
  assert.equal((await save(3,{...receive,amount:1_000_000})).status,422);
  const paid=await save(3,{...receive,amount:900_000});
  assert.equal(paid.body.state.businesses[0].invoices[0].paid,today);
  assert.deepEqual(businessSummary(paid.body.state.businesses[0]),{income:1_200_000,expense:0,receivables:0,profit:1_200_000});
  assert.deepEqual((await request('/api/personal-ledger',owner)).body.state.ledger.transactions,[]);
});
