import {cashDate,jakartaDate} from '../domain/cash-calendar.js';
import {currencies} from '../domain/preview/values.js';

const service='https://www.bi.go.id/biwebservice/wskursbi.asmx/';
const foreignCurrencies=Object.keys(currencies).filter(currency=>currency!=='IDR');
const unavailable='Kurs Bank Indonesia belum bisa dimuat.';
const maxFeedSize=65_536;

function field(row,name) {
  return row.match(new RegExp('<'+name+'_subkurslokal>([^<]*)</'+name+'_subkurslokal>'))?.[1].trim();
}

function rows(xml) {
  return [...xml.matchAll(/<Table(?:\s[^>]*)?>([\s\S]*?)<\/Table>/g)].map(([,row])=>row);
}

async function readFeed(operation,signal) {
  const response=await fetch(service+operation,{signal,redirect:'manual',headers:{Accept:'text/xml, application/xml'}});
  if(!response.ok)throw new Error('BI feed responded with HTTP '+response.status);
  if(!response.headers.get('Content-Type')?.includes('xml') || !response.body)throw new Error('BI feed did not return XML');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let bytes=0,xml='';
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>maxFeedSize)throw new Error(unavailable);
      xml+=decoder.decode(value,{stream:true});
    }
    return xml+decoder.decode();
  } finally {
    if(bytes>maxFeedSize)await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}

async function loadRates(today) {
  const signal=AbortSignal.timeout(6500);
  const [latest]=rows(await readFeed('getSubKursLokal1',signal));
  const date=cashDate(latest&&field(latest,'tgl')?.slice(0,10));
  if(date>today)throw new Error('BI publication date is after the local date');
  const published=rows(await readFeed('getSubKursLokal2?tgl='+date,signal));
  const rates=foreignCurrencies.map(currency=>{
    const matches=published.filter(row=>field(row,'mts')===currency&&field(row,'tgl')?.slice(0,10)===date);
    if(matches.length!==1)throw new Error(unavailable);
    const [row]=matches;
    const unit=Number(field(row,'nil')),buy=Number(field(row,'beli'))/unit,sell=Number(field(row,'jual'))/unit;
    if(!(Number.isFinite(unit)&&unit>0&&Number.isFinite(sell)&&buy>0&&sell>=buy))throw new Error(unavailable);
    return {currency,buy,sell};
  });
  return {date,rates};
}

export async function referenceRates(origin,now) {
  const today=jakartaDate(new Date(now*1000));
  const cache=globalThis.caches?.default;
  // This cache contains only the public BI snapshot. It has no session or user data.
  const key=new Request(origin+'/api/reference-rates');
  try {
    const hit=await cache?.match(key).catch(()=>null);
    const previous=await hit?.json().catch(()=>null);
    if(previous?.date<=today)return {status:200,body:{...previous,today}};
    const snapshot=await loadRates(today);
    await cache?.put(key,Response.json(snapshot,{headers:{'Cache-Control':'public, max-age=900'}})).catch(()=>{});
    return {status:200,body:{...snapshot,today}};
  } catch(error) {
    console.warn('coinoy.bi_rates:',error.message);
    return {status:503,body:{error:unavailable}};
  }
}
