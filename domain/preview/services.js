import {balances} from './ledger.js';
import {choice,dated,integer,requireValue,rowById,text,upsert} from './values.js';

export const providerLabels={bank:'Bank contoh',wallet:'Dompet digital contoh',portfolio:'Broker contoh'};
export const serviceOptions = [
  {id:'transfer',label:'Transfer',amount:true,payment:true,fee:2500},
  {id:'qris',label:'Bayar QRIS',amount:true,payment:true,fee:0},
  {id:'billpay',label:'Bayar tagihan',amount:true,payment:true,fee:2500},
  {id:'topup',label:'Top up dompet',amount:true,payment:true,fee:1000},
  {id:'card',label:'Kelola kartu dan limit',amount:true},
  {id:'pocket',label:'Buka kantong tabungan',amount:true},
  {id:'deposit',label:'Mulai deposito',amount:true},
  {id:'investment',label:'Ajukan investasi',amount:true},
  {id:'credit',label:'Ajukan kredit',amount:true},
  {id:'credit-report',label:'Minta laporan kredit'},
  {id:'cancel',label:'Batalkan langganan'},
  {id:'refund',label:'Ajukan uang kembali',amount:true},
  {id:'negotiate',label:'Negosiasi tagihan',amount:true},
  {id:'advisor',label:'Jadwalkan sesi penasihat'},
  {id:'estate',label:'Mulai perencanaan waris'},
];

function feed(provider, active) {
  const date=active.anchor;
  if (provider==='portfolio') return [{id:'snapshot',label:'Posisi dana contoh',amount:7_400_000,date,kind:'snapshot'}];
  if (provider==='wallet') return [{id:'travel',label:'Transportasi contoh',amount:38_000,date,kind:'expense',category:'bensin'}];
  return [
    {id:'coffee',label:'Kedai contoh',amount:62_000,date,kind:'expense',category:'makan',pending:(active.pulls??0)===0},
    {id:'internet',label:'Internet contoh',amount:229_000,date,kind:'expense',category:'tagihan'},
  ];
}

export function serviceSummary(command,state,today) {
  const product=rowById(serviceOptions,command.service);
  const amount=product.amount?integer(command.amount,1):0;
  const date=dated(command.date,today);
  const account=product.payment?rowById(state.ledger.accounts,command.account):null;
  requireValue(!account || account.currency==='IDR'&&account.kind!=='Kartu kredit','Pilih rekening IDR untuk simulasi pembayaran.');
  requireValue(!product.payment || amount+(product.fee??0)<=1e12,'Nominal dan biaya melebihi batas simulasi.');
  return {product:product.id,recipient:text(command.recipient,80),amount,date,
    fee:product.fee??0,account:account?.id??null};
}

export function applyServices(state,command,today) {
  if(command.type==='sheet-add') {
    const platform=choice(command.platform,['Google Sheets','Excel']);
    state.sheets=upsert(state.sheets??[],{label:text(command.label),platform,
      synced:null,rows:0,formula:'=SUM(Activity!D2:D500)'},5);
    return true;
  }
  if(command.type==='sheet-sync') {
    const sheet=rowById(state.sheets??[],command.id);
    sheet.rows=state.ledger.transactions.filter(row=>!row.pending).length;
    sheet.synced=today;
    return true;
  }
  if (command.type==='provider-connect'||command.type==='provider-disconnect'||command.type==='provider-sync') {
    const provider = choice(command.provider,Object.keys(providerLabels));
    const existing = state.providers[provider];
    if (command.type==='provider-connect') {
      requireValue(command.consent===true,'Setujui cakupan data contoh terlebih dahulu.');
      state.providers[provider]={...existing,connected:true,error:false,connectedAt:today,anchor:existing?.anchor??today,pulls:existing?.pulls??0};
      return true;
    }
    requireValue(existing?.connected,'Koneksi uji harus aktif terlebih dahulu.');
    if (command.type==='provider-disconnect') {
      existing.connected=false;
      return true;
    }
    if (command.fail===true) {existing.error=true;return true;}
    let added=0,updated=0,skipped=0;
    for (const incoming of feed(provider,existing)) {
      if (incoming.kind==='snapshot') {existing.snapshot=incoming;continue;}
      const ref=provider+'-'+incoming.id;
      const current=state.ledger.transactions.find(row=>row.providerRef===ref);
      const account=provider==='wallet'?'ewallet':'bank';
      const item={account,label:incoming.label,date:incoming.date,amount:incoming.amount,kind:incoming.kind,
        currency:'IDR',rate:1,category:incoming.category,pending:incoming.pending===true,note:'',splits:[],tags:['simulasi'],providerRef:ref};
      if (!current) {state.ledger.transactions=upsert(state.ledger.transactions,item,1200);added++;}
      else if (current.pending!==item.pending) {current.pending=item.pending;updated++;}
      else skipped++;
    }
    Object.assign(existing,{lastSync:today,pulls:existing.pulls+1,error:false,added,updated,skipped});
    return true;
  }
  if(command.type==='service-create') {
    const draft=serviceSummary(command,state,today);
    requireValue(command.confirmed===true,'Periksa ringkasan sebelum mengonfirmasi.');
    state.services=upsert(state.services,{...draft,status:'pending',attempts:1,created:today},100);
    return true;
  }
  if(command.type==='service-resolve') {
    const request=rowById(state.services,command.id);
    requireValue(request.status==='pending','Permintaan ini tidak sedang menunggu hasil.');
    requireValue(request.date<=today || command.success!==true,'Hasil permintaan terjadwal belum dapat dikonfirmasi.');
    if(command.success!==true){request.status='failed';request.reason='Mitra uji mengembalikan galat.';return true;}
    if(request.account) {
      const account=rowById(balances(state.ledger),request.account);
      if(account.balance<request.amount+request.fee) {request.status='failed';request.reason='Saldo uji tidak cukup.';return true;}
      const product=rowById(serviceOptions,request.product);
      state.ledger.transactions=upsert(state.ledger.transactions,{account:account.id,label:product.label+' · '+request.recipient,
        date:today,amount:request.amount+request.fee,kind:'expense',currency:'IDR',rate:1,category:'lain',splits:[],
        note:'',tags:['simulasi'],providerRef:'service:'+request.id,pending:false},1200);
    }
    request.status='complete';
    request.completedAt=today;
    return true;
  }
  if(command.type==='service-retry') {
    const request=rowById(state.services,command.id);
    requireValue(request.status==='failed','Hanya permintaan gagal yang bisa dicoba lagi.');
    request.status='pending';
    request.attempts++;
    delete request.reason;
    return true;
  }
  return false;
}
