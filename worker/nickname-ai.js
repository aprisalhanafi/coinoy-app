import {clean,nicknameIdeas,nicknameInstructions,nicknameSchema} from '../domain/nickname.js';
import {cleanProfileName,profileNameLimit} from '../domain/account-profile.js';

export const nicknameModel='@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export function nicknameRequest(input) {
  const name=cleanProfileName(input?.name);
  return name&&name.length<=profileNameLimit?name:null;
}

// Only the display name goes to the model. Its answers are kept only when built from the name's own letters, and the
// quick ideas fill in when the model is unavailable, so the person always gets something to tap.
export async function nicknameSuggestions(binding,name) {
  const quick=nicknameIdeas(name);
  if(!binding)return quick;
  try {
    const result=await binding.run(nicknameModel,{
      messages:[{role:'system',content:nicknameInstructions()},{role:'user',content:name}],
      max_tokens:120,temperature:.2,response_format:{type:'json_schema',json_schema:nicknameSchema},
    });
    const answer=typeof result?.response==='string'?JSON.parse(result.response):result?.response;
    return clean([...(answer?.nicknames??[]),...quick],name);
  } catch {return quick;}
}
