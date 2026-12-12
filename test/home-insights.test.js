import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, goalTrack, homeVerdict, paydayRunway, planHealth } from '../domain/home-insights.js';
import { cashProjection, newCashCalendar } from '../domain/cash-calendar.js';

const today='2026-11-10';
function calendar(balance,reserve,entries) {
  const value=newCashCalendar();
  value.settings={balance,balanceDate:today,reserve,confirmed:true,entries:entries.map((entry,index)=>({
    id:'e'+index,recurrence:'monthly',reliable:true,flexible:false,skipped:[],clearedThrough:null,paydayRule:'scheduled',...entry}))};
  return value;
}

test('runway divides what stays above the reserve by the days until payday', ()=>{
  const projection=cashProjection(calendar(5_000_000,1_000_000,[
    {label:'Gaji',kind:'income',date:'2026-11-25',amount:9_000_000},
    {label:'Kos',kind:'expense',date:'2026-11-15',amount:2_000_000},
  ]),today);
  const runway=paydayRunway(projection,today);
  assert.equal(runway.state,'ready');
  assert.equal(runway.status,'safe');
  assert.equal(runway.lowest,3_000_000);
  assert.equal(runway.lowestDate,'2026-11-15');
  assert.equal(runway.days,15);
  assert.equal(runway.spendable,2_000_000);
  assert.equal(runway.perDay,Math.floor(2_000_000/15));
});

test('runway flags a balance that drops below the reserve or below zero before payday', ()=>{
  const tight=paydayRunway(cashProjection(calendar(2_500_000,1_000_000,[
    {label:'Gaji',kind:'income',date:'2026-11-25',amount:9_000_000},
    {label:'Cicilan',kind:'expense',date:'2026-11-12',amount:2_000_000},
  ]),today),today);
  assert.equal(tight.status,'tight');
  assert.equal(tight.perDay,0);
  const short=paydayRunway(cashProjection(calendar(1_000_000,0,[
    {label:'Gaji',kind:'income',date:'2026-11-25',amount:9_000_000},
    {label:'Sewa',kind:'expense',date:'2026-11-12',amount:3_000_000},
  ]),today),today);
  assert.equal(short.status,'short');
  assert.equal(short.lowest,-2_000_000);
});

test('runway asks for setup without a balance', ()=>{
  const value=newCashCalendar();
  assert.equal(paydayRunway(cashProjection(value,today),today).state,'setup');
  assert.equal(paydayRunway(undefined,today).state,'setup');
});

test('plan health separates deficit, missing savings, thin and healthy plans', ()=>{
  const base={income:10_000_000,configured:true,committed:7_000_000};
  assert.equal(planHealth({...base,income:null,configured:false}).state,'setup');
  assert.equal(planHealth({...base,available:-500_000,contribution:0}).state,'deficit');
  assert.equal(planHealth({...base,available:3_000_000,contribution:0}).state,'no-saving');
  assert.equal(planHealth({...base,available:3_000_000,contribution:500_000}).state,'thin');
  const healthy=planHealth({...base,available:3_000_000,contribution:2_000_000});
  assert.equal(healthy.state,'healthy');
  assert.equal(healthy.spare,1_000_000);
});

test('goal track focuses on the first goal that still needs attention', ()=>{
  const s={configured:true,targets:{emergency:30_000_000,wedding:null,ev:null,home:80_000_000},
    goalNames:{emergency:'Dana darurat',home:'Rumah'},emergencyBalance:30_000_000,start:{emergency:30_000_000,home:10_000_000},rolling:null};
  const track=goalTrack(s,{firstHit:{emergency:0,home:24},weddingGap:0},'2026-11');
  assert.equal(track.state,'on-track');
  assert.equal(track.focus.key,'home');
  assert.equal(track.focus.reachedOn,'2028-11');
  assert.equal(track.others,1);
  assert.equal(goalTrack({...s,targets:{}},{firstHit:{}},'2026-11').state,'setup');
});

test('verdict and month helpers', ()=>{
  assert.equal(addMonths('2026-11',2),'2027-01');
  const verdict=homeVerdict({state:'ready',status:'safe'},{state:'deficit'},{state:'on-track'});
  assert.equal(verdict.overall,'bad');
  assert.equal(homeVerdict({state:'setup'},{state:'setup'},{state:'setup'}).overall,'unknown');
  assert.equal(homeVerdict({state:'setup'},{state:'healthy'},{state:'on-track'}).overall,'partial');
});

test('an empty balance is never reported as safe', async () => {
  const { paydayRunway } = await import('../domain/home-insights.js');
  const runway = paydayRunway({ opening: 0, reserve: 0, rows: [], income: [{ date: '2026-12-25', amount: 5_000_000 }], issues: [] }, '2026-11-26');
  assert.equal(runway.status, 'tight');
  assert.equal(runway.perDay, 0);
});
