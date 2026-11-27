const dayTime = /\b(\d{2})[/-](\d{2})[/-](\d{4}|\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?\b/;
const isoTime = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/i;
const money = /\b(?:Rp\.?|IDR)\s*(\d[\d.,]*)/gi;
const confidential = /\b(?:OTP|one[ -]time password|kode (?:verifikasi|keamanan|akses|aktivasi)|verification code|access code|security code|PIN|password|CVV)\b/i;
const incomplete = /\b(?:tidak berhasil|gagal|dibatalkan|ditolak|sedang diproses|menunggu pembayaran|belum berhasil|belum dibayar|jatuh tempo|instruksi pembayaran|permintaan pembayaran|unsuccessful|declined|failed|reversed|cancelled|pending)\b/i;
const directions = {
  income: /\b(?:transfer masuk|dana masuk|(?:anda telah )?menerima (?:transfer|pembayaran)|pembayaran diterima|(?:BI[ -]?FAST|QRIS) masuk|transfer dari|transaksi kredit)\b/i,
  expense: /\b(?:pembayaran|transaksi debit|transfer (?:ke|keluar)|berhasil transfer|(?:BI[ -]?FAST|QRIS) keluar|BI[ -]?FAST ke|tarik tunai|auto\s*debet|autodebit)\b/i,
};

const field = (text, names) => text.match(new RegExp(`^\\s*(?:${names})[ \\t]*:[ \\t]*([^\\r\\n]+)`, 'im'))?.[1].trim() ?? '';
const safeLabel = (value, max) => value.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\b\d{8,}\b/g,'••••')
  .replace(/\s+/g,' ').trim().slice(0,max);
const validCalendar = (y,m,d,h,min,s) => {
  if(y<2000||y>2099||h>23||min>59||s>59)return false;
  const date=new Date(Date.UTC(y,m-1,d));
  return date.getUTCMonth()===m-1&&date.getUTCDate()===d;
};

export function noticeTimestamp(value) {
  const match=typeof value==='string'?isoTime.exec(value):null;
  if(!match)return '';
  const [y,m,d,h,min,s]=match.slice(1,7).map(Number);
  if(!validCalendar(y,m,d,h,min,s||0)||!Number.isFinite(Date.parse(value)))return '';
  return new Date(value).toISOString();
}

function transactionTime(text, fallback) {
  const declared=field(text,'tanggal(?: dan waktu)? transaksi|waktu transaksi|transaction date');
  const match=dayTime.exec(declared||text);
  if(!match)return declared?null:{occurredAt:noticeTimestamp(fallback),timeSource:'received'};
  const [d,m,year,h,min,s]=match.slice(1).map(Number);
  const y=year<100?2000+year:year;
  if(!validCalendar(y,m,d,h,min,s||0))return null;
  return {occurredAt:new Date(Date.UTC(y,m-1,d,h-7,min,s||0)).toISOString(),timeSource:'bank'};
}

export function noticeDay(iso) {
  return new Date(Date.parse(iso)+7*3600_000).toISOString().slice(0,10);
}

export function indonesianMinorUnits(value) {
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{2})?$/.test(value))return null;
  const [whole,fraction='00']=value.replaceAll('.','').split(',');
  const amount=Number(whole)*100+Number(fraction);
  return Number.isSafeInteger(amount)&&amount>0&&amount<=1e14?amount:null;
}

const amounts = text => [...text.matchAll(money)].map(match=>indonesianMinorUnits(match[1].replace(/\.$/,'')));

function transactionMethod(text) {
  if(/\bQRIS\b/i.test(text))return 'QRIS';
  if(/\bBI[ -]?FAST\b/i.test(text))return 'BI-FAST';
  if(/\b(?:virtual account|VA)\b/i.test(text))return 'VA';
  if(/\bm[ -]Transfer\b/i.test(text))return 'm-Transfer';
  if(/\b(?:transaksi debit|debit card|auto\s*debet|autodebit)\b/i.test(text))return 'Debit';
  if(/\btarik tunai\b/i.test(text))return 'ATM';
  if(/\btransfer\b/i.test(text))return 'Transfer';
  return '';
}

export function bankTextFromHtml(html) {
  return html.replace(/<!--[\s\S]*?-->|<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,'')
    .replace(/<\/(?:tr|p|div|li|h[1-6])\s*>|<br\b[^>]*>/gi,'\n').replace(/<\/t[dh]\s*>/gi,' ')
    .replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&')
    .replace(/&(?:colon|#58|#x3a);/gi,':');
}

export function parseBcaNotice({title='',text='',date=''}) {
  if(typeof title!=='string'||typeof text!=='string'||title.length>240||text.length>20_000)return {status:'unreadable',reason:'format'};
  const full=`${title}\n${text}`.normalize('NFKC').replace(/\r\n?/g,'\n');
  if(confidential.test(full)||incomplete.test(field(full,'status transaksi')||full)||/\b(?:USD|SGD|EUR)\s*\d/i.test(full))return {status:'ignored'};
  const detail=field(full,'jenis transaksi|tipe transaksi|transaction type');
  const directionText=detail||full;
  const incoming=directions.income.test(directionText)||/^kredit$/i.test(detail);
  const outgoing=directions.expense.test(directionText.replace(/\b(?:berhasil transfer\s+(?:masuk|dari)|menerima pembayaran|pembayaran diterima)\b/gi,''));
  if(incoming===outgoing)return {status:'unreadable',reason:'direction'};
  const kind=incoming?'income':'expense';
  const nominal=field(full,'nominal(?: transaksi)?|jumlah(?: transaksi)?|amount');
  const values=[...new Set(amounts(nominal||full))];
  if(values.length!==1||!values[0])return {status:'unreadable',reason:'amount'};
  const timing=transactionTime(full,date);
  if(!timing?.occurredAt)return {status:'unreadable',reason:'time'};
  const partyField=field(full,incoming?'dari|nama pengirim|pengirim|nama merchant':'nama merchant|merchant|kepada|nama penerima|penerima|ke');
  const line=(incoming?full.match(/\bdari[ \t]+([^\r\n]+)/i):full.match(/\b(?:di|ke)[ \t]+([^\r\n]+)/i))?.[1]??'';
  const party=safeLabel(partyField||line.split(/\s+(?:pada|tanggal|sebesar|dengan nominal|(?:Rp\.?|IDR)\s*\d)\b/i)[0],80);
  const description=safeLabel(field(full,'berita|keterangan|deskripsi'),100);
  const method=transactionMethod(detail||full);
  const reference=field(full,'nomor referensi|no\\.?\\s*ref(?:erensi)?\\.?|reference(?: id)?');
  const account=field(full,'(?:nomor|no\\.?) rekening(?: (?:anda|sumber|tujuan|pengirim|penerima))?|rekening(?: anda)?');
  const accountEnding=account.replace(/\D/g,'').slice(-4);
  const category=incoming&&/\b(?:gaji|payroll|salary)\b/i.test(`${full} ${description}`)?'gaji':
    !incoming&&/\b(?:kopi kenangan|starbucks|janji jiwa|fore coffee)\b/i.test(party)?'makan':
    !incoming&&/\b(?:netflix|spotify|icloud|youtube premium|google one|apple\.com\/bill)\b/i.test(party)?'tagihan':'lain';
  return {status:'parsed',transaction:{kind,amountMinor:values[0],party,description,method,category,...timing,
    date:noticeDay(timing.occurredAt),reference:/^[\w-]{4,100}$/.test(reference)?reference:'',
    ...(accountEnding.length===4?{accountEnding}:{})}};
}

export const comparableParty = value => value.toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]/gu,'');
