import {cashAmount} from './cash-calendar.js';
import {moneyMentions} from './cash-question.js';

export const arithmeticOperations=['percentage','increase','decrease','add','subtract','divide'];
const moneyOperations=new Set(['add','subtract']);

export function signedMoney(text,{includeBare=false}={}) {
  const normalized=text.replace(/\b(rp|idr)(\s*)([-−])(\s*)(?=\d)/gi,'$3$2$1$4');
  return moneyMentions(normalized,{includeBare,allowZero:true}).map(item=>{
    const before=normalized.slice(0,item.index);
    const negative=/(?:[-−]|\b(?:minus|negative))\s*$/i.test(before);
    return negative?{...item,amount:-item.amount}:item;
  });
}

// The model selects named operands. It cannot supply its own numbers or query the database.
export function arithmeticOperands(text,values) {
  const operands=Object.fromEntries(Object.entries(values).filter(([,amount])=>Number.isSafeInteger(amount))
    .map(([key,value])=>[key,{value,unit:'IDR'}]));
  let money=[];
  try {money=signedMoney(text);}catch{}
  money.forEach(({amount},index)=>{operands[`inputMoney${index+1}`]={value:amount,unit:'IDR'};});
  [...text.matchAll(/(?<![\d.,\p{L}])(-?\d{1,3}(?:[.,]\d{1,4})?)\s*(?:%|persen\b|percent\b)/giu)]
    .forEach(([,number],index)=>{operands[`inputPercent${index+1}`]={value:Number(number.replace(',','.')),unit:'percent'};});
  [...text.matchAll(/\b(?:dibagi|bagi|untuk|selama|into|by|for|over)\s+(?:jadi\s+)?(\d{1,3})\b(?![.,]\d|\s*(?:%|rp|idr|rb|ribu|jt|juta|k\b|thousand|million|persen|percent))/gi)]
    .forEach(([,number],index)=>{operands[`inputCount${index+1}`]={value:Number(number),unit:'count'};});
  return operands;
}

export function calculateRupiah(args,operands) {
  if(!arithmeticOperations.includes(args?.operation)||typeof args.left!=='string'||typeof args.right!=='string'||
    !Object.hasOwn(operands,args.left)||!Object.hasOwn(operands,args.right))return null;
  const left=operands[args.left],right=operands[args.right];
  const {operation}=args;
  const unit=moneyOperations.has(operation)?'IDR':operation==='divide'?'count':'percent';
  if(left.unit!=='IDR'||right.unit!==unit||!Number.isFinite(right.value)||
    (unit==='percent'&&Math.abs(right.value)>100)||(unit==='count'&&right.value<1))return null;
  const amount=left.value,other=right.value;
  const portion=amount*other/100;
  const exact={percentage:portion,increase:amount+portion,decrease:amount-portion,
    add:amount+other,subtract:amount-other,divide:amount/other}[operation];
  const result=Math.sign(exact)*Math.round(Math.abs(exact))||0;
  try {cashAmount(result,{signed:true});}catch{return null;}
  return {operation,left:args.left,right:args.right,amount,result,other,rounded:Math.abs(exact-result)>0.000001};
}
