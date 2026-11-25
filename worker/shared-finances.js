import {CashCalendarError,jakartaDate} from '../domain/cash-calendar.js';
import {updateContributions} from '../domain/shared-contributions.js';
import {requireValue,text} from '../domain/preview/values.js';
import {failure,success,validRevision} from './account-vault.js';
import {hash,randomToken,seal,unseal} from './crypto.js';

const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const roomPattern=/^[a-f0-9-]{36}$/i;
const fields='id,owner_hash,partner_hash,active,invite_hash,invite_email_hash,expires_at,version,nonce,ciphertext';
const changed=failure(409,'Patungan berubah di perangkat lain. Muat ulang usulan.','shared_changed');
const unavailable=failure(404,'Ruang patungan tidak tersedia untuk akun ini.');
const staleInvite=failure(422,'Undangan belum bisa diterima. Masuk dengan email yang diundang atau minta tautan baru.');
const forbidden=failure(403,'Akun ini tidak bisa menjalankan tindakan tersebut.');

export function contactHash(key,email) {
  const normalized=text(email,254).toLowerCase();
  requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized),'Isi alamat email anggota yang valid.');
  return hash(key,'verified-email:'+normalized);
}

function actorFor(row,identity) {
  return row.owner_hash===identity?'owner':'partner';
}

function publicRoom(row,state,identity,now) {
  return {id:row.id,revision:row.version,active:row.active===1,hasPartner:Boolean(row.partner_hash),
    role:actorFor(row,identity),inviteExpires:row.expires_at>now?row.expires_at:null,
    label:state.label,proposals:state.proposals,bills:state.bills??[]};
}

function readRoom(db,id,identity) {
  return db.prepare(`SELECT ${fields} FROM shared_finances WHERE id=? AND (owner_hash=? OR partner_hash=?)`)
    .bind(id,identity,identity).first();
}

function decryptRoom(keys,row) {
  return unseal(keys.data,row,'shared-finance:'+row.id);
}

async function createRoom(db,keys,identity,now,action) {
  const state={label:text(action.label),proposals:[],bills:[],requests:[]};
  const id=crypto.randomUUID();
  const encrypted=await seal(keys.data,state,1,'shared-finance:'+id);
  const insertion=await db.prepare('INSERT OR IGNORE INTO shared_finances (id,owner_hash,version,nonce,ciphertext,updated_at) VALUES(?,?,1,?,?,?)')
    .bind(id,identity,encrypted.nonce,encrypted.ciphertext,now).run();
  if(insertion.meta.changes!==1)return failure(409,'Masih ada ruang aktif yang kamu kelola. Muat ulang daftar patungan.','shared_changed');
  const row={id,owner_hash:identity,version:1,active:1};
  return success({room:publicRoom(row,state,identity,now)});
}

async function changeRoom(db,keys,identity,now,command) {
  if(!roomPattern.test(command.room??'')||!validRevision(command))return failure(400,'Permintaan patungan tidak valid.');
  const row=await readRoom(db,command.room,identity);
  if(!row)return unavailable;
  const state=await decryptRoom(keys,row);
  if(state.requests.includes(command.requestId))return success({room:publicRoom(row,state,identity,now)});
  if(row.version!==command.revision)return changed;
  if(row.active!==1)return failure(422,'Ruang ini sudah diarsipkan.');
  const actor=actorFor(row,identity), action=command.action;
  const type=action?.type;
  let partner=row.partner_hash, active=row.active, invite=row.invite_hash,
    invitedContact=row.invite_email_hash, expiry=row.expires_at, token=null;
  if(type==='invite'||type==='cancel-invite') {
    if(actor!=='owner'||partner)return forbidden;
    token=type==='invite'?randomToken():null;
    invitedContact=token?await contactHash(keys.auth,action.email):null;
    invite=token?await hash(keys.auth,'shared-invite:'+token):null;
    expiry=token?now+86400:null;
  } else if(type==='archive') {
    if(action.confirmed!==true)return failure(422,'Konfirmasi pengarsipan ruang patungan.');
    active=0;partner=null;invite=null;invitedContact=null;expiry=null;
  } else {
    if(type==='record'&&!partner)return failure(422,'Anggota kedua perlu masuk sebelum setoran dicatat.');
    if(type==='bill-repay'&&!partner)return failure(422,'Undang anggota kedua sebelum mencatat pembayaran antaranggota.');
    updateContributions(state,action,actor,jakartaDate(new Date(now*1000)));
  }
  state.requests=[...state.requests,command.requestId].slice(-120);
  if(new TextEncoder().encode(JSON.stringify(state)).byteLength>850_000)return failure(413,'Ruang patungan mencapai kapasitas pilot.');
  const version=row.version+1;
  const encrypted=await seal(keys.data,state,version,'shared-finance:'+row.id);
  const ending=await db.prepare(`UPDATE shared_finances SET partner_hash=?,active=?,invite_hash=?,invite_email_hash=?,expires_at=?,
    version=?,nonce=?,ciphertext=?,updated_at=? WHERE id=? AND version=? AND (owner_hash=? OR partner_hash=?)`)
    .bind(partner,active,invite,invitedContact,expiry,version,encrypted.nonce,encrypted.ciphertext,now,row.id,row.version,identity,identity).run();
  if(ending.meta.changes!==1) {
    const latest=await readRoom(db,row.id,identity);
    if(!latest)return unavailable;
    const saved=await decryptRoom(keys,latest);
    return saved.requests.includes(command.requestId)?success({room:publicRoom(latest,saved,identity,now)}):changed;
  }
  if(type==='archive'&&actor==='partner')return success({left:row.id});
  const next={...row,partner_hash:partner,active,invite_hash:invite,expires_at:expiry,version};
  return success({room:publicRoom(next,state,identity,now),...(token?{inviteToken:token}:{})});
}

async function joinRoom(db,keys,identity,now,action) {
  if(typeof action.token!=='string'||!tokenPattern.test(action.token))return staleInvite;
  const verifiedContact=await db.prepare('SELECT email_hash FROM verified_identity_contacts WHERE identity_hash=?').bind(identity).first('email_hash');
  if(!verifiedContact)return failure(403,'Masuk ulang untuk memverifikasi email undangan.');
  const hashed=await hash(keys.auth,'shared-invite:'+action.token);
  const row=await db.prepare(`SELECT ${fields} FROM shared_finances
    WHERE invite_hash=? AND invite_email_hash=? AND expires_at>? AND active=1 AND partner_hash IS NULL AND owner_hash<>?`)
    .bind(hashed,verifiedContact,now,identity).first();
  if(!row)return staleInvite;
  const state=await decryptRoom(keys,row);
  const version=row.version+1;
  const encrypted=await seal(keys.data,state,version,'shared-finance:'+row.id);
  const update=await db.prepare(`UPDATE shared_finances SET partner_hash=?,invite_hash=NULL,invite_email_hash=NULL,expires_at=NULL,
    version=?,nonce=?,ciphertext=?,updated_at=?
    WHERE id=? AND version=? AND invite_hash=? AND expires_at>? AND partner_hash IS NULL AND active=1`)
    .bind(identity,version,encrypted.nonce,encrypted.ciphertext,now,row.id,row.version,hashed,now).run();
  if(update.meta.changes!==1)return changed;
  return success({room:publicRoom({...row,partner_hash:identity,expires_at:null,version},state,identity,now)});
}

export async function sharedFinances(db,keys,identity,now,command) {
  if(command===undefined) {
    const {results:rows}=await db.prepare(`SELECT ${fields} FROM shared_finances
      WHERE owner_hash=? OR partner_hash=? ORDER BY active DESC,updated_at DESC LIMIT 15`)
      .bind(identity,identity).all();
    const rooms=await Promise.all(rows.map(async row=>publicRoom(row,await decryptRoom(keys,row),identity,now)));
    return success({rooms,today:jakartaDate(new Date(now*1000))});
  }
  try {
    if(command.action?.type==='create')return await createRoom(db,keys,identity,now,command.action);
    if(command.action?.type==='join')return await joinRoom(db,keys,identity,now,command.action);
    return await changeRoom(db,keys,identity,now,command);
  } catch(error) {
    if(!(error instanceof RangeError || error instanceof CashCalendarError))throw error;
    return failure(422,error.message);
  }
}
