import assert from 'node:assert/strict';
import {test} from 'node:test';
import {changeAccountProfile,newAccountProfile,profileMessages} from '../domain/account-profile.js';
import {stage} from './fixtures/staging.js';

function thumbnail(width=256,{metadata=false}={}) {
  const bytes=Buffer.from([
    0xff,0xd8,
    ...(metadata?[0xff,0xe1,0x00,0x06,0x45,0x78,0x69,0x66]:[]),
    0xff,0xc0,0x00,0x0b,0x08,0x01,0x00,width>>8,width&255,0x01,0x01,0x11,0x00,
    0xff,0xda,0x00,0x08,0x01,0x01,0x00,0x00,0x3f,0x00,0x01,0xff,0xd9,
  ]);
  return 'data:image/jpeg;base64,'+bytes.toString('base64');
}

test('profile input accepts normalized thumbnails, reversible edits and only supported preferences',()=>{
  const initial=newAccountProfile();
  const avatar=thumbnail();
  assert.deepEqual(changeAccountProfile(initial,{type:'profile',name:'  Nama   Uji  ',avatar}),
    {...initial,name:'Nama Uji',avatar});
  assert.equal(changeAccountProfile(initial,{type:'profile',avatar:null}),initial);
  for(const value of [thumbnail(250),thumbnail(256,{metadata:true}),'data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/jpeg;base64,'+'a'.repeat(64_000)]) {
    assert.throws(()=>changeAccountProfile(initial,{type:'profile',avatar:value}),{message:profileMessages.invalidAvatar});
  }
  assert.throws(()=>changeAccountProfile(initial,{type:'profile',name:' \u202e '}),{message:profileMessages.invalidName});
  assert.throws(()=>changeAccountProfile(initial,{type:'preferences',language:'fr',startPage:'harian'}),RangeError);
  assert.throws(()=>changeAccountProfile(initial,{type:'preferences',language:'id',startPage:'data/akses'}),RangeError);
});

test('profile changes are encrypted, bound to the signed-in account and private even within a shared space',async t=>{
  const {request,sql,owner,partner,pin}=await stage(t);
  const path='/api/account-profile';
  assert.equal(owner.space,partner.space);
  const [ownerSession,partnerSession]=await Promise.all([request('/api/session',owner),request('/api/session',partner)]);
  const ownerEpoch=ownerSession.body.profileEpoch;
  const partnerEpoch=partnerSession.body.profileEpoch;
  assert.equal(typeof ownerEpoch,'string');
  assert.notEqual(ownerEpoch,partnerEpoch);
  assert.equal((await request(path,null)).status,401);
  assert.equal((await request(path,pin)).status,403);
  assert.equal((await request(path,owner,undefined,{isStage:false,profileEpoch:ownerEpoch})).status,404);
  const profile=(actor,payload,profileEpoch=ownerEpoch)=>request(path,actor,payload,{profileEpoch});
  const command=(revision,action)=>({revision,action,requestId:crypto.randomUUID()});
  const initial=await profile(owner);
  assert.equal(initial.status,200);
  assert.equal(initial.cacheControl,'no-store');
  assert.deepEqual(initial.body.state,newAccountProfile());
  const update=command(0,{type:'profile',name:'Nama Pribadi Uji',avatar:thumbnail()});
  assert.equal((await profile(partner,update)).body.code,'profile_session_changed');
  const stored=await profile(owner,update);
  assert.equal(stored.body.revision,1);
  assert.equal(stored.body.state.name,'Nama Pribadi Uji');
  assert.equal((await profile(owner,update)).body.revision,1);
  assert.equal((await profile(owner,command(0,{type:'profile',avatar:null}))).body.code,'profile_changed');
  const preferences=await profile(owner,command(1,{type:'preferences',language:'en',startPage:'harian'}));
  assert.equal(preferences.body.state.avatar,thumbnail());
  assert.equal(preferences.body.state.startPage,'harian');
  assert.equal(preferences.body.state.language,'en');
  assert.deepEqual((await profile(partner,undefined,partnerEpoch)).body.state,newAccountProfile());
  const encrypted=sql.prepare('SELECT ciphertext FROM account_profiles WHERE account_hash=?').get(owner.identity).ciphertext;
  assert.ok(!encrypted.includes('Nama Pribadi Uji')&&!encrypted.includes('data:image'));
  const removed=await profile(owner,command(2,{type:'profile',avatar:null}));
  assert.equal(removed.body.state.avatar,null);
  assert.equal(removed.body.state.name,'Nama Pribadi Uji');
});
