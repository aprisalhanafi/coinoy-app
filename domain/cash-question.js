import {CashCalendarError,cashAmount,cashDate,dayAfter} from './cash-calendar.js';

const scale = {rb:1_000,ribu:1_000,k:1_000,thousand:1_000,jt:1_000_000,juta:1_000_000,million:1_000_000};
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

function parseMoney(number,unit) {
  const grouped=/^\d{1,3}(?:[.,]\d{3})+$/.test(number);
  const normal=grouped?number.replace(/[.,]/g,''):number.replace(',','.');
  if(!/^\d+(?:\.\d+)?$/.test(normal)) throw new CashCalendarError('Nominal rupiah tidak valid.');
  const [whole,fraction='']=normal.split('.');
  const total=BigInt(whole+fraction)*BigInt(scale[unit]??1);
  const divisor=10n**BigInt(fraction.length);
  if(total%divisor!==0n) throw new CashCalendarError('Nominal rupiah tidak valid.');
  return cashAmount(Number(total/divisor),{positive:true});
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

export function readCashQuestion(text,today) {
  const clean=typeof text==='string'?text.trim().toLowerCase():'';
  if(clean.length>180) throw new CashCalendarError('Tulis satu nominal dan satu tanggal yang spesifik.');
  const units = Object.keys(scale).sort((a,b)=>b.length-a.length).join('|');
  const pattern=new RegExp('\\b(?:(?:rp|idr)\\s*(\\d+(?:[.,]\\d+)*)(?:\\s*('+units+'))?|(\\d+(?:[.,]\\d+)*)\\s*('+units+'))\\b','g');
  const amounts=[...clean.matchAll(pattern)];
  const dates=datesFrom(clean,today);
  if(amounts.length!==1||dates.length!==1) throw new CashCalendarError('Tulis satu nominal dan satu tanggal yang spesifik.');
  if(/[-−]\s*$/.test(clean.slice(0,amounts[0].index))) throw new CashCalendarError('Nominal rupiah tidak valid.');
  const [,prefixed,prefixUnit,suffixed,suffixUnit]=amounts[0];
  return {amount:parseMoney(prefixed??suffixed,prefixUnit??suffixUnit),date:dates[0]};
}
