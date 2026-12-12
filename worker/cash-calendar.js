import {CashCalendarError, jakartaDate, newCashCalendar} from '../domain/cash-calendar.js';
import {applyCashAction, cashCalendarResult} from '../domain/cash-decisions.js';
import {withAccountBalance} from '../domain/personal-ledger.js';
import {seal,unseal} from './crypto.js';

const requestId = /^[a-z0-9-]{16,64}$/i;

async function readCalendar(db, key, account, today, initial) {
  const row = await db.prepare('SELECT version,nonce,ciphertext FROM cash_calendars WHERE account_hash=?')
    .bind(account).first();
  if (!row) return {revision:0,data:{calendar:initial(today),requests:[]}};
  return {revision:row.version,data:await unseal(key,row,'cash-calendar:'+account)};
}

export async function purchaseCalendar(db,key,account,today,live) {
  const {revision,data}=await readCalendar(db,key,account,today,newCashCalendar);
  const {calendar}=withAccountBalance(data.calendar,live?await live():null,today);
  return {calendar,calendarRevision:revision};
}

// `live` reads the balance from the person's accounts; when it answers, that balance replaces the typed one.
export async function calendarRequest(db,key,account,now,command,initial=newCashCalendar,live) {
  const today = jakartaDate(new Date(now*1000));
  const current = await readCalendar(db,key,account,today,initial);
  const balance = live ? await live() : null;
  const response = (data,revision)=>{
    const {calendar,source}=withAccountBalance(data.calendar,balance,today);
    return {...cashCalendarResult(calendar,today),revision,balanceSource:source};
  };
  if (command===undefined) return {status:200,body:response(current.data,current.revision)};
  if (!Number.isSafeInteger(command.revision) || command.revision<0 ||
      typeof command.requestId!=='string' || !requestId.test(command.requestId)) {
    return {status:400,body:{error:'Permintaan kalender tidak valid.'}};
  }
  if (current.data.requests.includes(command.requestId)) {
    return {status:200,body:response(current.data,current.revision)};
  }
  const conflict = {status:409,body:{error:'Kalender berubah di perangkat lain. Muat ulang untuk melanjutkan.',code:'calendar_changed'}};
  if (current.revision!==command.revision) return conflict;
  let calendar;
  try {
    calendar = applyCashAction(current.data.calendar,command.action,today);
  } catch(error) {
    if (!(error instanceof CashCalendarError)) throw error;
    return {status:422,body:{error:error.message}};
  }
  const revision = current.revision+1;
  const data = {calendar,requests:[...current.data.requests,command.requestId].slice(-96)};
  const encrypted = await seal(key,data,revision,'cash-calendar:'+account);
  const result = current.revision===0
    ? await db.prepare('INSERT OR IGNORE INTO cash_calendars (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)')
      .bind(account,revision,encrypted.nonce,encrypted.ciphertext,now).run()
    : await db.prepare('UPDATE cash_calendars SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE account_hash=? AND version=?')
      .bind(revision,encrypted.nonce,encrypted.ciphertext,now,account,current.revision).run();
  if (result.meta.changes===1) return {status:200,body:response(data,revision)};
  const latest = await readCalendar(db,key,account,today,initial);
  return latest.data.requests.includes(command.requestId)
    ? {status:200,body:response(latest.data,latest.revision)} : conflict;
}
