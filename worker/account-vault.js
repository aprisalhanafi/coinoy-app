import {CashCalendarError,jakartaDate} from '../domain/cash-calendar.js';
import {seal,sealPacked,unseal} from './crypto.js';

export const operationId=/^[a-z0-9-]{16,64}$/i;
export const success=body=>({status:200,body});
export const failure=(status,error,code)=>({status,body:{error,...(code?{code}:{})}});

// Plain JSON limit for single-row vaults (unchanged), and the encrypted size limit for compressed rows, both well
// inside D1's 2 MB row limit.
export const plainLimit=950_000;
export const rowLimit=1_500_000;

export function validRevision(command) {
  return Number.isSafeInteger(command.revision) && command.revision>=0 &&
    typeof command.requestId==='string' && operationId.test(command.requestId);
}

// `parts` (optional) stores a large list outside the main row, one encrypted and compressed row per group (for the
// personal ledger: one per month of transactions). Only the groups that changed are written again, so neither the
// size of the history nor a single write is bounded by one row. Part rows are keyed by their random nonce and the
// main row points at the current nonce of each part, so a write that loses the race only adds rows nobody points at;
// the next successful write removes them.
export function accountVault({table,namespace,initial,apply,invalid,conflict,capacity,relatedWrites,normalize=state=>state,parts}) {
  const partTable=table+'_parts';
  const partSpace=(account,name)=>namespace+':'+account+':part:'+name;

  async function read(db,key,account,today) {
    const row=await db.prepare(`SELECT version,nonce,ciphertext FROM ${table} WHERE account_hash=?`).bind(account).first();
    const value=row?await unseal(key,row,namespace+':'+account):{state:initial(today),requests:[]};
    let state=value.state;
    if(parts&&value.parts) {
      const wanted=Object.entries(value.parts);
      const rows=wanted.length?(await db.prepare(`SELECT part,version,nonce,ciphertext FROM ${partTable} WHERE account_hash=?`)
        .bind(account).all()).results:[];
      const chunks={};
      for(const [name,revision] of wanted) { // revision here is the nonce the main row points at
        const part=rows.find(item=>item.part===name&&item.nonce===revision);
        if(!part)throw new Error('Stored part missing');
        chunks[name]=await unseal(key,part,partSpace(account,name));
      }
      state=parts.join(state,chunks,value.order);
    }
    // Older saved states are brought up to the current shape on read; the change is stored with the next write.
    return {revision:row?.version??0,...value,state:normalize(state),stored:value.parts??null};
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
    const requests=[...current.requests,command.requestId].slice(-96);
    const writes=[];
    let value={state,requests};
    if(parts) {
      const {head,chunks,order}=parts.split(state);
      const before=current.stored?parts.split(current.state).chunks:{};
      const pointers={};
      for(const [name,chunk] of Object.entries(chunks)) {
        const unchanged=current.stored?.[name]!==undefined&&JSON.stringify(before[name])===JSON.stringify(chunk);
        if(unchanged) { pointers[name]=current.stored[name]; continue; }
        const sealed=await sealPacked(key,chunk,revision,partSpace(account,name));
        if(sealed.ciphertext.length>rowLimit)return failure(413,capacity);
        pointers[name]=sealed.nonce;
        writes.push(db.prepare(`INSERT INTO ${partTable} (account_hash,part,version,nonce,ciphertext) VALUES (?,?,?,?,?)`)
          .bind(account,name,revision,sealed.nonce,sealed.ciphertext));
      }
      value={state:head,requests,parts:pointers,order};
    }
    if(!parts&&new TextEncoder().encode(JSON.stringify(value)).byteLength>plainLimit)return failure(413,capacity);
    const encrypted=await (parts?sealPacked:seal)(key,value,revision,namespace+':'+account);
    if(encrypted.ciphertext.length>rowLimit)return failure(413,capacity);
    const write=current.revision===0
      ? db.prepare(`INSERT OR IGNORE INTO ${table} (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)`)
        .bind(account,revision,encrypted.nonce,encrypted.ciphertext,now)
      : db.prepare(`UPDATE ${table} SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE account_hash=? AND version=?`)
        .bind(revision,encrypted.nonce,encrypted.ciphertext,now,account,current.revision);
    const extra=await relatedWrites?.({db,key,account,action:command.action,state,nonce:encrypted.nonce});
    // Parts first: if the main row loses the race, the batch still commits only rows nobody points at.
    const all=[...writes,write,...(extra??[])];
    const results=all.length>1?await db.batch(all):[await write.run()];
    const update=results[writes.length];
    if(update.meta.changes===1) {
      if(parts) {
        // Only parts written now or dropped now can have rows nobody points at.
        const touched=[...new Set([...Object.keys(value.parts).filter(name=>value.parts[name]!==current.stored?.[name]),
          ...Object.keys(current.stored??{}).filter(name=>!(name in value.parts))])];
        const cleanup=touched.map(name=>db.prepare(`DELETE FROM ${partTable} WHERE account_hash=? AND part=? AND nonce<>?`)
          .bind(account,name,value.parts[name]??''));
        if(cleanup.length)await db.batch(cleanup);
      }
      return response({state,revision});
    }
    const latest=await read(db,key,account,today);
    return latest.requests.includes(command.requestId)?response(latest):conflict;
  };
}
