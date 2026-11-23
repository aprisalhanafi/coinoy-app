import { decisionSignals } from '../domain/decisions.js';
import { project, summarize, validateState } from '../domain/finance.js';
import { hash, randomToken, seal, unseal } from './crypto.js';

const signalMeaning={
  'close-deficit':'Planned expenses exceed income. Prioritize reviewing adjustable expenses.',
  'debt-limit':'Existing debt payments exceed the limit set in the plan. Review obligations before adding another.',
  'actual-gap':'The recent monthly record shows spending plus net savings exceeding income. Review the recorded expenses and transfers before taking on new commitments.',
  'saving-shortfall':'Recently recorded saving was lower than the amount planned. Review the monthly record.',
  'goal-deadline':'A savings goal will miss its entered date at the planned savings rate. Review the target, timeline or monthly contribution.',
  'record-emergency':'An emergency target is calculated but its current balance has not been entered. Record the balance before assessing coverage.',
  'build-emergency':'The recorded emergency balance is below the planned target. Review the contribution going to the reserve.',
  'home-pressure':'The saved mortgage scenario leaves less cash than is needed to keep planned savings. Compare alternatives using the financing simulator.',
  'vehicle-pressure':'The saved vehicle loan scenario leaves less cash than is needed to keep planned savings. Compare alternatives using the financing simulator.',
  'record-month':'There is no complete recent monthly record. Compare actual spending with the plan.',
  'pick-goal':'A monthly budget is ready and no additional savings goal has been selected. Set a goal.',
  'test-commitment':'A budget and recent records exist. Test a new commitment against planned saving before deciding.',
};

export function parseBrief(response,allowed) {
  let result=response;
  if(typeof response==='string') {
    const source=response.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'');
    try { result=JSON.parse(source); }
    catch { return null; }
  }
  if(!result||!allowed.includes(result.focus)) return null;
  const note=typeof result.note==='string'?result.note.trim().replace(/\s+/g,' '):'';
  return {focus:result.focus,note:note.length>=15&&note.length<=310&&!/[\p{N}<>@]|https?:|www\./iu.test(note)?note:null};
}

export async function generateBrief(env,keys,session,record,scope,language,now,allowance) {
  const summary=summarize(validateState(record.state),scope);
  if(!summary.configured||!env.AI) return {status:'unavailable'};

  const signals=decisionSignals(summary,project(summary));
  const urgent=signals.filter(signal=>signal.severity==='urgent');
  const choices=(urgent.length?urgent:signals).slice(0,3).map(signal=>signal.id);
  const fingerprint=await hash(keys.auth,JSON.stringify(['brief-v1',session.space_id,scope,language,choices]));
  const context=`${session.space_id}:decision-brief:${scope}:${language}`;
  const pk=[session.space_id,scope,language];
  const existing=await env.DB.prepare(`SELECT fingerprint,revision,retry_at,nonce,ciphertext FROM ai_briefs
    WHERE space_id=? AND scope=? AND language=?`).bind(...pk).first();
  if(existing?.fingerprint===fingerprint&&existing.ciphertext) {
    try { return {status:'ready',...await unseal(keys.data,{...existing,version:existing.revision},context)}; }
    catch { return {status:'unavailable'}; }
  }

  const claim=randomToken();
  const lease=await env.DB.prepare(`INSERT INTO ai_briefs(space_id,scope,language,fingerprint,revision,claim,retry_at,nonce,ciphertext)
    VALUES(?,?,?,?,?,?,?,NULL,NULL) ON CONFLICT(space_id,scope,language) DO UPDATE SET
    fingerprint=excluded.fingerprint,revision=excluded.revision,claim=excluded.claim,retry_at=excluded.retry_at,nonce=NULL,ciphertext=NULL
    WHERE excluded.revision>=ai_briefs.revision AND (ai_briefs.fingerprint<>excluded.fingerprint
      OR (ai_briefs.ciphertext IS NULL AND ai_briefs.retry_at<=?))`).bind(...pk,fingerprint,record.revision,claim,now+45,now).run();
  if(lease.meta.changes!==1) return {status:'waiting'};

  let retry=now+1800;
  try {
    if(!await allowance()) {
      retry=now+3600;
      return {status:'limited'};
    }
    const result=await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fp8-fast',{
      messages:[
        {role:'system',content:`Choose the most useful next action from the supplied ordered options. Write one or two short, concrete sentences in ${language==='en'?'English':'Indonesian'} explaining that action. Only use facts from the selected option. No numbers, money amounts, names, URLs, rates, product recommendations or guarantees. Do not make up missing facts or suggest taking a loan. Return JSON with exactly these keys: {"focus":"option ID","note":"short advice"}.`},
        {role:'user',content:JSON.stringify(choices.map(id=>({id,description:signalMeaning[id]})))},
      ],max_tokens:155,temperature:.15,
    });
    const brief=parseBrief(result.response,choices);
    if(!brief) return {status:'unavailable'};
    const sealed=await seal(keys.data,brief,record.revision,context);
    const saved=await env.DB.prepare(`UPDATE ai_briefs SET nonce=?,ciphertext=?
      WHERE space_id=? AND scope=? AND language=? AND claim=?`).bind(sealed.nonce,sealed.ciphertext,...pk,claim).run();
    return saved.meta.changes===1?{status:'ready',...brief}:{status:'waiting'};
  } catch { return {status:'unavailable'}; }
  finally {
    await env.DB.prepare(`UPDATE ai_briefs SET retry_at=? WHERE space_id=? AND scope=? AND language=? AND claim=? AND ciphertext IS NULL`)
      .bind(retry,...pk,claim).run();
  }
}
