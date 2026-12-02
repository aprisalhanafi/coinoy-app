import {askInstructions,askSchema,maxAsk,readAsk} from '../domain/ask-coinoy.js';

export const askModel='@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export function askRequest(input) {
  const text=typeof input?.text==='string'?input.text.trim():'';
  return text&&text.length<=maxAsk?text:null;
}

// Only the sentence and the category names go to the model. Its answer is a hint: readAsk keeps amounts and dates
// from the sentence itself, and accounts or categories that do not exist are dropped.
export async function readAskWithAI(binding,text,ledger,today) {
  if(!binding)return readAsk(text,ledger,today);
  try {
    const result=await binding.run(askModel,{
      messages:[{role:'system',content:askInstructions(ledger)},{role:'user',content:JSON.stringify({sentence:text})}],
      max_tokens:200,temperature:.1,response_format:{type:'json_schema',json_schema:askSchema},
    });
    const hint=typeof result?.response==='string'?JSON.parse(result.response):result?.response;
    return readAsk(text,ledger,today,hint&&typeof hint==='object'?hint:{});
  } catch {return readAsk(text,ledger,today);}
}
