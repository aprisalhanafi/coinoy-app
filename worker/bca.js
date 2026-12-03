import PostalMime from 'postal-mime';
import {bankNotices,bcaBookingIssue,BCA_CHANNELS,isBcaAccount,reviewCategories} from '../domain/bca-ledger.js';
import {bankTextFromHtml,noticeTimestamp,parseBcaNotice} from '../domain/bca-notifications.js';
import {isJagoSender} from '../domain/jago-notifications.js';
import {EMAIL_BANK_IDS,emailBankFor,parseEmailBank} from '../domain/email-banks.js';
import {ownDestination} from '../domain/own-transfer.js';
import {activity,amountForCategory,isAutomatic,sumActivity} from '../domain/preview/ledger.js';
import {dayAfter} from '../domain/cash-calendar.js';
import {failure,success} from './account-vault.js';
import {hash,randomToken,seal,unseal} from './crypto.js';
import {personalLedger} from './personal-ledger.js';
import {learnNoticeWithAI} from './notice-ai.js';
import {readWithFormats,validFormat} from '../domain/ai-notice.js';

export const bcaPushPath='/api/webhooks/bca-push';
export const bcaEmailPath='/api/webhooks/bca-email';
const routeColumns={MOBILE_PUSH:'push_hash',EMAIL:'email_hash',inbox:'inbox_hash'};
const packages=new Set(['com.bca','com.bca.mybca.omni.android']);
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const aliasPattern=/^[0-9a-f]{32}$/;
const uuidPattern=/^[0-9a-f-]{36}$/i;
const byIdentity=(db,identity)=>db.prepare('SELECT * FROM bca_notification_connections WHERE account_hash=?').bind(identity).first();
const routeDigest=(keys,channel,token)=>hash(keys.auth,`bca-route:${channel}:${token}`);
const nowIso=now=>new Date(now*1000).toISOString();
const verificationContext=connection=>'bca-forwarding:'+connection.account_hash+':'+connection.email_hash;

function bankDomain(value) {
  const sender=typeof value==='string'?value.trim():'', angle=sender.match(/^[^@<>\r\n]*<([^<>\r\n]+)>$/);
  const domain=(angle?.[1]??sender).match(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@((?:[a-z0-9-]+\.)*bca\.co\.id)$/i)?.[1];
  return domain?.toLowerCase()??'';
}

function senderHost(value) {
  const sender=typeof value==='string'?value.trim():'', angle=sender.match(/^[^@<>\r\n]*<([^<>\r\n]+)>$/);
  return (angle?.[1]??sender).match(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@((?:[a-z0-9-]+\.)+[a-z]{2,})$/i)?.[1].toLowerCase()??'';
}
// Jago, Mandiri and SeaBank mail share the BCA forwarding address; the sender's domain picks the bank.
function partnerBank(value) {
  const host=senderHost(value), bank=emailBankFor(host);
  return bank&&bank!=='bca'?{bank,host}:null;
}
function bankAccounts(connection) {
  try {
    const value=JSON.parse(connection?.bank_accounts||'{}');
    return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  } catch {return {};}
}
export const bankAccountFor=(connection,bank)=>(bank==='jago'?connection?.jago_account:bankAccounts(connection)[bank])??'';
// Each partner bank's recording choice, kept in the same map as "modes": {jago:'auto'}; anything else means review.
function bankModes(connection) {
  const value=bankAccounts(connection).modes;
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
}
export const bankModeFor=(connection,bank)=>bankModes(connection)[bank]==='auto'?'auto':'review';
// The optional last four digits each partner bank's notices must carry, kept as "endings": {jago:'1234'}.
function bankEndings(connection) {
  const value=bankAccounts(connection).endings;
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
}
export const bankEndingFor=(connection,bank)=>/^\d{4}$/.test(bankEndings(connection)[bank]??'')?bankEndings(connection)[bank]:'';
// Email layouts learned while connecting a bank, kept as "formats": {jago:[{kind,marker,amount,date,party}]}. Each holds
// only a marker phrase and labels, and lets the engine read that layout without AI.
const maxFormats=5;
export function bankFormats(connection,bank) {
  const value=bankAccounts(connection).formats?.[bank];
  return Array.isArray(value)?value.filter(validFormat).slice(0,maxFormats):[];
}
async function saveFormat(env,identity,connection,bank,format,now) {
  const map=bankAccounts(connection);
  const kept=bankFormats(connection,bank).filter(row=>row.marker.toLowerCase()!==format.marker.toLowerCase());
  const formats={...(map.formats&&typeof map.formats==='object'&&!Array.isArray(map.formats)?map.formats:{}),
    [bank]:[format,...kept].slice(0,maxFormats)};
  await env.DB.prepare(`INSERT INTO bca_notification_connections (account_hash,ledger_account,bank_accounts,updated_at)
    VALUES (?,'',?,?) ON CONFLICT(account_hash) DO UPDATE SET bank_accounts=excluded.bank_accounts`)
    .bind(identity,JSON.stringify({...map,formats}),now).run();
}
// Built-in readers first, then the layouts this person taught Coinoy for that bank.
function readKnown(connection,bank,input) {
  const parsed=parseEmailBank(bank,input);
  if(parsed.status!=='unreadable')return parsed;
  const learned=readWithFormats(bankFormats(connection,bank),input);
  return learned?{...learned,transaction:{...learned.transaction,...(bank!=='bca'?{bank}:{})}}:parsed;
}
// Partner banks are booked to their own account with their own recording choice and account check, as BCA is.
const partnerRoute=(connection,bank)=>({...connection,ledger_account:bankAccountFor(connection,bank),
  ending:bankEndingFor(connection,bank),mode:bankModeFor(connection,bank)});

function emailClock(date,fallback) {
  if(typeof date==='string'&&date.length<=120&&Number.isFinite(Date.parse(date))) {
    return noticeTimestamp(new Date(date).toISOString())||fallback;
  }
  return fallback;
}

function relayEmail(payload, now) {
  const input=payload.type==='email.received'?payload.data:payload;
  if(!input||typeof input!=='object')return null;
  const from=input.from??input.From??input.sender;
  if(!bankDomain(from))return {forbidden:true};
  const suppliedText=input.text??input['stripped-text']??input['body-plain']??input.TextBody;
  const suppliedHtml=input.html??input['body-html']??input.HtmlBody;
  const text=typeof suppliedText==='string'?suppliedText.trim():'';
  const html=typeof suppliedHtml==='string'?suppliedHtml.trim():'';
  if(!text&&!html)return null;
  const date=emailClock(input.date??input.Date??input.created_at,nowIso(now));
  return {title:input.subject??input.Subject??'',text:text||bankTextFromHtml(html),date,
    messageId:input.message_id??input['Message-Id']??input.messageId??input.email_id};
}

function mobileNotice(payload,now) {
  if(payload.source!=='ANDROID_PUSH'||!packages.has(payload.app_package)||typeof payload.body!=='string'||!payload.body.trim()||
    (payload.title!==undefined&&typeof payload.title!=='string'))return null;
  const date=payload.received_at===undefined?nowIso(now):noticeTimestamp(payload.received_at);
  if(!date||Math.abs(Date.parse(date)-now*1000)>7*86_400_000)return null;
  return {title:payload.title??'',text:payload.body,date,messageId:payload.event_id};
}

function baseInbox(env) {
  const parts=/^([a-z0-9][a-z0-9._-]{0,20})@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(env.COINOY_BCA_INBOX??'');
  return parts?.slice(1).map(part=>part.toLowerCase())??null;
}

async function addressAlias(keys,emailHash) {
  const digest=await hash(keys.auth,'bca-forward-address:'+emailHash);
  const bytes=atob(digest.replaceAll('-','+').replaceAll('_','/'));
  return Array.from(bytes.slice(0,16),byte=>byte.charCodeAt(0).toString(16).padStart(2,'0')).join('');
}

function verifiedByCloudflare(message,domain,strict=false) {
  const auth=(message.headers.get('authentication-results')??'').split(',')[0].replace(/\([^()]*\)/g,'');
  const dmarc=auth.split(';').slice(1).find(result=>/^\s*dmarc=pass(?=\s|$)/i.test(result));
  const aligned=dmarc?.match(/\bheader\.from=([a-z0-9.-]+)/i)?.[1].toLowerCase();
  return /^\s*mx\.cloudflare\.net\s*;/i.test(auth)&&Boolean(dmarc)&&(aligned===domain||(!strict&&!aligned));
}

function gmailForwardingLink(mail) {
  if(mail.from?.address?.toLowerCase()!=='forwarding-noreply@google.com')return null;
  const urls=(mail.text??'')+'\n'+(mail.html??'');
  // Real Gmail links carry encoded brackets and other URL characters (vf-%5BANGjdJ...%5D-...), so take the
  // whole token on Google's host up to whitespace, quotes, or angle brackets, minus trailing punctuation.
  const url=urls.match(/https:\/\/(?:mail|mail-settings)\.google\.com\/mail\/vf-[^\s"'<>]{16,1024}/i)?.[0]
    .replace(/&amp;/g,'&').replace(/[).,;:!?\]]+$/,'');
  return url&&url.length<=1100?url:null;
}

export async function bcaConnectionFor(db,keys,channel,credential) {
  const column=routeColumns[channel];
  if(!column||!(channel==='inbox'?aliasPattern:tokenPattern).test(credential??''))return null;
  const digest=await routeDigest(keys,channel,credential);
  return db.prepare(`SELECT * FROM bca_notification_connections WHERE ${column}=?`).bind(digest).first();
}

async function updateLedger(db,keys,identity,now,action,context) {
  const requestId=crypto.randomUUID();
  for(let attempt=0;attempt<6;attempt++) {
    const {body:{revision}}=await personalLedger(db,keys.data,identity,now);
    const result=await personalLedger(db,keys.data,identity,now,{revision,requestId,action},context);
    if(result.status!==409)return result;
  }
  return failure(503,'Catatan sedang diperbarui. Coba kirim lagi nanti.','bca_recheck');
}

async function deliver(env,keys,connection,channel,input,now,parse=parseBcaNotice,bank='') {
  let notice=parse(input);
  if(notice.status==='ignored')return success({status:'ignored'});
  // Learned layouts are read by the engine. An email no reader understands teaches its layout on arrival: AI reads it
  // once, the verified format is saved, and later emails of that layout are read without AI. Nobody has to paste it.
  if(notice.status==='unreadable'&&channel==='EMAIL') {
    const known=readWithFormats(bankFormats(connection,bank||'bca'),input);
    const learned=known?null:await learnNoticeWithAI(env,connection.account_hash,now,input);
    if(learned?.format)await saveFormat(env,connection.account_hash,connection,bank||'bca',learned.format,now);
    const read=known??learned;
    if(read)notice={status:'parsed',transaction:{...read.transaction,...(bank?{bank}:{})}};
  }
  const stable=notice.transaction?.timeSource==='bank'||notice.transaction?.reference;
  const explicit=typeof input.messageId==='string'&&/^[\x21-\x7e]{1,200}$/.test(input.messageId)?input.messageId:null;
  const fingerprint=explicit?['event',explicit]:['content',input.title,input.text,stable?'':input.date];
  const key=await hash(keys.auth,JSON.stringify(['bca-receipt',connection.account_hash,channel,...fingerprint]));
  const generation=connection[routeColumns[channel]].slice(0,16);
  const context={bca:true,connection,channel,notice,bank,receipt:{key,generation,receivedAt:nowIso(now)}};
  const result=await updateLedger(env.DB,keys,connection.account_hash,now,{type:'bca-delivery',id:crypto.randomUUID()},context);
  return result.status===200?success({status:context.outcome??'duplicate_ignored'}):result;
}

export async function bcaWebhook(env,keys,connection,channel,payload,now) {
  const input=channel==='EMAIL'?relayEmail(payload,now):mobileNotice(payload,now);
  if(input?.forbidden)return failure(403,'Sumber email transaksi BCA tidak terverifikasi.','bca_sender');
  if(!input)return failure(422,channel==='EMAIL'?'Isi email transaksi belum dikirim oleh penerus email.':'Data notifikasi Android belum lengkap atau tidak sesuai.','bca_payload');
  return deliver(env,keys,connection,channel,input,now);
}

export async function receiveBcaEmail(env,keys,message,now,limit) {
  const inbox=baseInbox(env);
  const [local,domain]=inbox??[];
  const [address,host]=message.to.toLowerCase().split('@');
  if(!inbox||host!==domain||!address.startsWith(local+'+'))return message.setReject('Unknown recipient');
  const alias=address.slice(local.length+1);
  const connection=await bcaConnectionFor(env.DB,keys,'inbox',alias);
  if(!connection?.email_hash)return message.setReject('Unknown recipient');
  const from=message.headers.get('from')??'';
  const partner=partnerBank(from);
  const sender=bankDomain(from)||partner?.host||'';
  const forwarding=/(?:^|<)forwarding-noreply@google\.com(?:>|$)/i.test(from.trim());
  if((!sender&&!forwarding)||!verifiedByCloudflare(message,sender||'google.com',forwarding))return message.setReject('Sender authentication required');
  if(message.rawSize>128_000)return message.setReject('Message exceeds size limit');
  if(!(await limit(connection.account_hash)))throw new Error('Email delivery temporarily limited');
  let mail;
  try {
    mail=await PostalMime.parse(message.raw,{maxHeadersSize:16_384,maxNestingDepth:8,maxPartCount:16});
  } catch {return message.setReject('Unsupported mail format');}
  if(forwarding) {
    const url=gmailForwardingLink(mail);
    if(!url)return message.setReject('Unsupported forwarding confirmation');
    const encrypted=await seal(keys.data,{url},1,verificationContext(connection));
    await env.DB.prepare(`UPDATE bca_notification_connections
      SET verification_nonce=?,verification_ciphertext=?,verification_until=? WHERE account_hash=? AND email_hash=?`)
      .bind(encrypted.nonce,encrypted.ciphertext,now+1800,connection.account_hash,connection.email_hash).run();
    return;
  }
  if((partner?senderHost(mail.from?.address):bankDomain(mail.from?.address))!==sender)return message.setReject('Sender authentication required');
  // Mail for a bank without a chosen account, and Jago mail from its promotion mailboxes, is accepted and dropped.
  if(partner&&(!bankAccountFor(connection,partner.bank)||(partner.bank==='jago'&&!isJagoSender(mail.from?.address))))return;
  // A partner receipt laid out as a table reads better from its HTML than from the plain-text part.
  const text=partner&&/<t[dh]\b/i.test(mail.html??'')?bankTextFromHtml(mail.html):mail.text?.trim()?mail.text:bankTextFromHtml(mail.html??'');
  const input={title:mail.subject??'',text,date:emailClock(mail.date,nowIso(now)),messageId:mail.messageId};
  const result=partner?await deliver(env,keys,partnerRoute(connection,partner.bank),'EMAIL',input,now,value=>parseEmailBank(partner.bank,value),partner.bank):
    await deliver(env,keys,connection,'EMAIL',input,now);
  if(result.status!==200)throw new Error('Email transaction could not be queued');
}

async function emailSetupView(keys,connection,inbox,now) {
  if(!connection?.email_hash||!connection.inbox_hash||!inbox)return {};
  const alias=await addressAlias(keys,connection.email_hash);
  const emailAddress=await routeDigest(keys,'inbox',alias)===connection.inbox_hash?inbox[0]+'+'+alias+'@'+inbox[1]:null;
  let verification=null;
  if(connection.verification_until>now&&connection.verification_nonce&&connection.verification_ciphertext) {
    const data=await unseal(keys.data,{version:1,nonce:connection.verification_nonce,ciphertext:connection.verification_ciphertext},
      verificationContext(connection));
    verification=data.url;
  }
  return {emailAddress,verification};
}

async function beginConnection(env,keys,identity,now,action,state,inbox) {
  const channel=action.channel;
  if(!BCA_CHANNELS.includes(channel))return failure(422,'Pilih jalur notifikasi BCA.');
  if(!state.ledger.accounts.some(row=>row.id===action.account&&isBcaAccount(row)))return failure(422,'Pilih rekening bank rupiah di Harian.');
  const native=channel==='EMAIL'&&inbox&&action.relay!==true;
  if(channel==='EMAIL'&&!native&&action.relay!==true)return failure(503,'Alamat penampung email BCA belum tersedia.');
  const key=randomToken(),digest=await routeDigest(keys,channel,key);
  const alias=native?await addressAlias(keys,digest):null;
  const push=channel==='MOBILE_PUSH'?digest:null;
  const email=channel==='EMAIL'?digest:null;
  const aliasHash=alias?await routeDigest(keys,'inbox',alias):null;
  const column=routeColumns[channel];
  const changed=await env.DB.prepare(`INSERT INTO bca_notification_connections
    (account_hash,ledger_account,mode,ending,push_hash,email_hash,inbox_hash,updated_at) VALUES (?,?,'review','',?,?,?,?)
    ON CONFLICT(account_hash) DO UPDATE SET ledger_account=excluded.ledger_account,
      mode=CASE WHEN ledger_account=excluded.ledger_account THEN mode ELSE 'review' END,
      ending=CASE WHEN ledger_account=excluded.ledger_account THEN ending ELSE '' END,
      ${column}=excluded.${column},updated_at=excluded.updated_at${email?',inbox_hash=excluded.inbox_hash':''}
    WHERE ${column} IS NULL AND (ledger_account=excluded.ledger_account OR ledger_account='' OR (push_hash IS NULL AND email_hash IS NULL))`)
    .bind(identity,action.account,push,email,aliasHash,now).run();
  if(!changed.meta.changes)return failure(409,'Sambungan berubah di perangkat lain. Muat ulang pengaturan BCA.','bca_changed');
  return success({credential:native?{channel,address:inbox[0]+'+'+alias+'@'+inbox[1]}:
    {channel,key,path:email?bcaEmailPath:bcaPushPath}});
}

export function presentBank(item) {
  const {receipts,...fields}=item;
  return {...fields,sources:BCA_CHANNELS.filter(source=>receipts[source])};
}

// Transactions booked from bank notices in the last 14 days, newest first, so automatic bookings can be checked and
// recategorised from the Notifications page. Only the fields that page shows leave the server.
function recordedFromBanks(ledger,today) {
  const since=new Date(Date.parse(today+'T00:00:00Z')-13*86_400_000).toISOString().slice(0,10);
  return ledger.transactions.filter(row=>row.bank&&row.date>=since)
    .sort((a,b)=>(b.bank.occurredAt||b.date).localeCompare(a.bank.occurredAt||a.date)).slice(0,30)
    .map(row=>({id:row.id,label:row.label,date:row.date,kind:row.kind,category:row.category,amount:row.amount,
      account:row.account,destination:row.destination??'',split:row.splits.length>0,refund:Boolean(row.refundFor),
      auto:row.bank.auto===true,occurredAt:row.bank.occurredAt??'',bank:row.bank.bank??'bca',party:row.bank.party??''}));
}

// Automatic bookings not yet confirmed in the transaction inbox (same 45-day window as the inbox itself), so the bell
// and the Notifications page agree with the inbox link on Beranda and Transaksi.
function inboxCount(ledger,today) {
  const since=dayAfter(today,-45);
  return ledger.transactions.filter(row=>isAutomatic(row)&&!row.reviewed&&row.date>=since).length;
}

function connectionView(connection,state,today,inbox) {
  const reasonsToRecheck=['account','opening_date','future_date','fractional','capacity'];
  const notices=(state.bca?.notices??[]).filter(row=>row.status==='review'||row.status==='unreadable').map(row=>{
    // The suggested own account for a move is worked out against today's accounts, so new accounts count too.
    const suggestion=ownDestination(state.ledger.accounts,row);
    const item=reasonsToRecheck.includes(row.reason)?{...row,reason:bcaBookingIssue(state.ledger,row,today)||'manual_review'}:row;
    return presentBank(suggestion?{...item,suggestedDestination:suggestion}:item);
  }).reverse();
  const channels={};
  const items=bankNotices(state).filter(row=>row.account===connection?.ledger_account&&(!row.bank||row.bank==='bca'));
  for(const channel of BCA_CHANNELS) {
    const enabled=Boolean(connection?.[routeColumns[channel]]);
    const generation=connection?.[routeColumns[channel]]?.slice(0,16);
    const last=items.reduce((latest,row)=>{
      const receipt=row.receipts[channel];
      const received=enabled&&receipt?.generation===generation?receipt.receivedAt:'';
      return received>latest?received:latest;
    },'');
    channels[channel]={enabled,last};
  }
  const generation=connection?.email_hash?.slice(0,16);
  const banks=Object.fromEntries(EMAIL_BANK_IDS.map(bank=>{
    const account=bankAccountFor(connection,bank);
    const last=bankNotices(state).filter(row=>row.bank===bank&&row.account===account).reduce((latest,row)=>{
      const received=generation&&row.receipts.EMAIL?.generation===generation?row.receipts.EMAIL.receivedAt:'';
      return received>latest?received:latest;
    },'');
    return [bank,{account,last,mode:bankModeFor(connection,bank),ending:bankEndingFor(connection,bank),formats:bankFormats(connection,bank).length}];
  }));
  return {account:connection?.ledger_account??'',mode:connection?.mode??'review',ending:connection?.ending??'',
    banks,jago:banks.jago,
    nativeEmail:Boolean(inbox),channels,notices,recorded:recordedFromBanks(state.ledger,today),toCheck:inboxCount(state.ledger,today),
    accounts:state.ledger.accounts.map(row=>({id:row.id,name:row.name,openingDate:row.openingDate,bank:isBcaAccount(row),currency:row.currency})),
    categories:reviewCategories(state.ledger.categories)};
}

export async function bcaSettings(env,keys,identity,now,action) {
  const inbox=baseInbox(env);
  if(action?.type==='preview') {
    if(typeof action.text!=='string'||!action.text.trim())return failure(422,'Tempel contoh notifikasi untuk diuji.');
    const bank=EMAIL_BANK_IDS.includes(action.bank)?action.bank:'bca';
    const input={title:typeof action.title==='string'?action.title:'',text:action.text,date:nowIso(now)};
    const known=readKnown(await byIdentity(env.DB,identity),bank,input);
    if(known.status!=='unreadable')return success({preview:known});
    // A layout nobody taught yet: AI reads the sample and proposes a format, which is saved only on "Pakai format ini".
    return success({preview:await learnNoticeWithAI(env,identity,now,input)??known});
  }
  let connection=await byIdentity(env.DB,identity);
  let {body:{state,today}}=await personalLedger(env.DB,keys.data,identity,now);
  let credential,posted;
  if(action?.type==='start') {
    const result=await beginConnection(env,keys,identity,now,action,state,inbox);
    if(result.status!==200)return result;
    credential=result.body.credential;
  } else if(action?.type==='configure') {
    const account=state.ledger.accounts.find(row=>row.id===action.account);
    if(!isBcaAccount(account))return failure(422,'Pilih rekening bank rupiah di Harian.');
    if(!['review','auto'].includes(action.mode)||typeof action.ending!=='string'||!/^(?:[0-9]{4})?$/.test(action.ending))
      return failure(422,'Isi empat digit terakhir rekening atau biarkan kosong.');
    const change=await env.DB.prepare(`INSERT INTO bca_notification_connections (account_hash,ledger_account,mode,ending,updated_at)
      VALUES (?,?,?,?,?) ON CONFLICT(account_hash) DO UPDATE SET ledger_account=excluded.ledger_account,
        mode=excluded.mode,ending=excluded.ending,updated_at=excluded.updated_at
      WHERE ledger_account=excluded.ledger_account OR ledger_account='' OR (push_hash IS NULL AND email_hash IS NULL)`)
      .bind(identity,account.id,action.mode,action.ending,now).run();
    if(!change.meta.changes)return failure(409,'Putuskan kedua jalur sebelum mengganti rekening tujuan.');
  } else if(action?.type==='enable'||action?.type==='disable') {
    const channel=action.channel;
    if(!BCA_CHANNELS.includes(channel)||!connection)return failure(422,'Simpan rekening tujuan sebelum mengatur jalur.');
    if(action.type==='enable'&&!state.ledger.accounts.some(row=>row.id===connection.ledger_account&&isBcaAccount(row)))
      return failure(422,'Simpan rekening tujuan sebelum mengatur jalur.');
    const key=action.type==='enable'?randomToken():null;
    const digest=key?await routeDigest(keys,channel,key):null;
    const alias=digest&&inbox&&channel==='EMAIL'?await addressAlias(keys,digest):null;
    const routes=channel==='EMAIL'?
      'email_hash=?,inbox_hash=?,verification_nonce=NULL,verification_ciphertext=NULL,verification_until=NULL':'push_hash=?';
    const change=await env.DB.prepare(`UPDATE bca_notification_connections SET ${routes},updated_at=? WHERE account_hash=? AND ledger_account=?`)
      .bind(digest,...(channel==='EMAIL'?[alias?await routeDigest(keys,'inbox',alias):null]:[]),now,identity,connection.ledger_account).run();
    if(!change.meta.changes)return failure(409,'Rekening tujuan berubah. Muat ulang pengaturan BCA.');
    if(key)credential={channel,key,path:channel==='EMAIL'?bcaEmailPath:bcaPushPath,
      ...(alias?{address:`${inbox[0]}+${alias}@${inbox[1]}`}:{})};
  } else if(/^(?:bank|jago)-(?:configure|address|disconnect)$/.test(action?.type??'')) {
    // Jago keeps its own column; banks added later live in the bank_accounts map. "jago-*" stays for older pages.
    const bank=action.type.startsWith('jago-')?'jago':action.bank, step=action.type.split('-')[1];
    if(!EMAIL_BANK_IDS.includes(bank))return failure(422,'Pilih bank yang didukung.');
    const others=EMAIL_BANK_IDS.filter(id=>id!==bank).map(id=>bankAccountFor(connection,id)).filter(Boolean);
    if(step==='configure') {
      const account=state.ledger.accounts.find(row=>row.id===action.account);
      if(!isBcaAccount(account))return failure(422,'Pilih rekening bank rupiah di Harian.');
      if(connection?.ledger_account===account.id&&(connection.push_hash||connection.email_hash))
        return failure(422,'Rekening ini sudah menampung transaksi BCA. Pilih rekening lain.');
      if(others.includes(account.id))return failure(422,'Rekening ini sudah dipakai bank lain. Pilih rekening lain.');
      if(action.mode!==undefined&&!['review','auto'].includes(action.mode))return failure(422,'Isi empat digit terakhir rekening atau biarkan kosong.');
      if(action.ending!==undefined&&(typeof action.ending!=='string'||!/^(?:[0-9]{4})?$/.test(action.ending)))
        return failure(422,'Isi empat digit terakhir rekening atau biarkan kosong.');
      // A new account starts in review with no account check, as BCA does; the same account keeps both unless sent.
      const same=bankAccountFor(connection,bank)===account.id;
      const mode=action.mode??(same?bankModeFor(connection,bank):'review');
      const ending=action.ending??(same?bankEndingFor(connection,bank):'');
      const map={...bankAccounts(connection),modes:{...bankModes(connection),[bank]:mode},endings:{...bankEndings(connection),[bank]:ending}};
      if(bank==='jago')await env.DB.prepare(`INSERT INTO bca_notification_connections (account_hash,ledger_account,jago_account,bank_accounts,updated_at)
        VALUES (?,'',?,?,?) ON CONFLICT(account_hash) DO UPDATE SET jago_account=excluded.jago_account,bank_accounts=excluded.bank_accounts`)
        .bind(identity,account.id,JSON.stringify(map),now).run();
      else await env.DB.prepare(`INSERT INTO bca_notification_connections (account_hash,ledger_account,bank_accounts,updated_at)
        VALUES (?,'',?,?) ON CONFLICT(account_hash) DO UPDATE SET bank_accounts=excluded.bank_accounts`)
        .bind(identity,JSON.stringify({...map,[bank]:account.id}),now).run();
    } else if(step==='address') {
      if(!inbox)return failure(503,'Alamat penampung email belum tersedia.');
      if(!bankAccountFor(connection,bank))return failure(422,'Pilih rekening untuk bank ini dulu.');
      if(!connection.email_hash) {
        const digest=await routeDigest(keys,'EMAIL',randomToken());
        const alias=await addressAlias(keys,digest);
        await env.DB.prepare(`UPDATE bca_notification_connections SET email_hash=?,inbox_hash=?,
          verification_nonce=NULL,verification_ciphertext=NULL,verification_until=NULL WHERE account_hash=? AND email_hash IS NULL`)
          .bind(digest,await routeDigest(keys,'inbox',alias),identity).run();
      }
    } else if(connection) {
      // Disconnecting forgets the bank's recording choice too, so reconnecting starts in review.
      const {[bank]:_removed,...rest}=bankAccounts(connection);
      const {[bank]:_mode,...modes}=bankModes(connection);
      const {[bank]:_ending,...endings}=bankEndings(connection);
      await env.DB.prepare(`UPDATE bca_notification_connections SET bank_accounts=?${bank==='jago'?',jago_account=NULL':''} WHERE account_hash=?`)
        .bind(JSON.stringify({...rest,modes,endings}),identity).run();
    }
  } else if(action?.type==='clear-verification') {
    await env.DB.prepare(`UPDATE bca_notification_connections
      SET verification_nonce=NULL,verification_ciphertext=NULL,verification_until=NULL WHERE account_hash=? AND email_hash=?`)
      .bind(identity,connection?.email_hash??null).run();
  } else if(action?.type==='approve'||action?.type==='dismiss') {
    if(!uuidPattern.test(action.id??''))return failure(422,'Pilih notifikasi untuk dilanjutkan.');
    const newCategory=action.type==='approve'&&action.newCategory&&typeof action.newCategory.name==='string'
      ?{name:action.newCategory.name,position:typeof action.newCategory.position==='string'?action.newCategory.position:''}:undefined;
    const result=await updateLedger(env.DB,keys,identity,now,{type:'bca-'+action.type,id:action.id,
      category:action.category,destination:action.destination,newCategory},{bca:true});
    if(result.status!==200)return result;
    state=result.body.state;
  } else if(action?.type==='recategorize') {
    if(!uuidPattern.test(action.id??''))return failure(422,'Pilih transaksi yang mau diubah.');
    const newCategory=action.newCategory&&typeof action.newCategory.name==='string'
      ?{name:action.newCategory.name,position:typeof action.newCategory.position==='string'?action.newCategory.position:''}:undefined;
    if(!newCategory&&typeof action.category!=='string')return failure(422,'Pilih kategori transaksi yang valid.');
    const result=await updateLedger(env.DB,keys,identity,now,{type:'bca-recategorize',id:action.id,category:action.category,newCategory},{bca:true});
    if(result.status!==200)return result;
    state=result.body.state;
  } else if(action?.type==='format-save') {
    // Keeps a format proposed by "Cek format email" once it reads the same sample again here.
    const bank=['bca',...EMAIL_BANK_IDS].includes(action.bank)?action.bank:'';
    const format=action.format&&{kind:action.format.kind,marker:action.format.marker,amount:action.format.amount,
      date:action.format.date??'',party:action.format.party??''};
    if(!bank||!validFormat(format)||typeof action.text!=='string'||action.text.length>20_000||
      !readWithFormats([format],{title:typeof action.title==='string'?action.title:'',text:action.text,date:nowIso(now)}))
      return failure(422,'Format email ini belum bisa disimpan. Cek format sekali lagi.');
    await saveFormat(env,identity,connection,bank,format,now);
  } else if(action?.type==='reread') {
    if(!uuidPattern.test(action.id??''))return failure(422,'Pilih notifikasi untuk dibaca ulang.');
    if(typeof action.text!=='string'||!action.text.trim()||action.text.length>20_000)return failure(422,'Tempel isi email transaksi untuk dibaca ulang.');
    // Pasted text or a screenshot's text that no reader knows is read by AI here; the ledger step only uses that result
    // when its own readers fail too.
    const input={title:typeof action.title==='string'?action.title:'',text:action.text,date:nowIso(now)};
    // The notice's bank, or every bank for notices saved before the bank was kept.
    const item=bankNotices(state).find(row=>row.id===action.id);
    const banks=item?.bank?[item.bank]:['jago','bca',...EMAIL_BANK_IDS.filter(id=>id!=='jago')];
    let read=banks.map(bank=>readKnown(connection,bank,input)).find(row=>row.status==='parsed');
    if(!read) {
      // Teaching the layout from this email: AI proposes the format, the engine reads the next ones.
      const learned=await learnNoticeWithAI(env,identity,now,input);
      if(learned?.format)await saveFormat(env,identity,connection,item?.bank??'bca',learned.format,now);
      read=learned;
    }
    const result=await updateLedger(env.DB,keys,identity,now,{type:'bca-reread',id:action.id,title:action.title,text:action.text,
      ...(read?.transaction?.reader?{transaction:read.transaction}:{})},{bca:true});
    if(result.status!==200)return result;
    state=result.body.state;
  } else if(action?.type==='approve-all') {
    if(!Array.isArray(action.ids)||!action.ids.length||action.ids.length>100||!action.ids.every(id=>uuidPattern.test(id??'')))
      return failure(422,'Pilih notifikasi untuk dicatat.');
    const context={bca:true};
    const result=await updateLedger(env.DB,keys,identity,now,{type:'bca-approve-many',ids:action.ids},context);
    if(result.status!==200)return result;
    state=result.body.state;
    posted=context.posted??0;
  } else if(action) return failure(400,'Aksi Notifikasi BCA tidak tersedia.');
  if(action)connection=await byIdentity(env.DB,identity);
  return success({...connectionView(connection,state,today,inbox),...await emailSetupView(keys,connection,inbox,now),
    ...(credential?{credential}:{}),...(posted===undefined?{}:{posted})});
}

export async function bcaTransactionRead(db,keys,identity,url,now,summary) {
  const {body:{state:{ledger},today}}=await personalLedger(db,keys.data,identity,now);
  const params=url.searchParams,month=params.get('month')??today.slice(0,7),type=params.get('type')??'';
  const category=params.get('category')??'',query=params.get('search')??'';
  if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(month)||!['','INCOME','EXPENSE','TRANSFER'].includes(type)||
    query.length>120||category.length>64)return failure(422,'Periksa bulan dan filter transaksi.');
  const rows=activity(ledger,{from:month+'-01',to:month+'-31',category,query})
    .filter(row=>!type||row.kind===type.toLowerCase())
    .sort((a,b)=>b.date.localeCompare(a.date)||(b.bank?.occurredAt??'').localeCompare(a.bank?.occurredAt??''));
  if(summary) {
    const totals=sumActivity(rows,category);
    const daily={};
    for(const row of rows) {
      if(row.pending||row.kind==='transfer')continue;
      daily[row.date]??={income:0,expense:0};
      daily[row.date][row.kind]+=amountForCategory(row,category);
    }
    return success({month,...totals,daily,count:rows.length});
  }
  const offset=Number(params.get('offset')??0),limit=Number(params.get('limit')??50);
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)
    return failure(422,'Pilih jumlah dan halaman transaksi yang valid.');
  return success({month,count:rows.length,offset,limit,transactions:rows.slice(offset,offset+limit).map(row=>
    row.bank?{...row,bank:presentBank(row.bank)}:row)});
}

export async function updateTransactionCategory(db,keys,identity,now,id,input) {
  if(!uuidPattern.test(id)||typeof input.category!=='string')return failure(422,'Pilih kategori transaksi yang valid.');
  const result=await updateLedger(db,keys,identity,now,{type:'transaction-category',ids:[id],category:input.category});
  if(result.status!==200)return result;
  const row=result.body.state.ledger.transactions.find(row=>row.id===id);
  return success({transaction:row.bank?{...row,bank:presentBank(row.bank)}:row});
}
