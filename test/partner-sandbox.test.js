import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac,generateKeyPairSync,verify} from 'node:crypto';
import {briStatement,checkCheckout,startCheckout} from '../scripts/partner-sandbox.mjs';
import {stagingOrigin,testCheckoutAmount,xenditWebhookPath} from '../domain/partner-sandbox.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

const business='a'.repeat(24);
const token='test-not-a-provider-token';
const reference='coinoy-sbx-16fd2706-8baf-433b-82eb-8c7fada847da';
const session='ps-'+'b'.repeat(24);
const fixtureSession={payment_session_id:session,reference_id:reference,mode:'PAYMENT_LINK',
  session_type:'PAY',currency:'IDR',country:'ID',amount:testCheckoutAmount,business_id:business};

test('BRI Bank Statement uses the sandbox, signs the exact request bytes and summarizes only test rows',async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const config={clientId:'coinoyFixture',clientSecret:'syntheticSecret',partnerId:'sample-partner',channelId:'DEV12',
    privateKey,testAccount:'000000000000000',from:'2026-11-20',to:'2026-11-21'};
  const date='2026-11-22T10:00:00.000+00:00';
  const accessToken='test-b2b-opaque-token';
  let calls=0;
  const fetcher=async(url,options)=>{
    calls++;
    assert.equal(options.redirect,'manual');
    assert.equal(options.method,'POST');
    assert.equal(options.headers['X-TIMESTAMP'],date);
    assert.equal(new URL(url).origin,'https://sandbox.partner.api.bri.co.id');
    if(calls===1) {
      assert.equal(new URL(url).pathname,'/snap/v1.0/access-token/b2b');
      assert.equal(options.headers['X-CLIENT-KEY'],config.clientId);
      assert.ok(verify('RSA-SHA256',Buffer.from(config.clientId+'|'+date),publicKey,
        Buffer.from(options.headers['X-SIGNATURE'],'base64')));
      assert.deepEqual(JSON.parse(options.body),{grantType:'client_credentials'});
      return Response.json({accessToken,tokenType:'BearerToken',expiresIn:'899'});
    }
    const path='/snap/v2.1/bank-statement';
    assert.equal(new URL(url).pathname,path);
    assert.equal(options.headers.Authorization,'Bearer '+accessToken);
    assert.equal(options.headers['X-PARTNER-ID'],config.partnerId);
    assert.equal(options.headers['CHANNEL-ID'],config.channelId);
    assert.equal(options.headers['X-EXTERNAL-ID'],'101123123');
    const digest=createHash('sha256').update(options.body).digest('hex');
    const signature=createHmac('sha512',config.clientSecret).update('POST:'+path+':'+accessToken+':'+digest+':'+date).digest('base64');
    assert.equal(options.headers['X-SIGNATURE'],signature);
    assert.deepEqual(JSON.parse(options.body),{accountNo:config.testAccount,
      fromDateTime:'2026-11-20T00:00:00+07:00',toDateTime:'2026-11-21T23:59:59+07:00'});
    const item={amount:{currency:'IDR',value:'8000.00'},transactionDate:'2026-11-20T10:01:00+07:00',remark:'Detail uji'};
    return Response.json({responseCode:'2001400',detailData:[{...item,type:'Credit'},{...item,type:'DEBIT'}]});
  };
  assert.deepEqual(await briStatement(config,{fetcher,clock:()=>new Date(date),externalId:()=>101123123}),
    {provider:'BRIAPI',environment:'sandbox',credits:1,debits:1});
  assert.equal(calls,2);
  await assert.rejects(()=>briStatement({...config,from:'2026-11-22'},{fetcher}),/Tanggal akhir mutasi/);
  assert.equal(calls,2);
});

test('Xendit checkout requires a Test Mode key, omits customer data and verifies the returned session',async()=>{
  let calls=0;
  const apiKey='xnd_development_coinoy_fixture';
  const fetcher=async(url,options)=>{
    calls++;
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.Authorization,'Basic '+Buffer.from(apiKey+':').toString('base64'));
    if(options.method==='POST') {
      assert.equal(url,'https://api.xendit.co/sessions');
      assert.deepEqual(JSON.parse(options.body),{reference_id:reference,session_type:'PAY',mode:'PAYMENT_LINK',
        amount:testCheckoutAmount,currency:'IDR',country:'ID',allow_save_payment_method:'DISABLED',
        success_return_url:stagingOrigin,cancel_return_url:stagingOrigin});
      return Response.json({...fixtureSession,status:'ACTIVE',payment_link_url:'https://dev.xen.to/fixture'}, {status:201});
    }
    assert.equal(url,'https://api.xendit.co/sessions/'+session);
    assert.equal(options.method,'GET');
    return Response.json({...fixtureSession,status:'COMPLETED'});
  };
  await assert.rejects(()=>startCheckout({reference,apiKey:'xnd_production_ignored'},{fetcher}),/Test Mode/);
  assert.equal(calls,0);
  assert.deepEqual(await startCheckout({reference,apiKey},{fetcher}),{provider:'Xendit',environment:'test',
    session,reference,status:'ACTIVE',checkoutUrl:'https://dev.xen.to/fixture'});
  assert.equal((await checkCheckout({reference,apiKey,session},{fetcher})).status,'COMPLETED');
  await assert.rejects(()=>startCheckout({reference,apiKey},{fetcher:async()=>Response.json({
    ...fixtureSession,status:'ACTIVE',payment_link_url:'https://xen.to/fixture',
  })}),/checkout aktif dari Test Mode/);
  assert.equal(calls,2);
});

test('checkout webhook accepts only an authenticated staging callback and stays out of the personal ledger',async t=>{
  const {sql,env,owner,request}=await stage(t);
  const enabled={...env,COINOY_PARTNER_SANDBOX:'1'};
  const bindings={...enabled,XENDIT_TEST_BUSINESS_ID:business,XENDIT_TEST_WEBHOOK_TOKEN:token};
  const completed={event:'payment_session.completed',business_id:business,data:{...fixtureSession,status:'COMPLETED',
    provider_metadata:{customer:'Omit this field'}}};
  const send=async({config=bindings,supplied=token,payload=completed,origin=stagingOrigin,method='POST'}={})=>{
    const response=await worker.fetch(new Request(origin+xenditWebhookPath,{
      method,headers:{'Content-Type':'application/json','x-callback-token':supplied},
      ...(method==='POST'?{body:JSON.stringify(payload)}:{}),
    }),config);
    return {status:response.status,body:await response.json(),cache:response.headers.get('Cache-Control')};
  };
  assert.equal((await send({config:{...bindings,COINOY_STAGING:'0'}})).status,404);
  assert.equal((await send({origin:'https://coinoy.test'})).status,404);
  assert.equal((await send({config:{...bindings,COINOY_PARTNER_SANDBOX:'0'}})).status,404);
  assert.equal((await send({config:env})).status,404);
  assert.equal((await send({config:enabled})).status,503);
  assert.equal((await send({method:'GET'})).status,405);
  assert.equal((await send({supplied:'another-fake-callback-token'})).status,401);
  assert.equal((await send({payload:{...completed,data:{...completed.data,amount:23_000}}})).status,422);
  assert.equal((await send({payload:{...completed,business_id:'f'.repeat(24)}})).body.ignored,true);
  assert.equal((await send({payload:{...completed,event:'some.test.event'}})).body.ignored,true);
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM xendit_test_receipts').get().count,0);
  assert.deepEqual(await send(),{status:200,body:{accepted:true},cache:'no-store'});
  assert.equal((await send()).body.duplicate,true);
  const receipt=sql.prepare('SELECT * FROM xendit_test_receipts').get();
  assert.deepEqual({...receipt},{session_id:session,reference_id:reference,status:'COMPLETED',received_at:receipt.received_at});
  const expires={...completed,event:'payment_session.expired',data:{...completed.data,status:'EXPIRED'}};
  assert.equal((await send({payload:expires})).status,409);
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM xendit_test_receipts').get().count,1);
  assert.deepEqual((await request('/api/personal-ledger',owner)).body.state.ledger.transactions,[]);
});
