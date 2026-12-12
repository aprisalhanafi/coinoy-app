import { createRemoteJWKSet, jwtVerify } from 'jose';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

// Hosts listed in FIREBASE_AUTH_HOSTS serve Firebase's sign-in helper themselves, so Google shows that domain.
// Each host needs https://<host>/__/auth/handler as an authorized redirect URI on the Firebase OAuth client.
export function servesAuthHelper(env, hostname) {
  return (env.FIREBASE_AUTH_HOSTS ?? '').split(',').some(host => host.trim() !== '' && host.trim() === hostname);
}

export function identityConfig(env, hostname) {
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_API_KEY: apiKey, FIREBASE_APP_ID: appId } = env;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId ?? '') || !apiKey || !appId) return null;
  return { projectId, apiKey, appId, authDomain: servesAuthHelper(env, hostname) ? hostname : `${projectId}.firebaseapp.com` };
}

export function proxyAuthHelper(env, request, url) {
  const target = new URL(url.pathname + url.search, `https://${env.FIREBASE_PROJECT_ID}.firebaseapp.com`);
  const headers = new Headers(request.headers);
  for (const name of ['Host', 'Cookie']) headers.delete(name);
  return fetch(target, {
    method: request.method, headers, redirect: 'manual',
    ...(['GET', 'HEAD'].includes(request.method) ? {} : { body: request.body }),
  });
}

export function isStagingIdentity(email, allowed) {
  return typeof email==='string' && email.trim()!=='' &&
    (typeof allowed==='string'?allowed.split(','):[]).some(candidate=>candidate.trim().toLowerCase()===email.trim().toLowerCase());
}

export async function verifyIdentity(token, projectId, keys = googleKeys) {
  const { payload, protectedHeader } = await jwtVerify(token, keys, {
    algorithms: ['RS256'],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
    maxTokenAge: '10 minutes',
  });
  const now = Math.floor(Date.now() / 1000);
  const provider = payload.firebase?.sign_in_provider;
  if (!protectedHeader.kid || payload.aud !== projectId || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128
    || !Number.isSafeInteger(payload.auth_time) || payload.auth_time > now || now - payload.auth_time > 1800
    || !['google.com', 'password'].includes(provider)) throw new Error('Invalid Firebase identity');
  return { uid: payload.sub, verified: payload.email_verified === true, provider, name: payload.name,
    ...(typeof payload.email==='string'?{email:payload.email}:{}) };
}
