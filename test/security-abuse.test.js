import assert from 'node:assert/strict';
import test from 'node:test';
import {exportJWK,generateKeyPair,SignJWT} from 'jose';
import {reserveAiFeature} from '../worker/ai-usage.js';
import worker from '../worker/index.js';
import {stage} from './fixtures/staging.js';

test('live registration requires an identity and existing PIN users keep their plan access',async t=>{
  const {env,sql,pin,request}=await stage(t);
  env.COINOY_LIVE='1';
  const production={isStage:false};
  const count=()=>sql.prepare('SELECT COUNT(*) AS total FROM spaces').get().total;
  const before=count();
  assert.equal((await request('/api/signup',null,{},production)).status,404);
  assert.equal(count(),before);
  assert.equal((await request('/api/state',pin,undefined,production)).status,200);
});

test('the same browser keeps one device across visits, sign-out and verified sign-ins',async t=>{
  const {env,sql,now}=await stage(t);
  const project='coinoy-test-project';
  Object.assign(env,{
    COINOY_STAGING:'0',COINOY_LIVE:'1',
    FIREBASE_PROJECT_ID:project,FIREBASE_API_KEY:'fixture-web-config',FIREBASE_APP_ID:'fixture-app',
  });
  const {privateKey,publicKey}=await generateKeyPair('RS256',{extractable:true});
  const keyId='test-identity-signing-key';
  const signingKey={...await exportJWK(publicKey),alg:'RS256',kid:keyId};
  t.mock.method(globalThis,'fetch',async()=>Response.json({keys:[signingKey]}));
  const token=await new SignJWT({
    auth_time:now,email:'account@example.test',email_verified:true,firebase:{sign_in_provider:'password'},
  }).setProtectedHeader({alg:'RS256',kid:keyId}).setSubject('fixture-identity')
    .setIssuer('https://securetoken.google.com/'+project).setAudience(project)
    .setIssuedAt(now).setExpirationTime(now+3600).sign(privateKey);
  const origin='https://coinoy.test';
  const signIn=(cookies='')=>worker.fetch(new Request(origin+'/api/auth/session',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookies},
    body:JSON.stringify({token}),
  }),env);
  const initial=await signIn();
  assert.equal(initial.status,201);
  const parts=response=>response.headers.getSetCookie().map(cookie=>cookie.split(';',1)[0]);
  const cookies=parts(initial).join('; ');
  const [deviceCookie,firstSession]=parts(initial);
  const device=sql.prepare('SELECT * FROM space_devices WHERE label=?').get('Masuk dengan email');
  assert.ok(device);
  const firstSeen=now-3600;
  const cooldown=now+45;
  sql.prepare('UPDATE space_devices SET created_at=?,next_insight_at=? WHERE device_hash=?')
    .run(firstSeen,cooldown,device.device_hash);
  const browserRequest=(path,browserCookies,method='GET')=>worker.fetch(new Request(origin+path,{
    method,headers:{Cookie:browserCookies,Origin:origin,'X-Ruang-Space':device.space_id},
  }),env);
  const count=()=>sql.prepare('SELECT COUNT(*) AS total FROM space_devices WHERE identity_hash=?').get(device.identity_hash).total;
  for(let visit=0;visit<3;visit++) {
    const session=await browserRequest('/api/session',cookies);
    assert.equal((await session.json()).access,'unlocked');
  }
  assert.equal(count(),1);
  const seed=sql.prepare(`INSERT INTO space_devices (device_hash,role,pin_hash,label,expires_at,created_at,
    last_seen,session_hash,session_until,space_id,identity_hash) VALUES (?,'owner',?,?,?,?,?,?,?,?,?)`);
  for(let index=0;index<12;index++) {
    seed.run('fixture-device-'+index,'disabled','Perangkat Uji',now+3600,now,now,'fixture-session-'+index,
      index===11?now-1:now+3600,device.space_id,device.identity_hash);
  }
  assert.equal((await signIn()).status,429);
  assert.equal(count(),12);
  const renewed=await signIn(cookies);
  assert.equal(renewed.status,201);
  const [renewedDevice,renewedSession]=parts(renewed);
  assert.ok(renewedDevice===deviceCookie);
  assert.ok(renewedSession!==firstSession);
  const renewedCookies=parts(renewed).join('; ');
  assert.equal((await browserRequest('/api/state',cookies)).status,401);
  assert.equal((await browserRequest('/api/state',renewedCookies)).status,200);
  assert.equal((await browserRequest('/api/lock',renewedCookies,'POST')).status,200);
  assert.equal((await browserRequest('/api/state',renewedCookies)).status,401);
  const signedBackIn=await signIn(deviceCookie);
  assert.equal(signedBackIn.status,201);
  assert.ok(parts(signedBackIn)[0]===deviceCookie);
  const parallel=await Promise.all([signIn(deviceCookie),signIn(deviceCookie)]);
  for(const response of parallel) {
    assert.equal(response.status,201);
    assert.ok(parts(response)[0]===deviceCookie);
  }
  const permissions=await Promise.all(parallel.map(response=>browserRequest('/api/state',parts(response).join('; '))));
  assert.deepEqual(permissions.map(response=>response.status).sort(),[200,401]);
  assert.equal(count(),12);
  const savedDevice=sql.prepare('SELECT created_at,next_insight_at FROM space_devices WHERE device_hash=?').get(device.device_hash);
  assert.equal(savedDevice.created_at,firstSeen);
  assert.equal(savedDevice.next_insight_at,cooldown);
});

test('the API burst limit rejects before D1 and asks the client to wait',async t=>{
  const {env,owner}=await stage(t);
  env.DB={prepare(){assert.fail('The request reached D1');}};
  env.API_LIMIT={limit:async()=>({success:false})};
  const response=await worker.fetch(new Request('https://coinoy.test/api/state',{
    headers:{Cookie:owner.cookies.join('; '),'X-Ruang-Space':owner.space},
  }),env);
  assert.equal(response.status,429);
  assert.equal(response.headers.get('Retry-After'),'60');
  assert.equal(response.headers.get('Cache-Control'),'no-store');
});

test('PIN sign-in has an entry limit before device lookup',async t=>{
  const {env,pin,request}=await stage(t);
  env.COINOY_LIVE='1';
  env.DB={prepare(){assert.fail('The request reached D1');}};
  env.ENTRY_LIMIT={limit:async()=>({success:false})};
  assert.equal((await request('/api/unlock',pin,{},{isStage:false})).status,429);
});

test('write throttling is per account and leaves sign-out available',async t=>{
  const {env,sql,owner,other,today,request}=await stage(t);
  env.WRITE_LIMIT={limit:async({key})=>({success:key!==owner.identity})};
  const command={
    requestId:'account-test-safe-write', revision:0,
    action:{type:'account',name:'Rekening Uji',kind:'Bank',currency:'IDR',opening:0,openingDate:today,cash:true},
  };
  assert.equal((await request('/api/personal-ledger',owner,command)).status,429);
  assert.equal(sql.prepare('SELECT COUNT(*) AS total FROM personal_ledgers').get().total,0);
  assert.equal((await request('/api/personal-ledger',other,command)).status,200);
  assert.equal((await request('/api/lock',owner,{})).status,200);
  assert.equal((await request('/api/state',owner)).status,401);
});

test('daily AI limits stop model calls while keyword Help stays available',async t=>{
  const {env,sql,owner,now,request}=await stage(t);
  const day=new Date(now*1000).toISOString().slice(0,10);
  const seed=sql.prepare('INSERT INTO ai_feature_usage (feature,space_id,day,used) VALUES (?,?,?,?)');
  seed.run('guide',owner.space,day,23);
  seed.run('help',owner.space,day,59);
  assert.equal(await reserveAiFeature(env.DB,'guide',owner.space,now),true);
  assert.equal(await reserveAiFeature(env.DB,'help',owner.space,now),true);
  let modelCalls=0;
  env.AI={run:async()=>{modelCalls++;return {response:{}};}};
  const guide=await request('/api/ai-guide',owner,{task:'plan',story:'Gaji bersih tiap bulan'});
  assert.equal(guide.status,429);
  const help=await request('/api/help',owner,{question:'catat transaksi pengeluaran'});
  assert.equal(help.status,200);
  assert.equal(help.body.source,'keywords');
  assert.equal(help.body.limited,true);
  assert.ok(help.body.intents.length>0);
  assert.equal(modelCalls,0);
});

test('the database reserves the last project allowance only once and starts a fresh day',async t=>{
  const {env,sql,now}=await stage(t,{separate:true});
  const day=new Date(now*1000).toISOString().slice(0,10);
  const seed=sql.prepare('INSERT INTO ai_feature_usage (feature,space_id,day,used) VALUES (?,?,?,?)');
  for(let index=0;index<5;index++)seed.run('guide','workspace-fixture-'+index,day,index===4?11:12);
  const results=await Promise.all([
    reserveAiFeature(env.DB,'guide','workspace-a',now),
    reserveAiFeature(env.DB,'guide','workspace-b',now),
  ]);
  assert.equal(results.filter(Boolean).length,1);
  const project=sql.prepare('SELECT SUM(used) AS total FROM ai_feature_usage WHERE feature=? AND day=?');
  assert.equal(project.get('guide',day).total,60);
  assert.equal(await reserveAiFeature(env.DB,'help','workspace-a',now),true);
  assert.equal(await reserveAiFeature(env.DB,'guide','workspace-a',now+86_400),true);
  assert.equal(await reserveAiFeature(env.DB,'guide','workspace-a',now),false);
});
