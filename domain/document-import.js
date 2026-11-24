import {cashDate} from './cash-calendar.js';

export function receiptDraft(source) {
  const totals=new Set();
  const dates=new Set();
  for(const line of String(source??'').split(/\r?\n/)) {
    const total=line.trim().match(/^(?:grand total|total(?: bayar| pembayaran| transaksi)?|jumlah bayar|amount due)\s*[:=]?\s*(?:rp\.?|idr)?\s*(\d+(?:\.\d{3})*)(?:,00)?\s*$/i);
    const value=total?Number(total[1].replaceAll('.','')):null;
    if(Number.isSafeInteger(value)&&value>0&&value<=1e12)totals.add(value);
    const candidate=line.match(/^(?:tanggal|date|waktu transaksi)\s*[:=]\s*(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})(?=\s|$)/i)?.[1];
    if(!candidate)continue;
    const [a,b,c]=candidate.split(/[/-]/);
    const iso=a.length===4?candidate:Number(a)>12?[c,b,a].join('-'):null;
    if(iso) {
      try {dates.add(cashDate(iso));}catch { /* Ambiguous or invalid dates stay empty. */ }
    }
  }
  return {amount:totals.size===1?[...totals][0]:null,date:dates.size===1?[...dates][0]:null};
}
