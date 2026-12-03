import {dayAfter} from './cash-calendar.js';
import {paydayRunway} from './home-insights.js';
import {quietSources} from './bank-health.js';
import {accountsToCheck,isAutomatic} from './preview/ledger.js';

// What the Monday email and the urgent alerts are made of. Everything is read from the person's own ledger, cash
// calendar and bank-notice view; nothing here leaves the Worker except through the email the person asked for.
export function digestFacts({ledger,today,cash,bankView,now}) {
  const projection=cash?.projection??null;
  const runway=projection?paydayRunway(projection,today):{state:'setup'};
  const weekEnd=dayAfter(today,7);
  const bills=(projection?.rows??[]).filter(row=>row.amount<0&&['schedule','decision'].includes(row.source)&&row.date<=weekEnd)
    .map(row=>({id:row.id,label:row.label,date:row.sourceDate??row.date,amount:-row.amount}))
    .sort((a,b)=>a.date.localeCompare(b.date));
  const since=dayAfter(today,-45);
  const inbox=ledger?ledger.transactions.filter(row=>isAutomatic(row)&&!row.reviewed&&row.date>=since).length:0;
  return {today,runway:{status:runway.state==='setup'?'setup':runway.status,payday:runway.payday?.date??null,
    perDay:runway.perDay??null,lowest:runway.lowest??null,lowestDate:runway.lowestDate??null},
  bills,inbox,quiet:quietSources(bankView,now).map(row=>({bank:row.bank,name:row.name,days:row.days})),
  unchecked:ledger?accountsToCheck(ledger,today).length:0};
}

const copy={
  id:{
    weeklySubject:'Ringkasan Coinoy minggu ini',
    alertSubject:'Coinoy: ada yang perlu kamu cek',
    hello:'Ringkasan uangmu untuk minggu ini.',
    runway:{safe:'Uangmu diperkirakan cukup sampai gajian.',tight:'Uangmu diperkirakan pas-pasan sampai gajian.',
      short:'Uangmu diperkirakan kurang sebelum gajian.',setup:'Isi saldo dan tanggal gajian di Kalender kas supaya Coinoy bisa memperkirakan.'},
    perDay:amount=>`Aman dipakai sekitar ${amount} per hari.`,
    lowest:(amount,date)=>`Saldo terendah ${amount} pada ${date}.`,
    billsTitle:'Tagihan 7 hari ke depan',
    checkTitle:'Perlu dicek',
    noBills:'Tidak ada tagihan terjadwal minggu ini.',
    inbox:count=>`${count} transaksi otomatis menunggu dicek.`,
    quiet:(name,days)=>`Email notifikasi ${name} tidak masuk ${days} hari. Sambungannya mungkin terputus.`,
    unchecked:count=>`${count} rekening sebaiknya dicocokkan saldonya.`,
    open:'Buka Coinoy',
    alertShort:date=>`Saldo diperkirakan kurang sebelum gajian${date?` (${date})`:''}. Cek Kalender kas untuk pilihan yang bisa diubah.`,
    alertBill:(label,date)=>`Tagihan ${label} jatuh tempo besok (${date}).`,
    footer:'Kamu menerima email ini karena menyalakan Email ringkasan di Coinoy. Matikan kapan saja di Pengaturan.',
    testNote:'Ini email percobaan dari Pengaturan.',
  },
  en:{
    weeklySubject:'Your Coinoy week',
    alertSubject:'Coinoy: something to check',
    hello:'Your money summary for this week.',
    runway:{safe:'Your money is expected to last until payday.',tight:'Your money is expected to be tight until payday.',
      short:'Your money is expected to run short before payday.',setup:'Add your balance and payday in the Cash calendar so Coinoy can forecast.'},
    perDay:amount=>`About ${amount} a day is safe to spend.`,
    lowest:(amount,date)=>`Lowest balance ${amount} on ${date}.`,
    billsTitle:'Bills in the next 7 days',
    checkTitle:'To check',
    noBills:'No scheduled bills this week.',
    inbox:count=>`${count} automatic transactions are waiting to be checked.`,
    quiet:(name,days)=>`No ${name} notification email for ${days} days. The connection may have stopped.`,
    unchecked:count=>`${count} accounts could use a balance comparison.`,
    open:'Open Coinoy',
    alertShort:date=>`Your balance is expected to run short before payday${date?` (${date})`:''}. Check the Cash calendar for what you can change.`,
    alertBill:(label,date)=>`${label} is due tomorrow (${date}).`,
    footer:'You get this email because Email summary is on in Coinoy. Turn it off any time in Settings.',
    testNote:'This is a test email from Settings.',
  },
};

function formatters(language) {
  const locale=language==='en'?'en-GB':'id-ID';
  const number=new Intl.NumberFormat(locale,{maximumFractionDigits:0});
  const date=new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  return {money:n=>(n<0?'−':'')+(language==='en'?'IDR ':'Rp')+number.format(Math.abs(n)),
    day:value=>date.format(new Date(value+'T00:00:00Z'))};
}

// Plain lines for the Monday email. Amounts appear only when the person turned them on.
export function weeklyLines(facts,{language='id',amounts=false}={}) {
  const words=copy[language]??copy.id, {money,day}=formatters(language);
  const lines=[{kind:'lead',text:words.hello},{kind:'status',tone:facts.runway.status,text:words.runway[facts.runway.status]??words.runway.setup}];
  if(amounts&&facts.runway.status!=='setup') {
    if(facts.runway.perDay!==null)lines.push({kind:'note',text:words.perDay(money(facts.runway.perDay))});
    if(facts.runway.lowest!==null&&facts.runway.lowestDate)lines.push({kind:'note',text:words.lowest(money(facts.runway.lowest),day(facts.runway.lowestDate))});
  }
  lines.push({kind:'title',text:words.billsTitle});
  if(facts.bills.length)for(const bill of facts.bills.slice(0,8))lines.push({kind:'item',text:day(bill.date)+' · '+bill.label+(amounts?' · '+money(bill.amount):'')});
  else lines.push({kind:'note',text:words.noBills});
  if(facts.inbox||facts.quiet.length||facts.unchecked)lines.push({kind:'title',text:words.checkTitle});
  if(facts.inbox)lines.push({kind:'item',text:words.inbox(facts.inbox)});
  for(const row of facts.quiet)lines.push({kind:'item',text:words.quiet(row.name,row.days)});
  if(facts.unchecked)lines.push({kind:'item',text:words.unchecked(facts.unchecked)});
  return {subject:words.weeklySubject,lines};
}

// Urgent alerts, each sent once: money running short before payday (once per payday), a scheduled bill tomorrow
// (once per bill date), a bank source gone quiet (once per quiet spell, keyed by its last notice day).
export function dueAlerts(facts,sent={},{language='id'}={}) {
  const words=copy[language]??copy.id, {day}=formatters(language);
  const alerts=[];
  if(facts.runway.status==='short')alerts.push({key:'short:'+(facts.runway.payday??'none'),
    text:words.alertShort(facts.runway.payday?day(facts.runway.payday):'')});
  const tomorrow=dayAfter(facts.today,1);
  for(const bill of facts.bills.filter(row=>row.date===tomorrow))alerts.push({key:'bill:'+bill.id+':'+bill.date,text:words.alertBill(bill.label,day(bill.date))});
  for(const row of facts.quiet)alerts.push({key:'quiet:'+row.bank+':'+dayAfter(facts.today,-row.days),text:words.quiet(row.name,row.days)});
  return alerts.filter(row=>!sent[row.key]);
}

export function alertLines(alerts,{language='id'}={}) {
  const words=copy[language]??copy.id;
  return {subject:words.alertSubject,lines:alerts.map(row=>({kind:'item',text:row.text}))};
}

// Keeps the record of sent alerts small: anything older than 60 days can no longer repeat.
export function pruneSent(sent,today) {
  const cutoff=dayAfter(today,-60);
  return Object.fromEntries(Object.entries(sent??{}).filter(([,date])=>date>=cutoff));
}

const escapeHtml=text=>String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);

// Text and HTML bodies for one email. The HTML is simple inline-styled markup that mail apps render consistently.
export function renderEmail({subject,lines},{language='id',url='https://coinoy.id/',test=false}={}) {
  const words=copy[language]??copy.id;
  const all=test?[{kind:'note',text:words.testNote},...lines]:lines;
  const text=[...all.map(line=>(line.kind==='item'?'• ':'')+line.text),'',words.open+': '+url,'',words.footer].join('\n');
  const tones={safe:'#1d7a4f',tight:'#9a5b00',short:'#b3261e',setup:'#51596a'};
  const html=`<!doctype html><html><body style="margin:0;background:#f7f4ef;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2430">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 16px;font-weight:700;color:#1c2e87;font-size:18px">Coinoy</p>
<div style="background:#ffffff;border:1px solid #d5cec0;border-radius:12px;padding:20px">
${all.map(line=>{
  const body=escapeHtml(line.text);
  if(line.kind==='status')return `<p style="margin:0 0 12px;font-size:17px;font-weight:700;color:${tones[line.tone]??tones.setup}">${body}</p>`;
  if(line.kind==='title')return `<p style="margin:18px 0 6px;font-weight:700">${body}</p>`;
  if(line.kind==='item')return `<p style="margin:0 0 6px">• ${body}</p>`;
  return `<p style="margin:0 0 10px;color:#51596a">${body}</p>`;
}).join('\n')}
<p style="margin:20px 0 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#263db5;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">${escapeHtml(words.open)}</a></p>
</div>
<p style="margin:16px 0 0;font-size:12px;color:#51596a">${escapeHtml(words.footer)}</p>
</div></body></html>`;
  return {subject,text,html};
}

export const emailPattern=/^[^\s@<>"',;]{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}$/i;
