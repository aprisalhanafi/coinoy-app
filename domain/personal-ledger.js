import {activity,applyLedger,balances,defaults,sumActivity,transactionAmount} from './preview/ledger.js';
import {monthAfter,requireValue} from './preview/values.js';

export function newPersonalLedger() {
  return {ledger:{accounts:[],categories:structuredClone(defaults),transactions:[],rules:[],batches:[]}};
}

export function applyPersonalLedger(current,command,today) {
  requireValue(command && typeof command.type==='string','Permintaan Harian tidak valid.');
  const next=structuredClone(current);
  requireValue(applyLedger(next.ledger,command,today,{requireOpeningDate:true}),'Tindakan Harian tidak tersedia.');
  return next;
}

export function cashFromAccounts(ledger) {
  const included=balances(ledger).filter(account=>account.cash);
  if(!included.length)return null;
  return {amount:included.reduce((total,row)=>total+row.rupiah,0),included,
    pending:ledger.transactions.filter(row=>row.pending&&included.some(account=>
      account.id===row.account||account.id===row.destination)).length};
}

export function personalMonth(ledger,month,today) {
  const rows=activity(ledger,{from:month+'-01',to:[month+'-31',today].sort()[0]});
  const totals=sumActivity(rows);
  const posted=rows.filter(row=>!row.pending&&row.kind!=='transfer');
  return {...totals,posted:posted.length,hasIncome:posted.some(row=>row.kind==='income'),
    hasExpense:posted.some(row=>row.kind==='expense'),
    salary:sumActivity(posted.filter(row=>row.category==='gaji')).income};
}

export const scheduleName=label=>label.trim().toLocaleLowerCase('id-ID').replace(/\s+/g,' ');

export function repeatExpenses(ledger,today) {
  const groups=new Map();
  for(const row of activity(ledger,{from:monthAfter(today,-4).slice(0,7)+'-01',to:today})) {
    if(row.kind!=='expense'||row.pending)continue;
    const key=row.account+':'+scheduleName(row.label);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  const matches=[];
  for(const [key,rows] of groups) {
    const byMonth=[0,-1,-2].map(offset=>{
      const period=monthAfter(rows[0].date,offset).slice(0,7);
      return rows.filter(row=>row.date.startsWith(period));
    });
    if(byMonth.some(hits=>hits.length!==1))continue;
    const recent=byMonth.map(([row])=>row);
    const last=recent[0], date=monthAfter(last.date,1);
    const amounts=recent.map(transactionAmount);
    if(date<today||recent.some((row,index)=>
      Math.abs(Date.parse(monthAfter(last.date,-index))-Date.parse(row.date))>3*86_400_000)||
      Math.min(...amounts)<Math.max(...amounts)*.8)continue;
    matches.push({key,label:last.label,amount:amounts[0],date,last:last.date,history:recent.map((row,index)=>({
      date:row.date,amount:amounts[index],
    }))});
  }
  return matches.sort((a,b)=>a.date.localeCompare(b.date));
}
