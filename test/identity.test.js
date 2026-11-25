import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { identityConfig, isStagingIdentity, verifyIdentity } from '../worker/identity.js';

const projectId = 'ruang-dana-fixture';
const issuer = `https://securetoken.google.com/${projectId}`;
const { privateKey, publicKey } = await generateKeyPair('RS256',{extractable:true});
const keys = createLocalJWKSet({keys:[{...await exportJWK(publicKey),kid:'local-signing-key',alg:'RS256'}]});

function identityToken({provider='password',verified=true,audience=projectId,authAge=0,kid='local-signing-key'}={}) {
  const now = Math.floor(Date.now()/1000);
  return new SignJWT({email_verified:verified,auth_time:now-authAge,firebase:{sign_in_provider:provider}})
    .setProtectedHeader({alg:'RS256',kid}).setSubject('firebase-account').setIssuer(issuer)
    .setAudience(audience).setIssuedAt(now).setExpirationTime(now+3600).sign(privateKey);
}

test('auth config requires a complete Firebase web project',()=>{
  assert.equal(identityConfig({FIREBASE_PROJECT_ID:projectId}),null);
  assert.equal(identityConfig({FIREBASE_PROJECT_ID:'example.org',FIREBASE_API_KEY:'key',FIREBASE_APP_ID:'app'}),null);
  assert.equal(identityConfig({FIREBASE_PROJECT_ID:projectId,FIREBASE_API_KEY:'key',FIREBASE_APP_ID:'app'}).authDomain,
    'ruang-dana-fixture.firebaseapp.com');
  const hosted={FIREBASE_PROJECT_ID:projectId,FIREBASE_API_KEY:'key',FIREBASE_APP_ID:'app',FIREBASE_AUTH_HOSTS:'coinoy.id'};
  assert.equal(identityConfig(hosted,'coinoy.id').authDomain,'coinoy.id');
  assert.equal(identityConfig(hosted,'ruang-dana.aprisalhanafi6.workers.dev').authDomain,'ruang-dana-fixture.firebaseapp.com');
  assert.equal(identityConfig({...hosted,FIREBASE_AUTH_HOSTS:''},'').authDomain,'ruang-dana-fixture.firebaseapp.com');
});

test('identity validation accepts Firebase Google and password claims and reports verification state',async()=>{
  const google=await verifyIdentity(await identityToken({provider:'google.com'}),projectId,keys);
  assert.equal(google.uid,'firebase-account');
  assert.equal(google.provider,'google.com');
  assert.equal(google.verified,true);
  const email=await verifyIdentity(await identityToken({verified:false}),projectId,keys);
  assert.equal(email.provider,'password');
  assert.equal(email.verified,false);
});

test('identity validation rejects other projects, providers, stale sessions, and unknown signing keys',async()=>{
  for(const claims of [
    {audience:'other-project'}, {audience:[projectId,'other-project']}, {provider:'anonymous'},
    {authAge:1900}, {authAge:-60}, {kid:'other-key'},
  ]) {
    const token=await identityToken(claims);
    await assert.rejects(verifyIdentity(token,projectId,keys));
  }
});
test('staging access is limited to explicitly named accounts',()=>{
  assert.equal(isStagingIdentity(' Tester@example.test ','other@example.test, tester@example.test'),true);
  assert.equal(isStagingIdentity('tester@example.test.evil','tester@example.test'),false);
  assert.equal(isStagingIdentity('tester@example.test',undefined),false);
});
