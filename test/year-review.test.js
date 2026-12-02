import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPersonalLedger,newPersonalLedger} from '../domain/personal-ledger.js';
import {reviewYear,shareSummary,yearReview} from '../domain/year-review.js';

const today='2026-12-10';
function ledger() {
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:'2026-06-01',cash:true});
  run({type:'account',name:'Bank dua',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-06-01',cash:true});
  const [account,other]=state.ledger.accounts.map(row=>row.id);
  const tx=(date,kind,amount,category,label='Uji')=>run({type:'transaction',kind,date,account,label,amount,category});
  for(const month of ['06','07','08','09','10','11']) {
    tx(`2026-${month}-01`,'income',1_000_000,'gaji','Gaji');
    tx(`2026-${month}-05`,'expense',month<'09'?100_000:300_000,'makan','Warung Bu Sri');
    tx(`2026-${month}-07`,'expense',200_000,'tagihan','Listrik');
  }
  tx('2026-11-20','expense',400_000,'belanja','Sepatu');
  tx('2026-12-02','expense',50_000,'makan','Warung Bu Sri');
  run({type:'transaction',kind:'transfer',date:'2026-07-10',account,destination:other,amount:500_000,label:'Pindah'});
  return state.ledger;
}

test('the review is offered in December for this year and in January for the year that ended',()=>{
  assert.equal(reviewYear('2026-12-01'),2026);
  assert.equal(reviewYear('2027-01-31'),2026);
  assert.equal(reviewYear('2026-11-30'),null);
});

test('a year review counts money like the charts, ranks categories and finds the habit that changed',()=>{
  const review=yearReview(ledger(),2026,today);
  assert.equal(review.recorded,7);
  assert.equal(review.months[0].month,'2026-06');
  assert.equal(review.income,6_000_000);
  assert.equal(review.expense,3*300_000+3*500_000+400_000+50_000);
  assert.equal(review.categories[0].id,'makan');
  assert.equal(review.categories[0].amount,1_250_000);
  assert.ok(Math.abs(review.categories.reduce((sum,row)=>sum+row.share,0)-1)<1e-9);
  assert.equal(review.heaviest.month,'2026-11');
  assert.ok(['2026-06','2026-07','2026-08'].includes(review.lightest.month));
  assert.equal(review.change.id,'makan');
  assert.ok(review.change.ratio>1);
  assert.deepEqual(review.habit,{label:'Warung Bu Sri',count:7});
  assert.equal(review.count,6*3+2);
  assert.equal(yearReview(ledger(),2025,today),null);
});

test('the share summary carries names and a saving word, never an amount',()=>{
  const summary=shareSummary(yearReview(ledger(),2026,today));
  assert.equal(summary.saving,'strong');
  assert.deepEqual(summary.top.slice(0,1),['Makan']);
  assert.doesNotMatch(JSON.stringify(summary),/[0-9]{5,}/);
});

test('a running month with nothing recorded is left off the year',()=>{
  const review=yearReview(ledger(),2026,'2026-12-01');
  assert.equal(review.months.at(-1).month,'2026-11');
});

test('months before the first transaction are not shown as empty months',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-08-01',cash:true});
  run({type:'transaction',kind:'expense',date:'2026-11-03',account:state.ledger.accounts[0].id,label:'Uji',amount:10_000,category:'makan'});
  assert.deepEqual(yearReview(state.ledger,2026,today).months.map(row=>row.month),['2026-11']);
});
