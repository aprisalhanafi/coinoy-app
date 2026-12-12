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

const validSecret = secret => typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret);

async function derived(secret, info, algo, usages) {
  const root = await crypto.subtle.importKey('raw',fromBase64(secret),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({ name:'HKDF',hash:'SHA-256',salt:enc.encode('Ruang Dana v1'),info:enc.encode(info) },
    root,algo,false,usages);
}

const dataKey = secret => derived(secret,'financial records',{name:'AES-GCM',length:256},['encrypt','decrypt']);
// Older data keys that may still open a row, per current data key. Rows are re-sealed with the current key on write.
const olderKeys = new WeakMap();

// Key rotation without a big migration (see docs/rotasi-kunci.md):
// - `identity` (IDENTITY_KEY) keeps the lookup hashes of accounts and devices stable. Without it they come from
//   `secret` (VAULT_KEY), exactly as before.
// - `previous` (VAULT_KEY_PREVIOUS) still opens rows sealed before the rotation; every write seals with `secret`.
export async function vaultKeys(secret, {identity, previous} = {}) {
  if (!validSecret(secret)) throw new Error('Vault key unavailable');
  if (identity !== undefined && identity !== '' && !validSecret(identity)) throw new Error('Identity key unavailable');
  const [auth, data] = await Promise.all([
    derived(identity || secret,'authentication',{name:'HMAC',hash:'SHA-256',length:256},['sign','verify']),
    dataKey(secret),
  ]);
  if (validSecret(previous) && previous !== secret) olderKeys.set(data,[await dataKey(previous)]);
  return { auth, data };
}

export const workerKeys = env => vaultKeys(env.VAULT_KEY,{identity:env.IDENTITY_KEY,previous:env.VAULT_KEY_PREVIOUS});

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

// Compressed rows: the JSON is gzipped before encryption (it never shrinks after). The nonce carries a `z.` prefix so
// a reader knows to decompress; rows without it are read exactly as before.
const packedPrefix = 'z.';

async function streamBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function sealPacked(key, value, version, space = 'legacy') {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const packed = await streamBytes(enc.encode(JSON.stringify(value)), new CompressionStream('gzip'));
  const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:context(version,space)},key,packed);
  return { nonce:packedPrefix+toBase64(nonce), ciphertext:toBase64(new Uint8Array(bytes)) };
}

export async function unseal(key, row, space = 'legacy') {
  const packed = row.nonce.startsWith(packedPrefix);
  const params = {name:'AES-GCM',iv:fromBase64(packed?row.nonce.slice(packedPrefix.length):row.nonce),additionalData:context(row.version,space)};
  const sealed = fromBase64(row.ciphertext);
  let bytes;
  for (const candidate of [key,...(olderKeys.get(key) ?? [])]) {
    try { bytes = new Uint8Array(await crypto.subtle.decrypt(params,candidate,sealed)); break; }
    catch (error) { if (candidate === key && !olderKeys.has(key)) throw error; }
  }
  if (!bytes) throw new Error('Row could not be opened with the current or previous key');
  return JSON.parse(dec.decode(packed ? await streamBytes(bytes, new DecompressionStream('gzip')) : bytes));
}
