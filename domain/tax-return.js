import {activity,toRupiah} from './preview/ledger.js';
import {holdingNumbers} from './preview/assets.js';

// SPT Tahunan PPh Orang Pribadi (Coretax, form unified from tax year 2025 by PER-11/PJ/2025): what Coinoy already
// knows, arranged the way the form asks. Assets and debts are as of 31 December; Coinoy never files anything.

// The tax year being prepared: January–April is reporting season for the year that ended, otherwise the running year.
export function taxYear(today) {
  const year=Number(today.slice(0,4)), month=Number(today.slice(5,7));
  return month<=4?year-1:year;
}

// Each account's balance at the end of `date`, in rupiah. Accounts opened after that day did not exist yet.
export function balancesOn(ledger,date) {
  const open=ledger.accounts.filter(account=>!account.openingDate||account.openingDate<=date);
  const net=Object.fromEntries(open.map(account=>[account.id,account.opening]));
  for(const row of ledger.transactions) {
    if(row.pending||row.date>date)continue;
    if(row.account in net)net[row.account]+=row.kind==='income'?row.amount:-row.amount;
    if(row.kind==='transfer'&&row.destination in net)net[row.destination]+=row.received;
  }
  return open.map(account=>({id:account.id,name:account.name,kind:account.kind,currency:account.currency,
    balance:net[account.id],rupiah:toRupiah(net[account.id],account.currency,account.rate)}));
}

const holdingGroup={Saham:'Saham',['Reksa dana']:'Reksa dana',Obligasi:'Obligasi',Emas:'Logam mulia',Lainnya:'Investasi lain'};
const assetGroup={Rumah:'Tanah dan bangunan',Kendaraan:'Kendaraan',['Aset lain']:'Harta lain'};

export function taxReturn({ledger,workspace,year,today}) {
  const asOf=year+'-12-31';
  const accounts=ledger?balancesOn(ledger,asOf):[];
  // Kas dan setara kas: every non-credit account, at its 31 December balance. A negative bank balance means the
  // opening balance is missing, which the page flags instead of reporting.
  const cash=accounts.filter(row=>row.kind!=='Kartu kredit').map(row=>({...row,needsCheck:row.rupiah<0}));
  const cards=accounts.filter(row=>row.kind==='Kartu kredit'&&row.rupiah<0)
    .map(row=>({id:row.id,label:row.name,kind:'Kartu kredit',amount:-row.rupiah,since:null}));

  const investments=[];
  for(const holding of workspace?.holdings??[]) {
    const trades=holding.trades.filter(trade=>trade.date<=asOf);
    if(!trades.length)continue;
    const numbers=holdingNumbers({...holding,trades},asOf);
    if(numbers.units<=1e-7)continue;
    const firstBuy=trades.filter(trade=>trade.type==='buy').map(trade=>trade.date).sort()[0];
    investments.push({id:holding.id,label:holding.name,group:holdingGroup[holding.kind]??'Investasi lain',
      acquired:firstBuy?Number(firstBuy.slice(0,4)):null,cost:numbers.basis,units:numbers.units,
      market:holding.mark?Math.round(holding.mark.price*numbers.units):null,marked:holding.mark?.date??null});
  }

  const property=(workspace?.assets??[]).filter(row=>row.kind!=='Utang'&&(!row.date||row.date<=asOf))
    .map(row=>({id:row.id,label:row.label,group:assetGroup[row.kind]??'Harta lain',value:row.value,date:row.date??null}));
  const debts=[...cards,
    ...(workspace?.payoffs??[]).filter(row=>!row.date||row.date<=asOf)
      .map(row=>({id:row.id,label:row.label,kind:'Pinjaman',amount:row.balance,since:row.date?Number(row.date.slice(0,4)):null})),
    ...(workspace?.assets??[]).filter(row=>row.kind==='Utang'&&(!row.date||row.date<=asOf))
      .map(row=>({id:row.id,label:row.label,kind:'Utang lain',amount:row.value,since:row.date?Number(row.date.slice(0,4)):null})),
  ];

  // Income received in the year, as a cross-check with bukti potong A1: salary arrives net, so it is usually lower
  // than the gross on A1. Refunds and own transfers are not income.
  const received=new Map();
  if(ledger)for(const row of activity(ledger,{from:year+'-01-01',to:asOf})) {
    if(row.kind!=='income'||row.pending||row.adjustment||row.refundFor)continue;
    const category=ledger.categories.find(item=>item.id===row.category);
    const key=row.category??'lain';
    const entry=received.get(key)??{id:key,name:category?.name??key,amount:0,count:0};
    entry.amount+=toRupiah(row.amount,row.currency,row.rate);entry.count++;
    received.set(key,entry);
  }
  const income=[...received.values()].sort((a,b)=>b.amount-a.amount);

  const assetsTotal=cash.filter(row=>!row.needsCheck).reduce((sum,row)=>sum+row.rupiah,0)
    +investments.reduce((sum,row)=>sum+row.cost,0)+property.reduce((sum,row)=>sum+row.value,0);
  return {year,asOf,final:today>asOf,cash,investments,property,debts,income,
    salary:income.find(row=>row.id==='gaji')??null,
    totals:{assets:assetsTotal,debts:debts.reduce((sum,row)=>sum+row.amount,0)}};
}

// A CSV the person can keep next to Coretax while typing: one row per asset or debt, amounts as plain numbers.
export function taxReturnCsv(report) {
  const quote=value=>{
    const text=String(value??'');
    return /[",\n;]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
  };
  const rows=[['bagian','kelompok','nama','tahun perolehan','nilai (Rp)','catatan']];
  for(const row of report.cash)rows.push(['harta','Kas dan setara kas',row.name+' ('+row.kind+')','',row.rupiah,
    row.needsCheck?'saldo minus: cocokkan saldo awal dulu':'saldo 31 Desember']);
  for(const row of report.investments)rows.push(['harta',row.group,row.label,row.acquired??'',row.cost,'harga perolehan']);
  for(const row of report.property)rows.push(['harta',row.group,row.label,'',row.value,'nilai tercatat di Coinoy; isi harga dan tahun perolehan']);
  for(const row of report.debts)rows.push(['utang',row.kind,row.label,row.since??'',row.amount,'sisa per 31 Desember']);
  return rows.map(row=>row.map(quote).join(',')).join('\n')+'\n';
}
