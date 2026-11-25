const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86_400_000;
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});
const maxAmount = 1_000_000_000_000;

export class CashCalendarError extends Error {}

export function jakartaDate(now = new Date()) {
  return dateFormatter.format(now);
}

function isDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}

export function dayAfter(date, days = 1) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0,10);
}

export function cashAmount(value, {signed = false, positive = false, optional = false} = {}) {
  if (optional && value === null) return null;
  const minimum = signed ? -maxAmount : positive ? 1 : 0;
  if (!Number.isSafeInteger(value) || value < minimum || value > maxAmount) {
    throw new CashCalendarError('Nominal rupiah tidak valid.');
  }
  return value;
}

export function cashLabel(value) {
  const message = typeof value === 'string' ? value.trim() : '';
  if (!message || message.length > 80) throw new CashCalendarError('Isi nama dengan 1–80 karakter.');
  return message;
}

export function cashDate(value) {
  if (!isDate(value)) throw new CashCalendarError('Isi tanggal yang valid.');
  return value;
}

function cleanEntry(value) {
  const id = typeof value?.id === 'string' ? value.id : '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !['income','expense'].includes(value?.kind) ||
      !['once','monthly'].includes(value.recurrence)) {
    throw new CashCalendarError('Jadwal tidak valid.');
  }
  const skipped = value.skipped ?? [];
  if (!Array.isArray(skipped) || skipped.length > 120 || skipped.some(date=>!isDate(date))) {
    throw new CashCalendarError('Tanggal pengecualian jadwal tidak valid.');
  }
  const paydayRule=value.kind==='income'&&value.recurrence==='monthly'?value.paydayRule??'scheduled':'scheduled';
  if(!['scheduled','before-weekend','after-weekend'].includes(paydayRule))throw new CashCalendarError('Pilih aturan gajian yang valid.');
  return {
    id, label:cashLabel(value.label), date:cashDate(value.date),
    amount:cashAmount(value.amount,{positive:true}), kind:value.kind, recurrence:value.recurrence,
    reliable:value.kind==='income' && value.reliable===true,
    flexible:value.kind==='expense' && value.flexible===true,
    clearedThrough:value.clearedThrough ? cashDate(value.clearedThrough) : null,
    skipped:[...new Set(skipped)],paydayRule,
  };
}

export function newCashCalendar() {
  return {
    settings:{balance:null,balanceDate:null,reserve:null,confirmed:false,entries:[]},
    decisions:[],
    claims:[],
  };
}

export function cashCalendarSettings(input, today) {
  if (!input || !Array.isArray(input.entries) || input.entries.length > 120) {
    throw new CashCalendarError('Masukkan paling banyak 120 jadwal.');
  }
  const balanceDate = input.balanceDate ? cashDate(input.balanceDate) : null;
  if (balanceDate > today) throw new CashCalendarError('Tanggal cek saldo belum boleh di masa depan.');
  const entries = input.entries.map(cleanEntry);
  if (new Set(entries.map(entry=>entry.id)).size !== entries.length) {
    throw new CashCalendarError('Ada jadwal yang digandakan.');
  }
  return {
    balance:cashAmount(input.balance ?? null,{signed:true,optional:true}),
    balanceDate, reserve:cashAmount(input.reserve ?? null,{optional:true}),
    confirmed:input.confirmed===true, entries,
  };
}

function monthDate(year, month, day) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day,lastDay))).toISOString().slice(0,10);
}

function adjustedPayday(date,rule) {
  if(!rule||rule==='scheduled')return date;
  const weekday=new Date(date+'T00:00:00Z').getUTCDay();
  if(weekday!==0&&weekday!==6)return date;
  return dayAfter(date,rule==='before-weekend'?(weekday===0?-2:-1):(weekday===0?1:2));
}

function scheduleDays(entry, start, end) {
  if (entry.recurrence==='once') return entry.date<=end ? [entry.date] : [];
  const begin = new Date(Math.max(Date.parse(dayAfter(start,-2)),Date.parse(entry.date)));
  let year = begin.getUTCFullYear(), month = begin.getUTCMonth();
  const day = Number(entry.date.slice(-2));
  const dates = [];
  let occurrence = monthDate(year,month,day);
  while (occurrence <= dayAfter(end,2)) {
    const date=adjustedPayday(occurrence,entry.paydayRule);
    if (occurrence>=entry.date&&date>=start&&date<=end) dates.push(date);
    month += 1;
    if (month===12) { year+=1; month=0; }
    occurrence = monthDate(year,month,day);
  }
  return dates;
}

export function upcomingIncome(calendar,today,end=dayAfter(today,44)) {
  return calendar.settings.entries.filter(entry=>entry.kind==='income').flatMap(entry=>
    scheduleDays(entry,today,end).filter(date=>date>=today&&date>(entry.clearedThrough??'')&&!entry.skipped.includes(date))
      .map(date=>({id:entry.id,label:entry.label,date,amount:entry.amount,reliable:entry.reliable})))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.label.localeCompare(b.label));
}

export function paidFor(decision) {
  return decision.payments.reduce((sum,payment)=>sum+(payment.voided?0:payment.amount),0);
}

export function remainingFor(decision) {
  return Math.max(0,decision.amount-paidFor(decision));
}

function reflectedInBalance(item,balanceDate) {
  return balanceDate && (item.date<balanceDate || (item.date===balanceDate && item.includedInBalance));
}

function addPosted(rows,item,label,source,today,end,balanceDate,amount) {
  if(!item.voided&&item.date<=end&&!reflectedInBalance(item,balanceDate)) {
    rows.push({id:item.id,label,source,sourceDate:item.date,date:item.date<today?today:item.date,amount,flexible:false});
  }
}

function ledgerEvents(calendar,today,end) {
  const {settings,decisions} = calendar;
  const rows = [];
  const scheduleStart = settings.balanceDate && settings.balanceDate>=dayAfter(today,-7) ? settings.balanceDate : today;
  for (const entry of settings.entries) {
    for (const date of scheduleDays(entry,scheduleStart,end)) {
      if ((entry.clearedThrough && date<=entry.clearedThrough) || entry.skipped.includes(date)) continue;
      if (entry.kind==='income' && (!entry.reliable || date<today)) continue;
      rows.push({id:entry.id,label:entry.label,source:'schedule',sourceDate:date,date:date<today?today:date,
        amount:entry.kind==='income'?entry.amount:-entry.amount,flexible:entry.flexible});
    }
  }
  for (const decision of decisions) {
    for (const payment of decision.payments) {
      addPosted(rows,payment,decision.label,'payment',today,end,settings.balanceDate,-payment.amount);
    }
    if (decision.status!=='scheduled' || decision.date>end) continue;
    const remaining = remainingFor(decision);
    if (remaining>0) rows.push({id:decision.id,label:decision.label,source:'decision',sourceDate:decision.date,
      date:decision.date<today?today:decision.date,amount:-remaining,flexible:decision.flexible});
  }
  for(const claim of calendar.claims??[]) {
    addPosted(rows,claim,claim.label,'claim-expense',today,end,settings.balanceDate,-claim.amount);
    for(const receipt of claim.receipts) {
      addPosted(rows,receipt,claim.label,'claim-credit',today,end,settings.balanceDate,receipt.amount);
    }
  }
  return rows;
}

function cashIssues(settings,today) {
  const issues = [];
  if (settings.balance===null || !settings.balanceDate) issues.push('balance-missing');
  if (settings.balanceDate && settings.balanceDate<dayAfter(today,-7)) issues.push('balance-old');
  if (settings.reserve===null) issues.push('reserve-missing');
  if (!settings.confirmed) issues.push('schedule-unconfirmed');
  return issues;
}

function compute(rows,opening,reserve,today) {
  if (opening===null) return {rows,minimum:null,minimumDate:null,breach:null,endBalance:null};
  let balance = opening, minimum = opening, minimumDate = today, breach = reserve!==null && opening<reserve ? today : null;
  let breachEvent=null;
  const sorted = rows.toSorted((a,b)=>a.date.localeCompare(b.date) || a.amount-b.amount ||
    a.source.localeCompare(b.source) || a.id.localeCompare(b.id));
  const calculated = sorted.map(row=>{
    balance += row.amount;
    if (balance<minimum) { minimum=balance; minimumDate=row.date; }
    if (!breach && reserve!==null && balance<reserve) {
      breach=row.date;
      breachEvent={label:row.label,shortfall:reserve-balance};
    }
    return {...row,balance};
  });
  return {rows:calculated,minimum,minimumDate,breach,breachEvent,endBalance:balance};
}

export function cashProjection(calendar,today,purchase=null,through=null) {
  const {settings} = calendar;
  const horizon = dayAfter(cashDate(today),44);
  const end=through&&cashDate(through)>=today&&through<horizon?through:horizon;
  const rows = ledgerEvents(calendar,today,end);
  if (purchase) rows.push({id:'purchase',label:purchase.label,source:'proposal',sourceDate:purchase.date,
    date:purchase.date,amount:-purchase.amount,flexible:false});
  return {
    today,end,opening:settings.balance,reserve:settings.reserve,issues:cashIssues(settings,today),income:upcomingIncome(calendar,today,end),
    ...compute(rows,settings.balance,settings.reserve,today),
  };
}

function roomOn(base,date) {
  let balance = base.opening, lowest = null;
  for (const row of base.rows) {
    if (row.date<date) { balance=row.balance; continue; }
    lowest = Math.min(lowest??balance,row.balance);
  }
  return Math.max(0,(lowest??balance)-base.reserve);
}

export function comparePurchase(calendar,today,input,through=null) {
  const date = cashDate(input?.date);
  const amount = cashAmount(input?.amount,{positive:true});
  const label = cashLabel(input?.label);
  const base = cashProjection(calendar,today,null,through);
  if (date<today || date>base.end) throw new CashCalendarError('Pilih tanggal dalam kalender 45 hari ini.');
  const proposal = cashProjection(calendar,today,{date,amount,label},through);
  const ready = base.issues.length===0;
  const limit = ready ? roomOn(base,date) : null;
  let alternative = null;
  if (ready && proposal.breach && !base.breach) {
    for (let option=dayAfter(date); option<=base.end; option=dayAfter(option)) {
      if (roomOn(base,option)>=amount) { alternative=option; break; }
    }
  }
  return {ready,limit,alternative,base,proposal};
}

export function simulatedCashCalendar(calendar,today,scenario) {
  if(scenario.payday&&cashDate(scenario.payday)<today)throw new CashCalendarError('Pilih gajian mulai hari ini.');
  if(scenario.income!=null&&!scenario.payday)throw new CashCalendarError('Isi tanggal untuk pemasukan simulasi.');
  const entries=scenario.income==null?calendar.settings.entries:
    [...calendar.settings.entries.filter(row=>row.kind!=='income'),{
      id:'trial-payday',label:'Gaji dalam simulasi',kind:'income',recurrence:'once',date:scenario.payday,
      amount:cashAmount(scenario.income,{positive:true}),reliable:scenario.reliable===true,flexible:false,skipped:[],clearedThrough:null,
    }];
  return {...calendar,settings:{...calendar.settings,
    ...(scenario.balance!=null?{balance:cashAmount(scenario.balance,{signed:true}),balanceDate:today}:{}),
    reserve:cashAmount(scenario.reserve??null,{optional:true}),confirmed:scenario.confirmed===true,entries,
  }};
}

function deferEvent(calendar,row) {
  if (row.source==='schedule') {
    return {...calendar,settings:{...calendar.settings,entries:calendar.settings.entries.map(entry=>
      entry.id===row.id?{...entry,skipped:[...entry.skipped,row.sourceDate]}:entry)}};
  }
  return {...calendar,decisions:calendar.decisions.map(decision=>
    decision.id===row.id?{...decision,status:'paused'}:decision)};
}

export function cashRecovery(calendar,today) {
  const before = cashProjection(calendar,today);
  if (before.issues.length || !before.breach) return null;
  const choices = [];
  let state = calendar;
  let after = before;
  for (let step=0; step<3 && after.breach; step++) {
    const candidates = after.rows.filter(row=>row.flexible && row.date<=after.breach);
    const pick = candidates.toSorted((a,b)=>a.amount-b.amount || a.date.localeCompare(b.date))[0];
    if (!pick) break;
    choices.push(pick);
    state = deferEvent(state,pick);
    after = cashProjection(state,today);
  }
  return choices.length && !after.breach ? {state,choices,before,after} : null;
}
