import {CashCalendarError,cashAmount,cashDate,dayAfter} from './cash-calendar.js';

const scale = {rupiah:1,rb:1_000,ribu:1_000,k:1_000,thousand:1_000,jt:1_000_000,juta:1_000_000,million:1_000_000,
  miliar:1_000_000_000,milyar:1_000_000_000,billion:1_000_000_000};
const units = Object.keys(scale).sort((a,b)=>b.length-a.length).join('|');
const moneyPattern = new RegExp('\\b(?:(?:rp|idr)\\s*(\\d+(?:[.,]\\d+)*)(?:\\s*('+units+'))?|(\\d+(?:[.,]\\d+)*)\\s*('+units+'))\\b','g');
const recurring = /\b(?:per bulan|tiap bulan|setiap bulan|bulanan|per month|every month|a month|monthly)\b|\/\s*(?:bulan|bln|month)\b/;
const once = /\b(?:sekali bayar|sekali saja|satu kali|bulan ini saja|one[- ]off|one[- ]time|this month only)\b/;
const lowerIncome = /\b(?:gaji|pemasukan|penghasilan|income|salary|pay)\b.*\b(?:turun|berkurang|dipotong|drop(?:s|ped)?|decreases?|decreased|cut|falls?)\b/;
const weekday = {
  minggu:0,sunday:0,senin:1,monday:1,selasa:2,tuesday:2,rabu:3,wednesday:3,
  kamis:4,thursday:4,jumat:5,friday:5,sabtu:6,saturday:6,
};
const months = 'januari februari maret april mei juni juli agustus september oktober november desember'.split(' ');
const english = 'january february march april may june july august september october november december'.split(' ');
const namedMonths = new Map();
for (const names of [months,english]) names.forEach((name,index)=>{
  namedMonths.set(name,index+1);
  namedMonths.set(name.slice(0,3),index+1);
});

function parseMoney(number,unit,allowZero=false) {
  const grouped=/^\d{1,3}(?:[.,]\d{3})+$/.test(number);
  const normal=grouped?number.replace(/[.,]/g,''):number.replace(',','.');
  if(!/^\d+(?:\.\d+)?$/.test(normal)) throw new CashCalendarError('Jumlah rupiah tidak valid.');
  const [whole,fraction='']=normal.split('.');
  const total=BigInt(whole+fraction)*BigInt(scale[unit]??1);
  const divisor=10n**BigInt(fraction.length);
  if(total%divisor!==0n) throw new CashCalendarError('Jumlah rupiah tidak valid.');
  return cashAmount(Number(total/divisor),{positive:!allowZero});
}

function datesFrom(text,today) {
  const dates = [...text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map(match=>cashDate(match[1]));
  const offset = {'hari ini':0,'today':0,'besok':1,'tomorrow':1,'lusa':2,'day after tomorrow':2};
  const currentDay = new Date(today+'T00:00:00Z').getUTCDay();
  for(const match of text.matchAll(/\b(day after tomorrow|hari ini|today|besok|tomorrow|lusa)\b/g)) {
    dates.push(dayAfter(today,offset[match[1]]));
  }
  for(const match of text.matchAll(/\b(senin|selasa|rabu|kamis|jumat|sabtu|minggu(?!\s+depan)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g)) {
    dates.push(dayAfter(today,(weekday[match[1]]-currentDay+7)%7));
  }
  const named=Array.from(namedMonths.keys()).sort((a,b)=>b.length-a.length).join('|');
  const datePattern=new RegExp('\\b(?:(\\d{1,2})\\s+('+named+')|('+named+')\\s+(\\d{1,2}))(?:[ ,]+(\\d{4}))?\\b','g');
  for(const match of text.matchAll(datePattern)) {
    const [,dayA,monthA,monthB,dayB,year]=match;
    const suffix='-'+String(namedMonths.get(monthA??monthB)).padStart(2,'0')+'-'+String(dayA??dayB).padStart(2,'0');
    const guess=(year??today.slice(0,4))+suffix;
    dates.push(cashDate(!year&&guess<today?String(Number(today.slice(0,4))+1)+suffix:guess));
  }
  return [...new Set(dates)];
}

function amountFrom(text,missing) {
  const amounts=[...text.matchAll(moneyPattern)];
  if(amounts.length!==1) throw new CashCalendarError(missing);
  const [,prefixed,prefixUnit,suffixed,suffixUnit]=amounts[0];
  const before=text.slice(0,amounts[0].index);
  if(/[-−]\s*$/.test(before)) throw new CashCalendarError('Jumlah rupiah tidak valid.');
  return parseMoney(prefixed??suffixed,prefixUnit??suffixUnit);
}

export function readCashQuestion(text,today) {
  const clean=typeof text==='string'?text.trim().toLowerCase():'';
  const missing='Tulis satu jumlah dan satu tanggal yang spesifik.';
  if(clean.length>180) throw new CashCalendarError(missing);
  const amount=amountFrom(clean,missing);
  const dates=datesFrom(clean,today);
  if(dates.length!==1) throw new CashCalendarError(missing);
  return {amount,date:dates[0]};
}

export function readDecisionQuestion(text,today) {
  const clean=typeof text==='string'?text.trim().toLowerCase().replace(/\s+/g,' '):'';
  const missing='Tulis satu jumlah, misalnya Rp350.000 atau 350 ribu.';
  if(clean.length>180) throw new CashCalendarError(missing);
  const amount=amountFrom(clean,missing);
  const dates=datesFrom(clean,today);
  const monthly=recurring.test(clean), oneOff=once.test(clean), income=lowerIncome.test(clean);
  if(dates.length>1) throw new CashCalendarError('Pilih satu tanggal pembelian.');
  if((dates.length&&monthly)||(income&&(dates.length||oneOff))||(monthly&&oneOff)) {
    throw new CashCalendarError('Pisahkan perubahan bulanan dan biaya sekali bayar.');
  }
  if(dates.length===1)return {kind:'date',amount,date:dates[0]};
  if(/\b(?:sebelum gajian|minggu depan|before payday|next week|this weekend|akhir pekan|tanggal \d{1,2})\b/.test(clean)) {
    throw new CashCalendarError('Pilih tanggal pembelian, misalnya Sabtu atau 5 Desember.');
  }
  if(income||monthly||oneOff)return {kind:'budget',amount,mode:income?'income':monthly?'recurring':'one-off'};
  return {kind:'period',amount};
}

const contextLabels={
  balance:'saldo(?: awal| sekarang| gue| saya| aku)?|cash balance|balance',
  payday:'gajian|gaji masuk|pemasukan berikutnya|next pay(?:day)?|payday|salary arrives',
  purchase:'beli|belanja|bayar|buy|spend|purchase|pay for',
};
const contextMarkers=new RegExp('\\b(?:'+Object.values(contextLabels).join('|')+')\\b','g');

export function scenarioDate(text,today) {
  const dates=datesFrom(text,today);
  if(!dates.length) {
    const days=[...text.matchAll(/\b(?:tanggal|tgl|on the)\s*(\d{1,2})(?:st|nd|rd|th)?\b/g)];
    const number=Number(days[0]?.[1]);
    if(days.length===1&&number>=1&&number<=31) {
      for(let i=0;i<=44;i++) {
        const date=dayAfter(today,i);
        if(Number(date.slice(-2))===number)return date;
      }
    }
  }
  return dates.length===1?dates[0]:null;
}

export function readPurchaseContext(text,today) {
  const clean=typeof text==='string'?text.trim().toLowerCase().replace(/\s+/g,' '):'';
  if(!clean||clean.length>180)return null;
  const matches=[...clean.matchAll(contextMarkers)];
  const parts={};
  for(const [index,match] of matches.entries()) {
    const key=Object.keys(contextLabels).find(name=>new RegExp('^(?:'+contextLabels[name]+')$').test(match[0]));
    const start=match.index+match[0].length;
    const prior=clean.slice(0,match.index).trimEnd();
    if(key==='payday'&&/\b(?:sebelum|sesudah|before|after)$/.test(prior))continue;
    const next=matches[index+1];
    let end=next?.index;
    if(next&&/\b(?:sebelum|sesudah|before|after)\s*$/.test(clean.slice(start,end))&&
        new RegExp('^(?:'+contextLabels.payday+')$').test(next[0]))end=matches[index+2]?.index;
    const body=clean.slice(start,end).trim();
    if(!parts[key])parts[key]=[];
    if(body)parts[key].push(body);
  }
  if(!parts.purchase||(!parts.balance&&!parts.payday))return null;
  const field=key=>parts[key]?.length===1?parts[key][0]:'';
  const money=key=>{
    try {
      const value=field(key);
      if(key==='balance'&&/^(?:rp|idr)?\s*0\b/.test(value))return 0;
      return amountFrom(value,'');
    } catch {return null;}
  };
  return {
    kind:'date',amount:money('purchase'),date:scenarioDate(field('purchase'),today),
    scenario:{balance:money('balance'),payday:scenarioDate(field('payday'),today),income:money('payday')},
  };
}

const financingFields={
  down:'dp|uang muka|down payment',
  fees:'biaya awal|upfront fees',
  payment:'cicilan|angsuran|installments?|(?<!down )payments?',
  ownership:'biaya bulanan|biaya kepemilikan|operating costs',
  price:'harga|price',
};

export function readWorkspaceQuestion(text,today) {
  const clean=typeof text==='string'?text.trim().toLowerCase().replace(/\s+/g,' '):'';
  if(!clean||clean.length>180)throw new CashCalendarError('Tulis pertanyaan singkat untuk simulasi.');
  if(/\b(?:penawaran|offer|quote|uang muka|down payment|dp|tenor|kpr|cicilan|angsuran|installments?|mortgage|car loan)\b/.test(clean)) {
    const kind=/\b(?:mobil|kendaraan|ev|car|vehicle)\b/.test(clean)?'ev':/\b(?:kpr|rumah|mortgage)\b/.test(clean)?'home':'other';
    const terms={kind,mode:'fixed'};
    for(const [field,labels] of Object.entries(financingFields)) {
      const pattern=new RegExp('\\b(?:'+labels+')\\s*(?:[:=]\\s*)?(?:(?:rp|idr)\\s*)?(\\d+(?:[.,]\\d+)*)(?:\\s*('+units+'))?\\b','g');
      const tokens=[...clean.matchAll(pattern)];
      if(tokens.length!==1)continue;
      const [,amount,unit]=tokens[0];
      try {terms[field]=Number(amount)===0?0:parseMoney(amount,unit);} catch { /* Leave uncertain amounts for review. */ }
    }
    const periods=[...clean.matchAll(/\b(?:tenor|term)\s*(?:[:=]\s*)?(\d{1,3})\s*(bulan|bln|months?|tahun|years?)\b/g)];
    if(periods.length===1)terms.months=Number(periods[0][1])*(/tahun|years?/.test(periods[0][2])?12:1);
    return {kind:'offer',terms};
  }
  if(/\b(?:kapan|when|proyeksi|projection|target|goal)\b/.test(clean)&&!clean.match(moneyPattern))return {kind:'goals'};
  const scenario=readPurchaseContext(clean,today);
  if(scenario)return scenario;
  return readDecisionQuestion(clean,today);
}

// Every rupiah amount written in a sentence ("25rb", "Rp 1,5 jt", "4 juta"), plus bare numbers of four digits or more.
export function moneyMentions(text,{includeBare=true,allowZero=false}={}) {
  const clean=text.toLocaleLowerCase('id-ID');
  const found=[...clean.matchAll(moneyPattern)].map(match=>({text:match[0],index:match.index,
    amount:parseMoney(match[1]??match[3],match[2]??match[4],allowZero)}));
  if(found.length||!includeBare)return found;
  return [...clean.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?![\d.,])/g)].map(match=>({text:match[0],index:match.index,
    amount:parseMoney(match[1],undefined,allowZero)}));
}

export function datesMentioned(text,today) {
  return datesFrom(text.toLocaleLowerCase('id-ID'),today);
}
