import {seal,unseal} from './crypto.js';

// Web Push without a payload: the push service (Google, Mozilla, Apple) only learns that something is waiting.
// The service worker then reads the message from /api/push/pending with the person's own cookie, so notification
// text never passes through a third party. Subscriptions and waiting messages are sealed per account.
const aad=account=>'push:'+account;
const encoder=new TextEncoder();
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');

async function readState(db,key,account) {
  const row=await db.prepare('SELECT version,nonce,ciphertext FROM push_state WHERE account_hash=?').bind(account).first();
  return row?{revision:row.version,data:await unseal(key,row,aad(account))}:{revision:0,data:{subscriptions:[],pending:[],sent:{}}};
}

async function writeState(db,key,account,data,revision,now) {
  if(!data.subscriptions.length&&!data.pending.length) {
    await db.prepare('DELETE FROM push_state WHERE account_hash=?').bind(account).run();
    return;
  }
  const version=revision+1;
  const sealed=await seal(key,data,version,aad(account));
  await db.prepare(`INSERT INTO push_state (account_hash,version,nonce,ciphertext,updated_at) VALUES (?,?,?,?,?)
    ON CONFLICT(account_hash) DO UPDATE SET version=excluded.version,nonce=excluded.nonce,ciphertext=excluded.ciphertext,
    updated_at=excluded.updated_at`).bind(account,version,sealed.nonce,sealed.ciphertext,now).run();
}

// The VAPID key pair: public key as a var (it is public), private key as a secret JWK.
export async function vapidKeys(env) {
  if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK)return null;
  const jwk=JSON.parse(env.VAPID_PRIVATE_JWK);
  const privateKey=await crypto.subtle.importKey('jwk',{...jwk,key_ops:['sign']},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  return {publicKey:env.VAPID_PUBLIC_KEY,privateKey};
}

// RFC 8292: a short-lived ES256 token naming the push service origin, signed with the private key.
export async function vapidToken(keys,endpoint,now) {
  const header=b64url(encoder.encode(JSON.stringify({typ:'JWT',alg:'ES256'})));
  const claims=b64url(encoder.encode(JSON.stringify({aud:new URL(endpoint).origin,exp:now+12*3600,sub:'https://coinoy.id'})));
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,encoder.encode(header+'.'+claims));
  return header+'.'+claims+'.'+b64url(signature);
}

const allowedPush=/^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com)\//;

async function ping(keys,subscription,now,fetcher) {
  const token=await vapidToken(keys,subscription.endpoint,now);
  const response=await fetcher(subscription.endpoint,{method:'POST',headers:{
    Authorization:`vapid t=${token}, k=${keys.publicKey}`,TTL:'86400',Urgency:'normal','Content-Length':'0'}});
  return response.status;
}

// Adds messages for an account and wakes every subscribed browser. Subscriptions the push service no longer knows
// (404/410) are dropped. Returns how many browsers were reached.
export async function notify(env,keys,account,now,messages,fetcher=fetch) {
  const vapid=await vapidKeys(env);
  const current=await readState(env.DB,keys.data,account);
  if(!vapid||!current.data.subscriptions.length)return 0;
  const pending=[...current.data.pending,...messages.map(row=>({id:crypto.randomUUID(),at:now,...row}))].slice(-10);
  let reached=0;
  const kept=[];
  for(const subscription of current.data.subscriptions) {
    try {
      const status=await ping(vapid,subscription,now,fetcher);
      if(status===404||status===410)continue;
      if(status>=200&&status<300)reached++;
    } catch {}
    kept.push(subscription);
  }
  await writeState(env.DB,keys.data,account,{...current.data,subscriptions:kept,pending},current.revision,now);
  return reached;
}

// Messages waiting for the service worker; reading them clears them. Old ones expire after two days.
export async function takePending(env,keys,account,now) {
  const current=await readState(env.DB,keys.data,account);
  const messages=current.data.pending.filter(row=>now-row.at<2*86400);
  if(current.data.pending.length)await writeState(env.DB,keys.data,account,{...current.data,pending:[]},current.revision,now);
  return messages.map(({title,body,url,tag})=>({title,body,url,tag}));
}

export async function pushSentKeys(env,keys,account) {
  return (await readState(env.DB,keys.data,account)).data;
}

export async function markPushSent(env,keys,account,now,sent) {
  const current=await readState(env.DB,keys.data,account);
  await writeState(env.DB,keys.data,account,{...current.data,sent},current.revision,now);
}

const view=(state,endpoint)=>({devices:state.subscriptions.length,
  here:Boolean(endpoint&&state.subscriptions.some(row=>row.endpoint===endpoint))});

// GET: the public key and whether this browser (by endpoint) is subscribed. POST subscribe / unsubscribe / test.
export async function pushRequest(env,keys,account,now,action,fetcher=fetch) {
  const vapid=env.VAPID_PUBLIC_KEY?{publicKey:env.VAPID_PUBLIC_KEY}:null;
  if(!vapid)return {status:200,body:{available:false}};
  const current=await readState(env.DB,keys.data,account);
  if(action===undefined)return {status:200,body:{available:true,publicKey:vapid.publicKey,...view(current.data)}};
  const endpoint=typeof action?.subscription?.endpoint==='string'?action.subscription.endpoint:typeof action?.endpoint==='string'?action.endpoint:'';
  if(action?.type==='status')return {status:200,body:{available:true,publicKey:vapid.publicKey,...view(current.data,endpoint)}};
  if(action?.type==='subscribe') {
    if(endpoint.length>800||!allowedPush.test(endpoint))return {status:422,body:{error:'Layanan notifikasi browser ini belum didukung.'}};
    const subscriptions=[...current.data.subscriptions.filter(row=>row.endpoint!==endpoint),{endpoint,added:now}].slice(-5);
    await writeState(env.DB,keys.data,account,{...current.data,subscriptions},current.revision,now);
    return {status:200,body:{available:true,publicKey:vapid.publicKey,...view({subscriptions},endpoint)}};
  }
  if(action?.type==='unsubscribe') {
    const subscriptions=current.data.subscriptions.filter(row=>row.endpoint!==endpoint);
    await writeState(env.DB,keys.data,account,{...current.data,subscriptions},current.revision,now);
    return {status:200,body:{available:true,publicKey:vapid.publicKey,...view({subscriptions},endpoint)}};
  }
  if(action?.type==='test') {
    if(!current.data.subscriptions.length)return {status:409,body:{error:'Nyalakan notifikasi di perangkat ini dulu.'}};
    const reached=await notify(env,keys,account,now,[{title:'Coinoy',body:action.language==='en'?'Notifications are on. Coinoy will tell you when something needs a look.':
      'Notifikasi menyala. Coinoy akan memberi tahu saat ada yang perlu dicek.',url:'/#data/akses/email',tag:'test'}],fetcher);
    if(!reached)return {status:502,body:{error:'Notifikasi belum bisa dikirim. Coba matikan lalu nyalakan lagi.'}};
    return {status:200,body:{available:true,publicKey:vapid.publicKey,...view(current.data,endpoint),sent:reached}};
  }
  return {status:400,body:{error:'Aksi notifikasi tidak tersedia.'}};
}

export async function pushAccounts(db) {
  const {results}=await db.prepare('SELECT account_hash FROM push_state').bind().all();
  return results.map(row=>row.account_hash);
}
