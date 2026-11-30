import test from 'node:test';
import assert from 'node:assert/strict';
import {changeAccountProfile,newAccountProfile} from '../domain/account-profile.js';
import {clean,nicknameIdeas} from '../domain/nickname.js';
import {nicknameSuggestions} from '../worker/nickname-ai.js';

test('quick nickname ideas skip common prefixes',()=>{
  assert.equal(nicknameIdeas('Muhammad Aprisal Hanafi')[0],'Aprisal');
  assert.equal(nicknameIdeas('Siti Nurhaliza')[0],'Nurhaliza');
  assert.deepEqual(nicknameIdeas(''),[]);
});

test('only nicknames made from the name’s own letters are kept',()=>{
  assert.deepEqual(clean(['Afi','Budi','risal','A1','Muhammad'],'Muhammad Aprisal Hanafi'),['Afi','Risal']);
});

test('AI ideas are verified and quick ideas fill in when AI fails',async()=>{
  const ai={run:async()=>({response:{nicknames:['Afi','Joko']}})};
  assert.deepEqual((await nicknameSuggestions(ai,'Aprisal Hanafi')).slice(0,2),['Afi','Aprisal']);
  const broken={run:async()=>{throw new Error('down');}};
  assert.equal((await nicknameSuggestions(broken,'Aprisal Hanafi'))[0],'Aprisal');
});

test('the profile keeps a short nickname and older profiles still save',()=>{
  const old={name:'Aprisal',avatar:null,language:null,startPage:'ringkasan'};
  const next=changeAccountProfile(old,{type:'profile',nickname:'  Afi '});
  assert.equal(next.nickname,'Afi');
  assert.equal(changeAccountProfile(old,{type:'profile',name:'Aprisal H'}).nickname,'');
  assert.throws(()=>changeAccountProfile(newAccountProfile(),{type:'profile',nickname:'x'.repeat(21)}),RangeError);
});
