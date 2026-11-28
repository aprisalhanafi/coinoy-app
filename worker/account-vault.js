import {CashCalendarError,jakartaDate} from '../domain/cash-calendar.js';
import {seal,unseal} from './crypto.js';

export const operationId=/^[a-z0-9-]{16,64}$/i;
export const success=body=>({status:200,body});
export const failure=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});

export function validRevision(command) {
  return Number.isSafeInteger(command.revision) && command.revision>=0 &&
    typeof command.requestId==='string' && operationId.test(command.requestId);
}

export function accountVault({table,namespace,initial,apply,invalid,conflict,capacity,relatedWrites,normalize=state=>state}) {
  // Table and namespace come from fixed Worker modules.
  async function read(db,key,account,today) {
    const row=await db.prepare(`SELECT version,nonce,ciphertext FROM ${table} WHERE account_hash=?`).bind(account).first();
    const value=row?await unseal(key,row,namespace+':'+account):{state:initial(today),requests:[]};
    // Older saved states are brought up to the current shape on read; the change is stored with the next write.
    return {revision:row?.version??0,...value,state:normalize(value.state)};
  }

  return async function accountRequest(db,key,account,now,command,context) {
    const today=jakartaDate(new Date(now*1000));
    const current=await read(db,key,account,today);
    const response=({state,revision})=>success({state,today,revision});
    if(command===undefined)return response(current);
    if(!validRevision(command))return failure(400,invalid);
    if(current.requests.includes(command.requestId))return response(current);
    if(current.revision!==command.revision)return conflict;
    let state;
    try {state=apply(current.state,command.action,today,context);}
    catch(error) {
      if(!(error instanceof RangeError || error instanceof CashCalendarError))throw error;
      return failure(422,error.message);
    }
    if(state===current.state)return response(current);
    const revision=current.revision+1;
    const value={state,requests:[...current.requests,command.requestId].slice(-96)};
    if(new TextEncoder().encode(JSON.stringify(value)).byteLength>950_000)return failure(413,capacity);
    const encrypted=await seal(key,value,revision,namespace+':'+account);
    const write=current.revision===0
      ? await db.prepare(`INSERT OR IGNORE INTO ${table} (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)`)
        .bind(account,revision,encrypted.nonce,encrypted.ciphertext,now)
      : await db.prepare(`UPDATE ${table} SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE account_hash=? AND version=?`)
        .bind(revision,encrypted.nonce,encrypted.ciphertext,now,account,current.revision);
    const extra=await relatedWrites?.({db,key,account,action:command.action,state,nonce:encrypted.nonce});
    const update=extra?.length?(await db.batch([write,...extra]))[0]:await write.run();
    if(update.meta.changes===1)return response({state,revision});
    const latest=await read(db,key,account,today);
    return latest.requests.includes(command.requestId)?response(latest):conflict;
  };
}
