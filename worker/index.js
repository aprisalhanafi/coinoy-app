import {answerHelp,helpRequest} from './help.js';
import { validateState, newState, summarize, project, loan, GOALS } from '../domain/finance.js';
import { hash, matches, randomToken, seal, unseal, workerKeys } from './crypto.js';
import { hiddenFrom, mergeFromViewer, mergePersonalPlan, personalPlanView, redactFor } from '../domain/privacy.js';
import { identityConfig, isStagingIdentity, proxyAuthHelper, servesAuthHelper, verifyIdentity } from './identity.js';
import { generateBrief } from './brief.js';
import { guideRequest, readStoryWithAI } from './ai-guide.js';
import { insightAdvice, insightRequest } from './insight-ai.js';
import { nicknameRequest, nicknameSuggestions } from './nickname-ai.js';
import { askRequest, readAskWithAI } from './ask-coinoy.js';
import { answerFinanceChat, financeChatFacts, financeChatRequest, financeChatStream } from './finance-chat.js';
import { maxSpeechBody, parseSpeechAudio, transcribeSpeech } from './speech.js';
import { recordUsage, usageEvent } from './usage.js';
import { reserveAiFeature } from './ai-usage.js';
import { calendarRequest, purchaseCalendar } from './cash-calendar.js';
import { jakartaDate } from '../domain/cash-calendar.js';
import { featurePreview } from './feature-preview.js';
import { sampleCalendar } from '../domain/preview/model.js';
import { accountBalance, personalLedger, postedPayday } from './personal-ledger.js';
import { referenceRates } from './bi-rates.js';
import { contactHash, sharedFinances } from './shared-finances.js';
import { privateAttention, privateDocument, privateWorkspace } from './private-workspace.js';
import { accessGrants, authorizedFinancialRead } from './access-grants.js';
import { accountProfile } from './account-profile.js';
import { profileMessages } from '../domain/account-profile.js';
import { serverTiming,timedEnv } from './timing.js';
import { emailDigestRequest,runDigests } from './email-digest.js';
import { pushRequest,takePending } from './push.js';
import { stagingOrigin,xenditWebhookPath } from '../domain/partner-sandbox.js';
import { recordXenditTestWebhook,verifyXenditTestWebhook } from './partner-sandbox.js';
import {bcaConnectionFor,bcaEmailPath,bcaPushPath,bcaSettings,bcaTransactionRead,bcaWebhook,
  receiveBcaEmail,updateTransactionCategory} from './bca.js';

const SESSION = '__Host-rd-session';
const DEVICE = '__Host-rd-device';
const DEVICE_TTL = 90 * 86400;
const SESSION_TTL = 8 * 3600;
const IDENTITY_SESSION_LIMIT = 12;
const INVITE_TTL = 24 * 3600;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DEVICE_TOKEN = /^(?:v2\.)?[A-Za-z0-9_-]{43}$/;
const PIN = /^[0-9]{6}$/;
const SCOPES = new Set(['owner','partner','joint']);
const WORKSPACE_ROUTES = new Set(['/api/personal-ledger','/api/export','/api/insight-advice','/api/nickname-ideas','/api/ask-coinoy','/api/finance-chat','/api/speech-to-text','/api/usage','/api/shared-finances','/api/private-workspace',
  '/api/workspace-file','/api/read-access','/api/reference-rates','/api/bca','/api/transactions','/api/summary','/api/account-profile','/api/email-digest','/api/push']);
const ENTRY_ROUTES = new Set([
  'POST /api/enroll','POST /api/unlock','POST /api/auth/session','POST /api/auth/link',
]);
const WRITE_ROUTES = new Set([
  'PUT /api/state','POST /api/personal-ledger','POST /api/shared-finances','POST /api/private-workspace',
  'POST /api/cash-calendar','POST /api/invitations','POST /api/account-code','POST /api/brief','POST /api/bca',
  'POST /api/account-profile','POST /api/usage','POST /api/email-digest','POST /api/push',
]);
const profileEpoch=(key,session)=>hash(key,'profile-client:'+session.identity_hash+':'+session.device_hash);
const LEGACY_SPACE = 'legacy';
const PAGE_POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

class RequestError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const deny = (status, msg, retryAfter) => { throw new RequestError(status, msg, retryAfter); };
const moment = () => Math.floor(Date.now() / 1000);

async function enforceRateLimit(binding, key, message = 'Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar, lalu coba lagi.') {
  if (binding && !(await binding.limit({key})).success) deny(429,message,60);
}

function json(body, status = 200, cookies = []) {
  const headers = new Headers({ 'Cache-Control':'no-store', 'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
    'Cross-Origin-Resource-Policy':'same-origin', 'X-Robots-Tag':'noindex, nofollow, noarchive' });
  for (const cookie of cookies) headers.append('Set-Cookie',cookie);
  return new Response(JSON.stringify(body),{status,headers});
}

function cookie(name, value, maxAge) {
  return name + '=' + value + '; Path=/; Max-Age=' + maxAge + '; Secure; HttpOnly; SameSite=Strict';
}

function getCookie(req, name) {
  return req.headers.get('Cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith(name + '='))?.slice(name.length+1);
}

async function boundedText(req,maxBytes) {
  if (!req.body || Number(req.headers.get('Content-Length')) > maxBytes) deny(413,'Ukuran data terlalu besar.');
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let bytes = 0, content = '';
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); deny(413,'Ukuran data terlalu besar.'); }
      content += decoder.decode(next.value,{stream:true});
    }
    return content+decoder.decode();
  } catch (error) {
    if (error instanceof RequestError) throw error;
    deny(400,'Isi permintaan tidak valid.');
  }
}

async function body(req,maxBytes=4096) {
  if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))deny(415,'Format permintaan tidak didukung.');
  const content=await boundedText(req,maxBytes);
  let value;
  try {value=JSON.parse(content);} catch {deny(400,'Isi permintaan tidak valid.');}
  if(!value||typeof value!=='object'||Array.isArray(value))deny(400,'Isi permintaan tidak valid.');
  return value;
}

function stores(space) {
  const legacy = space===LEGACY_SPACE;
  return {
    devices:legacy?'devices':'space_devices', invitations:legacy?'invitations':'space_invitations',
    filter:legacy?'':' AND space_id=?', fields:legacy?[]:[space],
  };
}

function account(db, device, now) {
  return db.prepare(`SELECT role,label,locked_until,identity_hash FROM ${device.table} WHERE device_hash=? AND expires_at>?`)
    .bind(device.id,now).first();
}

async function verifySession(db, key, req, device, now) {
  const token = getCookie(req, SESSION);
  if (!device || !TOKEN.test(token ?? '')) return null;
  const session = await hash(key,'session:'+token);
  const space = device.legacy ? "'legacy' AS space_id" : 'space_id';
  return db.prepare(`SELECT device_hash,role,label,identity_hash,session_hash,${space} FROM ${device.table} WHERE device_hash=? AND session_hash=? AND session_until>? AND expires_at>?`)
    .bind(device.id,session,now,now).first();
}

async function newDevice(key, data, now, space, identityHash = null, browserToken) {
  if (!identityHash && (typeof data.pin !== 'string' || !PIN.test(data.pin))) deny(400,'Isi PIN enam angka.');
  const label = typeof data.label === 'string' && data.label.trim() ? data.label.trim().slice(0,42) : 'Perangkat pribadi';
  const deviceToken = browserToken??((space===LEGACY_SPACE?'':'v2.')+randomToken());
  const sessionToken = randomToken();
  const deviceHash = await hash(key,'device:'+deviceToken);
  const [pinHash, sessionHash] = await Promise.all([
    identityHash ? 'disabled' : hash(key,'pin:'+deviceHash+':'+data.pin), hash(key,'session:'+sessionToken),
  ]);
  return { deviceHash, label, fields:[deviceHash,pinHash,label,now+DEVICE_TTL,now,now,sessionHash,now+SESSION_TTL],
    identityHash, sessionHash,
    cookies:[cookie(DEVICE,deviceToken,DEVICE_TTL),cookie(SESSION,sessionToken,SESSION_TTL)] };
}

function ownerDevice(db, device, space, now) {
  const target=stores(space);
  const column=target.fields.length?',space_id':'';
  const placeholder=target.fields.length?',?':'';
  const insert=`INSERT INTO ${target.devices} (device_hash,role,pin_hash,label,expires_at,created_at,last_seen,session_hash,session_until,identity_hash${column})`;
  const values=`?,'owner',?,?,?,?,?,?,?,?${placeholder}`;
  const fields=[...device.fields,device.identityHash,...target.fields];
  if (now===undefined) return db.prepare(`${insert} VALUES(${values})`).bind(...fields);
  const sameSpace = target.fields.length ? ' AND space_id=excluded.space_id' : '';
  return db.prepare(`${insert} SELECT ${values}
    WHERE (SELECT COUNT(*) FROM ${target.devices} WHERE identity_hash=? AND session_until>? AND expires_at>?
      AND device_hash<>?${target.filter})<?
    ON CONFLICT(device_hash) DO UPDATE SET label=excluded.label,expires_at=excluded.expires_at,last_seen=excluded.last_seen,
      session_hash=excluded.session_hash,session_until=excluded.session_until
    WHERE identity_hash=excluded.identity_hash${sameSpace}`)
    .bind(...fields,device.identityHash,now,now,device.deviceHash,...target.fields,IDENTITY_SESSION_LIMIT);
}

function deviceCreated(device, role, payload = {}) {
  return json({access:'unlocked',role,label:device.label,...payload},201,device.cookies);
}

async function enroll(db, key, recovery, req, now) {
  const data = await body(req);
  if (typeof data.code !== 'string' || !TOKEN.test(data.code)) deny(400,'Isi kode akun atau tautan undangan yang valid.');
  const recovered = await matches(key,await hash(key,'recover:'+recovery),'recover:'+data.code);
  const accountSpace = recovered ? LEGACY_SPACE : await db.prepare('SELECT id FROM spaces WHERE code_hash=?')
    .bind(await hash(key,'space-code:'+data.code)).first('id');
  if (accountSpace) {
    const device = await newDevice(key,data,now,accountSpace);
    await ownerDevice(db,device,accountSpace).run();
    return deviceCreated(device,'owner');
  }
  const invitation = await hash(key,'invite:'+data.code);
  const space = await db.prepare('SELECT space_id FROM space_invitations WHERE token_hash=?').bind(invitation).first('space_id') ?? LEGACY_SPACE;
  const target=stores(space);
  const column=target.fields.length?',space_id':'';
  const device = await newDevice(key,data,now,space);
  const [, inserted] = await db.batch([
    db.prepare(`UPDATE ${target.invitations} SET used_by=? WHERE token_hash=? AND expires_at>? AND used_by IS NULL${target.filter}`)
      .bind(device.deviceHash,invitation,now,...target.fields),
    db.prepare(`INSERT INTO ${target.devices} (device_hash,role,pin_hash,label,expires_at,created_at,last_seen,session_hash,session_until${column})
      SELECT ?,role,?,?,?,?,?,?,?${column} FROM ${target.invitations} WHERE token_hash=? AND used_by=?${target.filter} RETURNING role`)
      .bind(...device.fields,invitation,device.deviceHash,...target.fields),
  ]);
  if (!inserted.results.length) deny(401,'Kode salah, atau undangannya sudah kedaluwarsa atau dipakai.');
  return deviceCreated(device,inserted.results[0].role);
}

async function readIdentity(req, config, key) {
  if (!config) deny(404,'Login dengan Google atau email belum tersedia.');
  const {token} = await body(req,12000);
  if (typeof token !== 'string' || token.length > 10000) deny(400,'Sesi masuk tidak valid.');
  let identity;
  try { identity = await verifyIdentity(token,config.projectId); }
  catch { deny(401,'Sesi masuk tidak bisa diverifikasi. Silakan masuk kembali.'); }
  if (!identity.verified) deny(403,'Alamat email belum terverifikasi. Buka tautan verifikasi di kotak masuk, lalu coba masuk lagi.');
  return {...identity, id:await hash(key,`firebase:${config.projectId}:${identity.uid}`)};
}

async function identityLogin(db, keys, req, config, previous, now, {stagingEmails,workspace}) {
  const identity = await readIdentity(req,config,keys.auth);
  if (stagingEmails!==undefined && !isStagingIdentity(identity.email,stagingEmails)) {
    deny(403,'Akun ini belum diundang ke Coinoy staging.');
  }
  const membership = db.prepare('SELECT space_id FROM login_identities WHERE identity_hash=?').bind(identity.id);
  let space = await membership.first('space_id');
  if (!space) {
    const candidate = randomToken();
    const state = newState();
    if (typeof identity.name === 'string' && identity.name.trim()) state.members.owner.name = identity.name.trim().slice(0,45);
    const encrypted = await seal(keys.data,state,1,candidate);
    await db.batch([
      db.prepare(`INSERT INTO spaces (id,created_at) SELECT ?,? WHERE NOT EXISTS
        (SELECT 1 FROM login_identities WHERE identity_hash=?)`).bind(candidate,now,identity.id),
      db.prepare(`INSERT INTO space_vaults (space_id,version,nonce,ciphertext,updated_at)
        SELECT id,1,?,?,? FROM spaces WHERE id=?`).bind(encrypted.nonce,encrypted.ciphertext,now,candidate),
      db.prepare(`INSERT INTO login_identities (identity_hash,space_id,created_at)
        SELECT ?,id,? FROM spaces WHERE id=?`).bind(identity.id,now,candidate),
    ]);
    space = await membership.first('space_id');
    if (!space) deny(503,'Akun belum bisa dibuat. Coba lagi sebentar.');
  }
  const label = identity.provider==='google.com' ? 'Masuk dengan Google' : 'Masuk dengan email';
  const target = stores(space);
  const remembered = previous?.table===target.devices && await db.prepare(
    `SELECT 1 FROM ${target.devices} WHERE device_hash=? AND identity_hash=? AND expires_at>?${target.filter}`)
    .bind(previous.id,identity.id,now,...target.fields).first();
  const device = await newDevice(keys.auth,{label},now,space,identity.id,remembered?previous.token:undefined);
  const newSessionExists = `EXISTS (SELECT 1 FROM ${target.devices} WHERE device_hash=? AND session_hash=?)`;
  const statements = [
    db.prepare(`DELETE FROM ${target.devices} WHERE identity_hash=? AND device_hash<>?
      AND (session_until<=? OR expires_at<=?)${target.filter}`)
      .bind(identity.id,device.deviceHash,now,now,...target.fields),
    ownerDevice(db,device,space,now),
  ];
  if(workspace) {
    const emailHash=await contactHash(keys.auth,identity.email);
    statements.push(db.prepare(`INSERT INTO verified_identity_contacts (identity_hash,email_hash)
      SELECT ?,? WHERE ${newSessionExists}
      ON CONFLICT(identity_hash) DO UPDATE SET email_hash=excluded.email_hash`)
      .bind(identity.id,emailHash,device.deviceHash,device.sessionHash));
  }
  if (previous && previous.id!==device.deviceHash) {
    statements.push(db.prepare(`DELETE FROM ${previous.table} WHERE device_hash=? AND identity_hash=? AND ${newSessionExists}`)
      .bind(previous.id,identity.id,device.deviceHash,device.sessionHash));
  }
  const [,created] = await db.batch(statements);
  if (created.meta.changes!==1) deny(429,'Terlalu banyak perangkat sedang masuk. Keluarkan salah satu perangkat dulu.');
  return deviceCreated(device,'owner');
}

async function linkIdentity(db, key, req, config, session, now) {
  if (session.role !== 'owner') deny(403,'Hanya pemilik ruang yang bisa menghubungkan akun.');
  const identity = await readIdentity(req,config,key);
  await db.prepare(`INSERT INTO login_identities (identity_hash,space_id,created_at) VALUES(?,?,?)
    ON CONFLICT(identity_hash) DO NOTHING`).bind(identity.id,session.space_id,now).run();
  const space = await db.prepare('SELECT space_id FROM login_identities WHERE identity_hash=?').bind(identity.id).first('space_id');
  if (space !== session.space_id) deny(409,'Akun itu sudah terhubung ke ruang lain. Pilih akun lain untuk ruang ini.');
  return json({ok:true});
}

async function unlock(db, key, req, device, now) {
  const data = await body(req);
  if (!device) deny(401,'Pasangkan perangkat ini terlebih dulu.');
  if (typeof data.pin !== 'string' || !PIN.test(data.pin)) deny(400,'Masukkan PIN enam angka.');
  const attempt = await db.prepare(`UPDATE ${device.table} SET
      locked_until=CASE WHEN locked_until=0 AND failures>=4 THEN ? ELSE 0 END,
      failures=CASE WHEN locked_until>0 THEN 1 ELSE failures+1 END
    WHERE device_hash=? AND expires_at>? AND locked_until<=? AND identity_hash IS NULL RETURNING pin_hash,role,label,locked_until`)
    .bind(now+900,device.id,now,now).first();
  if (!attempt) {
    const found = await account(db,device,now);
    if (!found) deny(401,'Perangkat ini perlu dipasangkan lagi.');
    if (found.identity_hash) deny(401,'Masuk lagi dengan Google atau email.');
    deny(429,'PIN dikunci sementara karena beberapa percobaan gagal. Tunggu hingga 15 menit, lalu coba lagi.');
  }
  if (!await matches(key,attempt.pin_hash,'pin:'+device.id+':'+data.pin)) {
    deny(attempt.locked_until ? 429 : 401,attempt.locked_until
      ?'PIN dikunci sementara karena beberapa percobaan gagal. Tunggu hingga 15 menit, lalu coba lagi.'
      :'PIN perangkat belum cocok. Periksa angkanya, lalu coba lagi.');
  }
  const session = randomToken();
  const sessionHash = await hash(key,'session:'+session);
  const saved = await db.prepare(`UPDATE ${device.table} SET failures=0,locked_until=0,session_hash=?,session_until=?,last_seen=?
    WHERE device_hash=? AND expires_at>?`).bind(sessionHash,now+SESSION_TTL,now,device.id,now).run();
  if (saved.meta.changes !== 1) deny(401,'Pasangkan perangkat ini lagi.');
  return json({access:'unlocked',role:attempt.role,label:attempt.label},200,[cookie(SESSION,session,SESSION_TTL)]);
}

async function load(db, key, space) {
  const row = space === LEGACY_SPACE
    ? await db.prepare('SELECT version,nonce,ciphertext,updated_at FROM vault WHERE id=1').first()
    : await db.prepare('SELECT version,nonce,ciphertext,updated_at FROM space_vaults WHERE space_id=?').bind(space).first();
  return row ? { state:await unseal(key,row,space), revision:row.version, updatedAt:row.updated_at }
    : { state:newState(), revision:0, updatedAt:null };
}

// What one person may read: the other person's details are withheld when they chose privacy.
function viewFor(state, role, personal=false) {
  const clean=validateState(state);
  return personal?personalPlanView(clean,role):redactFor(clean,role);
}

async function loadOwnerPlan(db,key,space) {
  const record=await load(db,key,space);
  return {...record,state:viewFor(record.state,'owner')};
}

async function save(db, key, space, req, now, role, personal) {
  const data = await body(req,600000);
  if (!Number.isSafeInteger(data.revision) || data.revision < 0 || data.revision >= 1_000_000_000) deny(400,'Versi data tidak valid.');
  const stored = await load(db,key,space);
  if (stored.revision !== data.revision) deny(409,'Ada perubahan dari perangkat lain. Muat data terbaru sebelum menyimpan lagi.');
  let state;
  const merge=personal?mergePersonalPlan:mergeFromViewer;
  try { state = validateState(merge(validateState(stored.state),validateState(data.state),role)); }
  catch (error) { deny(422,error.message); }
  const previous = data.revision;
  const revision = previous + 1;
  const encrypted = await seal(key,state,revision,space);
  const dataFields = [revision,encrypted.nonce,encrypted.ciphertext,now];
  let result;
  if (space !== LEGACY_SPACE) {
    result = await db.prepare('UPDATE space_vaults SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE space_id=? AND version=?')
      .bind(...dataFields,space,previous).run();
  } else if (previous === 0) {
    result = await db.prepare('INSERT OR IGNORE INTO vault (id,version,nonce,ciphertext,updated_at) VALUES(1,?,?,?,?)').bind(...dataFields).run();
  } else {
    result = await db.prepare('UPDATE vault SET version=?,nonce=?,ciphertext=?,updated_at=? WHERE id=1 AND version=?').bind(...dataFields,previous).run();
  }
  if (result.meta.changes !== 1) deny(409,'Ada perubahan dari perangkat lain. Muat data terbaru sebelum menyimpan lagi.');
  return json({state:viewFor(state,role,personal),revision,updatedAt:now});
}

async function invite(db, key, session, req, now) {
  if (session.role !== 'owner') deny(403,'Hanya pemilik ruang yang bisa membuat undangan.');
  const data = await body(req);
  if (!['owner','partner'].includes(data.role)) deny(400,'Pilih profil undangan.');
  const code = randomToken();
  const inviteHash = await hash(key,'invite:'+code);
  const target=stores(session.space_id);
  const column=target.fields.length?',space_id':'';
  const placeholder=target.fields.length?',?':'';
  const results = await db.batch([
    db.prepare(`DELETE FROM ${target.invitations} WHERE (expires_at<=? OR used_by IS NOT NULL)${target.filter}`).bind(now,...target.fields),
    db.prepare(`INSERT INTO ${target.invitations} (token_hash,role,expires_at${column})
      SELECT ?,?,?${placeholder} WHERE (SELECT COUNT(*) FROM ${target.invitations} WHERE used_by IS NULL AND expires_at>?${target.filter})<8`)
      .bind(inviteHash,data.role,now+INVITE_TTL,...target.fields,now,...target.fields),
  ]);
  if (results[1].meta.changes !== 1) deny(429,'Masih ada beberapa undangan aktif. Gunakan yang sudah dibuat.');
  return json({code,expires:now+INVITE_TTL},201);
}

async function changeAccountCode(db, key, session) {
  if (session.role !== 'owner') deny(403,'Hanya pemilik akun yang bisa mengganti kode akun.');
  const accountCode = randomToken();
  await db.prepare('UPDATE spaces SET code_hash=? WHERE id=?').bind(await hash(key,'space-code:'+accountCode),session.space_id).run();
  return json({accountCode});
}

async function devices(db, session, now) {
  const all = session.role === 'owner';
  const target=stores(session.space_id);
  const result = await db.prepare(`SELECT device_hash,role,label,created_at,last_seen FROM ${target.devices}
    WHERE expires_at>? AND (?=1 OR role=?)${target.filter} ORDER BY last_seen DESC LIMIT 40`).bind(now,all?1:0,session.role,...target.fields).all();
  return json({devices: result.results.map(d => ({id:d.device_hash,role:d.role,label:d.label,createdAt:d.created_at,
    lastSeen:d.last_seen,current:d.device_hash===session.device_hash}))});
}

async function revoke(db, session, id) {
  if (!TOKEN.test(id)) deny(404,'Perangkat tidak ditemukan.');
  const target=stores(session.space_id);
  const result = await db.prepare(`DELETE FROM ${target.devices} WHERE device_hash=? AND (?=1 OR role=?)${target.filter}`)
    .bind(id,session.role==='owner'?1:0,session.role,...target.fields).run();
  if (result.meta.changes !== 1) deny(404,'Perangkat tidak ditemukan.');
  return json({ok:true},200,id===session.device_hash?[cookie(SESSION,'',0),cookie(DEVICE,'',0)]:[]);
}

async function reserveAi(db,space,now) {
  const day = new Date(now*1000).toISOString().slice(0,10);
  if (space !== LEGACY_SPACE) {
    const workspaceDay = await db.prepare(`INSERT INTO space_ai_days(space_id,day,used) VALUES(?,?,1)
      ON CONFLICT(space_id,day) DO UPDATE SET used=used+1 WHERE used<6 RETURNING used`)
      .bind(space,day).first();
    if (!workspaceDay) return false;
  }
  const daily = await db.prepare(`INSERT INTO ai_days(day,used) VALUES(?,1)
    ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<20 RETURNING used`).bind(day).first();
  return Boolean(daily);
}

async function automaticBrief(env, keys, session, req, now, personal) {
  const args=await body(req);
  if(!SCOPES.has(args.scope)||!['id','en'].includes(args.language)) deny(422,'Pilihan ringkasan tidak valid.');
  if(personal&&args.scope!==session.role)deny(403,'Buka anggaran pribadi untuk meminta ringkasan ini.');
  const loaded=await load(env.DB,keys.data,session.space_id);
  const record={...loaded,state:viewFor(loaded.state,session.role,personal)};
  if(args.scope!=='joint'&&args.scope!==session.role&&hiddenFrom(record.state,session.role)) deny(403,'Detail anggaran ini dirahasiakan pemiliknya.');
  return json(await generateBrief(env,keys,session,record,args.scope,args.language,now,
    ()=>reserveAi(env.DB,session.space_id,now)));
}

async function aiSummary(env, key, session, req, now, personal) {
  if (!env.AI) deny(503,'Ringkasan AI belum aktif di lingkungan ini.');
  const args = await body(req);
  if (args.consent !== true || !SCOPES.has(args.scope)) deny(422,'Setujui pemrosesan angka ringkas untuk meminta ringkasan AI.');
  if(personal&&args.scope!==session.role)deny(403,'Buka anggaran pribadi untuk meminta ringkasan ini.');
  const state = viewFor((await load(env.DB,key,session.space_id)).state,session.role,personal);
  if (args.scope!=='joint'&&args.scope!==session.role&&hiddenFrom(state,session.role)) deny(403,'Detail anggaran ini dirahasiakan pemiliknya.');
  const summary = summarize(state,args.scope);
  if (!summary.configured) deny(422,'Isi pemasukan dan anggaran sebelum meminta ringkasan.');
  const sessionLimit = await env.DB.prepare(`UPDATE ${stores(session.space_id).devices} SET next_insight_at=? WHERE device_hash=? AND next_insight_at<=?`)
    .bind(now+45,session.device_hash,now).run();
  if (sessionLimit.meta.changes !== 1) deny(429,'Tunggu sebentar sebelum membuat ringkasan baru.');
  if (!await reserveAi(env.DB,session.space_id,now)) deny(429,'Jatah ringkasan AI hari ini habis. Insight dari kalkulasi tetap tersedia.');

  const projection = project(summary);
  const goalKeys = {emergency:'danaDarurat',wedding:'targetTabungan',investment:'investasi',ev:'kendaraan',home:'rumah',cash:'tabunganFleksibel'};
  const safe = n => n === null || n === undefined ? null : Math.round(n);
  const snapshot = {
    budget: safe(summary.committed), room: safe(summary.available), contribution: safe(summary.contribution),
    spare: safe(summary.spare), verifiedGoalBalance: !!summary.rolling,
    targetSavingsGap: safe(projection.weddingGap),
    atMonth: Object.fromEntries(Object.entries(projection.firstHit).map(([key,month])=>[goalKeys[key],month])),
    nextAllocations: Object.fromEntries(GOALS.map(k => [goalKeys[k],safe(projection.rows[1].allocations[k])])),
    carRoom: safe(loan(summary,'ev')?.spare), homeRoom: safe(loan(summary,'home')?.spare),
  };
  try {
    const result = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fp8-fast',{
      messages:[
        {role:'system',content:'Kamu asisten anggaran. Jawab Bahasa Indonesia, maksimal 3 poin pendek dalam teks biasa. Beri langkah prioritas, terutama arus kas, dana darurat, dan opsi penyesuaian bila ada defisit. Pakai hanya data kalkulasi yang diberikan. Null berarti belum diisi atau belum terhitung. Jangan buat angka, tingkat bunga, produk, atau URL baru. Jangan menyuruh pengguna mengambil pinjaman. Hasil ini adalah simulasi.'},
        {role:'user',content:JSON.stringify(snapshot)},
      ],max_tokens:230,temperature:0.2,
    });
    const answer = typeof result.response === 'string' ? result.response.trim().slice(0,2400) : '';
    if (answer) return json({answer});
  } catch { /* The calculated insights remain available when the model is unavailable. */ }
  deny(503,'Ringkasan AI sedang tidak tersedia. Insight dari kalkulasi tetap bisa dibaca.');
}

async function api(env, req, path, url) {
  const staging = env.COINOY_STAGING === '1';
  const live = env.COINOY_LIVE === '1';
  const workspace = staging || live;
  if(path===bcaPushPath||path===bcaEmailPath) {
    if(!workspace||url.protocol!=='https:')deny(404,'Halaman tidak ditemukan.');
    if(req.method!=='POST')deny(405,'Metode permintaan tidak didukung.');
    const keys=await workerKeys(env);
    const sender=await hash(keys.auth,'bca-entry:'+(req.headers.get('CF-Connecting-IP')??'local'));
    const limited='Notifikasi masuk terlalu cepat. Tunggu satu menit, lalu kirim ulang.';
    await enforceRateLimit(env.API_LIMIT,sender,limited);
    const credential=req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
    const channel=path===bcaPushPath?'MOBILE_PUSH':'EMAIL';
    const connection=await bcaConnectionFor(env.DB,keys,channel,credential);
    if(!connection)deny(401,'Kunci jalur notifikasi tidak aktif. Buat kunci baru di pengaturan BCA.');
    await enforceRateLimit(env.WRITE_LIMIT,'bca:'+connection.account_hash,limited);
    const asText=channel==='MOBILE_PUSH'&&req.headers.get('Content-Type')?.toLowerCase().split(';')[0].trim()==='text/plain';
    const payload=asText?{source:'ANDROID_PUSH',app_package:req.headers.get('X-Coinoy-App-Package'),
      body:await boundedText(req,8_192),event_id:req.headers.get('X-Coinoy-Event-Id')}:await body(req,channel==='EMAIL'?64_000:12_288);
    const result=await bcaWebhook(env,keys,connection,channel,payload,moment());
    return json(result.body,result.status);
  }
  if(path===xenditWebhookPath) {
    if(!staging||env.COINOY_PARTNER_SANDBOX!=='1'||url.origin!==stagingOrigin)deny(404,'Halaman tidak ditemukan.');
    if(req.method!=='POST')deny(405,'Metode permintaan tidak didukung.');
    const verification=await verifyXenditTestWebhook(env,req);
    if(verification===503)deny(503,'Sandbox Xendit belum dikonfigurasi.');
    if(verification!==200)deny(401,'Verifikasi webhook gagal.');
    const result=await recordXenditTestWebhook(env,await body(req,16_384),moment());
    return json(result.body,result.status);
  }
  const transactionPath=/^\/api\/transactions\/([^/]+)$/.exec(path);
  if (!['GET','POST','PUT','DELETE'].includes(req.method)&&!(req.method==='PATCH'&&transactionPath))deny(405,'Metode permintaan tidak didukung.');
  if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) deny(403,'Permintaan harus berasal dari Ruang Dana.');
  if (!TOKEN.test(env.OWNER_RECOVERY_KEY ?? '')) deny(503,'Akses Ruang Dana sedang disiapkan.');
  const keys = await workerKeys(env);
  const identityAuth = identityConfig(env,url.hostname);
  const now = moment();
  const route = req.method + ' ' + path;
  if (staging && ['POST /api/signup','POST /api/enroll','POST /api/unlock','POST /api/auth/link',
    'POST /api/invitations','POST /api/account-code'].includes(route)) {
    deny(403,'Coinoy staging memakai akun Google atau email yang diundang.');
  }
  if (route === 'POST /api/signup') deny(404,'Halaman tidak ditemukan.');
  const entry = ENTRY_ROUTES.has(route);
  if (env.API_LIMIT || (entry && env.ENTRY_LIMIT)) {
    const source = req.headers.get('CF-Connecting-IP') ?? 'local';
    const client = await hash(keys.auth,'entry:'+source);
    await enforceRateLimit(env.API_LIMIT,client);
    if (entry) await enforceRateLimit(env.ENTRY_LIMIT,client,route==='POST /api/auth/link'||route==='POST /api/enroll'
      ?'Terlalu banyak percobaan menghubungkan akses. Tunggu satu menit, lalu coba lagi.'
      :'Terlalu banyak percobaan masuk dalam waktu singkat. Tunggu satu menit, lalu coba lagi.');
  }
  const deviceToken = getCookie(req, DEVICE);
  const legacy = !deviceToken?.startsWith('v2.');
  const device = DEVICE_TOKEN.test(deviceToken ?? '')
    ? {id:await hash(keys.auth,'device:'+deviceToken),token:deviceToken,table:legacy?'devices':'space_devices',legacy} : null;
  if (path==='/api/v1/financial-summary') {
    if(!workspace) deny(404,'Halaman tidak ditemukan.');
    if(req.method!=='GET') deny(405,'Metode permintaan tidak didukung.');
    const result=await authorizedFinancialRead(env,keys,req,now,space=>loadOwnerPlan(env.DB,keys.data,space));
    return json(result.body,result.status);
  }
  if (route === 'POST /api/enroll') return enroll(env.DB,keys.auth,env.OWNER_RECOVERY_KEY,req,now);
  if (route === 'POST /api/unlock') return unlock(env.DB,keys.auth,req,device,now);
  if (route === 'POST /api/auth/session') return identityLogin(env.DB,keys,req,identityAuth,device,now,{
    stagingEmails:staging?(env.STAGING_SIGN_IN_EMAILS??''):undefined,workspace,
  });
  const session = await verifySession(env.DB,keys.auth,req,device,now);
  if (route === 'GET /api/session') {
    const authOptions = {identityAuth,...(live?{workspace:true}:{}),...(staging?{staging:true}:{})};
    if (session) return json({ access:'unlocked', role:session.role, label:session.label, space:session.space_id, ai:!!env.AI,
      ...authOptions, method:session.identity_hash?'identity':'pin',
      ...(workspace&&session.identity_hash?{profileEpoch:await profileEpoch(keys.auth,session)}:{}) });
    const paired = device ? await account(env.DB,device,now) : null;
    if (paired) return json({ access:'locked',label:paired.label,locked:paired.locked_until>now,
      ...authOptions, method:paired.identity_hash?'identity':'pin' });
    return json({access:'new', ...authOptions});
  }
  if (!session) deny(401,'Buka kunci Ruang Dana untuk melanjutkan.');
  if (staging && !session.identity_hash) deny(403,'Coinoy staging memakai akun Google atau email yang diundang.');
  // The service worker reads waiting notification text with the session cookie; it cannot know the space header.
  if (route==='GET /api/push/pending') {
    if(!workspace||!session.identity_hash) return json({messages:[]});
    return json({messages:await takePending(env,keys,session.identity_hash,now)});
  }
  if (req.headers.get('X-Ruang-Space') !== session.space_id) {
    return json({error:'Akun di browser ini berubah. Muat ulang Ruang Dana untuk melanjutkan.',code:'space_changed'},409);
  }
  if (WORKSPACE_ROUTES.has(path)||transactionPath) {
    if(!workspace) deny(404,'Halaman tidak ditemukan.');
    if(!session.identity_hash) deny(403,'Masuk dengan akun Google atau email untuk membuka ruang pribadi.');
  }
  if(path==='/api/account-profile'&&req.headers.get('X-Coinoy-Profile')!==await profileEpoch(keys.auth,session)) {
    return json({error:profileMessages.changedAccount,code:'profile_session_changed'},409);
  }
  if (env.WRITE_LIMIT && (WRITE_ROUTES.has(route)||req.method==='PATCH')) {
    await enforceRateLimit(env.WRITE_LIMIT,session.identity_hash ?? session.device_hash);
  }
  if(path==='/api/account-profile') {
    if(!['GET','POST'].includes(req.method))deny(405,'Metode permintaan tidak didukung.');
    const result=await accountProfile(env.DB,keys.data,session.identity_hash,now,
      req.method==='POST'?await body(req,72_000):undefined);
    return json(result.body,result.status);
  }
  if(path==='/api/push') {
    if(!['GET','POST'].includes(req.method))deny(405,'Metode permintaan tidak didukung.');
    const action=req.method==='POST'?await body(req,4_000):undefined;
    if(action?.type==='test'&&env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'push-test:'+session.identity_hash),
        'Terlalu banyak notifikasi percobaan. Tunggu satu menit sebelum mencoba lagi.');
    }
    const result=await pushRequest(env,keys,session.identity_hash,now,action);
    return json(result.body,result.status);
  }
  if(path==='/api/email-digest') {
    if(!['GET','POST'].includes(req.method))deny(405,'Metode permintaan tidak didukung.');
    const action=req.method==='POST'?await body(req,2_000):undefined;
    if(action?.type==='test'&&env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'email-test:'+session.identity_hash),
        'Terlalu banyak email percobaan. Tunggu satu menit sebelum mencoba lagi.');
    }
    const result=await emailDigestRequest(env,keys,session.identity_hash,now,action);
    return json(result.body,result.status);
  }
  if(path==='/api/bca'||path==='/api/transactions'||path==='/api/summary'||transactionPath) {
    const identity=session.identity_hash;
    let result;
    if(req.method==='PATCH'&&transactionPath) {
      result=await updateTransactionCategory(env.DB,keys,identity,now,transactionPath[1],await body(req));
    } else if(path==='/api/bca'&&['GET','POST'].includes(req.method)) {
      result=await bcaSettings(env,keys,identity,now,req.method==='POST'?await body(req,24_000):undefined);
    } else if(req.method==='GET'&&!transactionPath) {
      result=await bcaTransactionRead(env.DB,keys,identity,url,now,path==='/api/summary');
    } else deny(405,'Metode permintaan tidak didukung.');
    return json(result.body,result.status);
  }
  if (route==='POST /api/help') {
    const question=helpRequest(await body(req,4_000));
    if(!question)deny(422,'Tulis yang mau kamu lakukan, maksimal 400 karakter.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'help:'+session.space_id),
        'Terlalu banyak pertanyaan dikirim dalam waktu singkat. Tunggu satu menit sebelum bertanya lagi.');
    }
    const canRunModel = env.AI && await reserveAiFeature(env.DB,'help',session.space_id,now);
    const answer=await answerHelp(canRunModel ? env.AI : null,question);
    return json(env.AI&&!canRunModel?{...answer,limited:true}:answer);
  }
  if (route==='POST /api/ai-guide') {
    const input=guideRequest(await body(req,8_000));
    if(!input)deny(422,'Tulis cerita singkat hingga 1.200 karakter.');
    if(!env.AI)deny(503,'Bantu isi dengan AI belum tersedia.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'ai-guide:'+session.space_id),
        'Terlalu banyak draf AI diminta dalam waktu singkat. Tunggu satu menit sebelum mencoba lagi.');
    }
    if (!await reserveAiFeature(env.DB,'guide',session.space_id,now)) {
      deny(429,'Jatah Isi dengan AI hari ini habis. Kamu masih bisa isi sendiri.');
    }
    const result=await readStoryWithAI(env.AI,input,jakartaDate(new Date(now*1000)));
    if(!result)deny(503,'AI belum bisa membaca cerita ini. Coba lagi atau isi sendiri.');
    return json(result);
  }
  if (path==='/api/preview' || path==='/api/preview/calendar') {
    if (!staging) deny(404,'Halaman tidak ditemukan.');
    if (!session.identity_hash) deny(403,'Masuk dengan akun undangan untuk membuka Ruang Uji.');
    if (req.method!=='GET' && req.method!=='POST') deny(405,'Metode permintaan tidak didukung.');
    const command=req.method==='POST' ? await body(req,path==='/api/preview'?250_000:96_000) : undefined;
    const result=path==='/api/preview'
      ? await featurePreview(env.DB,keys.data,session.identity_hash,now,command)
      : await calendarRequest(env.DB,keys.data,await hash(keys.auth,'preview-calendar:'+session.identity_hash),now,command,sampleCalendar);
    return json(result.body,result.status);
  }
  if (route==='POST /api/nickname-ideas') {
    const name=nicknameRequest(await body(req,1_000));
    if(!name)deny(422,'Isi nama tampilan dulu.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'nickname:'+session.identity_hash),
        'Terlalu banyak permintaan saran nama. Tunggu satu menit sebelum mencoba lagi.');
    }
    // Counts against the help budget; without AI or budget the quick ideas still come back.
    const allowed=env.AI&&await reserveAiFeature(env.DB,'help',session.identity_hash,now);
    return json({nicknames:await nicknameSuggestions(allowed?env.AI:null,name)});
  }
  if (route==='POST /api/speech-to-text') {
    if(!env.AI)deny(503,'Dikte Coinoy sedang tidak tersedia.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'speech:'+session.identity_hash),
        'Terlalu banyak rekaman dikirim dalam waktu singkat. Tunggu sebentar sebelum mendikte lagi.');
    }
    const audio=parseSpeechAudio((await body(req,maxSpeechBody))?.audio);
    if(!audio)deny(422,'Rekaman tidak bisa dibaca. Coba rekam kembali maksimal 30 detik.');
    if(!await reserveAiFeature(env.DB,'help',session.identity_hash,now))deny(429,'Jatah dikte Coinoy hari ini habis. Kamu masih bisa mengetik.');
    try {return json({text:await transcribeSpeech(env.AI,audio)});}
    catch {deny(503,'Rekaman belum bisa ditranskrip. Coba lagi atau ketik pesanmu.');}
  }
  if (route==='POST /api/finance-chat') {
    const input=financeChatRequest(await body(req,24_000));
    if(!input)deny(422,'Tulis pesan singkat untuk Coinoy.');
    if(!env.AI)deny(503,'Chat Coinoy sedang tidak tersedia.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'finance-chat:'+session.identity_hash),
        'Terlalu banyak pesan dikirim dalam waktu singkat. Tunggu satu menit sebelum mencoba lagi.');
    }
    if(!await reserveAiFeature(env.DB,'help',session.identity_hash,now)) {
      deny(429,'Jatah chat Coinoy hari ini habis. Pesanmu masih bisa disalin.');
    }
    async function run(progress=()=>{}) {
      progress('context');
      const today=jakartaDate(new Date(now*1000));
      const [record,{body:{state}},{calendar}]=await Promise.all([
        load(env.DB,keys.data,session.space_id),
        personalLedger(env.DB,keys.data,session.identity_hash,now),
        purchaseCalendar(env.DB,keys.data,session.identity_hash,today),
      ]);
      const facts=financeChatFacts(summarize(viewFor(record.state,session.role,true),session.role),state.ledger,today,input,calendar.settings);
      return answerFinanceChat(env.AI,input,facts,{progress,today,calendar,
        coinMarketCapKey:env.COINMARKETCAP_API_KEY,
        stagingOpenAIKey:staging?env.COINOY_STAGING_OPENAI_API_KEY:undefined,
        reportOpenAI:usage=>console.info(JSON.stringify({event:'finance-chat-openai',...usage}))});
    }
    if(input.stream)return financeChatStream(run);
    const result=await run();
    if(!result)deny(503,'Coinoy belum bisa menjawab saat ini. Coba kirim lagi.');
    return json(result);
  }
  if (route==='POST /api/ask-coinoy') {
    const text=askRequest(await body(req,2_000));
    if(!text)deny(422,'Tulis satu permintaan singkat, maksimal 240 karakter.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'ask:'+session.identity_hash),
        'Terlalu banyak permintaan dalam waktu singkat. Tunggu satu menit sebelum mencoba lagi.');
    }
    const {body:{state,today}}=await personalLedger(env.DB,keys.data,session.identity_hash,now);
    // Counts against the AI draft budget; without AI or budget the sentence is still read by Coinoy's own rules.
    const allowed=env.AI&&await reserveAiFeature(env.DB,'guide',session.identity_hash,now);
    const draft=await readAskWithAI(allowed?env.AI:null,text,state.ledger,today);
    return json({draft,today,...(env.AI&&!allowed?{limited:true}:{})});
  }
  if (route==='POST /api/usage') {
    // Counts only: which feature was used on which day. No amounts, labels, account or person identifiers are stored.
    const event=usageEvent(await body(req,500));
    if(!event)deny(422,'Kejadian tidak dikenal.');
    await recordUsage(env.DB,event,now);
    return json({ok:true});
  }
  if (route==='POST /api/insight-advice') {
    const input=insightRequest(await body(req,1_000));
    if(!input)deny(422,'Pilih bulan dan pembanding yang valid.');
    if(!env.AI)deny(503,'Saran AI belum tersedia.');
    if(env.ENTRY_LIMIT) {
      await enforceRateLimit(env.ENTRY_LIMIT,await hash(keys.auth,'insight:'+session.identity_hash),
        'Terlalu banyak saran AI diminta dalam waktu singkat. Tunggu satu menit sebelum mencoba lagi.');
    }
    const {body:{state,today}}=await personalLedger(env.DB,keys.data,session.identity_hash,now);
    if(!await reserveAiFeature(env.DB,'insight',session.identity_hash,now))deny(429,'Jatah saran AI hari ini habis. Angka dan perbandingannya tetap bisa dibaca.');
    const result=await insightAdvice(env.AI,state.ledger,today,input);
    if(!result)deny(503,'AI belum bisa memberi saran sekarang. Coba lagi sebentar.');
    return json(result);
  }
  // Everything this person keeps in Coinoy, in one readable file: the plan as they may see it, the ledger, the cash
  // calendar and document details. Uploaded file contents stay in their own downloads.
  if (path==='/api/export') {
    if(req.method!=='GET') deny(405,'Metode permintaan tidak didukung.');
    const [model,ledger,calendar,documents]=await Promise.all([
      load(env.DB,keys.data,session.space_id),
      personalLedger(env.DB,keys.data,session.identity_hash,now),
      calendarRequest(env.DB,keys.data,session.identity_hash,now),
      privateWorkspace(env.DB,keys.data,session.identity_hash,now),
    ]);
    const today=jakartaDate(new Date(now*1000));
    const response=json({format:'coinoy-export-v1',exportedOn:today,timezone:'Asia/Jakarta',currency:'IDR',
      plan:viewFor(model.state,session.role,workspace),ledger:ledger.body.state,cashCalendar:calendar.body.calendar,
      documents:documents.body.state});
    response.headers.set('Content-Disposition','attachment; filename="coinoy-semua-data-'+today+'.json"');
    return response;
  }
  if (path==='/api/personal-ledger' || path==='/api/shared-finances') {
    if (req.method!=='GET' && req.method!=='POST') deny(405,'Metode permintaan tidak didukung.');
    if (path==='/api/personal-ledger' && req.method==='GET' && new URL(req.url).searchParams.get('view')==='payday') {
      return json(await postedPayday(env.DB,keys.data,session.identity_hash,now));
    }
    const command=req.method==='POST' ? await body(req,path==='/api/personal-ledger'?250_000:4096) : undefined;
    const action=command?.action;
    if(path==='/api/personal-ledger'&&typeof action?.type==='string'&&action.type.startsWith('bca-'))
      deny(422,'Gunakan pengaturan Notifikasi BCA untuk melanjutkan.');
    if(path==='/api/personal-ledger'&&action?.type==='transaction'&&!action.id&&action.evidence) {
      const {body:workspace}=await privateWorkspace(env.DB,keys.data,session.identity_hash,now);
      if(!workspace.state.evidence.some(document=>document.id===action.evidence))deny(422,'Dokumen sumber tidak tersedia untuk akun ini.');
    }
    if(path==='/api/shared-finances'&&['share-plan','respond-invite','approve-combined','use-shared','combined-budget'].includes(action?.type)&&
      req.headers.get('X-Coinoy-Profile')!==await profileEpoch(keys.auth,session))
      return json({error:profileMessages.changedAccount,code:'profile_session_changed'},409);
    const result=path==='/api/personal-ledger'
      ? await personalLedger(env.DB,keys.data,session.identity_hash,now,command)
      : await sharedFinances(env.DB,keys,session.identity_hash,now,command,{
        space:session.space_id,planRole:session.role,invitationsOnly:url.searchParams.get('view')==='invitations',
        readPlan:async(identity,grant)=>{
          const space=await env.DB.prepare('SELECT space_id FROM login_identities WHERE identity_hash=?')
            .bind(identity).first('space_id');
          if(space!==grant.space)return null;
          const record=await load(env.DB,keys.data,space);
          return viewFor(record.state,grant.planRole,true);
        },
      });
    return json(result.body,result.status);
  }
  if (path==='/api/private-workspace' || path==='/api/workspace-file') {
    if (path==='/api/workspace-file') {
      if(req.method!=='GET') deny(405,'Metode permintaan tidak didukung.');
      const document=await privateDocument(env.DB,keys.data,session.identity_hash,now,url.searchParams.get('id'));
      return json(document.body,document.status);
    }
    if (req.method!=='GET'&&req.method!=='POST') deny(405,'Metode permintaan tidak didukung.');
    const view=url.searchParams.get('view');
    const readInputs=async()=>{
      const today=jakartaDate(new Date(now*1000));
      const [model,cash]=await Promise.all([
        load(env.DB,keys.data,session.space_id),
        purchaseCalendar(env.DB,keys.data,session.identity_hash,today,accountBalance(env,keys,session,now)),
      ]);
      return {summary:summarize(viewFor(model.state,session.role,true),session.role),planRevision:model.revision,
        space:session.space_id,today,...cash};
    };
    if (req.method==='GET'&&view==='attention')
      return json(await privateAttention(env.DB,keys.data,session.identity_hash,now,session.space_id,readInputs));
    const command=req.method==='POST'?await body(req,1_420_000):undefined;
    const context=view==='purchases'||command?.action?.type==='purchase-scenario'?await readInputs():undefined;
    const result=await privateWorkspace(env.DB,keys.data,session.identity_hash,now,command,context);
    return json(view==='purchases'&&result.status===200?{...result.body,context}:result.body,result.status);
  }
  if (path==='/api/read-access') {
    if(req.method!=='GET'&&req.method!=='POST') deny(405,'Metode permintaan tidak didukung.');
    const command=req.method==='POST'?await body(req):undefined;
    const result=await accessGrants(env.DB,keys,session,now,command,space=>loadOwnerPlan(env.DB,keys.data,space));
    return json(result.body,result.status);
  }
  if (path==='/api/reference-rates') {
    if(req.method!=='GET') deny(405,'Metode permintaan tidak didukung.');
    const result=await referenceRates(url.origin,now);
    return json(result.body,result.status);
  }
  if (route === 'GET /api/cash-calendar' || route === 'POST /api/cash-calendar') {
    if (!session.identity_hash) return json({error:'Masuk dengan akun Google atau email untuk membuka kalender pribadi.',code:'identity_required'},403);
    const command = req.method==='POST' ? await body(req,96_000) : undefined;
    const result = await calendarRequest(env.DB,keys.data,session.identity_hash,now,command,undefined,accountBalance(env,keys,session,now));
    return json(result.body,result.status);
  }
  if (route === 'POST /api/lock') {
    const locked=await env.DB.prepare(`UPDATE ${device.table} SET session_hash=NULL,session_until=0
      WHERE device_hash=? AND session_hash=?`).bind(device.id,session.session_hash).run();
    return json({ok:true},200,locked.meta.changes===1?[cookie(SESSION,'',0)]:[]);
  }
  if (route === 'GET /api/state') {
    const model=await load(env.DB,keys.data,session.space_id);
    return json({...model,state:viewFor(model.state,session.role,workspace)});
  }
  if (route === 'POST /api/auth/link') return linkIdentity(env.DB,keys.auth,req,identityAuth,session,now);
  if (route === 'PUT /api/state') return save(env.DB,keys.data,session.space_id,req,now,session.role,workspace);
  if (route === 'POST /api/invitations') return invite(env.DB,keys.auth,session,req,now);
  if (route === 'POST /api/account-code') return changeAccountCode(env.DB,keys.auth,session);
  if (route === 'GET /api/devices') return devices(env.DB,session,now);
  if (req.method === 'DELETE' && path.startsWith('/api/devices/')) return revoke(env.DB,session,path.slice('/api/devices/'.length));
  if (route === 'POST /api/ai') return aiSummary(env,keys.data,session,req,now,workspace);
  if (route === 'POST /api/brief') return automaticBrief(env,keys,session,req,now,workspace);
  deny(404,'Halaman tidak ditemukan.');
}

const CANONICAL_HOSTS = {'www.coinoy.id':'coinoy.id'};

export default {
  async scheduled(controller,env,ctx) {
    if(env.COINOY_STAGING!=='1'&&env.COINOY_LIVE!=='1')return;
    const keys=await workerKeys(env);
    ctx.waitUntil(runDigests(env,keys,Math.floor((controller.scheduledTime??Date.now())/1000))
      .then(outcome=>console.log('coinoy.cron',JSON.stringify(outcome)))
      .catch(error=>console.error('coinoy.cron_error',error?.name??'Error',String(error?.message??'').slice(0,160))));
  },
  async email(message,env) {
    if(!env.COINOY_BCA_INBOX||(env.COINOY_STAGING!=='1'&&env.COINOY_LIVE!=='1'))return message.setReject('Unknown recipient');
    const keys=await workerKeys(env);
    return receiveBcaEmail(env,keys,message,moment(),async identity=>
      !env.WRITE_LIMIT||(await env.WRITE_LIMIT.limit({key:'bca:'+identity})).success);
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const canonical = CANONICAL_HOSTS[url.hostname];
    if (canonical) return Response.redirect(`https://${canonical}${url.pathname}${url.search}`,301);
    if (url.pathname.startsWith('/__/') && servesAuthHelper(env,url.hostname)) return proxyAuthHelper(env,request,url);
    if (!url.pathname.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(request);
      if (!asset.headers.get('Content-Type')?.includes('text/html')) return asset;
      const response = new Response(asset.body,asset);
      const config = identityConfig(env,url.hostname);
      const policy = config ? PAGE_POLICY
          .replace("script-src 'self' 'wasm-unsafe-eval'","script-src 'self' 'wasm-unsafe-eval' https://apis.google.com")
          .replace("font-src 'self'","font-src 'self' data:")
          .replace("connect-src 'self'","connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com")
          + `; frame-src https://${config.authDomain}`
        : PAGE_POLICY;
      response.headers.set('Content-Security-Policy',policy);
      response.headers.set('Cache-Control','no-store');
      response.headers.set('Referrer-Policy','no-referrer');
      response.headers.set('X-Content-Type-Options','nosniff');
      response.headers.set('X-Frame-Options','DENY');
      // HTTPS only from now on for this host; subdomains are left alone so mail and other hosts are unaffected.
      if (url.protocol==='https:') response.headers.set('Strict-Transport-Security','max-age=31536000');
      response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
      response.headers.set('Permissions-Policy','camera=(), microphone=(self), geolocation=()');
      if (config) response.headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups');
      return response;
    }
    const {env:measured,timing}=timedEnv(env);
    let response;
    try { response=await api(measured,request,url.pathname,url); }
    catch (error) {
      if (error instanceof RequestError) {
        response = json({error:error.message},error.status);
        if (error.retryAfter) response.headers.set('Retry-After',String(error.retryAfter));
      } else {
        // Only the error kind, a trimmed message and the API path: no request body, query, identity or amounts.
        console.error('coinoy.api_error',url.pathname,error?.name??'Error',String(error?.message??'').slice(0,160));
        response=json({error:'Layanan Coinoy sedang tidak tersedia. Tunggu sebentar, lalu coba lagi.'},503);
      }
    }
    try { response.headers.set('Server-Timing',serverTiming(timing)); } catch { /* Immutable headers keep their response. */ }
    return response;
  },
};
