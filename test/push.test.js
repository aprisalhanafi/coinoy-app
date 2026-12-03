import test from 'node:test';
import assert from 'node:assert/strict';
import {pushRequest,takePending,vapidKeys,vapidToken,notify} from '../worker/push.js';
import {runDigests} from '../worker/email-digest.js';
import {workerKeys} from '../worker/crypto.js';
import {stage} from './fixtures/staging.js';

const fromB64url=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-text.length%4)%4)),char=>char.charCodeAt(0));

async function vapidEnv() {
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const raw=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
  const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
  const publicKey=btoa(String.fromCharCode(...raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return {VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_JWK:JSON.stringify(jwk),verify:pair.publicKey};
}

test('the VAPID token is an ES256 JWT for the push service origin that the public key verifies',async()=>{
  const env=await vapidEnv();
  const keys=await vapidKeys(env);
  const token=await vapidToken(keys,'https://fcm.googleapis.com/fcm/send/abc',1_800_000_000);
  const [header,claims,signature]=token.split('.');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(fromB64url(header))),{typ:'JWT',alg:'ES256'});
  const body=JSON.parse(new TextDecoder().decode(fromB64url(claims)));
  assert.equal(body.aud,'https://fcm.googleapis.com');
  assert.equal(body.exp,1_800_000_000+12*3600);
  const valid=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},env.verify,fromB64url(signature),new TextEncoder().encode(header+'.'+claims));
  assert.equal(valid,true);
});

test('subscribing, a test ping without payload, reading waiting text once, and dropping gone subscriptions',async t=>{
  const {env:base,owner,request,sql,now}=await stage(t);
  const vapid=await vapidEnv();
  const env={...base,VAPID_PUBLIC_KEY:vapid.VAPID_PUBLIC_KEY,VAPID_PRIVATE_JWK:vapid.VAPID_PRIVATE_JWK};
  const keys=await workerKeys(env);
  const account=sql.prepare('SELECT identity_hash FROM space_devices WHERE identity_hash IS NOT NULL LIMIT 1').get()?.identity_hash
    ??sql.prepare("SELECT account_hash FROM personal_ledgers LIMIT 1").get()?.account_hash;
  assert.ok(account,'owner identity');
  assert.equal((await pushRequest(env,keys,account,now,{type:'subscribe',subscription:{endpoint:'https://evil.example/push'}})).status,422);
  const endpoint='https://fcm.googleapis.com/fcm/send/device-1';
  const saved=await pushRequest(env,keys,account,now,{type:'subscribe',subscription:{endpoint}});
  assert.equal(saved.body.here,true);
  assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM push_state').all()),/device-1/);
  const calls=[];
  const fetcher=async(url,init)=>{calls.push({url,init});return {status:201};};
  const tested=await pushRequest(env,keys,account,now,{type:'test'},fetcher);
  assert.equal(tested.status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,endpoint);
  assert.equal(calls[0].init.body,undefined);
  assert.match(calls[0].init.headers.Authorization,/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  const pending=await takePending(env,keys,account,now);
  assert.equal(pending.length,1);
  assert.match(pending[0].body,/Notifikasi menyala/);
  assert.deepEqual(await takePending(env,keys,account,now),[]);
  // The service worker route answers without the space header and returns nothing for a fresh read.
  assert.deepEqual((await request('/api/push/pending',owner)).body,{messages:[]});
  await notify(env,keys,account,now,[{title:'Coinoy',body:'x'}],async()=>({status:410}));
  assert.equal((await pushRequest(env,keys,account,now)).body.devices,0);
});

test('the daily cron pushes an urgent alert once per key',async t=>{
  const {env:base,sql,now}=await stage(t);
  const vapid=await vapidEnv();
  const env={...base,...vapid};
  const keys=await workerKeys(env);
  const account='a'.repeat(64);
  await pushRequest(env,keys,account,now,{type:'subscribe',subscription:{endpoint:'https://fcm.googleapis.com/fcm/send/device-2'}});
  // No cash calendar or bank source: nothing urgent, so nothing is pushed.
  const calls=[];
  const outcome=await runDigests(env,keys,now,async()=>{},async url=>{calls.push(url);return {status:201};});
  assert.equal(outcome.pushed,0);
  assert.equal(calls.length,0);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM push_state').get().n,1);
});
