const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal:true });

export function toBase64(bytes) {
  let str = '';
  for (let i = 0; i < bytes.length; i += 16384) {
    str += String.fromCharCode(...bytes.subarray(i, i + 16384));
  }
  return btoa(str).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}

function fromBase64(value) {
  return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), ch => ch.charCodeAt(0));
}

export function randomToken() {
  return toBase64(crypto.getRandomValues(new Uint8Array(32)));
}

export async function vaultKeys(secret) {
  if (typeof secret !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(secret)) throw new Error('Vault key unavailable');
  const root = await crypto.subtle.importKey('raw',fromBase64(secret),'HKDF',false,['deriveKey']);
  const derive = async (info, algo, usages) => crypto.subtle.deriveKey({ name:'HKDF',hash:'SHA-256',
    salt:enc.encode('Ruang Dana v1'),info:enc.encode(info) },root,algo,false,usages);
  const [auth, data] = await Promise.all([
    derive('authentication',{name:'HMAC',hash:'SHA-256',length:256},['sign','verify']),
    derive('financial records',{name:'AES-GCM',length:256},['encrypt','decrypt']),
  ]);
  return { auth, data };
}

export async function hash(key, value) {
  return toBase64(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(value))));
}

export function matches(key, signature, value) {
  return crypto.subtle.verify('HMAC',key,fromBase64(signature),enc.encode(value));
}

function context(version, space) {
  return enc.encode(space === 'legacy' ? 'vault:'+version : 'vault:space:'+space+':'+version);
}

export async function seal(key, value, version, space = 'legacy') {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:context(version,space)},key,enc.encode(JSON.stringify(value)));
  return { nonce:toBase64(nonce), ciphertext:toBase64(new Uint8Array(bytes)) };
}

export async function unseal(key, row, space = 'legacy') {
  const params = {name:'AES-GCM',iv:fromBase64(row.nonce),additionalData:context(row.version,space)};
  return JSON.parse(dec.decode(await crypto.subtle.decrypt(params,key,fromBase64(row.ciphertext))));
}
