import {choice,dated,integer,number,requireValue,rowById,text,upsert} from './values.js';

function instalment(principal, annual, n) {
  const r=annual/1200;
  return r===0 ? principal/n : principal*r/-Math.expm1(-n*Math.log1p(r));
}

function remaining(principal, annual, payment, n) {
  const r=annual/1200;
  return r===0 ? principal-payment*n
    : principal*(1+r)**n-payment*Math.expm1(n*Math.log1p(r))/r;
}

export function offerNumbers(offer,floatingRate=offer.floating) {
  const upfront=offer.down+offer.fees;
  let first=offer.payment, later=offer.payment, fixed=offer.months;
  if (offer.mode==='rate') {
    const principal=offer.price-offer.down;
    fixed=offer.fixedMonths;
    first=instalment(principal,offer.rate,offer.months);
    if(fixed<offer.months) {
      if(floatingRate===null) return {upfront,first:Math.round(first),later:null,fixed,total:null,ownershipTotal:null};
      later=instalment(Math.max(0,remaining(principal,offer.rate,first,fixed)),floatingRate,offer.months-fixed);
    }
  }
  const total=Math.round(upfront+first*(fixed-(offer.prepaid??0))+later*(offer.months-fixed));
  return {upfront,first:Math.round(first),later:Math.round(later),fixed,total,
    ownershipTotal:total+offer.ownership*offer.months};
}

export function longProjection(inputs) {
  const rows=[];
  const rate=(1+inputs.returnRate/100)**(1/12)-1;
  let balance=inputs.opening,totalDeposited=0;
  for (let y=1;y<=inputs.years;y++) {
    const growth=(1+inputs.incomeGrowth/100)**(y-1);
    const costGrowth=(1+inputs.inflation/100)**(y-1);
    const retired=inputs.retireAfter!=null&&y>inputs.retireAfter;
    const income=retired?inputs.retireIncome*costGrowth:inputs.income*growth;
    const expense=(retired?inputs.retireExpense:inputs.expense)*costGrowth;
    const actual=y===1? inputs.firstYearExpense : 0;
    for (let m=0;m<12;m++) {
      const contribution=income-expense-(y===1&&m<inputs.incomeGapMonths?income:0)-(m===0?actual:0);
      totalDeposited+=contribution;
      balance=(balance>=0 ? balance*(1+rate) : balance)+contribution;
    }
    const rounded=value=>Math.abs(value)<=Number.MAX_SAFE_INTEGER?Math.round(value):null;
    rows.push({year:y,balance:rounded(balance),deposited:rounded(totalDeposited),
      result:rounded(balance-inputs.opening-totalDeposited),real:rounded(balance/((1+inputs.inflation/100)**y))});
  }
  return rows;
}

export function offerFromText(content) {
  const lookup=[
    ['price',/^(?:harga|price)/i], ['down',/^(?:dp|uang muka|down payment)/i],
    ['fees',/^(?:biaya awal|upfront fees)/i], ['payment',/^(?:cicilan|angsuran|monthly instalment)/i],
    ['months',/^(?:tenor|term)/i], ['rate',/^(?:bunga tetap|fixed rate)/i],
    ['floating',/^(?:bunga mengambang|floating rate)/i], ['fixedMonths',/^(?:masa tetap|fixed months)/i],
    ['ownership',/^(?:biaya bulanan|biaya kepemilikan|operating costs)/i],
  ];
  const result={}, sources={}, conflicting=new Set();
  const readableLabel=/^(?:harga(?: aset| otr| kendaraan| mobil)?|price|dp|uang muka|down payment|biaya awal|upfront fees|cicilan(?: bulanan)?|angsuran(?: bulanan)?|monthly instalment|tenor|term|bunga tetap|fixed rate|bunga mengambang|floating rate|masa tetap|fixed months|biaya bulanan|biaya kepemilikan(?: per bulan)?|operating costs)$/i;
  const unit='(per bulan|/\\s*bulan|per month|/\\s*month|bulan|months?|tahun|years?|%)';
  const withSeparator=new RegExp('^([^:=]{1,40})\\s*[:=]\\s*(?:Rp|IDR)?\\s*([0-9]+(?:[.,][0-9]+)*)(?:\\s*'+unit+')?\\s*$','i');
  const withoutSeparator=new RegExp('^([a-z][a-z ]{0,39}?)\\s+(?:Rp|IDR)?\\s*([0-9]+(?:[.,][0-9]+)*)(?:\\s*'+unit+')?\\s*$','i');
  const lines=String(content??'').split(/\r?\n/).slice(0,250);
  let page=null;
  for(let index=0;index<lines.length;index++) {
    let line=lines[index].trim();
    const marker=line.match(/^\[Halaman (\d{1,4})\]$/i);
    if(marker){page=Number(marker[1]);continue;}
    let match=line.match(withSeparator);
    if(!match) {
      if(readableLabel.test(line)&&lines[index+1])line+=' '+lines[index+1].trim();
      const plain=line.match(withoutSeparator);
      if(plain&&readableLabel.test(plain[1]))match=plain;
    }
    if(!match) continue;
    const entry=lookup.find(([,pattern])=>pattern.test(match[1]));
    if(!entry) continue;
    const [key]=entry;
    const units=key==='rate'||key==='floating';
    const raw=match[2];
    if(units?!/^\d+(?:[.,]\d{1,3})?$/.test(raw):!/^\d+$|^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(raw))continue;
    const value=Number(units?raw.replace(',','.'):raw.replace(/[.,]/g,''));
    if(!Number.isFinite(value)||conflicting.has(key))continue;
    const converted=(/months/i.test(key)&&/tahun|year/i.test(match[3]??''))?value*12:value;
    if(Object.hasOwn(result,key)) {
      if(result[key]!==converted){conflicting.add(key);delete result[key];delete sources[key];}
      continue;
    }
    result[key]=converted;
    sources[key]={text:line.slice(0,110),page};
  }
  const mode=Object.hasOwn(result,'rate')?'rate':'fixed';
  return {values:{...result,mode},sources,conflicting:[...conflicting]};
}

export function applyDecisions(state, command) {
  if(command.type==='offer') {
    const prior=command.previous ? rowById(state.offers,command.previous) : null;
    const kind=choice(command.kind,['ev','home','other']);
    requireValue(!prior||prior.kind===kind,'Jenis aset tidak bisa berubah dalam revisi yang sama.');
    const months=integer(command.months,1,360), mode=choice(command.mode,['fixed','rate']);
    const down=integer(command.down), price=integer(command.price??0,mode==='rate'?down+1:0);
    const doc=command.doc?rowById(state.evidence,command.doc).id:null;
    const sourceStatus=choice(command.sourceStatus,['manual','document','example']);
    requireValue(sourceStatus!=='document'||doc,'Tautkan dokumen sumber untuk status ini.');
    state.offers=upsert(state.offers,{label:text(command.label),kind,mode,months,down,price,
      payment:mode==='fixed'?integer(command.payment,1):null, fixedMonths:mode==='rate'?integer(command.fixedMonths,1,months):months,
      rate:mode==='rate'?number(command.rate,0,80):0, floating:command.floating==null?null:number(command.floating,0,80),
      fees:integer(command.fees),ownership:integer(command.ownership),sourceStatus,doc,
      sourcePage:command.sourcePage==null?null:integer(command.sourcePage,1,2000),sourceNote:text(command.sourceNote,160,true),
      expires:command.expires?dated(command.expires):null,previous:prior?.id??null,version:(prior?.version??0)+1},80);
    return true;
  }
  if(command.type==='projection') {
    const x=command;
    state.scenarios=upsert(state.scenarios,{label:text(x.label),opening:integer(x.opening,-1e12),income:integer(x.income),
      expense:integer(x.expense),years:integer(x.years,1,60),returnRate:number(x.returnRate,-40,60),
      incomeGrowth:number(x.incomeGrowth,-10,30),inflation:number(x.inflation,0,30),
      firstYearExpense:integer(x.firstYearExpense),incomeGapMonths:integer(x.incomeGapMonths,0,12)},30);
    return true;
  }
  return false;
}
