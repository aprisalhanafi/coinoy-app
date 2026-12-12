import {CashCalendarError,jakartaDate} from '../domain/cash-calendar.js';
import {updateContributions} from '../domain/shared-contributions.js';
import {normalizeSharingFields,sharedPlanFields} from '../domain/collaboration-sharing.js';
import {integer,requireValue,text} from '../domain/preview/values.js';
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

const roles=['owner','partner'];
const requestedMode=state=>state.modePreference==='combined'?'combined':'shared';
const combinedReady=(row,state)=>Boolean(row.active===1&&row.partner_hash&&requestedMode(state)==='combined'&&
  roles.every(role=>state.combinedConsent?.[role]));

function publicRoom(row,state,identity,now) {
  const role=actorFor(row,identity);
  return {id:row.id,revision:row.version,active:row.active===1,hasPartner:Boolean(row.partner_hash),
    role,mode:combinedReady(row,state)?'combined':'shared',requestedMode:requestedMode(state),
    approvedCombined:Boolean(state.combinedConsent?.[role]),inviteExpires:row.expires_at>now?row.expires_at:null,
    label:state.label,proposals:state.proposals,bills:state.bills??[]};
}

async function viewRoom(row,state,identity,now,readPlan) {
  const room=publicRoom(row,state,identity,now);
  if(!room.active||!room.hasPartner||!readPlan)return room;
  const grants=state.sharing??{};
  const slots=await Promise.all(roles.map(async role=>{
    const grant=grants[role],subject=role==='owner'?row.owner_hash:row.partner_hash;
    if(!grant?.fields.length)return [role,{}];
    const plan=await readPlan(subject,grant);
    return [role,plan?sharedPlanFields(plan,grant.planRole,grant.fields):{}];
  }));
  const combined=room.mode==='combined'?await Promise.all(roles.map(async role=>{
    const plan=await readPlan(role==='owner'?row.owner_hash:row.partner_hash,state.combinedConsent[role]);
    return plan?.members[state.combinedConsent[role].planRole]?.income??null;
  })):null;
  return {...room,mySharing:grants[room.role]?.fields??[],sharedPlan:Object.fromEntries(slots),
    household:combined?{income:combined.every(Number.isFinite)?combined[0]+combined[1]:null,
      incomes:combined,monthlyBudget:state.monthlyBudget??null}:null};
}

function readRoom(db,id,identity) {
  return db.prepare(`SELECT ${fields} FROM shared_finances WHERE id=? AND (owner_hash=? OR partner_hash=?)`)
    .bind(id,identity,identity).first();
}

function decryptRoom(keys,row) {
  return unseal(keys.data,row,'shared-finance:'+row.id);
}

async function createRoom(db,keys,identity,now,action) {
  const state={label:text(action.label),modePreference:requestedMode({modePreference:action.mode}),proposals:[],bills:[],requests:[]};
  const id=crypto.randomUUID();
  const invite=action.email?await prepareInvite(db,keys,identity,now,action.email):null;
  const encrypted=await seal(keys.data,state,1,'shared-finance:'+id);
  const insertion=await db.prepare(`INSERT OR IGNORE INTO shared_finances
    (id,owner_hash,invite_hash,invite_email_hash,expires_at,version,nonce,ciphertext,updated_at) VALUES(?,?,?,?,?,1,?,?,?)`)
    .bind(id,identity,invite?.hash??null,invite?.email??null,invite?.expiry??null,encrypted.nonce,encrypted.ciphertext,now).run();
  if(insertion.meta.changes!==1)return failure(409,'Masih ada ruang aktif yang kamu kelola. Muat ulang daftar patungan.','shared_changed');
  const row={id,owner_hash:identity,version:1,active:1,expires_at:invite?.expiry};
  return success({room:publicRoom(row,state,identity,now),...(invite?{inviteToken:invite.token}:{})});
}

async function prepareInvite(db,keys,identity,now,email) {
  const contact=await contactHash(keys.auth,email);
  const own=await db.prepare('SELECT email_hash FROM verified_identity_contacts WHERE identity_hash=?').bind(identity).first('email_hash');
  requireValue(contact!==own,'Pakai email akun lain untuk mengirim undangan.');
  const token=randomToken();
  return {token,email:contact,hash:await hash(keys.auth,'shared-invite:'+token),expiry:now+86400};
}

async function changeRoom(db,keys,identity,now,command,context) {
  if(!roomPattern.test(command.room??'')||!validRevision(command))return failure(400,'Permintaan patungan tidak valid.');
  const row=await readRoom(db,command.room,identity);
  if(!row)return unavailable;
  const state=await decryptRoom(keys,row);
  const view=(current,saved)=>viewRoom(current,saved,identity,now,context?.readPlan);
  if(state.requests.includes(command.requestId))return success({room:await view(row,state)});
  if(row.version!==command.revision)return changed;
  if(row.active!==1)return failure(422,'Ruang ini sudah diarsipkan.');
  const actor=actorFor(row,identity), action=command.action;
  const type=action?.type;
  let partner=row.partner_hash, active=row.active, invite=row.invite_hash,
    invitedContact=row.invite_email_hash, expiry=row.expires_at, token=null;
  if(type==='invite'||type==='cancel-invite') {
    if(actor!=='owner'||partner)return forbidden;
    const prepared=type==='invite'?await prepareInvite(db,keys,identity,now,action.email):null;
    token=prepared?.token??null;
    invitedContact=prepared?.email??null;
    invite=prepared?.hash??null;
    expiry=prepared?.expiry??null;
  } else if(type==='share-plan') {
    if(!partner||!context?.space||!['owner','partner'].includes(context.planRole))return forbidden;
    const selected=normalizeSharingFields(action.fields);
    state.sharing={...state.sharing,[actor]:{fields:selected,space:context.space,planRole:context.planRole}};
  } else if(type==='approve-combined'||type==='use-shared'||type==='combined-budget') {
    if(!partner||!context?.space||!['owner','partner'].includes(context.planRole))return forbidden;
    if(type==='approve-combined') {
      state.modePreference='combined';
      state.combinedConsent={...state.combinedConsent,[actor]:{space:context.space,planRole:context.planRole}};
    } else if(type==='use-shared') {
      state.modePreference='shared';
      delete state.combinedConsent;
    } else {
      if(!combinedReady(row,state))return forbidden;
      state.monthlyBudget=integer(action.amount);
    }
  } else if(type==='archive') {
    if(action.confirmed!==true)return failure(422,'Konfirmasi pengarsipan ruang patungan.');
    active=0;partner=null;invite=null;invitedContact=null;expiry=null;
    delete state.sharing;
    delete state.combinedConsent;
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
    return saved.requests.includes(command.requestId)?success({room:await view(latest,saved)}):changed;
  }
  if(type==='archive'&&actor==='partner')return success({left:row.id});
  const next={...row,partner_hash:partner,active,invite_hash:invite,expires_at:expiry,version};
  return success({room:await view(next,state),...(token?{inviteToken:token}:{})});
}

const verifiedEmail=(db,identity)=>db.prepare('SELECT email_hash FROM verified_identity_contacts WHERE identity_hash=?').bind(identity).first('email_hash');

async function pendingInvitations(db,keys,identity,now) {
  const contact=await verifiedEmail(db,identity);
  if(!contact)return [];
  const {results}=await db.prepare(`SELECT ${fields} FROM shared_finances WHERE invite_email_hash=? AND expires_at>?
    AND invite_hash IS NOT NULL AND active=1 AND partner_hash IS NULL AND owner_hash<>? ORDER BY updated_at DESC LIMIT 10`)
    .bind(contact,now,identity).all();
  return await Promise.all(results.map(async row=>{
    const state=await decryptRoom(keys,row);
    return {id:row.id,label:state.label,mode:requestedMode(state),expiresAt:row.expires_at};
  }));
}

async function joinRoom(db,keys,identity,now,action) {
  const fromInbox=action.type==='respond-invite';
  if(fromInbox?!roomPattern.test(action.id??''):typeof action.token!=='string'||!tokenPattern.test(action.token))return staleInvite;
  const verifiedContact=await verifiedEmail(db,identity);
  if(!verifiedContact)return failure(403,'Masuk ulang untuk memverifikasi email undangan.');
  const selector=fromInbox?action.id:await hash(keys.auth,'shared-invite:'+action.token);
  const row=await db.prepare(`SELECT ${fields} FROM shared_finances
    WHERE ${fromInbox?'id':'invite_hash'}=? AND invite_email_hash=? AND expires_at>? AND invite_hash IS NOT NULL
    AND active=1 AND partner_hash IS NULL AND owner_hash<>?`)
    .bind(selector,verifiedContact,now,identity).first();
  if(!row)return staleInvite;
  const decline=fromInbox&&action.decline===true;
  const state=await decryptRoom(keys,row);
  const version=row.version+1;
  const encrypted=await seal(keys.data,state,version,'shared-finance:'+row.id);
  const update=await db.prepare(`UPDATE shared_finances SET partner_hash=?,invite_hash=NULL,invite_email_hash=NULL,expires_at=NULL,
    version=?,nonce=?,ciphertext=?,updated_at=?
    WHERE id=? AND version=? AND invite_hash=? AND expires_at>? AND partner_hash IS NULL AND active=1`)
    .bind(decline?null:identity,version,encrypted.nonce,encrypted.ciphertext,now,row.id,row.version,row.invite_hash,now).run();
  if(update.meta.changes!==1)return changed;
  return success({responded:row.id,...(!decline?{room:publicRoom({...row,partner_hash:identity,expires_at:null,version},state,identity,now)}:{})});
}

export async function sharedFinances(db,keys,identity,now,command,context) {
  if(command===undefined) {
    const invitations=await pendingInvitations(db,keys,identity,now);
    if(context?.invitationsOnly)return success({invitations});
    const {results:rows}=await db.prepare(`SELECT ${fields} FROM shared_finances
      WHERE owner_hash=? OR partner_hash=? ORDER BY active DESC,updated_at DESC LIMIT 15`)
      .bind(identity,identity).all();
    const rooms=await Promise.all(rows.map(async row=>viewRoom(row,await decryptRoom(keys,row),identity,now,context?.readPlan)));
    return success({rooms,invitations,today:jakartaDate(new Date(now*1000))});
  }
  try {
    if(command.action?.type==='create')return await createRoom(db,keys,identity,now,command.action);
    if(['join','respond-invite'].includes(command.action?.type))return await joinRoom(db,keys,identity,now,command.action);
    return await changeRoom(db,keys,identity,now,command,context);
  } catch(error) {
    if(!(error instanceof RangeError || error instanceof CashCalendarError))throw error;
    return failure(422,error.message);
  }
}
