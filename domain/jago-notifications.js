import {bankDayTime,comparableParty,guessCategory,indonesianMinorUnits,noticeDay,noticeTimestamp} from './bca-notifications.js';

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

// Transfers come as a "Transaction Summary" table: From, To ("NAME BANK • 1234567890"), Amount and Transaction Date.
const summaryRe = new RegExp(String.raw`\b(?:From|Dari)\s*:?\s*(.{1,120}?)\s+(?:To|Ke|Kepada|Tujuan)\s*:?\s*(.{1,160}?)\s+`+
  String.raw`(?:Amount|Jumlah|Nominal)\s*:?\s*${rupiah}\s+(?:Transaction Date|Tanggal Transaksi|Tanggal)\s*:?\s*([^\n]{8,40})`);
const summaryKind = text => /\b(?:you have transferred|you have sent|kamu (?:telah |sudah )?(?:mentransfer|mengirim)|anda (?:telah )?(?:mentransfer|mengirim))\b/i.test(text)?'expense':
  /\b(?:you have received|kamu (?:telah |sudah )?menerima|anda (?:telah )?menerima)\b/i.test(text)?'income':'';
// "NAME BANK • 1234" → name and bank; a bare "MA • 1234" is a pocket or account label with no separate name.
function splitParty(value) {
  const match=value.match(/^(.*?)\s*((?:bank\s+)?[A-Za-z][\w&'-]{0,20})\s*[•·]\s*[\d*x•\s]{4,}$/i);
  if(!match)return {name:clean(value),bank:''};
  return {name:clean(match[1]),bank:clean(match[2])};
}

function parseSummary(full,date) {
  const kind=summaryKind(full);
  const found=summaryRe.exec(full.slice(Math.max(0,full.search(/\b(?:transaction summary|ringkasan transaksi)\b/i))));
  if(!found)return null;
  if(!kind)return {status:'unreadable',reason:'direction'};
  const amountMinor=indonesianMinorUnits(found[3].replace(/^Rp\.?\s*/i,''));
  if(!amountMinor)return {status:'unreadable',reason:'amount'};
  const timing=bankDayTime(found[4])??{occurredAt:noticeTimestamp(date),timeSource:'received'};
  if(!timing.occurredAt)return {status:'unreadable',reason:'time'};
  const incoming=kind==='income';
  const other=splitParty(incoming?found[1]:found[2]);
  // The holder's own side (From when sending, To when receiving) names the Jago account; only its last four digits are kept.
  const accountEnding=(incoming?found[2]:found[1]).match(/(\d{4,})\D*$/)?.[1].slice(-4)??'';
  const holder=comparableParty(full.match(/\b(?:hello|halo|hai|hi|dear)\s+([^,]{3,60}),/i)?.[1]??'');
  const toSelf=!incoming&&holder.length>=4&&other.name?comparableParty(other.name).includes(holder):undefined;
  // A move into another of the holder's own Jago pockets does not change what they own.
  if(toSelf&&/^(?:bank )?jago$/i.test(other.bank))return {status:'ignored'};
  const party=(other.name||other.bank).slice(0,80);
  const counterpart=other.bank?`Transfer · ${other.bank}`.slice(0,120):'';
  const category=guessCategory({incoming,method:'Transfer',text:`${party} ${other.bank}`,full});
  return {status:'parsed',transaction:{bank:'jago',kind,amountMinor,party,description:'',method:'Transfer',category,...timing,
    date:noticeDay(timing.occurredAt),reference:'',...(toSelf===undefined?{}:{toSelf}),...(!incoming&&counterpart?{counterpart}:{}),
    ...(accountEnding.length===4?{accountEnding}:{})}};
}

// Only Jago's transaction mailbox; promotions come from other Jago addresses.
export const isJagoSender = address => /^noreply@(?:[a-z0-9-]+\.)*jago\.com$/i.test((address??'').trim());

export function parseJagoNotice({title='',text='',date=''}) {
  if(typeof title!=='string'||typeof text!=='string'||title.length>240||text.length>20_000)return {status:'unreadable',reason:'format'};
  const full=`${title}\n${text}`.normalize('NFKC').replace(/\s+/g,' ').trim();
  if(confidential.test(full)||internal.test(full)||/\b(?:USD|SGD|EUR)\s*\d/i.test(full))return {status:'ignored'};
  // Account activity without an amount (sign-ins, card activation) is not a transaction.
  if(!/\bRp\.?\s*\d/i.test(full))return {status:'ignored'};
  const summary=parseSummary(full,date);
  if(summary)return summary;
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
