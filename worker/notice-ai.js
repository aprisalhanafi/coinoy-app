import {noticeForAI,noticeInstructions,noticeSchema,verifiedNotice} from '../domain/ai-notice.js';
import {reserveAiFeature} from './ai-usage.js';

const model='@cf/meta/llama-3.3-70b-instruct-fp8-fast';

// Reads one sample email a person gives while connecting a bank, and proposes the format that lets the engine read the
// same layout from then on. Returns {status:'parsed',transaction,format?}, or null when AI is off, the daily allowance
// is used up, or the answer does not match the email.
export async function learnNoticeWithAI(env,identity,now,{title='',text='',date=''}) {
  const raw=`${typeof title==='string'?title:''}\n${typeof text==='string'?text:''}`;
  const source=noticeForAI(raw);
  if(!env.AI||source.length<20||!/\b(?:Rp|IDR)\.?\s*\d/i.test(source))return null;
  if(!await reserveAiFeature(env.DB,'notice',identity,now))return null;
  try {
    const result=await env.AI.run(model,{
      messages:[{role:'system',content:noticeInstructions},{role:'user',content:source}],
      max_tokens:400,temperature:0,response_format:{type:'json_schema',json_schema:noticeSchema},
    });
    const read=verifiedNotice(result?.response,raw,date);
    return read?{status:'parsed',...read}:null;
  } catch {return null;}
}
