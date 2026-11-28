import {guessCategory,indonesianMinorUnits,noticeDay,noticeTimestamp} from './bca-notifications.js';

// Bank Jago sends short sentences rather than labelled fields, and gives no transaction time,
// so the email's own date stands in for it and every notice goes to review.
const rupiah = String.raw`(Rp\.?\s*\d[\d.]*(?:,\d{1,2})?)`;
const party = '(.{2,80}?)';
// A name ends at a full stop followed by a space (GOOGLE.COM stays whole), a comma, or the next clause.
const end = String.raw`(?=\.(?:\s|$)|$|,| on | via | using | to | has | pada | melalui )`;
const confidential = /\b(?:OTP|one[ -]time password|kode (?:verifikasi|OTP)|verification code|PIN|password|kata sandi)\b/i;
// Moves between one's own Jago Pockets, term deposits and gold do not change what the person owns.
const internal = /\b(?:term deposit (?:mature principal|has matured|pocket will mature)|placed Rp[\d.,]+ in (?:your )?(?:Jago )?term deposit|deposito berjangka|principal payment|gold (?:purchase|sale)|(?:beli|jual) emas|between (?:your )?pockets|antar kantong|to your (?:main )?pocket|ke kantong)\b/i;
const sentence = (kind,method,source,extra={}) => ({kind,method,re:new RegExp(source,'i'),...extra});
const patterns = [
  sentence('expense','Kartu debit',`made a transaction of ${rupiah} using your Jago debit card`),
  sentence('expense','Kartu debit',`transaksi (?:sebesar )?${rupiah} (?:menggunakan|dengan) kartu debit Jago`),
  sentence('income','Pengembalian',`outgoing transfer of ${rupiah} to ${party} has been reversed`,{description:'Pengembalian dana'}),
  sentence('income','Pengembalian',`transfer keluar (?:sebesar )?${rupiah} ke ${party} (?:telah )?dikembalikan`,{description:'Pengembalian dana'}),
  sentence('income','Bunga',`received interest (?:of )?${rupiah}`,{label:'Bunga deposito Jago'}),
  sentence('income','Bunga',`menerima bunga (?:sebesar )?${rupiah}`,{label:'Bunga deposito Jago'}),
  sentence('income','Transfer',`received ${rupiah} from ${party}${end}`),
  sentence('income','Transfer',`menerima (?:uang |transfer )?(?:sebesar )?${rupiah} dari ${party}${end}`),
  sentence('expense','Transfer',`(?:sent|transferred|paid) ${rupiah} to ${party}${end}`),
  sentence('expense','Transfer',`(?:mengirim|mentransfer|membayar) (?:uang )?(?:sebesar )?${rupiah} ke ${party}${end}`),
];

const clean = value => (value??'').replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\b\d{8,}\b/g,'••••').replace(/\s+/g,' ').trim();

// Only Jago's transaction mailbox; promotions come from other Jago addresses.
export const isJagoSender = address => /^noreply@(?:[a-z0-9-]+\.)*jago\.com$/i.test((address??'').trim());

export function parseJagoNotice({title='',text='',date=''}) {
  if(typeof title!=='string'||typeof text!=='string'||title.length>240||text.length>20_000)return {status:'unreadable',reason:'format'};
  const full=`${title}\n${text}`.normalize('NFKC').replace(/\s+/g,' ').trim();
  if(confidential.test(full)||internal.test(full)||/\b(?:USD|SGD|EUR)\s*\d/i.test(full))return {status:'ignored'};
  // Account activity without an amount (sign-ins, card activation) is not a transaction.
  if(!/\bRp\.?\s*\d/i.test(full))return {status:'ignored'};
  const found=patterns.map(rule=>({rule,match:rule.re.exec(full)})).find(row=>row.match);
  if(!found)return {status:'unreadable',reason:'direction'};
  const {rule,match}=found;
  const amountMinor=indonesianMinorUnits(match[1].replace(/^Rp\.?\s*/i,''));
  if(!amountMinor)return {status:'unreadable',reason:'amount'};
  const occurredAt=noticeTimestamp(date);
  if(!occurredAt)return {status:'unreadable',reason:'time'};
  const label=rule.label??clean(match[2]).slice(0,80);
  const incoming=rule.kind==='income';
  const category=rule.method==='Pengembalian'||rule.method==='Bunga'?'masuk':
    guessCategory({incoming,method:rule.method,text:label,full});
  return {status:'parsed',transaction:{bank:'jago',kind:rule.kind,amountMinor,party:label,description:rule.description??'',
    method:rule.method,category,occurredAt,timeSource:'received',date:noticeDay(occurredAt),reference:''}};
}
