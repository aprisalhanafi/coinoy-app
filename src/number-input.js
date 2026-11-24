function groupedWith(text,separator) {
  const [first,...groups]=text.split(separator);
  return groups.length>0&&/^-?\d{1,3}$/.test(first)&&groups.every(part=>/^\d{3}$/.test(part));
}

function removeAffixes(text,unit) {
  const clean=text.replaceAll('−','-').replace(/^(-?)\s*(?:rp|idr)\s*/i,'$1').replace(/\s/g,'');
  return unit==='%'?clean.replace(/%$/,''):clean;
}

function pastedNumber(text,group,fraction,integer,unit) {
  if(integer) {
    if(groupedWith(text,'.')||groupedWith(text,','))return text.replace(/[.,]/g,'');
    const zeros=unit==='Rp'&&text.match(/^(.+)([.,])0+$/);
    if(zeros){
      const [,whole,mark]=zeros;
      const separator=mark==='.'?',':'.';
      if(/^-?\d+$/.test(whole)||groupedWith(whole,separator))return whole.replaceAll(separator,'');
    }
    return text;
  }
  if(groupedWith(text,group))return text.replaceAll(group,'');
  if(text.includes(group)&&text.includes(fraction)) {
    const at=Math.max(text.lastIndexOf(group),text.lastIndexOf(fraction));
    const separator=text[at]===group?fraction:group;
    const whole=text.slice(0,at);
    if(!groupedWith(whole,separator))return null;
    return whole.replaceAll(separator,'')+'.'+text.slice(at+1);
  }
  return text.replace(',','.');
}

export function editNumber(text,caret,previous,{language,integer,signedValue,unit,inputType,data}) {
  const group=language==='en'?',':'.', fraction=group==='.'?',':'.';
  const plain=value=>removeAffixes(value,unit).replaceAll(group,'').replaceAll(fraction,'.');
  const bulk=['insertFromPaste','insertFromDrop','insertReplacementText'].includes(inputType)||data?.length>1;
  const alternateDecimal=!integer&&inputType==='insertText'&&data===group;
  if(alternateDecimal)text=text.slice(0,caret-1)+fraction+text.slice(caret);

  let raw=bulk?pastedNumber(removeAffixes(text,unit),group,fraction,integer,unit):plain(text);
  if(raw==null)return null;
  let offset=bulk?raw.length-plain(text.slice(caret)).length:plain(text.slice(0,caret)).length;
  const backward=inputType==='deleteContentBackward';
  const forward=inputType==='deleteContentForward';
  if((backward||forward)&&text.length===previous.length-1&&raw===plain(previous)){
    const at=offset-(backward?1:0);
    if(at>=0&&/\d/.test(raw[at]??'')){
      raw=raw.slice(0,at)+raw.slice(at+1);
      if(backward)offset--;
    }
  }
  if((!signedValue&&raw.startsWith('-'))||!(integer?/^-?\d*$/:/^-?\d*(?:\.\d*)?$/).test(raw))return null;
  const amount=/\d/.test(raw)?Number(raw):null;
  if(amount!==null&&!Number.isFinite(amount))return null;

  const [whole,decimals]=raw.split('.');
  const trimmed=whole.replace(/^(-?)0+(?=\d)/,'$1');
  const firstDigit=whole.startsWith('-')?1:0;
  if(offset>firstDigit) offset=Math.max(firstDigit,offset-(whole.length-trimmed.length));
  const formattedWhole=trimmed.replace(/\B(?=(\d{3})+(?!\d))/g,group);
  const display=formattedWhole+(decimals===undefined?'':fraction+decimals);
  if(offset>=trimmed.length)return {display,amount,caret:Math.min(display.length,formattedWhole.length+offset-trimmed.length)};
  let position=0;
  while(offset>0&&position<formattedWhole.length){
    if(formattedWhole[position]!==group)offset--;
    position++;
  }
  return {display,amount,caret:position};
}
