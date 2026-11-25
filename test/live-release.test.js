import assert from 'node:assert/strict';
import test from 'node:test';
import {xenditWebhookPath} from '../domain/partner-sandbox.js';
import {stage} from './fixtures/staging.js';

test('production enables the finance workspace only for the signed-in identity',async t=>{
  const {env,owner,other,pin,request,today}=await stage(t,{separate:true,configured:true});
  env.COINOY_LIVE='1';
  const production={isStage:false};
  const anonymous=(await request('/api/session',null,undefined,production)).body;
  assert.equal(anonymous.access,'new');
  assert.equal(anonymous.workspace,true);
  assert.equal(anonymous.staging,undefined);
  assert.equal((await request('/api/state',null,undefined,production)).status,401);

  const owners=[owner,other];
  const paths=['/api/personal-ledger','/api/shared-finances','/api/private-workspace','/api/read-access'];
  for(const path of paths) {
    assert.equal((await request(path,null,undefined,production)).status,401);
    assert.equal((await request(path,pin,undefined,production)).status,403);
    assert.equal((await request(path,{...owner,space:other.space},undefined,production)).status,409);
    for(const account of owners)assert.equal((await request(path,account,undefined,production)).status,200);
  }

  const ledger=await request('/api/personal-ledger',owner,undefined,production);
  const created=await request('/api/personal-ledger',owner,{
    requestId:'account-test-live',revision:ledger.body.revision,
    action:{type:'account',name:'Rekening Uji',kind:'Bank',currency:'IDR',opening:125000,openingDate:today,cash:true},
  },production);
  assert.equal(created.status,200);
  assert.equal(created.body.state.ledger.accounts.length,1);
  const otherLedger=await request('/api/personal-ledger',other,undefined,production);
  assert.deepEqual(otherLedger.body.state.ledger.accounts,[]);
  assert.equal((await request('/api/v1/financial-summary',null,undefined,production)).status,401);
  assert.equal((await request('/api/state',pin,undefined,production)).status,200);
});

test('production does not serve staging data or partner test webhooks',async t=>{
  const {env,owner,request}=await stage(t,{separate:true});
  env.COINOY_LIVE='1';
  env.COINOY_PARTNER_SANDBOX='1';
  for(const path of ['/api/preview','/api/preview/calendar',xenditWebhookPath]) {
    assert.equal((await request(path,owner,undefined,{isStage:false})).status,404);
  }
  assert.equal((await request('/api/preview',owner)).status,200);
  assert.equal((await request('/api/session',owner)).body.staging,true);
});
