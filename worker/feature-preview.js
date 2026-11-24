import {CashCalendarError,jakartaDate} from '../domain/cash-calendar.js';
import {applyPreview,samplePreview} from '../domain/preview/model.js';
import {seal,unseal} from './crypto.js';

const requestId=/^[a-z0-9-]{16,64}$/i;
const conflict={status:409,body:{error:'Ruang Uji berubah di perangkat lain. Muat ulang data untuk melanjutkan.',code:'preview_changed'}};

async function read(db,key,account,today) {
  const row=await db.prepare('SELECT version,nonce,ciphertext FROM feature_previews WHERE account_hash=?').bind(account).first();
  const value=row ? await unseal(key,row,'feature-preview:'+account) : {state:samplePreview(today),requests:[]};
  return {revision:row?.version??0,...value};
}

export async function featurePreview(db,key,account,epoch,command) {
  const today=jakartaDate(new Date(epoch*1000));
  const current=await read(db,key,account,today);
  const result=({state,revision})=>({status:200,body:{state,today,revision}});
  if(command===undefined)return result(current);
  if(!Number.isSafeInteger(command.revision) || command.revision<0 ||
      typeof command.requestId!=='string' || !requestId.test(command.requestId)) {
    return {status:400,body:{error:'Permintaan Ruang Uji tidak valid.'}};
  }
  if(current.requests.includes(command.requestId))return result(current);
  if(current.revision!==command.revision)return conflict;
  let state;
  try {state=applyPreview(current.state,command.action,today);}
  catch(error) {
    if(!(error instanceof RangeError || error instanceof CashCalendarError))throw error;
    return {status:422,body:{error:error.message}};
  }
  const revision=current.revision+1;
  const value={state,requests:[...current.requests,command.requestId].slice(-96)};
  if(new TextEncoder().encode(JSON.stringify(value)).byteLength>950_000) {
    return {status:413,body:{error:'Ruang Uji mencapai kapasitas penyimpanan. Kurangi berkas yang tidak dipakai.'}};
  }
  const encrypted=await seal(key,value,revision,'feature-preview:'+account);
  const update=current.revision===0
    ? await db.prepare('INSERT OR IGNORE INTO feature_previews VALUES (?,?,?,?,?)').bind(account,revision,encrypted.nonce,encrypted.ciphertext,epoch).run()
    : await db.prepare('UPDATE feature_previews SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE account_hash=? AND version=?')
      .bind(revision,encrypted.nonce,encrypted.ciphertext,epoch,account,current.revision).run();
  if(update.meta.changes===1) return result({state,revision});
  const latest=await read(db,key,account,today);
  return latest.requests.includes(command.requestId) ? result(latest) : conflict;
}
