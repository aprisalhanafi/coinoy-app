import {dayAfter} from './cash-calendar.js';
import {applyDecisions,offerFromText} from './preview/decisions.js';
import {applyAssets} from './preview/assets.js';
import {applyRecords} from './preview/records.js';
import {choice,dated,integer,number,requireValue,rowById,text,upsert} from './preview/values.js';

export const followUpKinds=[
  {value:'home',label:'Penawaran KPR',url:'https://www.bca.co.id/id/individu/produk/pinjaman/kpr/kpr-first',source:'KPR Pembelian · BCA'},
  {value:'credit',label:'Riwayat kredit',url:'https://idebku.ojk.go.id/Public/HomePage',source:'iDebKu OJK'},
  {value:'refund',label:'Refund atau reimbursement'},
  {value:'subscription',label:'Tagihan atau langganan'},
  {value:'advisor',label:'Konsultasi keuangan'},
  {value:'estate',label:'Dokumen waris'},
  {value:'other',label:'Tindak lanjut lain'},
];

export function newPrivateWorkspace() {
  return {offers:[],scenarios:[],payoffs:[],holdings:[],assets:[],evidence:[],businesses:[],reportViews:[],serviceNotes:[]};
}

export function currentOffers(offers) {
  const superseded=new Set(offers.map(offer=>offer.previous).filter(Boolean));
  return offers.filter(offer=>!offer.archived&&!superseded.has(offer.id));
}

export function attentionForOffers(offers,today) {
  const next=currentOffers(offers).filter(offer=>offer.expires&&offer.expires>=dayAfter(today,-14)&&offer.expires<=dayAfter(today,7))
    .sort((a,b)=>a.expires.localeCompare(b.expires))[0];
  return next?{id:next.id,label:next.label,expires:next.expires,expired:next.expires<today}:null;
}

export function monthsToUpfront(upfront,setAside,monthlyDeposit) {
  if(!Number.isFinite(setAside))return null;
  const shortfall=upfront-setAside;
  return shortfall<=0?0:monthlyDeposit>0?Math.ceil(shortfall/monthlyDeposit):null;
}

function payoffPath(balance,annual,payment,upfront) {
  const upfrontPaid=Math.min(upfront,balance);
  const rows=[];
  let outstanding=balance-upfrontPaid,totalInterest=0,totalPaid=upfrontPaid;
  for(let month=1;outstanding>0&&month<=720;month++) {
    const interest=Math.round(outstanding*annual/1200);
    if(payment<=interest)return {status:'stalled',months:null,interest:null,paid:null,rows};
    const actual=Math.min(payment,outstanding+interest);
    outstanding+=interest-actual;
    totalInterest+=interest;totalPaid+=actual;
    rows.push({month,interest,payment:actual,remaining:outstanding});
  }
  return {status:outstanding?'limit':'paid',months:outstanding?null:rows.length,
    interest:outstanding?null:totalInterest,paid:outstanding?null:totalPaid,rows};
}

export function comparePayoff(input) {
  const base=payoffPath(input.balance,input.annual,input.payment,0);
  const accelerated=payoffPath(input.balance,input.annual,input.payment+input.extra,input.upfront);
  return {base,accelerated,netSaving:base.interest===null||accelerated.interest===null?null:
    base.interest-accelerated.interest-input.fee};
}

function privateOffer(state,command,today) {
  if(command.previous)rowById(currentOffers(state.offers),command.previous);
  const doc=command.doc?rowById(state.evidence,command.doc):null;
  applyDecisions(state,{...command,sourceStatus:doc?'document':'manual'});
  const offer=state.offers.at(-1);
  const evidence=doc?offerFromText(doc.note):null;
  offer.sourceRefs=Object.fromEntries(Object.entries(evidence?.sources??{}).filter(([field])=>evidence.values[field]===offer[field]));
  offer.created=today;
}

function privateProjection(state,command,today) {
  const retireAfter=command.retireAfter==null?null:integer(command.retireAfter,0,integer(command.years,1,60)-1);
  const retireIncome=retireAfter===null?null:integer(command.retireIncome);
  const retireExpense=retireAfter===null?null:integer(command.retireExpense);
  applyDecisions(state,{...command,id:undefined});
  Object.assign(state.scenarios.at(-1),{retireAfter,retireIncome,retireExpense,created:today});
}

export function applyPrivateWorkspace(current,command,today) {
  requireValue(command&&typeof command.type==='string','Permintaan ruang pribadi tidak valid.');
  const state=structuredClone(current);
  switch(command.type) {
    case 'offer': privateOffer(state,command,today);break;
    case 'offer-archive': {
      requireValue(command.confirmed===true,'Konfirmasi arsip penawaran.');
      rowById(currentOffers(state.offers),command.id).archived=today;
      break;
    }
    case 'projection': privateProjection(state,command,today);break;
    case 'payoff': {
      state.payoffs=upsert(state.payoffs,{label:text(command.label),balance:integer(command.balance,1),
        annual:number(command.annual,0,80),payment:integer(command.payment,1),extra:integer(command.extra),
        upfront:integer(command.upfront,0,command.balance),fee:integer(command.fee),date:today},30);
      break;
    }
    case 'report-view': {
      const existing=command.id?rowById(state.reportViews,command.id):null;
      const from=command.from?dated(command.from,null,today):null;
      const to=command.to?dated(command.to,from,today):null;
      state.reportViews=upsert(state.reportViews,{id:existing?.id,label:text(command.label),from,to,
        account:text(command.account,64,true),category:text(command.category,64,true)},20);
      break;
    }
    case 'report-remove': {
      rowById(state.reportViews,command.id);
      state.reportViews=state.reportViews.filter(row=>row.id!==command.id);
      break;
    }
    case 'follow-up': {
      const kind=choice(command.kind,followUpKinds.map(item=>item.value));
      const due=command.due?dated(command.due,today):null;
      state.serviceNotes=upsert(state.serviceNotes,{kind,label:text(command.label),note:text(command.note,240,true),
        due,status:'draft',history:[{status:'draft',date:today,note:''}]},100);
      break;
    }
    case 'follow-up-update': {
      const row=rowById(state.serviceNotes,command.id);
      const next=choice(command.status,row.status==='draft'?['submitted','closed']:row.status==='submitted'?['resolved','closed']:[]);
      const note=text(command.note,240,next==='closed');
      row.status=next;
      row.history.push({status:next,date:today,note});
      break;
    }
    default:
      requireValue(applyAssets(state,command,today)||applyRecords(state,command,today,{privateFiles:true}),
        'Tindakan ini tidak tersedia di ruang pribadi.');
  }
  return state;
}
