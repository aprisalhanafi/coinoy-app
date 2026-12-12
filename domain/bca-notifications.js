const dayTime = /\b(\d{2})[/-](\d{2})[/-](\d{4}|\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?\b/;
// myBCA's English journal writes "28 Nov 2026 14:08:49".
const namedDayTime = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|mei|jun|jul|aug|agu|agt|sep|oct|okt|nov|dec|des)[a-z]*\.?\s+(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?\b/i;
const monthIndex = {jan:1,feb:2,mar:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,agu:8,agt:8,sep:9,oct:10,okt:10,nov:11,dec:12,des:12};
const isoTime =/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/i;
const money = /\b(?:Rp\.?|IDR)\s*(\d[\d.,]*)/gi;
const confidential = /\b(?:OTP|one[ -]time password|kode (?:verifikasi|keamanan|akses|aktivasi)|verification code|access code|security code|PIN|password|CVV)\b/i;
const incomplete = /\b(?:tidak berhasil|gagal|dibatalkan|ditolak|sedang diproses|menunggu pembayaran|belum berhasil|belum dibayar|jatuh tempo|instruksi pembayaran|permintaan pembayaran|unsuccessful|declined|failed|reversed|cancelled|pending)\b/i;
const directions = {
  income: /\b(?:transfer masuk|dana masuk|uang masuk|dana diterima|(?:kamu|anda) menerima|(?:anda telah )?menerima (?:transfer|pembayaran)|pembayaran diterima|(?:BI[ -]?FAST|QRIS) masuk|transfer dari|transaksi kredit|incoming transfer|transfer from)\b/i,
  expense: /\b(?:pembayaran|transaksi debit|transfer (?:keluar )?berhasil|pembelian berhasil|top[ -]?up berhasil|jumlah transfer|transfer (?:ke|keluar)|berhasil transfer|(?:BI[ -]?FAST|QRIS) keluar|BI[ -]?FAST ke|tarik tunai|auto\s*debet|autodebit|transfer to|payment|purchase|top[ -]?up)\b/i,
};
// "Internet Transaction Journal" mails only describe transactions the account holder started in myBCA.
const journal = /\b(?:you just made a transaction through mybca|internet transaction journal)\b/i;

const field = (text, names) => text.match(new RegExp(`^\\s*(?:${names})[ \\t]*:[ \\t]*([^\\r\\n]+)`, 'im'))?.[1].trim() ?? '';
const firstField = (text, ...names) => names.map(name=>field(text,name)).find(Boolean) ?? '';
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

// A bank-written Jakarta time ("28 Nov 2026 14:08:49", "29 November 2026 15:36", "28/11/2026 08:00") as UTC; null when
// there is none or it is not a real date.
export function bankDayTime(source) {
  const named=namedDayTime.exec(source), match=named??dayTime.exec(source);
  if(!match)return null;
  const parts=named?[named[1],monthIndex[named[2].toLowerCase()],...named.slice(3)]:match.slice(1);
  const [d,m,year,h,min,s]=parts.map(Number);
  const y=year<100?2000+year:year;
  if(!validCalendar(y,m,d,h,min,s||0))return null;
  return {occurredAt:new Date(Date.UTC(y,m-1,d,h-7,min,s||0)).toISOString(),timeSource:'bank'};
}

function transactionTime(text, fallback) {
  const declared=field(text,'tanggal(?: dan waktu)? transaksi|waktu transaksi|transaction date');
  const source=declared||text;
  if(!namedDayTime.test(source)&&!dayTime.test(source))return declared?null:{occurredAt:noticeTimestamp(fallback),timeSource:'received'};
  return bankDayTime(source);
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

// English journals write IDR 21,000.00. Require a comma thousands group so "45.50" stays ambiguous and unread.
export function englishMinorUnits(value) {
  if(!/^\d{1,3}(?:,\d{3})+(?:\.\d{2})?$/.test(value))return null;
  const [whole,fraction='00']=value.replaceAll(',','').split('.');
  const amount=Number(whole)*100+Number(fraction);
  return Number.isSafeInteger(amount)&&amount>0&&amount<=1e14?amount:null;
}

const amounts = text => [...text.matchAll(money)].map(match=>{
  const value=match[1].replace(/\.$/,'');
  return indonesianMinorUnits(value)??englishMinorUnits(value);
});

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

// Entities banks use in receipts (Jago writes "BCA &bull; 1234"). Runs after tags are stripped, so &lt; cannot make a tag.
const entityNames = {nbsp:' ',amp:'&',colon:':',bull:'•',middot:'·',quot:'"',apos:"'",lt:'<',gt:'>',ndash:'–',mdash:'—'};
const entities = text => text.replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,6}));/gi,(entity,dec,hex,name)=>{
  const code=dec?Number(dec):hex?parseInt(hex,16):null;
  if(code!==null)return code===160?' ':code>31&&code<0x110000?String.fromCodePoint(code):' ';
  return entityNames[name.toLowerCase()]??entity;
});
const cellText = html => entities(html.replace(/<br\b[^>]*>/gi,' ').replace(/<[^>]*>/g,'')).replace(/\s+/g,' ').trim();

// A receipt row of a label cell and a value cell becomes "Label : Value", whether or not the bank prints its own colon
// cell (myBCA does; Livin' writes "Penerima" and the name in two cells). Only innermost rows are read, never layout tables.
function labelledRows(html) {
  return html.replace(/<tr\b[^>]*>((?:(?!<tr\b|<\/tr>|<table\b)[\s\S])*?)<\/tr>/gi,(row,inner)=>{
    const cells=[...inner.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>cellText(cell[1])).filter(cell=>cell&&cell!==':');
    if(cells.length!==2||cells[0].length>60||/:\s*$/.test(cells[0]))return row;
    return `<tr><td>${cells[0]} : ${cells[1].replace(/^:\s*/,'')}</td></tr>`;
  });
}

export function bankTextFromHtml(html) {
  // Source line breaks in HTML are layout only; myBCA tables put label, colon and value on separate source lines.
  return entities(labelledRows(html.replace(/<!--[\s\S]*?-->|<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,'')).replace(/\s+/g,' ')
    .replace(/<\/(?:tr|p|div|li|h[1-6])\s*>|<br\b[^>]*>/gi,'\n').replace(/<\/t[dh]\s*>/gi,' ')
    .replace(/<[^>]*>/g,''));
}

// General groups first, checked in order: wallet top-ups before shops (ShopeePay vs Shopee), food delivery before rides
// (GoFood vs Gojek). Matching uses the party, description and transaction type, never the bank's footer text.
const categoryRules=[
  ['topup',/\b(?:top[ -]?up|isi saldo|gopay|ovo|shopeepay|linkaja|flazz|e-?money|brizzi|tapcash)\b/i],
  ['tagihan',/\b(?:pln|listrik|token listrik|pdam|telkom|indihome|biznet|first ?media|myrepublic|iconnet|telkomsel|xl(?: ?axiata)?|indosat|im3|smartfren|by\.u|pulsa|paket data|bpjs|asuransi|premi|cicilan|angsuran|kartu kredit|credit card|kredivo|akulaku|spaylater|netflix|spotify|youtube|disney|vidio|icloud|google one|apple\.com|prime video|pajak)\b/i],
  ['makan',/\b(?:kopi|coffee|cafe|kafe|kedai|starbucks|janji jiwa|fore|kenangan|tomoro|mcd|mcdonalds?|kfc|burger king|pizza|hokben|richeese|solaria|warung|warteg|resto|restoran|restaurant|bakery|roti|gofood|grabfood|shopeefood|bakmi|mie|sate|ayam|nasi|padang|chatime|mixue|es teh)\b/i],
  ['kebutuhan',/\b(?:indomaret|alfamart|alfamidi|circle ?k|lawson|family ?mart|7-?eleven|superindo|hypermart|transmart|lotte ?mart|giant|ranch market|grand lucky|farmers market|carrefour|lulu|supermarket|minimarket|pasar|sayur)\b/i],
  ['kesehatan',/\b(?:apotek|apotik|kimia farma|k-?24|guardian|century|watsons|rumah sakit|rs|klinik|halodoc|alodokter|dokter|laboratorium|prodia|siloam|mayapada|hermina)\b/i],
  ['pendidikan',/\b(?:sekolah|universitas|kampus|kuliah|spp|ukt|kursus|bimbel|ruangguru|zenius|gramedia|buku)\b/i],
  ['bensin',/\b(?:pertamina|spbu|shell|bensin|gojek|goride|gocar|grab|maxim|bluebird|taksi|taxi|krl|commuter|kai|mrt|lrt|transjakarta|tol|jasa marga|e-?toll|parkir|parking)\b/i],
  ['hiburan',/\b(?:cgv|xxi|cinepolis|bioskop|steam|playstation|nintendo|game|tiket\.com|traveloka|agoda|hotel|airbnb|konser|karaoke)\b/i],
  ['belanja',/\b(?:tokopedia|shopee|lazada|blibli|tiktok ?shop|zalora|bukalapak|uniqlo|zara|ikea|ace hardware|informa|erafone|ibox|mall|toko|store|shop)\b/i],
  ['rumah',/\b(?:sewa|kos|kost|kontrakan|ipl|apartemen)\b/i],
];
const personTransfer=new Set(['Transfer','BI-FAST','m-Transfer']);

export function guessCategory({incoming,method='',text='',full=text}) {
  if(incoming)return /\b(?:gaji|payroll|salary)\b/i.test(`${full} ${text}`)?'gaji':'masuk';
  const match=categoryRules.find(([,pattern])=>pattern.test(text));
  if(match)return match[0];
  if(method==='ATM'||/\btarik tunai\b/i.test(text))return 'tunai';
  if(personTransfer.has(method))return 'kirim';
  return 'lain';
}

export function parseBcaNotice({title='',text='',date=''}) {
  if(typeof title!=='string'||typeof text!=='string'||title.length>240||text.length>20_000)return {status:'unreadable',reason:'format'};
  const full=`${title}\n${text}`.normalize('NFKC').replace(/\r\n?/g,'\n');
  if(confidential.test(full)||incomplete.test(field(full,'status transaksi|status')||full)||/\b(?:USD|SGD|EUR)\s*\d/i.test(full))return {status:'ignored'};
  const detail=field(full,'jenis transaksi|tipe transaksi|transaction type|transfer type');
  const directionText=detail||full;
  const incoming=directions.income.test(directionText)||/^kredit$/i.test(detail);
  const outgoing=directions.expense.test(directionText.replace(/\b(?:berhasil transfer\s+(?:masuk|dari)|menerima pembayaran|pembayaran diterima)\b/gi,''))
    ||(!incoming&&journal.test(full));
  if(incoming===outgoing)return {status:'unreadable',reason:'direction'};
  const kind=incoming?'income':'expense';
  // A journal lists the amount, the admin fee and their total; the total is what left the account.
  const nominal=firstField(full,'total payment|total amount|total pembayaran|total transaksi|total',
    'nominal(?: transaksi)?|jumlah(?: transaksi| transfer| pembayaran)?|amount|pay amount|transfer amount');
  const values=[...new Set(amounts(nominal||full))];
  if(values.length!==1||!values[0])return {status:'unreadable',reason:'amount'};
  // A transfer journal lists the amount and the fee without a total; both leave the account.
  const fee=incoming?0:amounts(field(full,'fee|admin fee|biaya(?: admin| transfer| transaksi)?'))[0]??0;
  if(fee&&!field(full,'total payment|total amount|total pembayaran|total transaksi|total'))values[0]+=fee;
  const timing=transactionTime(full,date);
  if(!timing?.occurredAt)return {status:'unreadable',reason:'time'};
  const partyField=incoming?field(full,'dari|nama pengirim|pengirim|nama merchant|sender name')
    :firstField(full,'nama merchant|merchant|kepada|nama penerima|penerima|rekening tujuan|nama tujuan|tujuan|ke',
      // A myBCA QRIS journal names the merchant on "Payment to".
      'company/product name|merchant name|beneficiary name|receiver name|payment to|paid to','name');
  const line=(incoming?full.match(/\bdari[ \t]+([^\r\n]+)/i):full.match(/\b(?:di|ke)[ \t]+([^\r\n]+)/i))?.[1]??'';
  const party=safeLabel(partyField||line.split(/\s+(?:(?:pada|tanggal|sebesar|dengan nominal)\b|(?:Rp\.?|IDR)\s*\d)/i)[0],80);
  const description=safeLabel(field(full,'berita|keterangan|deskripsi|description|remarks?'),100);
  // Where the money went (transfer type and beneficiary bank), used to spot a move to one's own account.
  const counterpart=safeLabel([detail,field(full,'bank tujuan|beneficiary bank|bank penerima')].filter(Boolean).join(' · '),120);
  const method=transactionMethod(detail||full);
  const reference=field(full,'nomor referensi|no\\.?\\s*ref(?:erensi)?\\.?|reference(?: id| no\\.?| number)?');
  const account=field(full,'(?:nomor|no\\.?) rekening(?: (?:anda|sumber|tujuan|pengirim|penerima))?|rekening(?: anda| sumber)?|sumber dana|source of funds?|source account');
  // Trust only a trailing run of digits: a masked number such as 1234xxxx56 keeps too few to match an account.
  const accountEnding=account.match(/(\d{4,})\D*$/)?.[1].slice(-4)??'';
  // A masked source such as "1234****56" (myBCA QRIS) shows only its last two or three digits; they can still confirm the
  // account against the four the person set, so these notices do not wait for review every time.
  const accountTail=accountEnding?'':account.match(/[*x•]+(\d{2,3})\D*$/i)?.[1]??'';
  const category=guessCategory({incoming,method,text:`${party} ${description} ${detail}`,full});
  // Whether an outgoing transfer went to the account holder themself: the greeting ("Halo NAMA,") or the source account
  // line names the holder. Only the yes/no is kept, so a payee who merely banks elsewhere is never taken for a move.
  const holder=comparableParty(full.match(/^\s*(?:hello|halo|hai|dear|yth\.?)\s+([^,\n]{3,60}),/im)?.[1]??
    account.replace(/[\d*x•]{3,}.*$/i,'').trim());
  const toSelf=!incoming&&['Transfer','BI-FAST','m-Transfer'].includes(method)&&holder.length>=4&&party?
    comparableParty(party).includes(holder):undefined;
  return {status:'parsed',transaction:{kind,amountMinor:values[0],party,description,method,category,...timing,...(toSelf===undefined?{}:{toSelf}),
    date:noticeDay(timing.occurredAt),reference:/^[\w-]{4,100}$/.test(reference)?reference:'',
    ...(accountEnding.length===4?{accountEnding}:accountTail?{accountTail}:{}),...(fee&&fee<values[0]?{feeMinor:fee}:{}),...(!incoming&&counterpart&&(['Transfer','BI-FAST','m-Transfer','VA'].includes(method)||category==='topup')?{counterpart}:{})}};
}

export const comparableParty = value => value.toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]/gu,'');
