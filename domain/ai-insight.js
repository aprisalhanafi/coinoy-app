// AI phrases short advice for categories whose spending changed. The numbers are computed by `compareCategories` and
// shown by the app; the AI must not write any number, so a tip with a digit is dropped instead of trusted.
export const insightSchema={
  name:'category_advice',
  schema:{
    type:'object',additionalProperties:false,required:['tips'],
    properties:{tips:{type:'array',maxItems:3,items:{
      type:'object',additionalProperties:false,required:['category','advice'],
      properties:{category:{type:'string'},advice:{type:'string'}},
    }}},
  },
};

export function insightInstructions(language) {
  const english=language==='en';
  return [
    'You help a person in Indonesia understand their own spending and give practical, kind advice.',
    'You get categories whose spending changed against a comparison period, with amounts in rupiah.',
    'Return at most one tip per category, at most 3 tips, only for the given category ids.',
    'Each tip is one or two short sentences, at most 200 characters, specific to what the category usually means',
    '(for example phone and internet: check the plan or package; eating out: cook or bring lunch a few days a week;',
    'transport: combine trips or use a monthly pass; top up: check what the balance is used for).',
    'For a category that went down, briefly encourage keeping it up.',
    'Never write any number, amount, percentage, date or currency: the app already shows them next to your tip.',
    'Do not judge, do not invent facts about the person, and do not suggest loans or investments.',
    english?'Write in English.':'Write in casual, polite Indonesian (pakai "kamu").',
  ].join(' ');
}

export function adviceForAI(facts,compareLabel) {
  return JSON.stringify({comparison:compareLabel,categories:facts.map(({id,name,current,baseline,diff,pct,change})=>({
    id,name,change,thisPeriod:current,comparison:baseline,difference:diff,percent:pct,
  }))});
}

export function verifiedAdvice(response,facts) {
  let parsed=response;
  if(typeof parsed==='string') {
    try {parsed=JSON.parse(parsed);} catch {return [];}
  }
  const ids=new Set(facts.map(row=>row.id));
  const seen=new Set();
  return (Array.isArray(parsed?.tips)?parsed.tips:[]).flatMap(tip=>{
    const id=typeof tip?.category==='string'?tip.category.trim():'';
    const advice=typeof tip?.advice==='string'?tip.advice.replace(/\s+/g,' ').trim():'';
    if(!ids.has(id)||seen.has(id)||!advice||advice.length>240||/\d/.test(advice)||/\b(?:rp|idr|persen|percent)\b|%/i.test(advice))return [];
    seen.add(id);
    return [{category:id,advice}];
  }).slice(0,3);
}
