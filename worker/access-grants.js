import {activity,transactionAmount} from '../domain/preview/ledger.js';
import {dayAfter} from '../domain/cash-calendar.js';
import {cashFromAccounts,personalMonth} from '../domain/personal-ledger.js';
import {project,summarize} from '../domain/finance.js';
import {currencies} from '../domain/preview/values.js';
import {failure,operationId,success} from './account-vault.js';
import {hash,seal,unseal} from './crypto.js';
import {personalLedger} from './personal-ledger.js';

const scopes=new Set(['cash','transactions','plan']);
const secondsPerDay=86_400;
const dailyIssueLimit=20;
const personalPlanRequired='Kunci rencana hanya tersedia di mode Pribadi untuk satu akun.';
const denied=failure(401,'Kunci baca tidak valid atau sudah kedaluwarsa.');
const fields='id,label_nonce,label_ciphertext,scope,issued_at,expires_at,revoked_at';
const labelContext=(account,id)=>'read-access-label:'+account+':'+id;

async function publicGrant(key,account,row) {
  const {label}=await unseal(key,{version:1,nonce:row.label_nonce,ciphertext:row.label_ciphertext},labelContext(account,row.id));
  return {id:row.id,label,scope:row.scope,issued:row.issued_at,expires:row.expires_at,revoked:row.revoked_at};
}

async function personalPlan(db,space,account,loadPlan) {
  const identities=await db.prepare('SELECT COUNT(*) AS total FROM login_identities WHERE space_id=?').bind(space).first('total');
  if(identities!==1)return null;
  const shared=await db.prepare(`SELECT id FROM shared_finances WHERE active=1 AND partner_hash IS NOT NULL
    AND (owner_hash=? OR partner_hash=?) LIMIT 1`).bind(account,account).first('id');
  if(shared)return null;
  const record=await loadPlan(space);
  return record.state.joint.mode==='solo'?record:null;
}

export async function accessGrants(db,keys,session,now,command,loadPlan) {
  const account=session.identity_hash;
  const ownPlan=async()=>session.role==='owner'&&Boolean(await personalPlan(db,session.space_id,account,loadPlan));
  if(!command) {
    const {results}=await db.prepare(`SELECT ${fields} FROM account_read_grants
      WHERE account_hash=? ORDER BY issued_at DESC LIMIT 20`).bind(account).all();
    const grants=await Promise.all(results.map(row=>publicGrant(keys.data,account,row)));
    return success({grants,planAvailable:await ownPlan()});
  }
  if(command.type==='revoke') {
    const write=await db.prepare('UPDATE account_read_grants SET revoked_at=COALESCE(revoked_at,?) WHERE account_hash=? AND id=?')
      .bind(now,account,command.id??'').run();
    return write.meta.changes===1?success({revoked:command.id}):failure(404,'Akses baca tidak tersedia.');
  }
  const label=typeof command.label==='string'?command.label.trim():'';
  if(command.type!=='issue'||command.confirmed!==true||!label||label.length>70||!scopes.has(command.scope)||
    ![1,7,30].includes(command.days)||!operationId.test(command.id??''))
    return failure(422,'Lengkapi nama, cakupan, masa berlaku, dan konfirmasi akses.');
  if(command.scope==='plan'&&!await ownPlan())return failure(403,personalPlanRequired);
  const keyMaterial=await hash(keys.auth,'read-grant:'+account+':'+command.id);
  const token='coinoy_'+keyMaterial;
  const digest=await hash(keys.auth,'read-token:'+token);
  const boxed=await seal(keys.data,{label},1,labelContext(account,command.id));
  // An operation can be retried without minting a second key. Expired and revoked keys stay closed.
  const lifetime=command.days*secondsPerDay;
  const issuedSince=now-secondsPerDay;
  await db.prepare(`INSERT OR IGNORE INTO account_read_grants(id,account_hash,token_hash,label_nonce,label_ciphertext,scope,issued_at,expires_at)
    SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM account_read_grants
      WHERE account_hash=? AND revoked_at IS NULL AND expires_at>?)<5
    AND (SELECT COUNT(*) FROM account_read_grants WHERE account_hash=? AND issued_at>?)<?`)
    .bind(command.id,account,digest,boxed.nonce,boxed.ciphertext,command.scope,now,now+lifetime,
      account,now,account,issuedSince,dailyIssueLimit).run();
  const row=await db.prepare(`SELECT ${fields} FROM account_read_grants WHERE account_hash=? AND id=?`).bind(account,command.id).first();
  if(!row) {
    const issued=await db.prepare('SELECT COUNT(*) AS total FROM account_read_grants WHERE account_hash=? AND issued_at>?')
      .bind(account,issuedSince).first('total');
    if(issued>=dailyIssueLimit)return failure(429,'Batas pembuatan kunci baca sudah tercapai. Gunakan kunci yang masih aktif atau coba lagi nanti.');
    return failure(422,'Cabut salah satu dari lima akses aktif sebelum membuat akses baru.');
  }
  const grant=await publicGrant(keys.data,account,row);
  if(row.revoked_at||row.expires_at<=now||row.scope!==command.scope||grant.label!==label||row.expires_at-row.issued_at!==lifetime)
    return failure(409,'Permintaan akses ini sudah berubah. Buat akses baru jika diperlukan.');
  return success({grant,token});
}

export async function authorizedFinancialRead(env,keys,req,now,loadPlan) {
  const token=req.headers.get('Authorization')?.match(/^Bearer (coinoy_[A-Za-z0-9_-]{43})$/)?.[1];
  if(!token)return denied;
  const digest=await hash(keys.auth,'read-token:'+token);
  if(env.ENTRY_LIMIT) {
    const client=await hash(keys.auth,'read-ip:'+(req.headers.get('CF-Connecting-IP')??'local'));
    const {success:allowed}=await env.ENTRY_LIMIT.limit({key:client});
    if(!allowed)return failure(429,'Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar, lalu coba lagi.');
  }
  const row=await env.DB.prepare(`SELECT g.account_hash,g.scope,i.space_id FROM account_read_grants g
    JOIN login_identities i ON i.identity_hash=g.account_hash
    WHERE g.token_hash=? AND g.revoked_at IS NULL AND g.expires_at>?`).bind(digest,now).first();
  if(!row)return denied;
  if(row.scope==='plan') {
    const record=await personalPlan(env.DB,row.space_id,row.account_hash,loadPlan);
    if(!record)return denied;
    const plan=summarize(record.state,'owner');
    const projection=plan.configured?project(plan):null;
    return success({version:1,scope:'plan',revision:record.revision,
      planned:{income:plan.income,expenses:plan.configured?plan.committed:null,savings:plan.contribution},
      targetMonths:projection?.firstHit??null});
  }
  const {body:result}=await personalLedger(env.DB,keys.data,row.account_hash,now);
  const ledger=result.state.ledger;
  if(row.scope==='cash') {
    const snapshot=cashFromAccounts(ledger), month=result.today.slice(0,7);
    const actual=personalMonth(ledger,month,result.today);
    return success({version:1,scope:'cash',date:result.today,currency:'IDR',availableCash:snapshot?.amount??null,
      currentMonth:{month,income:actual.hasIncome?actual.income:null,expenses:actual.hasExpense?actual.expense:null}});
  }
  const from=dayAfter(result.today,-30);
  return success({version:1,scope:'transactions',from,to:result.today,transactions:activity(ledger,{from,to:result.today})
    .map(item=>({date:item.date,kind:item.kind,pending:item.pending,currency:item.currency,
      amount:item.amount/currencies[item.currency],amountIdr:transactionAmount(item),category:item.category}))});
}
