import {adviceFacts,compareCategories,compareModes} from '../domain/insights.js';
import {adviceForAI,insightInstructions,insightSchema,verifiedAdvice} from '../domain/ai-insight.js';

export const insightModel='@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export function insightRequest(input) {
  const period=typeof input?.period==='string'&&/^\d{4}-\d{2}$/.test(input.period)?input.period:null;
  const compare=compareModes.includes(input?.compare)||/^\d{4}-\d{2}$/.test(input?.compare??'')?input.compare:null;
  const language=input?.language==='en'?'en':'id';
  return period&&compare?{period,compare,language}:null;
}

const labels={
  id:{last:'bulan lalu',avg2:'rata-rata dua bulan terakhir',avg3:'rata-rata tiga bulan terakhir',year:'bulan yang sama tahun lalu'},
  en:{last:'last month',avg2:'the average of the last two months',avg3:'the average of the last three months',year:'the same month last year'},
};

// Computes the comparison from the person's own ledger on the server, so the AI only sees recorded numbers, and keeps
// only tips without digits for the categories it was given. Returns null when the model gives nothing usable.
export async function insightAdvice(binding,ledger,today,input) {
  const comparison=compareCategories(ledger,today,input);
  const facts=adviceFacts(comparison);
  if(!facts.length)return {tips:[]};
  const label=labels[input.language][input.compare]??input.compare;
  try {
    const result=await binding.run(insightModel,{
      messages:[{role:'system',content:insightInstructions(input.language)},{role:'user',content:adviceForAI(facts,label)}],
      max_tokens:500,temperature:.3,response_format:{type:'json_schema',json_schema:insightSchema},
    });
    const tips=verifiedAdvice(result?.response,facts);
    return tips.length?{tips}:null;
  } catch {return null;}
}
