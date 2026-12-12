import { currentMonth, loan, project, ROLES } from './finance.js';

const recentEnough = (record,month) => {
  if (!record?.month) return false;
  const index = value => Number(value.slice(0,4))*12+Number(value.slice(5));
  const elapsed=index(month)-index(record.month);
  return elapsed>=0&&elapsed<=1;
};

export function progressFor(state,s) {
  const roles=s.scope==='joint'?ROLES:[s.scope];
  const monthNow=currentMonth();
  const missingBalance=roles.find(role=>!Object.values(state.members[role].opening).some(Number.isFinite)
    && !Object.entries(state.positions[role]).some(([month,row])=>month<=monthNow&&Object.values(row).some(Number.isFinite)));
  const plan=s.plan;
  const goals=plan.weddingPrice>0||plan.evPrice>0||plan.homePrice>0||plan.investBefore>0||plan.investAfter>0;
  return [
    {id:'income',done:s.income!==null,where:'rencana',section:'plan-income'},
    {id:'budget',done:s.budgetReady,where:'rencana',section:'plan-budget',role:s.people.find(person=>!person.budgetReady)?.role},
    {id:'goals',done:goals,where:'rencana',section:'plan-goals'},
    {id:'balances',done:!missingBalance,where:'catatan',section:'ledger-balances',role:missingBalance},
  ];
}

export function decisionSignals(s,projection,month=currentMonth()) {
  if (s.income===null) return [{id:'add-income',severity:'next',where:'rencana',section:'plan-income'}];
  if (!s.budgetReady) return [{id:'add-expenses',severity:'next',where:'rencana',section:'plan-budget',role:s.people.find(person=>!person.budgetReady)?.role}];

  const signals=[];
  const add=(id,severity,where,section,facts={})=>signals.push({id,severity,where,section,...facts});
  if(s.available<0) add('close-deficit','urgent','rencana','plan-budget',{amount:-s.available,flexible:s.lifestyle});
  const debtLimit=s.income*s.plan.debtLimit/100;
  if(s.income>0&&s.debt>debtLimit) add('debt-limit','urgent','rencana','plan-budget',{amount:Math.ceil(s.debt-debtLimit),ratio:s.debt/s.income});
  if(recentEnough(s.activity,month)) {
    const shortage=s.activity.spent+s.activity.saved-s.activity.income;
    if(shortage>0) add('actual-gap','urgent','catatan','ledger-actual',{amount:shortage,month:s.activity.month});
  }
  if(recentEnough(s.activity,month)&&s.activity.planned!==null&&s.activity.saved<s.activity.planned) {
    add('saving-shortfall','review','catatan','ledger-actual',{amount:s.activity.planned-s.activity.saved,month:s.activity.month});
  }
  if(projection.weddingGap>0) add('goal-deadline','review','rencana','plan-goals',
    {amount:Math.ceil(projection.weddingGap),months:s.plan.weddingMonths,name:s.goalNames.wedding});

  if(s.targets.emergency>0) {
    if(s.emergencyBalance===null) add('record-emergency','next','catatan','ledger-balances',{amount:s.targets.emergency});
    else if(s.emergencyBalance<s.targets.emergency) add('build-emergency','review','rencana','plan-goals',
      {amount:s.targets.emergency-s.emergencyBalance,coverage:s.emergencyBalance/s.essential});
  }
  for(const mode of ['home','ev']) {
    const terms=loan(s,mode);
    if(terms?.principal>0&&terms.spare<0) {
      add(mode==='home'?'home-pressure':'vehicle-pressure','review','simulasi','sim-financing',
        {amount:Math.ceil(-terms.spare),mode});
    }
  }
  if(!recentEnough(s.activity,month)) {
    const endOfPrevious=new Date(month+'-01T00:00:00Z');
    endOfPrevious.setUTCDate(0);
    add('record-month','next','catatan','ledger-actual',{month:endOfPrevious.toISOString().slice(0,7)});
  }
  if(!s.activeGoals.some(key=>key!=='emergency'&&key!=='cash')) add('pick-goal','next','rencana','plan-goals');
  if(!signals.length) add('test-commitment','next','ringkasan','decision-test',{amount:s.spare});
  return signals;
}

export function monthlyCommitment(s,amount,savingFloor=s.contribution) {
  if(!s.configured||!Number.isFinite(amount)||amount<0||!Number.isFinite(savingFloor)||savingFloor<0) return null;
  const after=s.available-amount;
  const flexibility=after-savingFloor;
  return {after,flexibility,savingFloor,amount,
    gap:Math.max(0,-flexibility),verdict:after<0?'cash-deficit':flexibility<0?'savings-change':'fits'};
}

export function testCommitment(s,baseline,mode,amount,savingFloor=s.contribution) {
  const result=monthlyCommitment(s,amount,savingFloor);
  if(!result)return null;
  if(mode==='income'&&amount>s.income) return {invalid:true};
  if(mode==='one-off'||amount===0) return result;

  const goal=['wedding','emergency','home','ev'].find(key=>s.targets[key]>0&&(baseline.firstHit[key]??1)>0);
  if(!goal) return result;
  const alt=project({...s,available:result.after},baseline.rows.length-1);
  return {...result,goal,baseMonth:baseline.firstHit[goal]??null,scenarioMonth:alt.firstHit[goal]??null};
}

export function testBudgetChoice(s,projection,{mode,amount,floor,shifted=0}) {
  const applied=Math.min(s.lifestyle,Math.max(0,shifted));
  return testCommitment({...s,available:s.configured?s.available+applied:s.available},projection,mode,amount,floor);
}

export function budgetChoices(s,outcome,mode,shifted) {
  if(!outcome?.gap)return [];
  const {amount,savingFloor:floor,gap,after}=outcome;
  const canShift=Math.min(gap,Math.max(0,s.lifestyle-shifted));
  const choices=[];
  if(canShift>0)choices.push({id:'shift',mode,amount,floor,shifted:shifted+canShift});
  if(mode!=='income'&&amount>0)choices.push({id:'price',mode,amount:Math.max(0,amount-gap),floor,shifted});
  if(after>=0&&after<floor)choices.push({id:'saving',mode,amount,floor:after,shifted});
  return choices;
}
