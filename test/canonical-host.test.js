import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker/index.js';

const env = {ASSETS:{fetch:()=>{throw new Error('assets should not be reached');}}};

test('www.coinoy.id redirects permanently to the main domain and keeps the path and query',async()=>{
  for(const [from,to] of [
    ['https://www.coinoy.id/','https://coinoy.id/'],
    ['http://www.coinoy.id/','https://coinoy.id/'],
    ['https://www.coinoy.id/api/state?x=1','https://coinoy.id/api/state?x=1'],
  ]) {
    const response = await worker.fetch(new Request(from),env);
    assert.equal(response.status,301);
    assert.equal(response.headers.get('Location'),to);
  }
});

test('the main domain is served without a host redirect',async()=>{
  let served = false;
  const html = {ASSETS:{fetch:async()=>{served=true;return new Response('<!doctype html>',{headers:{'Content-Type':'text/html'}});}}};
  const response = await worker.fetch(new Request('https://coinoy.id/'),html);
  assert.equal(served,true);
  assert.equal(response.status,200);
});

const firebase = {FIREBASE_PROJECT_ID:'ruang-dana-afi',FIREBASE_API_KEY:'key',FIREBASE_APP_ID:'app',FIREBASE_AUTH_HOSTS:'coinoy.id'};

test('coinoy.id serves the Firebase sign-in helper without forwarding Coinoy cookies',async t=>{
  const seen = [];
  t.mock.method(globalThis,'fetch',async (target,init)=>{seen.push({target:String(target),init});return new Response('handler',{status:200});});
  const response = await worker.fetch(new Request('https://coinoy.id/__/auth/handler?apiKey=key&providerId=google.com',{
    headers:{Cookie:'rd_session=secret','Accept-Language':'id'},
  }),{...env,...firebase});
  assert.equal(response.status,200);
  assert.equal(seen[0].target,'https://ruang-dana-afi.firebaseapp.com/__/auth/handler?apiKey=key&providerId=google.com');
  assert.equal(seen[0].init.headers.get('Cookie'),null);
  assert.equal(seen[0].init.headers.get('Accept-Language'),'id');
});

test('other hosts keep the Firebase project domain and are not proxied',async t=>{
  let proxied = false;
  t.mock.method(globalThis,'fetch',async ()=>{proxied=true;return new Response('');});
  const html = {...firebase,ASSETS:{fetch:async()=>new Response('<!doctype html>',{headers:{'Content-Type':'text/html'}})}};
  const backup = await worker.fetch(new Request('https://ruang-dana.aprisalhanafi6.workers.dev/__/auth/handler'),html);
  assert.equal(proxied,false);
  assert.match(backup.headers.get('Content-Security-Policy'),/frame-src https:\/\/ruang-dana-afi\.firebaseapp\.com$/);
  const main = await worker.fetch(new Request('https://coinoy.id/'),html);
  assert.match(main.headers.get('Content-Security-Policy'),/frame-src https:\/\/coinoy\.id$/);
});
