import PostalMime from 'postal-mime';
import {bankNotices,bcaBookingIssue,BCA_CHANNELS,isBcaAccount} from '../domain/bca-ledger.js';
import {bankTextFromHtml,noticeTimestamp,parseBcaNotice} from '../domain/bca-notifications.js';
import {activity,amountForCategory,sumActivity} from '../domain/preview/ledger.js';
import {failure,success} from './account-vault.js';
import {hash,randomToken} from './crypto.js';
import {personalLedger} from './personal-ledger.js';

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

function bankDomain(value) {
  const sender=typeof value==='string'?value.trim():'', angle=sender.match(/^[^@<>\r\n]*<([^<>\r\n]+)>$/);
  const domain=(angle?.[1]??sender).match(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@((?:[a-z0-9-]+\.)*bca\.co\.id)$/i)?.[1];
  return domain?.toLowerCase()??'';
}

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

async function deliver(env,keys,connection,channel,input,now) {
  const notice=parseBcaNotice(input);
  if(notice.status==='ignored')return success({status:'ignored'});
  const stable=notice.transaction?.timeSource==='bank'||notice.transaction?.reference;
  const explicit=typeof input.messageId==='string'&&/^[\x21-\x7e]{1,200}$/.test(input.messageId)?input.messageId:null;
  const fingerprint=explicit?['event',explicit]:['content',input.title,input.text,stable?'':input.date];
  const key=await hash(keys.auth,JSON.stringify(['bca-receipt',connection.account_hash,channel,...fingerprint]));
  const generation=connection[routeColumns[channel]].slice(0,16);
  const context={bca:true,connection,channel,notice,receipt:{key,generation,receivedAt:nowIso(now)}};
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
  const sender=bankDomain(message.headers.get('from'));
  // Cloudflare prepends the first result. Headers.get can join untrusted subsequent values with commas.
  const auth=(message.headers.get('authentication-results')??'').split(',')[0].replace(/\([^()]*\)/g,'');
  const dmarc=auth.split(';').slice(1).find(result=>/^\s*dmarc=pass(?=\s|$)/i.test(result));
  const aligned=dmarc?.match(/\bheader\.from=([a-z0-9.-]+)/i)?.[1].toLowerCase();
  if(!sender||!/^\s*mx\.cloudflare\.net\s*;/i.test(auth)||!dmarc||(aligned&&aligned!==sender))return message.setReject('Sender authentication required');
  if(message.rawSize>128_000)return message.setReject('Message exceeds size limit');
  if(!(await limit(connection.account_hash)))throw new Error('Email delivery temporarily limited');
  let mail;
  try {
    mail=await PostalMime.parse(message.raw,{maxHeadersSize:16_384,maxNestingDepth:8,maxPartCount:16});
  } catch {return message.setReject('Unsupported mail format');}
  if(bankDomain(mail.from?.address)!==sender)return message.setReject('Sender authentication required');
  const input={title:mail.subject??'',text:mail.text?.trim()?mail.text:bankTextFromHtml(mail.html??''),
    date:emailClock(mail.date,nowIso(now)),messageId:mail.messageId};
  const result=await deliver(env,keys,connection,'EMAIL',input,now);
  if(result.status!==200)throw new Error('Email transaction could not be queued');
}

export function presentBank(item) {
  const {receipts,...fields}=item;
  return {...fields,sources:BCA_CHANNELS.filter(source=>receipts[source])};
}

function connectionView(connection,state,today,inbox) {
  const reasonsToRecheck=['account','opening_date','future_date','fractional','capacity'];
  const notices=(state.bca?.notices??[]).filter(row=>row.status==='review'||row.status==='unreadable').map(row=>{
    if(!reasonsToRecheck.includes(row.reason))return presentBank(row);
    return presentBank({...row,reason:bcaBookingIssue(state.ledger,row,today)||'manual_review'});
  }).reverse();
  const channels={};
  const items=bankNotices(state).filter(row=>row.account===connection?.ledger_account);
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
  return {account:connection?.ledger_account??'',mode:connection?.mode??'review',ending:connection?.ending??'',
    nativeEmail:Boolean(inbox),channels,notices,
    accounts:state.ledger.accounts.map(row=>({id:row.id,name:row.name,openingDate:row.openingDate,bank:isBcaAccount(row),currency:row.currency})),
    categories:state.ledger.categories};
}

export async function bcaSettings(env,keys,identity,now,action) {
  const inbox=baseInbox(env);
  if(action?.type==='preview') {
    if(typeof action.text!=='string'||!action.text.trim())return failure(422,'Tempel contoh notifikasi untuk diuji.');
    return success({preview:parseBcaNotice({title:action.title,text:action.text,date:nowIso(now)})});
  }
  let connection=await byIdentity(env.DB,identity);
  let {body:{state,today}}=await personalLedger(env.DB,keys.data,identity,now);
  let credential;
  if(action?.type==='configure') {
    const account=state.ledger.accounts.find(row=>row.id===action.account);
    if(!isBcaAccount(account))return failure(422,'Pilih rekening bank rupiah di Harian.');
    if(!['review','auto'].includes(action.mode)||typeof action.ending!=='string'||!/^(?:[0-9]{4})?$/.test(action.ending))
      return failure(422,'Isi empat digit terakhir rekening atau biarkan kosong.');
    const change=await env.DB.prepare(`INSERT INTO bca_notification_connections (account_hash,ledger_account,mode,ending,updated_at)
      VALUES (?,?,?,?,?) ON CONFLICT(account_hash) DO UPDATE SET ledger_account=excluded.ledger_account,
        mode=excluded.mode,ending=excluded.ending,updated_at=excluded.updated_at
      WHERE ledger_account=excluded.ledger_account OR (push_hash IS NULL AND email_hash IS NULL)`)
      .bind(identity,account.id,action.mode,action.ending,now).run();
    if(!change.meta.changes)return failure(409,'Putuskan kedua jalur sebelum mengganti rekening tujuan.');
  } else if(action?.type==='enable'||action?.type==='disable') {
    const channel=action.channel;
    if(!BCA_CHANNELS.includes(channel)||!connection)return failure(422,'Simpan rekening tujuan sebelum mengatur jalur.');
    if(action.type==='enable'&&!state.ledger.accounts.some(row=>row.id===connection.ledger_account&&isBcaAccount(row)))
      return failure(422,'Simpan rekening tujuan sebelum mengatur jalur.');
    const key=action.type==='enable'?randomToken():null;
    const alias=key&&inbox&&channel==='EMAIL'?crypto.randomUUID().replaceAll('-',''):null;
    const digest=key?await routeDigest(keys,channel,key):null;
    const routes=channel==='EMAIL'?'email_hash=?,inbox_hash=?':'push_hash=?';
    const change=await env.DB.prepare(`UPDATE bca_notification_connections SET ${routes},updated_at=? WHERE account_hash=? AND ledger_account=?`)
      .bind(digest,...(channel==='EMAIL'?[alias?await routeDigest(keys,'inbox',alias):null]:[]),now,identity,connection.ledger_account).run();
    if(!change.meta.changes)return failure(409,'Rekening tujuan berubah. Muat ulang pengaturan BCA.');
    if(key)credential={channel,key,path:channel==='EMAIL'?bcaEmailPath:bcaPushPath,
      ...(alias?{address:`${inbox[0]}+${alias}@${inbox[1]}`}:{})};
  } else if(action?.type==='approve'||action?.type==='dismiss') {
    if(!uuidPattern.test(action.id??''))return failure(422,'Pilih notifikasi untuk dilanjutkan.');
    const result=await updateLedger(env.DB,keys,identity,now,{type:'bca-'+action.type,id:action.id,
      category:action.category,destination:action.destination},{bca:true});
    if(result.status!==200)return result;
    state=result.body.state;
  } else if(action) return failure(400,'Aksi Notifikasi BCA tidak tersedia.');
  if(action)connection=await byIdentity(env.DB,identity);
  return success({...connectionView(connection,state,today,inbox),...(credential?{credential}:{})});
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
