import {cashAmount,cashDate,dayAfter} from './cash-calendar.js';
import {scenarioDate} from './cash-question.js';
import {EXPENSES,summarize,validateState} from './finance.js';
import {scheduleName} from './personal-ledger.js';

export const guideTasks=['auto','plan','cash','transaction','purchase'];
export const guideKinds={
  monthlyIncome:'plan',expense:'plan',savingTarget:'plan',emergencyTarget:'plan',goal:'plan',
  balance:'cash',minimum:'cash',nextIncome:'cash',bill:'cash',buy:'cash',
  spent:'transaction',received:'transaction',
  price:'purchase',down:'purchase',fees:'purchase',payment:'purchase',term:'purchase',ownership:'purchase',
  monthlyTrial:'purchase',
};
export const maxStory=1200;
export const maxFacts=12;
const monthlyKinds=new Set(['monthlyIncome','expense','savingTarget','monthlyTrial']);
const datesUsed=new Set(['balance','nextIncome','bill','buy','spent','received']);
const scheduleKinds=new Set(['nextIncome','bill']);
const frequencyLabels={
  weekdays:/\b(?:weekdays?|hari kerja|senin\s*(?:sampai|s\.?d\.?|-)\s*jumat)\b/i,
  weekly:/\b(?:mingguan|seminggu|(?:per|tiap|setiap) minggu|weekly|(?:per|each|every|a) week)\b/i,
  daily:/\b(?:harian|sehari|(?:per|tiap|setiap) hari(?! kerja)|daily|(?:per|each|every) day)\b/i,
  monthly:/\b(?:bulanan|sebulan|(?:per|tiap|setiap) (?:bulan|bln)|monthly|(?:per|each|every|a) month|(?:tiap|setiap) (?:tgl|tanggal) \d{1,2})\b|\/\s*(?:bln|bulan|month)\b/i,
};
const factor={monthly:1,weekly:52/12,weekdays:260/12,daily:365/12};
const countWords={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,one:1,two:2,three:3,four:4,five:5,six:6,seven:7};
const repeats=/\b(\d{1,2}|satu|dua|tiga|empat|lima|enam|tujuh|one|two|three|four|five|six|seven)\s*(?:kali|times?|x)\s*(?=(?:per|tiap|setiap|each|every|a|an|se(?:minggu|bulan|hari)|mingguan|bulanan|weekly|monthly)\b)/gi;
const perOccurrence=/\b(?:per (?:kunjungan|sesi|transaksi|visit|session|trip)|setiap (?:kunjungan|sesi)|sekali datang|masing-masing|each (?:visit|time|session|trip))\b/i;
const currencyUnits={rb:1000,ribu:1000,k:1000,thousand:1000,jt:1e6,juta:1e6,million:1e6,miliar:1e9,milyar:1e9,billion:1e9};
const spendAliases=[
  ['housing',/\b(kos|kost|sewa|kontrakan|rent)\b/i],['utilities',/\b(listrik|air pam|token|pln|electricity|pdam)\b/i],
  ['phone',/\b(pulsa|internet|wifi|wi-fi|paket data|phone)\b/i],['debtPayment',/\b(cicilan|angsuran|utang|loan)\b/i],
  ['smoke',/\b(rokok|cigarettes?)\b/i],['service',/\b(servis kendaraan|servis (?:motor|mobil)|pajak kendaraan|car service)\b/i],
  ['parking',/\b(parkir|tol|parking|toll)\b/i],['fuel',/\b(transport|transportasi|bensin|commute|bbm|fuel)\b/i],
  ['health',/\b(kesehatan|obat|health|bpjs)\b/i],['cafe',/\b(kopi|kafe|coffee|cafe)\b/i],
  ['date',/\b(date|hiburan|kencan|jalan-jalan|entertainment|bioskop)\b/i],
  ['workMeals',/\b(makan|jajan makan|belanja harian|groceries|food|meals?)\b/i],
  ['bills',/\b(tagihan|langganan|subscription|bills)\b/i],
];
const tidy=value=>typeof value==='string'?value.replace(/\s+/gu,' ').trim():'';
const comparable=value=>tidy(value).normalize('NFKC').toLocaleLowerCase('id-ID');
const rangeBefore=/\d(?:\s*(?:rb|ribu|jt|juta|k|thousand|million|miliar|milyar|billion))?\s*(?:[–—-]|\b(?:sampai|hingga|to|atau|or)\b)\s*$/i;
const rangeAfter=/^\s*(?:[–—-]|(?:sampai|hingga|to|atau|or)\b)\s*(?:(?:rp|idr)\.?\s*)?\d/i;
const notMoneyBefore=/(?:\b(?:minus|negatif|negative|tanggal|tgl|on the)|[$€£])\s*$/i;
const notMoneyAfter=/^\s*(?:%|persen\b|percent\b|usd\b|eur\b|sgd\b|dollars?\b)/i;

// "Tambahkan gaji 1 juta" adds to the pay already saved; "kurangi makan 500 ribu" lowers it; "naik jadi 10 juta" and a
// plain amount set it. Read from the person's own sentence, never from the model, so a draft never adds by guesswork.
export const changeKinds=new Set(['monthlyIncome','expense','savingTarget','emergencyTarget','goal']);
const addWords=/(?:^|[^\p{L}])(?:tambah(?:kan|in|an)?|ditambah(?:kan)?|nambah(?:in)?|menambah(?:kan)?|naik(?:kan|in)?|plus|tunjangan|bonus|ekstra|extra|add|increase|raise|top up)(?![\p{L}])/iu;
const subtractWords=/(?:^|[^\p{L}])(?:kurang(?:i|in|kan)?|dikurangi|mengurangi|turun(?:kan|in)?|potong|pangkas|reduce|decrease|cut|lower)(?![\p{L}])/iu;
const setWords=/(?:^|[^\p{L}])(?:jadi|menjadi|jadiin|ganti|ubah|become|becomes|set to|change to)(?![\p{L}])/iu;
function sentenceWith(source,story) {
  const parts=story.split(/(?<=[.!?;])\s+|\n+/);
  const key=comparable(source).slice(0,24);
  return parts.find(part=>comparable(part).includes(key))??source;
}
export function changeOf(kind,source,story) {
  if(!changeKinds.has(kind))return 'set';
  const sentence=sentenceWith(source,story);
  if(setWords.test(sentence))return 'set';
  if(subtractWords.test(sentence)&&!addWords.test(sentence))return 'subtract';
  return addWords.test(sentence)?'add':'set';
}

function literal(part,context,monetary=false) {
  const value=comparable(part),text=comparable(context);
  if(!value)return false;
  for(let start=text.indexOf(value);start>=0;start=text.indexOf(value,start+1)){
    const before=text.slice(0,start),after=text.slice(start+value.length);
    if(/^\d/.test(value)&&/\d[.,]?$/.test(before))continue;
    if(/^\d/.test(value)&&/[-−]\s*$/.test(before))continue;
    if(/\d$/.test(value)&&/^(?:\d|[.,]\d|[ \t]*(?:rb|ribu|jt|juta|k|thousand|million|miliar|milyar|billion)\b)/i.test(after))continue;
    if(/\p{L}$/u.test(value)&&/^\p{L}/u.test(after))continue;
    if(monetary&&(rangeBefore.test(before)||rangeAfter.test(after)||notMoneyBefore.test(before)||notMoneyAfter.test(after)))continue;
    return true;
  }
  return false;
}

function moneyLiteral(value,kind) {
  const parsed=value.match(/^(?:(?:rp|idr)\.?\s*)?([-−]?\d+(?:[.,]\d+)*)(?:\s*(rb|ribu|k|thousand|jt|juta|million|miliar|milyar|billion))?$/i);
  if(!parsed)return null;
  const [,digits,unit]=parsed;
  const raw=digits.replace('−','-');
  const grouped=/^-?\d{1,3}(?:\.\d{3})+$|^-?\d{1,3}(?:,\d{3})+$/.test(raw);
  const amount=Number(grouped?raw.replace(/[.,]/g,''):raw.replace(',','.'))*(currencyUnits[unit?.toLowerCase()]??1);
  try{return cashAmount(Math.round(amount*1e4)/1e4,{signed:kind==='balance'});}catch{return null;}
}

function termLiteral(value) {
  const match=/^(\d{1,3})\s*(bulan|bln|months?|tahun|years?)$/i.exec(value);
  const months=match?Number(match[1])*(/tahun|year/i.test(match[2])?12:1):0;
  return months>=1&&months<=360?months:null;
}

function exactDate(value,today) {
  if(/^(kemarin|yesterday)$/i.test(value))return dayAfter(today,-1);
  if(/^(tadi|barusan|just now)$/i.test(value))return today;
  const slash=/^(\d{1,2})\/(\d{1,2})\/(20\d{2})$/.exec(value);
  try {
    return slash?cashDate([slash[3],slash[2].padStart(2,'0'),slash[1].padStart(2,'0')].join('-')):
      scenarioDate(value.toLowerCase(),today);
  } catch{return null;}
}

function readOutput(response) {
  if(typeof response!=='string')return response;
  try{return JSON.parse(response.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''));}catch{return null;}
}

function repeatCount(source,cadence) {
  if(!cadence)return {};
  const matches=[...source.matchAll(repeats)];
  if(!matches.length)return {};
  const value=matches[0][1].toLowerCase();
  const count=matches.length===1&&perOccurrence.test(source)?(countWords[value]??Number(value)):null;
  return {count,needsCount:true};
}

export function verifiedGuide(response,story,today,requested='auto') {
  const result=readOutput(response);
  if(!result||!Array.isArray(result.facts)||result.facts.length>maxFacts)return null;
  const seen=new Set();
  const facts=[];
  for(const row of result.facts) {
    if(!Object.hasOwn(guideKinds,row?.kind))continue;
    const {kind}=row;
    const source=tidy(row.quote),digits=tidy(row.amount),dateText=tidy(row.when),name=tidy(row.label);
    if(!source||source.length>160||!literal(source,story))continue;
    const monetary=kind!=='term';
    const amount=literal(digits,source,monetary)&&literal(digits,story,monetary)?
      (monetary?moneyLiteral(digits,kind):termLiteral(digits)):null;
    const date=datesUsed.has(kind)&&literal(dateText,source)?exactDate(dateText,today):null;
    const change=changeOf(kind,source,tidy(story));
    // "Tambahkan gaji 1 juta" changes the saved monthly value, so without a stated frequency it is per month.
    const cadence=(monthlyKinds.has(kind)||scheduleKinds.has(kind))
      ?Object.entries(frequencyLabels).find(([,pattern])=>pattern.test(source))?.[0]
        ??(change!=='set'&&monthlyKinds.has(kind)?'monthly':null):null;
    const label=name.length<=45&&literal(name,source)?name:'';
    const key=JSON.stringify([kind,comparable(label),amount,date,comparable(source)]);
    if(seen.has(key))continue;
    seen.add(key);
    facts.push({kind,amount,date,cadence,label,source,change,...(monthlyKinds.has(kind)?repeatCount(source,cadence):{})});
  }
  const inferred=guideTasks.slice(1).includes(result.task)?result.task:guideKinds[facts[0]?.kind]??'plan';
  return {task:requested==='auto'?inferred:requested,today,facts};
}

export function monthlyGuideAmount(fact) {
  const multiplier=factor[fact.cadence];
  const count=fact.needsCount?fact.count:1;
  if(fact.amount==null||!multiplier||!Number.isInteger(count)||count<1||count>100)return null;
  try{return cashAmount(Math.round(fact.amount*multiplier*count));}catch{return null;}
}

export function suggestedBudgetPosition(label) {
  return spendAliases.find(([,pattern])=>pattern.test(label))?.[0]??'';
}

export function guidedPlan(state,scope,rows) {
  const candidate=structuredClone(state);
  const person=candidate.members[scope],plan=candidate.plans[scope];
  const previous=summarize(state,scope);
  const lookup={monthlyIncome:[person,'income'],savingTarget:[plan,'savingTarget'],emergencyTarget:[plan,'emergencyTarget'],goal:[plan,'weddingPrice']};
  const used=new Set(),changes=new Map(),pending=[],replacements=new Map();
  for(const row of rows) {
    if(!row.use||guideKinds[row.kind]!=='plan')continue;
    const given=monthlyKinds.has(row.kind)?monthlyGuideAmount(row):row.amount;
    const position=row.kind==='expense'?(row.position||'extra:'+scheduleName(row.label)):row.kind;
    if(given==null||given<0||row.kind==='expense'&&!row.position&&!row.label.trim()||used.has(position)) {
      pending.push(row.id);continue;
    }
    // Adding or subtracting starts from what is saved now for that line.
    const extra=row.kind==='expense'&&!(row.position&&EXPENSES.some(([id])=>id===row.position))?
      person.extraExpenses.find(item=>scheduleName(item.name)===scheduleName(row.label)):null;
    const saved=row.kind==='expense'?(extra?extra.amount:person.budget[row.position]||0):
      ({monthlyIncome:person.income,savingTarget:plan.savingTarget,emergencyTarget:plan.emergencyTarget,goal:plan.weddingPrice}[row.kind]??0)||0;
    const amount=row.change==='add'?saved+given:row.change==='subtract'?Math.max(0,saved-given):given;
    if(row.kind==='goal'&&plan.weddingPrice>0&&plan.goalName&&row.label.trim()&&comparable(plan.goalName)!==comparable(row.label)){
      replacements.set(row.id,plan.goalName);
      if(!row.replaceGoal){pending.push(row.id);continue;}
    }
    used.add(position);
    if(row.kind==='expense') {
      if(row.position&&EXPENSES.some(([id])=>id===row.position)){
        changes.set(row.id,{before:person.budget[row.position]||null,amount});
        person.budget[row.position]=amount;
      }else{
        const old=person.extraExpenses.find(item=>scheduleName(item.name)===scheduleName(row.label));
        changes.set(row.id,{before:old?.amount??null,amount});
        if(old)old.amount=amount;
        else person.extraExpenses.push({id:row.id,name:row.label,group:'needs',amount});
      }
      if(amount>0)person.noExpenses=false;
      continue;
    }
    const [target,key]=lookup[row.kind];
    changes.set(row.id,{before:target[key],amount});
    target[key]=amount;
    if(row.kind==='goal'&&row.label.trim())plan.goalName=row.label;
  }
  const clean=validateState(candidate);
  return {candidate:clean,previous,current:summarize(clean,scope),changes,pending,replacements};
}

function only(rows,kind) {
  const selected=rows.filter(row=>row.use&&row.kind===kind);
  return selected.length===1?selected[0]:null;
}

export function guidedCash(rows,today) {
  const balance=only(rows,'balance'),minimum=only(rows,'minimum'),buy=only(rows,'buy');
  const entries=rows.filter(row=>row.use&&scheduleKinds.has(row.kind)).map(row=>({
    id:row.id,label:row.label||(row.kind==='bill'?'Tagihan':'Pemasukan'),
    amount:row.amount,date:row.date,kind:row.kind==='bill'?'expense':'income',
    recurrence:row.cadence==='monthly'?'monthly':'once',reliable:false,flexible:false,clearedThrough:null,skipped:[],
  }));
  return {
    balance:balance?.amount==null?null:{amount:balance.amount,date:balance.date??today},
    minimum:minimum?.amount??null,entries,purchase:buy?{label:buy.label,amount:buy.amount,date:buy.date}:null,
  };
}

export function guidedPurchase(rows) {
  const terms=Object.fromEntries(['price','down','fees','payment','ownership','term'].map(kind=>[
    kind==='term'?'months':kind,only(rows,kind)?.amount??null,
  ]));
  return {label:only(rows,'price')?.label||undefined,terms:{...terms,mode:'fixed'},monthly:only(rows,'monthlyTrial')};
}

export function guidedTransaction(rows) {
  const entry=rows.filter(row=>row.use&&['spent','received'].includes(row.kind));
  if(entry.length!==1)return null;
  const {kind,label,amount,date}=entry[0];
  return {kind:kind==='spent'?'expense':'income',label,amount,date};
}
