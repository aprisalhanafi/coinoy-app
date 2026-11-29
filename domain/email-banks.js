import {parseBcaNotice} from './bca-notifications.js';
import {parseJagoNotice} from './jago-notifications.js';

// Banks whose transaction emails reach Coinoy through the same forwarding address as myBCA. The sender's domain,
// checked by DMARC on arrival, decides the bank; each bank is booked to the account the person chose for it.
export const EMAIL_BANKS = {
  jago:{id:'jago',name:'Jago',app:'Jago',domain:'jago.com',filter:'noreply@jago.com'},
  mandiri:{id:'mandiri',name:'Mandiri',app:"Livin' by Mandiri",domain:'bankmandiri.co.id',filter:'bankmandiri.co.id'},
  seabank:{id:'seabank',name:'SeaBank',app:'SeaBank',domain:'seabank.co.id',filter:'seabank.co.id'},
};
export const EMAIL_BANK_IDS = Object.keys(EMAIL_BANKS);
export const bankLabel = id => EMAIL_BANKS[id]?.name ?? 'BCA';

// The bank for a sender domain, including its subdomains (mail.bankmandiri.co.id).
export function emailBankFor(domain) {
  const host=(domain??'').toLowerCase();
  if(host==='bca.co.id'||host.endsWith('.bca.co.id'))return 'bca';
  return EMAIL_BANK_IDS.find(id=>host===EMAIL_BANKS[id].domain||host.endsWith('.'+EMAIL_BANKS[id].domain))??'';
}

// Mandiri and SeaBank write labelled receipts like myBCA, with two differences handled here: the date and the time
// can sit in separate rows ("Tanggal 27 Des 2021", "Jam 13:30:42 WIB"), and marketing mail from the same domain
// carries no receipt markers, so it is ignored rather than shown as unreadable.
const receipt = /\b(?:no\.?\s*ref(?:erensi)?|nomor referensi|reference(?: no| number)?|id transaksi|transaction id|detail transaksi|rincian transaksi|bukti transaksi|transaction details)\b/i;
const line = (text,names) => text.match(new RegExp(`^\\s*(?:${names})[ \\t]*:[ \\t]*([^\\r\\n]+)`,'im'))?.[1].trim()??'';

export function parseReceiptNotice(bank,{title='',text='',date=''}) {
  if(typeof text!=='string'||typeof title!=='string')return {status:'unreadable',reason:'format'};
  // Text copied from a receipt table in Gmail arrives as "Penerima<TAB>BUDI"; give such rows the colon the reader expects.
  text=text.replace(/^([^\t:\r\n]{2,40})\t+([^\r\n]+)$/gm,'$1 : $2');
  const full=`${title}\n${text}`;
  if(!receipt.test(full))return {status:'ignored'};
  let body=text;
  const day=line(full,'tanggal(?: transaksi)?|transaction date|date');
  const time=line(full,'jam|waktu(?: transaksi)?|time');
  // Join a separate time row onto the date row so the shared reader sees one "27 Des 2021 13:30:42".
  if(day&&time&&!/\d{1,2}:\d{2}/.test(day))body=`Tanggal Transaksi : ${day} ${time}\n${text}`;
  const parsed=parseBcaNotice({title,text:body,date});
  return parsed.status==='parsed'?{...parsed,transaction:{...parsed.transaction,bank}}:parsed;
}

export function parseEmailBank(bank,input) {
  if(bank==='jago')return parseJagoNotice(input);
  if(bank==='mandiri'||bank==='seabank')return parseReceiptNotice(bank,input);
  return parseBcaNotice(input);
}
