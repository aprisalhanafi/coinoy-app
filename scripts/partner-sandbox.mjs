import {createHash,createHmac,createPublicKey,randomInt,sign} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {cashDate} from '../domain/cash-calendar.js';
import {checkoutIsSynthetic,checkoutReference,checkoutSessionId,stagingOrigin,testCheckoutAmount} from '../domain/partner-sandbox.js';

const briHost='https://sandbox.partner.api.bri.co.id';
const briTokenPath='/snap/v1.0/access-token/b2b';
const briStatementPath='/snap/v2.1/bank-statement';
const xenditHost='https://api.xendit.co';
const dateWithOffset=date=>date.toISOString().replace('Z','+00:00');

function requireInput(condition,message) {
  if(!condition)throw new Error(message);
}

async function providerJson(fetcher,url,options) {
  let response;
  try {
    response=await fetcher(url,{...options,redirect:'manual',signal:AbortSignal.timeout(15_000)});
  } catch {
    throw new Error('Permintaan terputus. Cek status di dasbor penyedia sebelum mencoba lagi.');
  }
  if(!response.ok) {
    const providerCode=await response.json().then(value=>value.error_code??value.responseCode).catch(()=>null);
    const detail=/^[A-Z0-9_]{1,64}$/.test(providerCode??'')?' ('+providerCode+')':'';
    throw new Error('Penyedia mengembalikan HTTP '+response.status+detail+'.');
  }
  try {
    return await response.json();
  } catch {
    throw new Error('Penyedia tidak mengembalikan respons JSON yang valid.');
  }
}

export async function briStatement(config,{fetcher=fetch,clock=()=>new Date(),externalId=()=>randomInt(100_000_000,1_000_000_000)}={}) {
  const {clientId,clientSecret,partnerId,channelId,privateKey,testAccount,from,to}=config;
  requireInput(/^[A-Za-z0-9_.-]{1,128}$/.test(clientId??'')&&typeof clientSecret==='string'&&clientSecret.length>0&&
    /^[A-Za-z0-9-]{1,36}$/.test(partnerId??'')&&/^[A-Za-z0-9]{1,5}$/.test(channelId??''),
    'Gunakan kredensial, partner ID, dan channel ID dari aplikasi sandbox BRIAPI.');
  requireInput(/^\d{15,16}$/.test(testAccount??''),'Gunakan nomor rekening uji dari BRIAPI.');
  const fromDate=cashDate(from),toDate=cashDate(to);
  requireInput(fromDate<=toDate,'Tanggal akhir mutasi harus sama dengan atau sesudah tanggal awal.');
  const post=(path,headers,body)=>providerJson(fetcher,briHost+path,{method:'POST',body,
    headers:{'Content-Type':'application/json',...headers}});
  const tokenTime=dateWithOffset(clock());
  let tokenSignature;
  try {tokenSignature=sign('RSA-SHA256',Buffer.from(clientId+'|'+tokenTime),privateKey).toString('base64');}
  catch {throw new Error('Pasangan kunci BRI belum siap di profil Windows ini.');}
  const token=await post(briTokenPath,{'X-CLIENT-KEY':clientId,'X-TIMESTAMP':tokenTime,'X-SIGNATURE':tokenSignature},
    JSON.stringify({grantType:'client_credentials'}));
  requireInput((token?.responseCode==null||token.responseCode==='2007300')&&/^Bearer(?:Token)?$/i.test(token?.tokenType??'')&&
    typeof token.accessToken==='string'&&/^[\x21-\x7e]{1,4096}$/.test(token.accessToken),
    'BRI sandbox belum menerbitkan token B2B.');
  const body=JSON.stringify({accountNo:testAccount,fromDateTime:fromDate+'T00:00:00+07:00',toDateTime:toDate+'T23:59:59+07:00'});
  const timestamp=dateWithOffset(clock());
  const digest=createHash('sha256').update(body).digest('hex');
  const signature=createHmac('sha512',clientSecret)
    .update(['POST',briStatementPath,token.accessToken,digest,timestamp].join(':')).digest('base64');
  const statement=await post(briStatementPath,{Authorization:'Bearer '+token.accessToken,'X-TIMESTAMP':timestamp,
    'X-SIGNATURE':signature,'X-PARTNER-ID':partnerId,'CHANNEL-ID':channelId,'X-EXTERNAL-ID':String(externalId())},body);
  requireInput(statement?.responseCode==='2001400','BRI belum mengembalikan mutasi berstatus berhasil.');
  const details=statement.detailData??[];
  requireInput(Array.isArray(details),'Format mutasi BRI sandbox berbeda dari kontrak.');
  let credits=0,debits=0;
  for(const row of details) {
    const kind=String(row?.type).toUpperCase();
    requireInput((kind==='CREDIT'||kind==='DEBIT')&&row.amount?.currency==='IDR'&&
      typeof row.amount.value==='string'&&/^\d{1,15}(?:\.00)?$/.test(row.amount.value)&&
      /^\d{4}-\d{2}-\d{2}T/.test(row.transactionDate??'')&&Number.isFinite(Date.parse(row.transactionDate)),
      'Ada baris mutasi BRI sandbox yang tidak cocok dengan kontrak.');
    if(kind==='CREDIT')credits++;
    else debits++;
  }
  return {provider:'BRIAPI',environment:'sandbox',credits,debits};
}

function xendit(config,fetcher,path,payload,headers={}) {
  requireInput(/^xnd_development_[A-Za-z0-9_-]+$/.test(config.apiKey??''),
    'Gunakan secret key Xendit Test Mode.');
  const authorization='Basic '+Buffer.from(config.apiKey+':').toString('base64');
  return providerJson(fetcher,xenditHost+path,{method:payload?'POST':'GET',
    headers:{Authorization:authorization,...(payload?{'Content-Type':'application/json'}:{}),...headers},
    ...(payload?{body:JSON.stringify(payload)}:{})});
}

function summarizeCheckout(value,expected) {
  requireInput(checkoutIsSynthetic(value)&&Object.entries(expected).every(([name,id])=>value[name]===id),
    'Rincian sesi Xendit tidak cocok dengan uji Coinoy.');
  return {provider:'Xendit',environment:'test',session:value.payment_session_id,reference:value.reference_id,status:value.status};
}

export async function startCheckout(config,{fetcher=fetch}={}) {
  requireInput(checkoutReference.test(config.reference??''),'Buat referensi checkout sandbox lebih dulu.');
  const value=await xendit(config,fetcher,'/sessions',{reference_id:config.reference,session_type:'PAY',mode:'PAYMENT_LINK',
    amount:testCheckoutAmount,currency:'IDR',country:'ID',allow_save_payment_method:'DISABLED',
    success_return_url:stagingOrigin,cancel_return_url:stagingOrigin});
  const result=summarizeCheckout(value,{reference_id:config.reference});
  let target;
  try {target=new URL(value.payment_link_url);}
  catch {throw new Error('Xendit tidak mengirim tautan checkout sandbox.');}
  requireInput(target.origin==='https://dev.xen.to'&&!target.username&&!target.password&&result.status==='ACTIVE',
    'Xendit tidak mengirim tautan checkout aktif dari Test Mode.');
  return {...result,checkoutUrl:target.href};
}

export async function checkCheckout(config,{fetcher=fetch}={}) {
  requireInput(checkoutSessionId.test(config.session??'')&&checkoutReference.test(config.reference??''),
    'Gunakan ID sesi dan referensi dari checkout uji Coinoy.');
  const value=await xendit(config,fetcher,'/sessions/'+config.session);
  return summarizeCheckout(value,{payment_session_id:config.session,reference_id:config.reference});
}

const actions={bri:briStatement,checkout:startCheckout,'checkout-status':checkCheckout,
  'bri-public-key':({privateKey})=>({publicKey:createPublicKey(privateKey).export({type:'spki',format:'pem'})})};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const action=process.argv[2];
  try {
    requireInput(Object.hasOwn(actions,action),'Pilih operasi sandbox Coinoy.');
    let input='';
    process.stdin.setEncoding('utf8');
    for await(const chunk of process.stdin)input+=chunk;
    console.log(JSON.stringify(await actions[action](JSON.parse(input))));
  } catch(error) {
    console.error(error instanceof SyntaxError?'Konfigurasi uji harus berupa JSON yang valid.':error.message);
    process.exitCode=1;
  }
}
