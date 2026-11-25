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
