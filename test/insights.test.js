import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newPersonalLedger} from '../domain/personal-ledger.js';
import {applyLedger} from '../domain/preview/ledger.js';
import {adviceFacts,baselineMonths,categoryTrend,compareCategories,firstMonth,monthlySeries,shiftMonth} from '../domain/insights.js';
import {verifiedAdvice} from '../domain/ai-insight.js';
import {insightModel} from '../worker/insight-ai.js';
import {stage} from './fixtures/staging.js';

// Fictional amounts only.
function sample() {
  const {ledger}=newPersonalLedger();
  const today='2026-11-20';
  applyLedger(ledger,{type:'account',name:'Bank A',kind:'Bank',currency:'IDR',opening:2_000_000,openingDate:'2025-10-01',cash:true},today);
  const bank=ledger.accounts[0].id;
  const add=(date,kind,category,amount,extra={})=>applyLedger(ledger,{type:'transaction',date,label:category,kind,category,account:bank,amount,...extra},'2026-11-30');
  for(const month of ['2026-08','2026-09','2026-10']) {
    add(month+'-01','income','gaji',5_000_000);
    add(month+'-05','expense','tagihan',300_000);
    add(month+'-10','expense','makan',600_000);
    add(month+'-25','expense','makan',400_000);
  }
  add('2025-11-05','expense','tagihan',250_000);
  add('2026-11-01','income','gaji',5_000_000);
  add('2026-11-05','expense','tagihan',360_000);
  add('2026-11-10','expense','makan',300_000);
  add('2026-11-12','expense','hiburan',150_000);
  add('2026-11-15','expense','makan',90_000,{pending:true});
  add('2026-11-21','expense','makan',999_000);
  return {ledger,today};
}

test('months shift across years and comparisons pick the right months',()=>{
  assert.equal(shiftMonth('2026-01',-1),'2025-12');
  assert.equal(shiftMonth('2026-11',-12),'2025-11');
  assert.deepEqual(baselineMonths('2026-11','avg3'),['2026-10','2026-09','2026-08']);
  assert.deepEqual(baselineMonths('2026-11','2026-06'),['2026-06']);
  assert.deepEqual(baselineMonths('2026-11','2026-12'),[]);
});

test('monthly series leaves out pending rows and marks the running month',()=>{
  const {ledger,today}=sample();
  const series=monthlySeries(ledger,today,4);
  assert.deepEqual(series.map(row=>row.month),['2026-08','2026-09','2026-10','2026-11']);
  assert.deepEqual(series[2],{month:'2026-10',income:5_000_000,expense:1_300_000,net:3_700_000,partial:false});
  assert.equal(series[3].expense,810_000);
  assert.equal(series[3].partial,true);
});

test('the running month is compared up to the same day, and notable changes are picked out',()=>{
  const {ledger,today}=sample();
  const last=compareCategories(ledger,today,{compare:'last'});
  assert.equal(last.partial,true);
  assert.equal(last.through,20);
  // October up to the 20th: bills 300.000 and eating 600.000; the 25th is left out.
  const eat=last.rows.find(row=>row.id==='makan');
  assert.deepEqual([eat.current,eat.baseline,eat.diff,eat.pct],[300_000,600_000,-300_000,-50]);
  const bills=last.rows.find(row=>row.id==='tagihan');
  assert.deepEqual([bills.current,bills.baseline,bills.diff,bills.pct],[360_000,300_000,60_000,20]);
  assert.deepEqual(last.up.map(row=>row.id),['hiburan','tagihan']);
  assert.equal(last.up[0].pct,null);
  assert.deepEqual(last.down.map(row=>row.id),['makan']);
  assert.deepEqual(last.total,{current:810_000,baseline:900_000,diff:-90_000,pct:-10});

  const year=compareCategories(ledger,today,{compare:'year'});
  assert.equal(year.rows.find(row=>row.id==='tagihan').baseline,250_000);
  const average=compareCategories(ledger,today,{compare:'avg3'});
  assert.equal(average.recorded.length,3);
  const whole=compareCategories(ledger,today,{period:'2026-10',compare:'last'});
  assert.equal(whole.partial,false);
  assert.equal(whole.rows.find(row=>row.id==='makan').current,1_000_000);
  const empty=compareCategories(ledger,today,{compare:'2024-01'});
  assert.equal(empty.available,false);
  assert.deepEqual([empty.up,empty.down],[[],[]]);
});

test('charts start at the first month with recorded money',()=>{
  const {ledger}=newPersonalLedger();
  applyLedger(ledger,{type:'account',name:'Bank A',kind:'Bank',currency:'IDR',opening:500_000,openingDate:'2026-10-15',cash:true},'2026-11-20',{requireOpeningDate:true});
  assert.equal(firstMonth(ledger),'2026-10');
  assert.deepEqual(monthlySeries(ledger,'2026-11-20',6).map(row=>row.month),['2026-10','2026-11']);
  assert.deepEqual(categoryTrend(ledger,'2026-11-20').months,['2026-10','2026-11']);
});

test('trend keeps the costliest categories with one value per month',()=>{
  const {ledger,today}=sample();
  const trend=categoryTrend(ledger,today,{count:3,top:2});
  assert.deepEqual(trend.months,['2026-09','2026-10','2026-11']);
  assert.deepEqual(trend.categories.map(row=>row.id),['makan','tagihan']);
  assert.deepEqual(trend.categories[0].values,[1_000_000,1_000_000,300_000]);
});

test('AI advice is kept only for given categories and only without numbers',()=>{
  const facts=[{id:'tagihan'},{id:'makan'}];
  const tips=verifiedAdvice(JSON.stringify({tips:[
    {category:'tagihan',advice:'Cek lagi paket internet, mungkin ada yang lebih pas.'},
    {category:'tagihan',advice:'Duplikat.'},
    {category:'makan',advice:'Kurangi 20% jajan.'},
    {category:'hiburan',advice:'Bukan kategori yang diberikan.'},
  ]}),facts);
  assert.deepEqual(tips,[{category:'tagihan',advice:'Cek lagi paket internet, mungkin ada yang lebih pas.'}]);
  assert.deepEqual(verifiedAdvice('not json',facts),[]);
});

test('the advice endpoint reads the person\'s own ledger, sends computed facts, and keeps only tips without numbers',async t=>{
  const {request,owner,env,today}=await stage(t);
  let ledger=(await request('/api/personal-ledger',owner)).body;
  const send=async action=>{ledger=(await request('/api/personal-ledger',owner,{revision:ledger.revision,requestId:crypto.randomUUID(),action})).body;};
  const period=today.slice(0,7), previous=shiftMonth(period,-1);
  await send({type:'account',name:'Bank A',kind:'Bank',currency:'IDR',opening:0,openingDate:previous+'-01',cash:true});
  const account=ledger.state.ledger.accounts[0].id;
  await send({type:'transaction',date:previous+'-01',label:'Pulsa',kind:'expense',category:'tagihan',account,amount:100_000});
  await send({type:'transaction',date:period+'-01',label:'Pulsa',kind:'expense',category:'tagihan',account,amount:200_000});
  let seen=null;
  env.AI={async run(model,options){
    assert.equal(model,insightModel);
    seen=JSON.parse(options.messages[1].content);
    return {response:JSON.stringify({tips:[{category:'tagihan',advice:'Cek paket internetmu, mungkin ada yang lebih hemat.'},
      {category:'makan',advice:'Tidak diminta.'}]})};
  }};
  assert.equal((await request('/api/insight-advice',null,{period,compare:'last'})).status,401);
  assert.equal((await request('/api/insight-advice',owner,{period:'nope',compare:'last'})).status,422);
  const result=await request('/api/insight-advice',owner,{period,compare:'last',language:'id'});
  assert.equal(result.status,200);
  assert.deepEqual(result.body.tips,[{category:'tagihan',advice:'Cek paket internetmu, mungkin ada yang lebih hemat.'}]);
  assert.equal(seen.categories[0].id,'tagihan');
  assert.equal(seen.categories[0].difference,100_000);
  assert.deepEqual(adviceFacts(compareCategories(ledger.state.ledger,today,{period,compare:'last'})).map(row=>row.id),['tagihan']);
  env.AI={run:async()=>({response:JSON.stringify({tips:[{category:'tagihan',advice:'Hemat 50 ribu.'}]})})};
  assert.equal((await request('/api/insight-advice',owner,{period,compare:'last'})).status,503);
});
