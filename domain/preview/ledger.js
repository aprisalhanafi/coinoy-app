import {records} from '../csv.js';
import {EXPENSES} from '../finance.js';
import {choice, csvText, currencies, dated, integer, number, requireValue, rowById, text, upsert} from './values.js';

export const accountKinds = ['Kas','Bank','Dompet digital','Tabungan','Kartu kredit'];

// Guess the account type from its name so most people only type a name and a balance.
export function guessAccountKind(name) {
  const text=name.toLocaleLowerCase('id-ID');
  if(/kartu kredit|credit card|\bcc\b/.test(text))return 'Kartu kredit';
  if(/gopay|ovo|\bdana\b|shopee ?pay|linkaja|e-?wallet|dompet digital|flip|jenius pay/.test(text))return 'Dompet digital';
  if(/tunai|cash|dompet|\bkas\b|celengan/.test(text))return 'Kas';
  if(/tabungan|deposito|saving/.test(text))return 'Tabungan';
  return 'Bank';
}

// General groups people recognise at a glance. Keep the list short; "Lainnya" is only the last resort.
export const defaults = [
  {id:'gaji', name:'Gaji', parent:null}, {id:'masuk',name:'Transfer masuk',parent:null},
  {id:'makan',name:'Makan',parent:null}, {id:'kebutuhan',name:'Belanja harian',parent:null},
  {id:'belanja',name:'Belanja',parent:null}, {id:'bensin',name:'Transportasi',parent:null},
  {id:'tagihan',name:'Tagihan',parent:null}, {id:'rumah',name:'Rumah',parent:null},
  {id:'kesehatan',name:'Kesehatan',parent:null}, {id:'pendidikan',name:'Pendidikan',parent:null},
  {id:'hiburan',name:'Hiburan',parent:null}, {id:'topup',name:'Top up',parent:null},
  {id:'kirim',name:'Kirim uang',parent:null}, {id:'tunai',name:'Tarik tunai',parent:null},
  {id:'lain',name:'Lainnya',parent:null},
];
export const defaultCategory = id => defaults.find(row=>row.id===id);
const sameName = (row,name) => !row.parent&&row.name.toLocaleLowerCase('id-ID')===name.toLocaleLowerCase('id-ID');

// Ledgers made before a default group existed get it, placed before Lainnya. A custom top-level category that
// already uses the same name wins, so names never repeat. Categories cannot be deleted, so nothing comes back unwanted.
export function withDefaultCategories(categories) {
  const missing=defaults.filter(row=>!categories.some(item=>item.id===row.id||sameName(item,row.name))).map(row=>({...row}));
  if(!missing.length)return categories;
  const other=categories.findIndex(row=>row.id==='lain');
  const at=other<0?categories.length:other;
  return [...categories.slice(0,at),...missing,...categories.slice(at)];
}

// A guessed default id, mapped to the ledger's own category of the same name when the default id is absent.
export function matchCategory(categories,id) {
  if(categories.some(row=>row.id===id))return id;
  const name=defaultCategory(id)?.name;
  return (name&&categories.find(row=>sameName(row,name))?.id)??'lain';
}

const validPosition=pos=>pos===''||EXPENSES.some(([key])=>key===pos)||(typeof pos==='string'&&/^[a-f0-9]{32}$/.test(pos));

// A category typed while recording ("Rokok"): reuses a top-level category of the same name, or creates it, linked to
// the budget line it was picked from when there is one. Returns the category id.
export function ensureCategory(ledger,input) {
  const name=text(input?.name,36);
  const existing=ledger.categories.find(row=>!row.parent&&row.name.toLocaleLowerCase('id-ID')===name.toLocaleLowerCase('id-ID'));
  if(existing)return existing.id;
  const position=input?.position??'';
  requireValue(validPosition(position),'Pilih pos anggaran yang valid.');
  ledger.categories=upsert(ledger.categories,{name,parent:null,...(position?{budgetPosition:position}:{})},250);
  return ledger.categories.at(-1).id;
}

export function toRupiah(amount, currency, rate) {
  return Math.round(amount * rate / currencies[currency]);
}

export function transactionAmount(row) {
  return toRupiah(row.amount,row.currency,row.rate);
}

export function balances(ledger) {
  const net = Object.fromEntries(ledger.accounts.map(account=>[account.id,account.opening]));
  for (const row of ledger.transactions) {
    if (row.pending) continue;
    net[row.account] += row.kind === 'income' ? row.amount : -row.amount;
    if (row.kind === 'transfer') net[row.destination] += row.received;
  }
  return ledger.accounts.map(account=>({...account,balance:net[account.id],
    rupiah:toRupiah(net[account.id],account.currency,account.rate)}));
}

export function findCategory(ledger, label) {
  const key = label.toLocaleLowerCase('id-ID');
  return ledger.rules.find(rule=>key.includes(rule.match.toLocaleLowerCase('id-ID')))?.category ?? 'lain';
}

export function activity(ledger,{from='',to='9999-12-31',category='',query='',account=''}={}) {
  const needle = query.trim().toLocaleLowerCase('id-ID');
  return ledger.transactions.filter(row=>{
    return row.date>=from && row.date<=to &&
      (!account || row.account===account || row.destination===account) &&
      (!category || row.category===category || row.splits.some(split=>split.category===category)) &&
      (!needle || `${row.label} ${row.note} ${row.tags.join(' ')} ${row.bank?.party??''} ${row.bank?.method??''}`.toLocaleLowerCase('id-ID').includes(needle));
  }).sort((a,b)=>b.date.localeCompare(a.date));
}

export function rupiahSplits(row, netAmount) {
  const parts=row.splits.length?row.splits:[{category:row.category,amount:row.amount}];
  let remaining=netAmount??transactionAmount(row);
  return parts.map((part,index)=>{
    const partAmount=netAmount===undefined?toRupiah(part.amount,row.currency,row.rate):Math.round(netAmount*part.amount/row.amount);
    const amount=index===parts.length-1?remaining:Math.min(remaining,partAmount);
    remaining-=amount;
    return {category:part.category,amount};
  });
}

export function refundStatus(ledger,expense,today='9999-12-31') {
  const refunds=ledger.transactions.filter(row=>row.refundFor===expense.id&&row.date<=today);
  const received=refunds.reduce((sum,row)=>sum+(row.pending?0:row.amount),0);
  const reserved=refunds.reduce((sum,row)=>sum+row.amount,0);
  return {received,refunds,remaining:Math.max(0,expense.refundExpected-received),
    toRecord:Math.max(0,expense.refundExpected-reserved)};
}

function validateRefunds(rows) {
  const originals=new Map(rows.map(row=>[row.id,row]));
  const sums=new Map();
  for(const row of rows) {
    if(!row.refundFor)continue;
    const original=originals.get(row.refundFor);
    requireValue(row.kind==='income'&&original?.kind==='expense'&&original.refundExpected>0&&!original.pending&&
      row.currency===original.currency&&row.date>=original.date,
    'Sertakan pengeluaran talangan asal yang sudah tercatat dalam mata uang yang sama.');
    const total=(sums.get(original.id)??0)+row.amount;
    requireValue(total<=original.refundExpected,'Penggantian melebihi jumlah yang ditunggu.');
    sums.set(original.id,total);
  }
  return rows;
}

export function amountForCategory(row,category) {
  if(!category)return transactionAmount(row);
  if(row.kind==='income')return row.category===category?transactionAmount(row):0;
  if(row.kind==='transfer')return 0;
  return rupiahSplits(row).filter(part=>part.category===category).reduce((sum,part)=>sum+part.amount,0);
}

export function sumActivity(rows, category='') {
  const total = {income:0,expense:0,byCategory:{},pending:0};
  for(const row of rows) {
    if (row.pending) {total.pending++;continue;}
    // A balance adjustment fixes the account total; it is not money earned or spent in the period.
    if (row.kind==='transfer'||row.adjustment) continue;
    total[row.kind] += amountForCategory(row,category);
    if(row.kind!=='expense') continue;
    for (const split of rupiahSplits(row)) {
      if(!category||split.category===category)total.byCategory[split.category]=(total.byCategory[split.category]??0)+split.amount;
    }
  }
  return {...total,net:total.income-total.expense};
}

// Cash flow for a period. Across all accounts, moves between one's own accounts cancel out and are left out.
// For one account they are real money in or out, so the change in its balance is income − expense + in − out.
export function accountFlow(ledger,{from='',to='9999-12-31',account=''}={}) {
  const rows=activity(ledger,{from,to,account}).filter(row=>!row.pending);
  const total=sumActivity(rows);
  let movedIn=0,movedOut=0;
  if(account) {
    const accounts=new Map(ledger.accounts.map(row=>[row.id,row]));
    for(const row of rows) {
      if(row.kind!=='transfer')continue;
      if(row.account===account)movedOut+=transactionAmount(row);
      const target=accounts.get(row.destination);
      if(row.destination===account&&target)movedIn+=toRupiah(row.received,target.currency,target.rate);
    }
  }
  const owned=balances(ledger).filter(row=>!account||row.id===account);
  return {income:total.income,expense:total.expense,movedIn,movedOut,net:total.net+movedIn-movedOut,
    balance:owned.reduce((sum,row)=>sum+row.rupiah,0),count:rows.length};
}

// End-of-day balance for every day from `from` to `to`, with that day's money in and out, for one account or all.
// Across all accounts a move between them leaves the total unchanged; for one account it is money in or out.
export function dailyBalance(ledger,{from,to,account=''}) {
  const inSet=id=>!account||id===account;
  const accounts=new Map(ledger.accounts.map(row=>[row.id,row]));
  const byDay=new Map();
  let start=ledger.accounts.filter(row=>inSet(row.id)).reduce((sum,row)=>sum+toRupiah(row.opening,row.currency,row.rate),0);
  for(const row of ledger.transactions) {
    if(row.pending||row.date>to)continue;
    const amount=transactionAmount(row);
    let net=0,income=0,expense=0;
    if(row.kind==='income'&&inSet(row.account))net=income=amount;
    else if(row.kind==='expense'&&inSet(row.account)){expense=amount;net=-amount;}
    else if(row.kind==='transfer'&&account) {
      if(row.account===account)net-=amount;
      const target=accounts.get(row.destination);
      if(row.destination===account&&target)net+=toRupiah(row.received,target.currency,target.rate);
    }
    if(row.date<from){start+=net;continue;}
    const day=byDay.get(row.date)??{net:0,income:0,expense:0};
    byDay.set(row.date,{net:day.net+net,income:day.income+income,expense:day.expense+expense});
  }
  const days=[];
  for(let at=Date.parse(from+'T00:00:00Z');at<=Date.parse(to+'T00:00:00Z');at+=86_400_000) {
    const date=new Date(at).toISOString().slice(0,10);
    const day=byDay.get(date)??{net:0,income:0,expense:0};
    start+=day.net;
    days.push({date,balance:start,income:day.income,expense:day.expense});
  }
  return days;
}

function cleanTransaction(ledger, input, today, existing) {
  const source = rowById(ledger.accounts,input.account);
  const amount = integer(input.amount,1);
  const kind = choice(input.kind,['income','expense','transfer']);
  const label = text(input.label);
  const date = dated(input.date,null,today);
  requireValue(!source.openingDate||date>=source.openingDate,'Tanggal transaksi sebelum saldo awal rekening.');
  const category = kind === 'transfer' ? 'lain' : (input.category || findCategory(ledger,label));
  rowById(ledger.categories,category);
  const rate = existing?.account===source.id && existing?.date===date ? existing.rate : source.rate;
  const splits = (kind==='expense' ? input.splits ?? [] : []);
  requireValue(Array.isArray(splits) && splits.length<=10, 'Maksimal sepuluh bagian per transaksi.');
  const cleanSplits = splits.map(split=>({category:rowById(ledger.categories,split.category).id,amount:integer(split.amount,1)}));
  requireValue(!cleanSplits.length || cleanSplits.reduce((s,part)=>s+part.amount,0)===amount,'Jumlah split harus sama dengan total transaksi.');
  const tags = text(input.tags,100,true).split(',').map(tag=>tag.trim()).filter(Boolean);
  let transfer = {};
  if(kind==='transfer') {
    const target = rowById(ledger.accounts,input.destination);
    requireValue(source.id!==target.id,'Pilih rekening tujuan yang berbeda.');
    requireValue(!target.openingDate||date>=target.openingDate,'Tanggal transaksi sebelum saldo awal rekening tujuan.');
    const sameTransfer = existing?.destination===target.id && existing?.amount===amount && existing?.rate===rate;
    const received = sameTransfer ? existing.received
      : source.currency===target.currency ? amount : Math.round(toRupiah(amount,source.currency,rate)*currencies[target.currency]/target.rate);
    requireValue(received>0 && Number.isSafeInteger(received),'Nominal terlalu kecil atau melebihi batas konversi.');
    transfer = {destination:target.id,received};
  }
  const evidence=existing?.evidence??(!existing&&/^[a-f0-9-]{36}$/i.test(input.evidence??'')?input.evidence:null);
  const refundExpected=kind==='expense'?integer(input.refundExpected??existing?.refundExpected??0,0,amount):0;
  const refundFor=kind==='income'?input.refundFor??existing?.refundFor:null;
  if(refundFor!=null)requireValue(typeof refundFor==='string'&&/^[A-Za-z0-9-]{1,64}$/.test(refundFor),'Pilih pengeluaran talangan yang valid.');
  return {id:existing?.id,date,label,account:source.id,kind,category,amount,currency:source.currency,rate,
    splits:cleanSplits,note:text(input.note,220,true),tags:[...new Set(tags)].slice(0,10),pending:input.pending===true,
    ...(refundExpected?{refundExpected}:{}),...(refundFor?{refundFor}:{}),
    ...(existing?.providerRef?{providerRef:existing.providerRef}:{}),...(existing?.bank?{bank:existing.bank}:{}),
    ...(existing?.adjustment?{adjustment:true}:{}),...(existing&&isAutomatic(existing)?{reviewed:true}:{}),
    ...(evidence?{evidence}:{}),...transfer};
}

// Rows that arrived without the person typing them: bank notices, imported files and read receipts.
export function isAutomatic(row) {
  return Boolean(row.bank||row.batch||row.evidence);
}

// Rows the transaction inbox asks about: imported files and read receipts not confirmed yet. Bank notices are left
// out: they were either approved one by one or booked automatically because the person chose that, so asking again
// would make "automatic" mean "check every one". They stay listed under Notifications for a second look.
export function needsCheck(row) {
  return isAutomatic(row)&&!row.bank&&!row.reviewed;
}

// The part of a transaction that names who was paid, used to remember a category for next time.
export function merchantKey(row) {
  const source=(row.bank?.party||row.label||'').toLocaleLowerCase('id-ID').replace(/\s+/g,' ').trim();
  return source.slice(0,45);
}

// Balance check-in: how many days since the person last compared an account with the bank app.
export function balanceAge(account,today) {
  // A negative non-credit balance means the opening balance was never really entered, so its date is not a comparison.
  const impossible=!account.reconciled&&account.balance<0&&account.kind!=='Kartu kredit';
  const since=account.reconciled??(impossible?null:account.openingDate??account.checked);
  return since?Math.round((Date.parse(today)-Date.parse(since))/86_400_000):null;
}

export function accountsToCheck(ledger,today,days=7) {
  return balances(ledger).filter(row=>row.cash&&(row.balance<0&&row.kind!=='Kartu kredit'||(balanceAge(row,today)??days)>=days));
}

export function transactionKey(row) {
  const label=row.label.toLocaleLowerCase('id-ID').replace(/\s+/g,' ').trim();
  return [row.date,row.account,row.kind,row.amount,row.destination??'',label].join('\n');
}

export function exportActivity(ledger, rows) {
  const readable = [
    ['tanggal','keterangan','nominal','jenis','rekening','mata uang','kategori','coinoy_data'],
  ];
  const names=Object.fromEntries(ledger.accounts.map(account=>[account.id,account.name]));
  const categories=Object.fromEntries(ledger.categories.map(category=>[category.id,category.name]));
  for(const row of rows) {
    const {id,date,label,amount,kind,currency,account,rate,destination,received,category,splits,pending,tags,note,refundExpected,refundFor}=row;
    const data={format:1,id,date,label,amount,kind,currency,account,rate,destination,received,category,splits,pending,tags,note,refundExpected,refundFor};
    readable.push([date,label,amount/currencies[currency],kind,names[account],currency,categories[category],JSON.stringify(data)]);
  }
  return csvText(readable);
}

function readPortable(ledger, encoded, today) {
  let data;
  try {data=JSON.parse(encoded);} catch {throw new RangeError('Data Coinoy di CSV tidak valid.');}
  requireValue(data?.format===1 && typeof data.id==='string' && /^[A-Za-z0-9-]{1,64}$/.test(data.id) &&
    Array.isArray(data.tags) && data.tags.every(tag=>typeof tag==='string'), 'Data Coinoy di CSV tidak valid.');
  const account=rowById(ledger.accounts,data.account);
  requireValue(account.currency===data.currency,'Mata uang di CSV berbeda dari rekening.');
  const rate=account.currency==='IDR'?1:number(data.rate,.00001,1e7);
  const amount=integer(data.amount,1);
  const received=data.kind==='transfer'?integer(data.received,1):undefined;
  const prior={id:data.id,date:data.date,account:account.id,rate,
    destination:data.destination,received,amount};
  return cleanTransaction(ledger,{...data,amount,tags:data.tags.join(', ')},today,prior);
}

export function previewImport(ledger, csv, accountId, mapping, today) {
  requireValue(typeof csv === 'string' && csv.length > 0 && csv.length <= 150_000,'CSV maksimal 150 KB.');
  const account = rowById(ledger.accounts,accountId);
  const source=csv.replace(/^\uFEFF/,'');
  const sample=source.split(/\r?\n/,1)[0];
  const separator=sample.includes(';')?';':sample.includes('\t')?'\t':',';
  const [header,...rows] = records(source,separator).filter(row=>row.some(value=>value.trim()));
  requireValue(header?.length>=3 && rows.length>0 && rows.length<=200,'Isi CSV dengan tiga kolom dan 1–200 baris.');
  const keys=header.map(col=>col.trim().toLowerCase());
  const portable=keys.indexOf('coinoy_data');
  const resolve = (key,candidates)=> Number.isInteger(mapping?.[key])
    ? mapping[key] : keys.findIndex(col=>candidates.includes(col));
  const column={
    date:resolve('date',['date','tanggal']),label:resolve('label',['description','keterangan','label','name','nama']),
    amount:resolve('amount',['amount','nominal','nilai','jumlah']),kind:resolve('kind',['kind','jenis','type']),
  };
  const mapped=[column.date,column.label,column.amount];
  if (mapped.some(index=>index<0||index>=keys.length) || new Set(mapped).size!==3) {
    return {columns:header,column,rows:[],needsMapping:true};
  }
  const seen = new Set(ledger.transactions.map(transactionKey));
  const ids = new Set(ledger.transactions.map(row=>row.id));
  const preview = rows.map((cells,index)=>{
    try {
      if(portable>=0) {
        const row=readPortable(ledger,cells[portable],today);
        const duplicate=ids.has(row.id);
        ids.add(row.id);
        return {line:index+2,row,duplicate};
      }
      const raw = String(cells[column.amount]??'').trim();
      requireValue(/^-?\d+(?:[.,]\d{1,2})?$/.test(raw),'Jumlah CSV harus angka tanpa pemisah ribuan.');
      const amount = Number(raw.replace(',','.'));
      const kindRaw=String(cells[column.kind]??'').toLowerCase().trim();
      const kind=kindRaw
        ? choice(({masuk:'income',keluar:'expense',income:'income',expense:'expense'})[kindRaw],['income','expense'])
        : amount<0 ? 'expense' : 'income';
      const row=cleanTransaction(ledger,{account:account.id,date:cells[column.date]?.trim(),label:cells[column.label],
        amount:Math.round(Math.abs(amount)*currencies[account.currency]),kind},today);
      const key = transactionKey(row);
      const duplicate = seen.has(key);
      seen.add(key);
      return {line:index+2,row,duplicate};
    } catch(error) {
      return {line:index+2,error:error.message};
    }
  });
  if(portable>=0&&!preview.some(row=>row.error)) {
    const additions=preview.filter(row=>!row.duplicate);
    try{validateRefunds([...ledger.transactions,...additions.map(row=>row.row)]);}
    catch(error){
      const item=additions.find(row=>row.row.refundFor);
      if(item)item.error=error.message;
    }
  }
  return {columns:header,column,rows:preview,needsMapping:false};
}

export function applyLedger(ledger,command,today,{requireOpeningDate=false}={}) {
  switch (command.type) {
    case 'account': {
      const previous = command.id && rowById(ledger.accounts,command.id);
      const currency = choice(command.currency,Object.keys(currencies));
      requireValue(!previous || previous.currency===currency,'Mata uang rekening yang tersimpan tidak bisa diganti.');
      const openingDate=requireOpeningDate?dated(command.openingDate,null,today):previous?.openingDate;
      if(previous&&openingDate) {
        requireValue(!ledger.transactions.some(tx=>(tx.account===previous.id||tx.destination===previous.id)&&tx.date<openingDate),
          'Tanggal saldo awal melewati transaksi yang masih tersimpan.');
      }
      const row = {id:previous?.id,name:text(command.name),kind:choice(command.kind,accountKinds),currency,
        rate:currency==='IDR'?1:number(command.rate,.00001,1e7),opening:integer(command.opening,-1e12),
        cash:command.cash===true && command.kind!=='Kartu kredit',checked:today,...(openingDate?{openingDate}:{})};
      ledger.accounts = upsert(ledger.accounts,row,30);
      return true;
    }
    case 'account-reconcile': {
      // The person reads the balance from the bank app. A difference is booked as a visible adjustment dated today, so
      // history before it stays as recorded. An account that is below zero never had its starting balance entered, so
      // that starting balance is corrected instead of adding an adjustment.
      const account=rowById(ledger.accounts,command.id);
      const target=integer(command.balance,-1e12);
      const current=balances(ledger).find(row=>row.id===account.id).balance;
      const difference=target-current;
      const missingStart=current<0&&account.kind!=='Kartu kredit'&&!ledger.transactions.some(row=>row.adjustment&&row.account===account.id);
      let opening=account.opening;
      if(difference&&missingStart)opening+=difference;
      else if(difference) {
        const row=cleanTransaction(ledger,{account:account.id,kind:difference>0?'income':'expense',amount:Math.abs(difference),
          label:'Penyesuaian saldo',category:matchCategory(ledger.categories,'lain'),date:today},today);
        ledger.transactions=upsert(ledger.transactions,{...row,adjustment:true},1200);
      }
      ledger.accounts=ledger.accounts.map(row=>row.id===account.id?{...row,opening,reconciled:today}:row);
      return true;
    }
    case 'transaction-review': {
      // Inbox: confirms automatic rows. A new category is remembered as a rule for the same merchant or label.
      requireValue(Array.isArray(command.ids)&&command.ids.length>0&&command.ids.length<=200,'Pilih maksimal 200 transaksi.');
      const rows=command.ids.map(id=>rowById(ledger.transactions,id));
      const category=command.category?rowById(ledger.categories,command.category).id:null;
      if(category)requireValue(rows.every(row=>row.kind!=='transfer'&&!row.splits.length),'Pilih transaksi tanpa split dan transfer.');
      const chosen=new Set(command.ids);
      ledger.transactions=ledger.transactions.map(row=>chosen.has(row.id)?{...row,reviewed:true,...(category?{category}:{})}:row);
      if(category&&command.learn===true) {
        for(const row of rows) {
          const match=merchantKey(row);
          if(!match)continue;
          ledger.rules=[...ledger.rules.filter(rule=>rule.match!==match).slice(-69),{id:crypto.randomUUID(),match,category}];
        }
      }
      return true;
    }
    case 'category': {
      const parent=command.parent ? rowById(ledger.categories,command.parent) : null;
      requireValue(!parent?.parent,'Pilih kategori induk di tingkat pertama.');
      const name=text(command.name,36);
      requireValue(!ledger.categories.some(row=>row.name.toLowerCase()===name.toLowerCase()&&row.parent===(parent?.id??null)),'Nama kategori ini sudah ada.');
      ledger.categories=upsert(ledger.categories,{name,parent:parent?.id??null},250);
      return true;
    }
    case 'rule': {
      ledger.rules=upsert(ledger.rules,{match:text(command.match,45),category:rowById(ledger.categories,command.category).id},70);
      return true;
    }
    case 'budget-category': {
      const category=rowById(ledger.categories,command.id);
      const pos=command.position;
      requireValue(validPosition(pos),'Pilih pos anggaran yang valid.');
      ledger.categories=ledger.categories.map(row=>row===category?{...row,budgetPosition:pos}:row);
      return true;
    }
    case 'transaction': {
      const previous = command.id ? rowById(ledger.transactions,command.id) : null;
      if(command.newCategory&&command.kind!=='transfer')command={...command,category:ensureCategory(ledger,command.newCategory)};
      const row = cleanTransaction(ledger,command,today,previous);
      ledger.transactions = validateRefunds(upsert(ledger.transactions,row,1200));
      return true;
    }
    case 'transaction-category': {
      requireValue(Array.isArray(command.ids)&&command.ids.length>0&&command.ids.length<=200,'Pilih maksimal 200 transaksi.');
      const category=rowById(ledger.categories,command.category).id;
      const rows=command.ids.map(id=>rowById(ledger.transactions,id));
      requireValue(rows.every(row=>row.kind!=='transfer'&&!row.splits.length),'Pilih transaksi tanpa split dan transfer.');
      const chosen=new Set(command.ids);
      ledger.transactions=ledger.transactions.map(row=>chosen.has(row.id)?{...row,category,batch:undefined,...(isAutomatic(row)?{reviewed:true}:{})}:row);
      // "Pindahkan semua Grab ke Transportasi" also remembers the choice for the next Grab transaction.
      if(command.rule!=null) {
        const match=text(command.rule,45).toLocaleLowerCase('id-ID');
        ledger.rules=[...ledger.rules.filter(rule=>rule.match.toLocaleLowerCase('id-ID')!==match).slice(-69),{id:crypto.randomUUID(),match,category}];
      }
      return true;
    }
    case 'transaction-remove': {
      // One id from the editor, or up to 200 ids from a swipe, drag or batch selection. Removed together, a refund and its original stay valid.
      const ids=command.ids??[command.id];
      requireValue(Array.isArray(ids)&&ids.length>0&&ids.length<=200,'Pilih maksimal 200 transaksi.');
      ids.forEach(id=>rowById(ledger.transactions,id));
      const chosen=new Set(ids);
      ledger.transactions=validateRefunds(ledger.transactions.filter(row=>!chosen.has(row.id)));
      return true;
    }
    case 'ledger-import': {
      const plan = previewImport(ledger,command.csv,command.account,command.mapping,today);
      requireValue(!plan.needsMapping && plan.rows.every(row=>!row.error),'Perbaiki baris yang ditandai sebelum mengimpor.');
      const staged = plan.rows.filter(row=>!row.duplicate);
      requireValue(ledger.transactions.length+staged.length<=1200,'Batas jumlah transaksi sudah tercapai.');
      if(!staged.length) return true;
      const batch=crypto.randomUUID();
      ledger.transactions=validateRefunds([...ledger.transactions,...staged.map(({row})=>({...row,id:row.id??crypto.randomUUID(),batch}))]);
      ledger.batches=upsert(ledger.batches,{id:null,label:text(command.label,80),batch,date:today,count:staged.length,status:'imported'},60);
      return true;
    }
    case 'ledger-undo': {
      const item=rowById(ledger.batches,command.id);
      requireValue(item.status==='imported','Impor sudah diurungkan.');
      ledger.transactions=validateRefunds(ledger.transactions.filter(row=>row.batch!==item.batch));
      item.status='undone';
      return true;
    }
    default: return false;
  }
}

// Which month a report opens on. In the first three days of a month with nothing recorded yet, the month that just
// ended is the useful one; later, or once this month has entries, it is the current month.
export function openingMonth(ledger,today) {
  const current=today.slice(0,7);
  if(Number(today.slice(8,10))>3)return current;
  const previous=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-2,1)).toISOString().slice(0,7);
  const rows=ledger?.transactions??[];
  if(rows.some(row=>row.date.startsWith(current)))return current;
  return rows.some(row=>row.date.startsWith(previous))?previous:current;
}
