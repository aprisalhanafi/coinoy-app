import {cashCalendarSettings,dayAfter,newCashCalendar} from '../cash-calendar.js';
import {applyAssets} from './assets.js';
import {applyDecisions} from './decisions.js';
import {applyLedger,defaults} from './ledger.js';
import {applyPlanning,billHighlights,budgetView,contributions,goalView} from './planning.js';
import {applyRecords} from './records.js';
import {applyServices} from './services.js';
import {monthAfter,requireValue} from './values.js';

export function sampleCalendar(today) {
  const seed=[
    ['makan','Kebutuhan harian',1,300_000],['kos','Sewa',3,1_600_000],
    ['tagihan','Tagihan',6,100_000],['gaji','Gaji',10,4_000_000],
  ];
  return {...newCashCalendar(),settings:cashCalendarSettings({balance:3_200_000,balanceDate:today,reserve:1_000_000,confirmed:true,
    entries:seed.map(([id,label,offset,amount])=>({id,label,date:dayAfter(today,offset),amount,
      kind:id==='gaji'?'income':'expense',reliable:id==='gaji',recurrence:'once'}))},today)};
}

export function samplePreview(today) {
  const start=today.slice(0,8)+'01';
  const dates=[-8,-5,-3,-1].map(offset=>[dayAfter(today,offset),start].sort().at(-1));
  const account=(id,name,kind,opening,cash)=>({id,name,kind,opening,cash,currency:'IDR',rate:1,checked:today});
  const txn=(id,label,date,amount,category,kind='expense',accountId='bank')=>({
    id,label,date,amount,category,kind,account:accountId,currency:'IDR',rate:1,splits:[],tags:[],note:'',pending:false,
  });
  const offer={kind:'ev',mode:'fixed',down:60_000_000,fees:6_000_000,price:0,ownership:0,
    fixedMonths:48,rate:0,floating:null,doc:null,sourcePage:null,sourceStatus:'example',sourceNote:'',
    previous:null,version:1,expires:monthAfter(today,1)};
  const scenario={opening:18_000_000,income:9_800_000,expense:7_100_000,years:15,
    returnRate:5,incomeGrowth:3,inflation:3,firstYearExpense:0,incomeGapMonths:0};
  return {
    ledger:{
      accounts:[
        account('bank','Rekening utama','Bank',3_700_000,true),account('ewallet','Dompet harian','Dompet digital',460_000,true),
        account('res','Dana darurat','Tabungan',8_500_000,false),account('card','Kartu kredit','Kartu kredit',-1_080_000,false),
      ],
      categories:structuredClone(defaults),rules:[{id:'rule-food',match:'Kedai',category:'makan'}],batches:[],
      transactions:[
        txn('salary-sample','Gaji periode ini',dates[0],9_800_000,'gaji','income'),
        txn('rent-sample','Sewa bulanan',dates[1],2_300_000,'rumah'),
        txn('food-sample','Belanja mingguan',dates[2],485_000,'makan'),
        txn('gas-sample','Transportasi',dates[3],186_000,'bensin','expense','ewallet'),
      ],
    },
    plan:{cycle:1,income:9_800_000,fixed:4_000_000,envelopes:[
      {id:'env-food',category:'makan',amount:1_200_000,rollover:false},
      {id:'env-event',category:'hiburan',amount:600_000,rollover:false},
    ]},
    goals:[
      {id:'reserve-goal',label:'Dana darurat',target:20_000_000,balance:8_500_000,contribution:1_000_000,deadline:monthAfter(today,12)},
      {id:'event-goal',label:'Acara bersama',target:60_000_000,balance:18_000_000,contribution:1_800_000,deadline:monthAfter(today,18)},
    ],
    paydays:[],
    bills:[
      {id:'bill-internet',label:'Internet rumah',amount:299_000,previous:249_000,date:dayAfter(today,3),recurring:true,trial:false,paid:null},
      {id:'bill-trial',label:'Aplikasi desain',amount:89_000,previous:null,date:dayAfter(today,6),recurring:true,trial:true,paid:null},
    ],
    shared:[{id:'together-example',label:'Dana acara',target:3_000_000,mode:'manual',date:dayAfter(today,7),
      parts:{owner:1_800_000,partner:900_000},approved:{owner:true,partner:false},paid:{owner:false,partner:false},version:1}],
    offers:[
      {...offer,id:'ev-one',label:'Mobil listrik A · contoh',months:48,payment:3_500_000},
      {...offer,id:'ev-two',label:'Mobil listrik B · contoh',months:60,fixedMonths:60,payment:3_000_000},
      {...offer,id:'home-one',label:'KPR · contoh',kind:'home',mode:'rate',down:120_000_000,fees:14_000_000,ownership:450_000,
        price:720_000_000,months:180,fixedMonths:36,rate:5.5,floating:11.5,payment:null},
    ],
    scenarios:[
      {...scenario,id:'projection-base',label:'Rencana dasar · contoh'},
      {...scenario,id:'projection-shock',label:'Pendapatan jeda 2 bulan · contoh',firstYearExpense:6_000_000,incomeGapMonths:2},
    ],
    holdings:[
      {id:'fund-example',name:'Dana indeks contoh',kind:'Reksa dana',mark:{price:1320,date:today,source:'Harga contoh'},
        trades:[{id:'trade-one',type:'buy',date:monthAfter(today,-10),units:4500,price:1180,fee:0},
          {id:'trade-two',type:'buy',date:monthAfter(today,-6),units:2300,price:1200,fee:0},
          {id:'trade-three',type:'sell',date:monthAfter(today,-2),units:500,price:1300,fee:5000}]},
    ],
    assets:[{id:'asset-example',label:'Motor contoh',kind:'Kendaraan',value:13_000_000,date:today}],
    evidence:[{id:'evidence-example',title:'Lembar penawaran mobil · contoh',kind:'Penawaran',date:today,file:null,
      note:'DP: Rp60.000.000\nBiaya awal: Rp6.000.000\nCicilan: Rp3.500.000\nTenor: 48 bulan\nBiaya bulanan: Rp450.000'}],
    businesses:[{id:'studio-example',label:'Studio contoh',kind:'Usaha',
      entries:[{id:'supplies',label:'Bahan dan perangkat',kind:'expense',amount:480_000,date:dates[3]}],
      invoices:[
        {id:'inv-a',number:'INV-001',label:'Desain identitas',party:'Klien contoh',amount:3_200_000,due:dates[2],issued:dates[0],paid:dates[2]},
        {id:'inv-b',number:'INV-002',label:'Revisi materi',party:'Klien contoh',amount:1_450_000,due:dayAfter(today,6),issued:today,paid:null},
      ]}],
    providers:{},services:[],sheets:[],dismissals:{},
  };
}

export function applyPreview(current,command,today) {
  requireValue(command && typeof command.type==='string','Perintah Ruang Uji tidak valid.');
  if(command.type==='reset') {
    requireValue(command.confirmed===true,'Konfirmasi pengaturan ulang Ruang Uji.');
    return samplePreview(today);
  }
  const state=structuredClone(current);
  if(command.type==='dismiss') {
    requireValue(/^[a-z][a-z0-9-]{2,80}$/.test(command.key??'')&&Object.keys(state.dismissals).length<150,
      'Tindakan sudah tidak tersedia.');
    state.dismissals[command.key]=dayAfter(today,7);
    return state;
  }
  const applied=applyLedger(state.ledger,command,today)||applyPlanning(state,command,today)
    ||applyDecisions(state,command)||applyAssets(state,command,today)
    ||applyRecords(state,command,today)||applyServices(state,command,today);
  requireValue(applied,'Perintah Ruang Uji tidak tersedia.');
  return state;
}

export function previewActions(state,today) {
  const actions=[];
  const budget=budgetView(state,today);
  if(budget.available<0) actions.push({id:'budget-gap',heading:'Anggaran melebihi pemasukan',detail:'Kurangi pos yang bisa diubah sebelum mengalokasikan gaji.',
    money:-budget.available,route:'anggaran',tone:'danger'});
  const bill=billHighlights(state.bills,today).find(row=>row.due<=dayAfter(today,7));
  if(bill) actions.push({id:'bill-'+bill.id,heading:bill.change>0?'Tagihan berubah':'Tagihan mendekat',detail:bill.label,date:bill.due,
    money:bill.change>0?bill.change:bill.amount,route:'anggaran',tone:bill.overdue?'danger':'notice'});
  for (const shared of state.shared) {
    const {gap}=contributions(shared);
    if(gap>0) actions.push({id:'shared-'+shared.id,heading:'Patungan belum tercukupi',detail:shared.label,date:shared.date,money:gap,route:'bersama'});
  }
  for(const goal of state.goals) {
    const {gap}=goalView(goal,state.paydays,today);
    if(gap>0) actions.push({id:'goal-'+goal.id,heading:'Setoran belum mencapai target',detail:goal.label,date:goal.deadline,money:gap,route:'tujuan'});
  }
  if(budget.available>0&&!budget.window)actions.push({id:'payday-'+budget.period.from,heading:'Siapkan setoran gajian',
    detail:'Lihat usulan setoran dari sisa setelah anggaran.',money:budget.available,route:'tujuan'});
  return actions.filter(action=>!state.dismissals[action.id]||state.dismissals[action.id]<=today).slice(0,3);
}
