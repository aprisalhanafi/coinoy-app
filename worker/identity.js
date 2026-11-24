import { createRemoteJWKSet, jwtVerify } from 'jose';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export function identityConfig(env) {
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_API_KEY: apiKey, FIREBASE_APP_ID: appId } = env;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId ?? '') || !apiKey || !appId) return null;
  return { projectId, apiKey, appId, authDomain: `${projectId}.firebaseapp.com` };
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
