import {checkoutIsSynthetic,checkoutReference,xenditBusinessId} from '../domain/partner-sandbox.js';
import {hash,matches} from './crypto.js';

const tokenFormat=/^[!-~]{16,256}$/;
const webhookStates=new Map([
  ['payment_session.completed','COMPLETED'],
  ['payment_session.expired','EXPIRED'],
]);

export async function verifyXenditTestWebhook(env,req) {
  const expected=env.XENDIT_TEST_WEBHOOK_TOKEN;
  if(!tokenFormat.test(expected??'')||!xenditBusinessId.test(env.XENDIT_TEST_BUSINESS_ID??''))return 503;
  const supplied=req.headers.get('x-callback-token');
  if(!tokenFormat.test(supplied??''))return 401;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(expected),
    {name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  return await matches(key,await hash(key,'xendit-test:'+expected),'xendit-test:'+supplied)?200:401;
}

export async function recordXenditTestWebhook(env,payload,now) {
  const status=webhookStates.get(payload.event);
  const session=payload.data;
  if(!status||payload.business_id!==env.XENDIT_TEST_BUSINESS_ID||
    !checkoutReference.test(session?.reference_id??''))return {status:200,body:{accepted:true,ignored:true}};
  if(!checkoutIsSynthetic(session)||session.status!==status||
    (session.business_id!=null&&session.business_id!==payload.business_id))return {status:422,body:{error:'Payload sandbox tidak valid.'}};
  const {payment_session_id:id,reference_id:reference}=session;
  const insertion=await env.DB.prepare(`INSERT INTO xendit_test_receipts (session_id,reference_id,status,received_at)
    VALUES (?,?,?,?) ON CONFLICT DO NOTHING`).bind(id,reference,status,now).run();
  if(insertion.meta.changes===1)return {status:200,body:{accepted:true}};
  const prior=await env.DB.prepare('SELECT reference_id,status FROM xendit_test_receipts WHERE session_id=?').bind(id).first();
  if(prior?.reference_id===reference&&prior.status===status)return {status:200,body:{accepted:true,duplicate:true}};
  return {status:409,body:{error:'Status sandbox bertentangan dengan bukti yang sudah tercatat.'}};
}
