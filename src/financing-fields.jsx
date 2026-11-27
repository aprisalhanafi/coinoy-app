import {monthAfter} from '../domain/preview/values.js';
import {ChoicePills,DateField} from './ui.jsx';

const timings=[{value:'arrears',label:'Setelah membeli'},{value:'advance',label:'Saat membeli'}];

export function PaymentTiming({buyOn,firstDue,prepaid,update}) {
  return <>
    <ChoicePills label="Cicilan pertama" value={prepaid?'advance':'arrears'} items={timings}
      onChange={value=>update({prepaid:value==='advance',firstDue:null})}/>
    {!prepaid&&buyOn&&<DateField label="Jatuh tempo pertama" min={buyOn} value={firstDue??monthAfter(buyOn,1)}
      onChange={value=>update({firstDue:value})}/>}
  </>;
}

export function paymentDateRows(schedule,locale) {
  if(!schedule?.firstDue)return [];
  const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const date=value=>format.format(new Date(value+'T12:00:00Z'));
  return [['Jatuh tempo pertama',date(schedule.firstDue)],['Jatuh tempo terakhir',date(schedule.lastDue)]];
}
