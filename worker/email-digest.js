import {jakartaDate} from '../domain/cash-calendar.js';
import {alertLines,digestFacts,dueAlerts,emailPattern,monthFacts,monthlyLines,pruneSent,renderEmail,weeklyLines} from '../domain/email-digest.js';
import {bcaSettings} from './bca.js';
import {calendarRequest} from './cash-calendar.js';
import {seal,unseal} from './crypto.js';
import {accountBalance,personalLedger} from './personal-ledger.js';
import {markPushSent,notify,pushAccounts,pushSentKeys} from './push.js';

// Email summary: an opt-in Monday email and a few urgent alerts, sent by the daily cron. The address and settings are
// sealed per account like every other vault; the table holds only the account hash beside the ciphertext.
const sender='ringkasan@coinoy.id';
const aad=account=>'email-digest:'+account;

async function readSettings(db,key,account) {
  const row=await db.prepare('SELECT version,nonce,ciphertext FROM email_digests WHERE account_hash=?').bind(account).first();
  return row?{revision:row.version,data:await unseal(key,row,aad(account))}:null;
}

async function writeSettings(db,key,account,data,revision,now) {
  const version=revision+1;
  const sealed=await seal(key,data,version,aad(account));
  await db.prepare(`INSERT INTO email_digests (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)
    ON CONFLICT(account_hash) DO UPDATE SET version=excluded.version,nonce=excluded.nonce,ciphertext=excluded.ciphertext,
    updated_at=excluded.updated_at`).bind(account,version,sealed.nonce,sealed.ciphertext,now).run();
}

const base64=text=>{
  const bytes=new TextEncoder().encode(text);
  let binary='';
  for(let index=0;index<bytes.length;index+=0x8000)binary+=String.fromCharCode(...bytes.subarray(index,index+0x8000));
  return btoa(binary);
};
const wrap=text=>text.replace(/.{1,76}/g,'$&\r\n');
const headerWord=text=>/^[\x20-\x7e]*$/.test(text)?text:'=?UTF-8?B?'+base64(text)+'?=';

// A plain multipart/alternative message: UTF-8 text and HTML, both base64 so any character survives.
export function mimeMessage({from,to,subject,text,html,now}) {
  const boundary='coinoy-'+crypto.randomUUID();
  return [
    'From: Coinoy <'+from+'>',
    'To: <'+to+'>',
    'Subject: '+headerWord(subject),
    'Date: '+new Date(now*1000).toUTCString(),
    'Message-ID: <'+crypto.randomUUID()+'@coinoy.id>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="'+boundary+'"',
    '',
    '--'+boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap(base64(text)),
    '--'+boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap(base64(html)),
    '--'+boundary+'--',
    '',
  ].join('\r\n');
}

async function cloudflareSend(env,{from,to,raw}) {
  if(!env.DIGEST_MAIL)throw new Error('Email binding missing');
  const {EmailMessage}=await import('cloudflare:email');
  await env.DIGEST_MAIL.send(new EmailMessage(from,to,raw));
}

async function deliver(env,send,settings,content,now) {
  const raw=mimeMessage({from:sender,to:settings.email,...content,now});
  await send(env,{from:sender,to:settings.email,raw});
}

export async function gatherFacts(env,keys,account,now) {
  const today=jakartaDate(new Date(now*1000));
  const [{body:{state}},cash,bank]=await Promise.all([
    personalLedger(env.DB,keys.data,account,now),
    calendarRequest(env.DB,keys.data,account,now,undefined,undefined,accountBalance(env,keys,{identity_hash:account},now)),
    bcaSettings(env,keys,account,now).catch(()=>null),
  ]);
  return digestFacts({ledger:state.ledger,today,cash:cash.status===200?cash.body:null,
    bankView:bank?.status===200?bank.body:null,now:new Date(now*1000).toISOString()});
}

const view=record=>record?{enabled:true,email:record.data.email,weekly:record.data.weekly!==false,alerts:record.data.alerts!==false,
  monthly:record.data.monthly!==false,
  amounts:record.data.amounts===true,language:record.data.language??'id'}:{enabled:false};

// GET reads the settings; POST `save` turns the email on or changes it, `test` sends the Monday email now, `stop`
// removes the address and every record of sent alerts.
export async function emailDigestRequest(env,keys,account,now,action,send=cloudflareSend) {
  const current=await readSettings(env.DB,keys.data,account);
  if(action===undefined)return {status:200,body:view(current)};
  if(action?.type==='stop') {
    await env.DB.prepare('DELETE FROM email_digests WHERE account_hash=?').bind(account).run();
    return {status:200,body:view(null)};
  }
  if(action?.type==='save') {
    const email=typeof action.email==='string'?action.email.trim():'';
    if(email.length>254||!emailPattern.test(email))return {status:422,body:{error:'Tulis alamat email yang valid.'}};
    const data={...(current?.data??{}),email,weekly:action.weekly!==false,alerts:action.alerts!==false,monthly:action.monthly!==false,
      amounts:action.amounts===true,
      language:action.language==='en'?'en':'id',sent:current?.data.sent??{}};
    await writeSettings(env.DB,keys.data,account,data,current?.revision??0,now);
    return {status:200,body:view({data})};
  }
  if(action?.type==='test') {
    if(!current)return {status:409,body:{error:'Simpan alamat email dulu.'}};
    const {language,amounts}=current.data;
    const content=action.kind==='monthly'
      ?monthlyLines(monthFacts((await personalLedger(env.DB,keys.data,account,now)).body.state.ledger,jakartaDate(new Date(now*1000))),{language,amounts})
      :weeklyLines(await gatherFacts(env,keys,account,now),{language,amounts});
    try {
      await deliver(env,send,current.data,renderEmail(content,{language,test:true,url:action.kind==='monthly'?'https://coinoy.id/#harian/bulanan':undefined}),now);
    } catch {
      return {status:502,body:{error:'Email belum bisa dikirim. Alamat tujuan mungkin belum diverifikasi untuk Coinoy.',code:'email_unverified'}};
    }
    return {status:200,body:{...view(current),sent:true}};
  }
  return {status:400,body:{error:'Aksi email ringkasan tidak tersedia.'}};
}

// The daily cron (07.00 WIB): on Mondays the weekly email, every day the alerts not sent before. One account failing
// never stops the others; the result only counts outcomes.
export async function runDigests(env,keys,now,send=cloudflareSend,fetcher=fetch) {
  const today=jakartaDate(new Date(now*1000));
  const monday=new Date(today+'T00:00:00Z').getUTCDay()===1;
  const {results}=await env.DB.prepare('SELECT account_hash FROM email_digests').bind().all();
  const outcome={weekly:0,alerts:0,failed:0};
  for(const {account_hash:account} of results) {
    try {
      const record=await readSettings(env.DB,keys.data,account);
      if(!record)continue;
      const settings=record.data, language=settings.language??'id';
      const weeklyDue=monday&&settings.weekly!==false&&settings.lastWeekly!==today;
      const alertsOn=settings.alerts!==false;
      // On the 1st, last month's report, once per month.
      const reportMonth=today.slice(8,10)==='01'&&settings.monthly!==false?today.slice(0,7):null;
      if(reportMonth&&settings.lastMonthly!==reportMonth) {
        const {body:{state}}=await personalLedger(env.DB,keys.data,account,now);
        await deliver(env,send,settings,renderEmail(monthlyLines(monthFacts(state.ledger,today),{language,amounts:settings.amounts}),
          {language,url:'https://coinoy.id/#harian/bulanan'}),now);
        settings.lastMonthly=reportMonth;
        await writeSettings(env.DB,keys.data,account,settings,record.revision,now);
        record.revision++;
        outcome.monthly=(outcome.monthly??0)+1;
      }
      if(!weeklyDue&&!alertsOn)continue;
      const facts=await gatherFacts(env,keys,account,now);
      let sent=pruneSent(settings.sent,today), lastWeekly=settings.lastWeekly, changed=false;
      if(weeklyDue) {
        await deliver(env,send,settings,renderEmail(weeklyLines(facts,{language,amounts:settings.amounts}),{language}),now);
        lastWeekly=today;changed=true;outcome.weekly++;
      }
      const alerts=alertsOn?dueAlerts(facts,sent,{language}):[];
      // The Monday email already says the same things, so on that day the alerts are marked sent instead of repeated.
      if(alerts.length&&weeklyDue) {
        sent={...sent,...Object.fromEntries(alerts.map(row=>[row.key,today]))};
      } else if(alerts.length) {
        await deliver(env,send,settings,renderEmail(alertLines(alerts,{language}),{language}),now);
        sent={...sent,...Object.fromEntries(alerts.map(row=>[row.key,today]))};
        changed=true;outcome.alerts++;
      }
      if(changed)await writeSettings(env.DB,keys.data,account,{...settings,sent,lastWeekly},record.revision,now);
    } catch {outcome.failed++;}
  }
  // Browser notifications: the same urgent alerts, each once per device set, with their own record of what was sent.
  outcome.pushed=0;
  for(const account of await pushAccounts(env.DB)) {
    try {
      const state=await pushSentKeys(env,keys,account);
      if(!state.subscriptions.length)continue;
      const email=await readSettings(env.DB,keys.data,account).catch(()=>null);
      const language=email?.data.language??'id';
      const facts=await gatherFacts(env,keys,account,now);
      const sent=pruneSent(state.sent,today);
      const alerts=dueAlerts(facts,sent,{language});
      if(!alerts.length)continue;
      await notify(env,keys,account,now,alerts.map(row=>({title:'Coinoy',body:row.text,url:'/',tag:row.key})),fetcher);
      await markPushSent(env,keys,account,now,{...sent,...Object.fromEntries(alerts.map(row=>[row.key,today]))});
      outcome.pushed++;
    } catch {outcome.failed++;}
  }
  return outcome;
}
