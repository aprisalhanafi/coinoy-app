import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cashCalendarSettings,comparePurchase,dayAfter,newCashCalendar,simulatedCashCalendar,upcomingIncome} from '../domain/cash-calendar.js';
import {readWorkspaceQuestion} from '../domain/cash-question.js';
import {importCsv,planImportChanges} from '../domain/csv.js';
import {newState,project,summarize,validateState} from '../domain/finance.js';
import {applyPersonalLedger,budgetBills,newPersonalLedger,nextMonthDay,personalBudget,personalMonth,repeatExpenses,unscheduledBills} from '../domain/personal-ledger.js';
import {offerFromText} from '../domain/preview/decisions.js';
import {accountsToCheck,balanceAge,balances,exportActivity,findCategory,isAutomatic,refundStatus} from '../domain/preview/ledger.js';
import {comparePurchaseScenario,scenarioInput} from '../domain/purchase-scenarios.js';
import {sharedBillProgress} from '../domain/shared-contributions.js';
import {mergeWorkbookPlan} from '../domain/workbook.js';
import {stage} from './fixtures/staging.js';

const today='2026-11-25';
const rent={id:'rent',label:'Sewa',kind:'expense',recurrence:'once',date:dayAfter(today),amount:900_000};

test('cash check identifies the first shortfall and excludes uncertain payday even if it moves onto a weekday',()=>{
  const calendar=newCashCalendar();
  calendar.settings=cashCalendarSettings({balance:650_000,balanceDate:today,reserve:0,confirmed:true,entries:[
    rent,{id:'income',label:'Gaji',kind:'income',recurrence:'monthly',date:'2026-11-28',amount:2_000_000,
      reliable:false,paydayRule:'after-weekend'},
  ]},today);
  const check=comparePurchase(calendar,today,{label:'Belanja',date:today,amount:500_000});
  assert.equal(check.base.minimum,-250_000);
  assert.equal(check.proposal.minimum,-750_000);
  assert.equal(check.proposal.breach,'2026-11-26');
  assert.deepEqual(check.proposal.breachEvent,{label:'Sewa',shortfall:750_000});
  assert.equal(check.limit,0);
  assert.equal(upcomingIncome(calendar,today)[0].date,'2026-11-30');
  assert.ok(!check.proposal.rows.some(row=>row.id==='income'));
  const next=newCashCalendar();
  next.settings=cashCalendarSettings({balance:0,balanceDate:'2026-10-30',reserve:0,confirmed:true,entries:[
    {id:'early',label:'Gaji',kind:'income',recurrence:'monthly',date:'2026-11-01',amount:500_000,
      reliable:true,paydayRule:'before-weekend'},
  ]},'2026-10-30');
  assert.equal(upcomingIncome(next,'2026-10-30','2026-10-30')[0].date,'2026-10-30');
});

test('contextual questions separate price, balance, and an uncertain next income',()=>{
  const result=readWorkspaceQuestion('Saldo gue Rp3 juta, gajian tanggal 28, bisa beli laptop Rp2 juta besok?',today);
  assert.deepEqual(result,{kind:'date',amount:2_000_000,date:'2026-11-26',
    scenario:{balance:3_000_000,payday:'2026-11-28',income:null}});
  const calendar=newCashCalendar();
  calendar.settings=cashCalendarSettings({...calendar.settings,entries:[rent]},today);
  const scenario=simulatedCashCalendar(calendar,today,{...result.scenario,income:2_000_000,reserve:0,confirmed:true});
  const check=comparePurchase(scenario,today,{label:'Laptop',date:result.date,amount:result.amount},result.scenario.payday);
  assert.equal(check.proposal.minimum,100_000);
  assert.equal(check.proposal.end,'2026-11-28');
  assert.equal(check.proposal.income[0].reliable,false);
  assert.ok(!check.proposal.rows.some(row=>row.amount>0));
  assert.equal(calendar.settings.balance,null);
  const english=readWorkspaceQuestion('Balance IDR 3 million, payday on the 28th, can I buy a laptop for IDR 2 million tomorrow?',today);
  assert.deepEqual(english,result);
});

test('cash, quoted installment and an estimated alternative preserve the upfront and term costs',()=>{
  const extracted=offerFromText('DP: Rp35.000.000\nBiaya kepemilikan: Rp450.000 per bulan\nTenor: 60 bulan');
  assert.equal(extracted.values.ownership,450_000);
  const state=newState();
  state.members.owner.income=7_000_000;state.members.owner.budget.workMeals=2_000_000;
  const input=scenarioInput({label:'Mobil',date:today,delay:'2027-02-25',terms:{kind:'ev',mode:'fixed',down:35_000_000,
    fees:5_000_000,price:250_000_000,payment:4_000_000,ownership:450_000,months:60,prepaid:1},
    cash:{price:245_000_000,fees:1_000_000},alternative:{down:45_000_000,estimate:true,fees:5_000_000}});
  const [quote,delay,down,cash]=comparePurchaseScenario(input,{summary:summarize(state,'owner'),calendar:newCashCalendar(),today}).rows;
  assert.equal(quote.termTotal,276_000_000);
  assert.equal(quote.total,303_000_000);
  assert.equal(quote.upfront,40_000_000);
  assert.equal(quote.outcome,'review');
  assert.equal(delay.cash.status,'outside');
  assert.equal(down.payment,3_813_953);
  assert.equal(down.estimated,true);
  assert.equal(cash.id,'cash');
  assert.equal(cash.termTotal,246_000_000);
  assert.equal(cash.monthly,450_000);
});

test('a fixed emergency target and a chosen contribution do not change essential expenses',()=>{
  const state=newState();
  state.members.owner.income=8_000_000;
  Object.assign(state.members.owner.budget,{housing:2_250_000,workMeals:1_200_000});
  Object.assign(state.plans.owner,{emergencyTarget:12_000_000,savingTarget:1_500_000});
  const summary=summarize(validateState(state),'owner');
  assert.equal(summary.essential,3_450_000);
  assert.equal(summary.targets.emergency,12_000_000);
  assert.equal(summary.available,4_550_000);
  assert.equal(summary.spare,3_050_000);
  assert.equal(project(summary).firstHit.emergency,8);
  assert.equal(project(summary).rows[9].balances.emergency,12_000_000);
});

test('CSV review has the same original and replacement values as the confirmed plan',()=>{
  const before=newState();
  before.members.owner.income=7_000_000;
  before.members.owner.budget.workMeals=2_000_000;
  before.plans.owner.savingTarget=900_000;
  const csv='bagian,profil,bulan,pos,nilai\nprofil,pemilik,,Gaji bersih bulanan,9050000\nrealisasi,pemilik,2026-11,Uang masuk,8900000';
  const {state}=importCsv(csv,before);
  const review=planImportChanges(before,state);
  assert.equal(review.length,2);
  assert.deepEqual(review.map(row=>[row.action,row.month,row.previous,row.value]),
    [['replace','',7_000_000,9_050_000],['add','2026-11',null,8_900_000]]);
  assert.equal(state.members.owner.budget.workMeals,2_000_000);
  assert.throws(()=>importCsv(csv.replace('2026-11','2026-13'),before),/01–12/);
  assert.equal(mergeWorkbookPlan(before,state).plans.owner.savingTarget,900_000);
});

test('reimbursement keeps one expense and one receipt, updates the original budget, and survives portable CSV',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:today,cash:true});
  const account=state.ledger.accounts[0].id;
  run({type:'transaction',kind:'expense',date:today,account,label:'Titip makan',amount:200_000,category:'makan',refundExpected:150_000});
  const expense=state.ledger.transactions[0];
  const budget=[{id:'workMeals',label:'Makan',amount:500_000}];
  assert.equal(personalBudget(state.ledger,budget,'2026-11',today).lines[0].spent,200_000);
  const payment={type:'transaction',kind:'income',date:today,account,label:'Penggantian',amount:100_000,refundFor:expense.id};
  run(payment);
  assert.throws(()=>run({...payment,amount:51_000}),/melebihi/);
  assert.throws(()=>run({type:'transaction-remove',id:expense.id}),/asal/);
  assert.equal(refundStatus(state.ledger,expense).remaining,50_000);
  assert.equal(balances(state.ledger)[0].balance,900_000);
  assert.equal(personalMonth(state.ledger,'2026-11',today).salary,0);
  assert.equal(personalBudget(state.ledger,budget,'2026-11',today).lines[0].left,400_000);
  const csv=exportActivity(state.ledger,state.ledger.transactions.toReversed());
  const copy={ledger:{...state.ledger,transactions:[]}};
  const imported=applyPersonalLedger(copy,{type:'ledger-import',account,csv,label:'Impor salinan'},today);
  assert.equal(imported.ledger.transactions.find(row=>row.kind==='income').refundFor,expense.id);
});

test('batch removal deletes several rows at once and keeps a refund with its original',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:1_000_000,openingDate:today,cash:true});
  const account=state.ledger.accounts[0].id;
  run({type:'transaction',kind:'expense',date:today,account,label:'Titip makan',amount:200_000,category:'makan',refundExpected:150_000});
  const expense=state.ledger.transactions[0];
  run({type:'transaction',kind:'income',date:today,account,label:'Penggantian',amount:100_000,refundFor:expense.id});
  run({type:'transaction',kind:'expense',date:today,account,label:'Kopi',amount:30_000,category:'makan'});
  const refund=state.ledger.transactions.find(row=>row.label==='Penggantian');
  const coffee=state.ledger.transactions.find(row=>row.label==='Kopi');
  assert.throws(()=>run({type:'transaction-remove',ids:[expense.id,coffee.id]}),/asal/);
  assert.throws(()=>run({type:'transaction-remove',ids:[]}),/200/);
  assert.throws(()=>run({type:'transaction-remove',ids:[coffee.id,'missing']}));
  assert.equal(state.ledger.transactions.length,3);
  run({type:'transaction-remove',ids:[expense.id,refund.id,coffee.id]});
  assert.equal(state.ledger.transactions.length,0);
  assert.equal(balances(state.ledger)[0].balance,1_000_000);
});

test('shared expenses track the payer separately from a plan and respect the invited identity',async t=>{
  const {request,owner,partner,other,today}=await stage(t,{configured:true,separate:true});
  const url='/api/shared-finances';
  const send=(identity,room,action)=>request(url,identity,{
    room:room?.id,revision:room?.revision,requestId:crypto.randomUUID(),action,
  });
  let {body:{room}}=await send(owner,null,{type:'create',label:'Patungan'});
  async function asOwner(action) {
    const response=await send(owner,room,action);
    assert.equal(response.status,200);
    room=response.body.room;
    return response.body;
  }
  await asOwner({type:'bill',label:'Makan',date:today,amount:450_000,mode:'percent',owner:60,payer:'owner'});
  let bill=room.bills[0];
  assert.equal(room.proposals.length,0);
  assert.deepEqual(sharedBillProgress(bill),{owes:'partner',repaid:0,remaining:180_000});
  await asOwner({...bill,type:'bill',payer:'partner',mode:'manual',owner:270_000,partner:180_000});
  bill=room.bills[0];
  assert.equal(sharedBillProgress(bill).remaining,270_000);
  const {inviteToken}=await asOwner({type:'invite',email:partner.email});
  assert.equal((await send(other,null,{type:'join',token:inviteToken})).status,422);
  const member=await send(partner,null,{type:'join',token:inviteToken});
  assert.equal(member.status,200);
  assert.equal(member.body.room.role,'partner');
  assert.ok(!Object.hasOwn(member.body.room,'income'));
  assert.equal((await request(url,other)).body.rooms.length,0);
  const repay={type:'bill-repay',id:bill.id,date:today,amount:100_000};
  const recorded=await send(partner,member.body.room,repay);
  assert.equal(recorded.status,200);
  assert.equal(sharedBillProgress(recorded.body.room.bills[0]).remaining,170_000);
  assert.equal((await send(partner,recorded.body.room,{...repay,amount:170_001})).status,422);
});

test('balance check-in fixes a missing start, then books later differences as adjustments outside spending',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:0,openingDate:'2026-11-01',cash:true});
  const account=state.ledger.accounts[0].id;
  run({type:'transaction',kind:'expense',date:today,account,label:'Kopi',amount:30_000,category:'makan'});
  assert.equal(accountsToCheck(state.ledger,today).length,1);
  assert.equal(balanceAge(balances(state.ledger)[0],today),null,'a negative start date is not a comparison');
  run({type:'account-reconcile',id:account,balance:970_000});
  assert.equal(balanceAge(balances(state.ledger)[0],today),0);
  assert.equal(state.ledger.accounts[0].opening,1_000_000);
  assert.equal(state.ledger.transactions.length,1);
  assert.equal(state.ledger.accounts[0].reconciled,today);
  assert.equal(accountsToCheck(state.ledger,today).length,0);
  run({type:'account-reconcile',id:account,balance:950_000});
  const adjustment=state.ledger.transactions.find(row=>row.adjustment);
  assert.equal(adjustment.kind,'expense');
  assert.equal(adjustment.amount,20_000);
  assert.equal(balances(state.ledger)[0].balance,950_000);
  assert.equal(personalMonth(state.ledger,'2026-11',today).expense,30_000);
  run({type:'account-reconcile',id:account,balance:950_000});
  assert.equal(state.ledger.transactions.length,2);
});

test('inbox review confirms automatic rows and remembers a corrected category for the merchant',()=>{
  let state=newPersonalLedger();
  const run=action=>{state=applyPersonalLedger(state,action,today);};
  run({type:'account',name:'Bank uji',kind:'Bank',currency:'IDR',opening:500_000,openingDate:today,cash:true});
  const account=state.ledger.accounts[0].id;
  const csv='tanggal,keterangan,nominal\n'+today+',Warung Sate,-40000\n'+today+',Toko Buku,-60000';
  run({type:'ledger-import',account,csv,label:'Impor uji'});
  const rows=state.ledger.transactions;
  assert.ok(rows.every(row=>isAutomatic(row)&&!row.reviewed));
  const sate=rows.find(row=>row.label==='Warung Sate');
  run({type:'transaction-review',ids:[sate.id],category:'makan',learn:true});
  assert.equal(state.ledger.transactions.find(row=>row.id===sate.id).category,'makan');
  assert.ok(state.ledger.transactions.find(row=>row.id===sate.id).reviewed);
  assert.equal(findCategory(state.ledger,'WARUNG SATE pak kumis'),'makan');
  run({type:'transaction-review',ids:state.ledger.transactions.map(row=>row.id)});
  assert.ok(state.ledger.transactions.every(row=>row.reviewed));
});

test('two months of the same bill are offered for the cash calendar unless already scheduled',()=>{
  const base={account:'a',kind:'expense',currency:'IDR',rate:1,note:'',tags:[],splits:[],amount:99_000};
  const ledger={transactions:[{...base,label:'Pulsa',date:'2026-10-20'},{...base,label:'Pulsa',date:'2026-11-20'},
    {...base,label:'Sekali',date:'2026-11-03'}]};
  assert.deepEqual(unscheduledBills(ledger,today).map(row=>[row.label,row.date]),[['Pulsa','2026-12-20']]);
  assert.equal(unscheduledBills(ledger,today,[{kind:'expense',label:' pulsa '}]).length,0);
  assert.equal(repeatExpenses(ledger,today).length,0);
});

test('budget bills offer dated lines with an amount that the calendar does not schedule yet',()=>{
  const lines=[{id:'housing',label:'Tempat tinggal',amount:100},{id:'workMeals',label:'Makan',amount:50},
    {id:'bills',label:'Tagihan',amount:0},{id:'phone',label:'Internet',amount:20}];
  assert.deepEqual(budgetBills(lines).map(row=>row.id),['housing','phone']);
  assert.deepEqual(budgetBills(lines,[{kind:'expense',label:'internet '}]).map(row=>row.id),['housing']);
  assert.equal(nextMonthDay('2026-11-25',28),'2026-11-28');
  assert.equal(nextMonthDay('2026-11-25',5),'2026-12-05');
  assert.equal(nextMonthDay('2026-11-25',25),'2026-11-25');
  assert.equal(nextMonthDay('2027-01-31',31),'2027-01-31');
  assert.equal(nextMonthDay('2027-02-01',31),'2027-02-28');
});
