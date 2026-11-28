import {applyLedger,findCategory,matchCategory,withDefaultCategories} from './preview/ledger.js';
import {requireValue} from './preview/values.js';
import {comparableParty} from './bca-notifications.js';

export const BCA_WINDOW = 300_000;
const DAY = 86_400_000;
export const BCA_CHANNELS = ['MOBILE_PUSH','EMAIL'];
const matchingMethod = (left,right) => !left||!right||left===right||left==='Transfer'||right==='Transfer';
const hasSameAmount = (left,right) => left.amountMinor===right.amountMinor&&left.kind===right.kind;
const labelFor = item => item.party || (item.kind==='income'?'Pemasukan BCA':'Pengeluaran BCA');
export const isBcaAccount = row => row?.kind==='Bank'&&row.currency==='IDR';
// Review lists every default group, even on a ledger created before some of them existed.
export const reviewCategories = withDefaultCategories;

function storeNotice(state, item) {
  const rest=(state.bca?.notices??[]).filter(row=>row.id!==item.id);
  const queue=rest.filter(row=>row.status==='review');
  const resolved=rest.filter(row=>row.status==='ignored'||row.status==='removed').slice(-119);
  const unreadable=rest.filter(row=>row.status==='unreadable').slice(-23);
  requireValue(item.status!=='review'||queue.length<100,'Kotak tinjauan BCA penuh. Selesaikan beberapa notifikasi agar yang baru bisa masuk.');
  state.bca={notices:[...resolved,...unreadable,...queue,item]};
}

export function bankNotices(state) {
  return [...(state.bca?.notices??[]),...state.ledger.transactions.flatMap(row=>row.bank?[row.bank]:[])];
}

function replaceNotice(state, item) {
  if(item.status!=='posted')return storeNotice(state,item);
  const row=state.ledger.transactions.find(row=>row.bank?.id===item.id);
  if(row)row.bank=item;
}

export function bcaBookingIssue(ledger,item,today) {
  const account=ledger.accounts.find(row=>row.id===item.account);
  if(!isBcaAccount(account))return 'account';
  if(item.date<account.openingDate)return 'opening_date';
  if(item.date>today)return 'future_date';
  if(item.amountMinor%100!==0)return 'fractional';
  if(ledger.transactions.length>=1200)return 'capacity';
  return '';
}

function postNotice(state,item,today,selection={}) {
  const issue=bcaBookingIssue(state.ledger,item,today);
  if(issue)return issue;
  const label=labelFor(item);
  const rule=findCategory(state.ledger,label);
  // Older ledgers gain the default groups here; a guessed group maps onto the person's own category of the same name.
  state.ledger.categories=withDefaultCategories(state.ledger.categories);
  const category=matchCategory(state.ledger.categories,selection.category||(rule==='lain'?item.category:rule));
  // A transfer from this account can be booked as an internal movement during review.
  const kind=selection.destination&&item.kind==='expense'?'transfer':item.kind;
  const target=state.ledger.accounts.find(row=>row.id===selection.destination);
  requireValue(kind!=='transfer'||(target&&target.id!==item.account&&target.currency==='IDR'&&
    (!target.openingDate||item.date>=target.openingDate)),'Pilih rekening rupiah lain yang aktif pada tanggal transaksi.');
  applyLedger(state.ledger,{type:'transaction',kind,category,account:item.account,amount:item.amountMinor/100,
    destination:target?.id,date:item.date,label,note:item.description},today,{requireOpeningDate:true});
  const row=state.ledger.transactions.at(-1);
  row.bank={...item,status:'posted',reason:''};
  if(state.bca)state.bca.notices=state.bca.notices.filter(notice=>notice.id!==item.id);
  return '';
}

function matchNotice(rows,item,channel) {
  if(rows.some(row=>row.receipts[channel]?.key===item.receipts[channel].key))return {duplicate:true};
  if(!item.occurredAt)return {};
  const references=item.reference?rows.filter(row=>row.reference===item.reference):[];
  const reference=references.find(row=>hasSameAmount(item,row));
  if(reference)return {match:reference};
  if(references.length)return {reason:'reference_conflict'};
  const party=comparableParty(item.party);
  const candidates=rows.filter(row=>row.occurredAt&&!row.receipts[channel]&&hasSameAmount(item,row)&&
    !(item.reference&&row.reference&&item.reference!==row.reference)&&
    Math.abs(Date.parse(row.occurredAt)-Date.parse(item.occurredAt))<=BCA_WINDOW&&matchingMethod(item.method,row.method)&&
    (!party||!row.party||party===comparableParty(row.party)));
  if(!candidates.length)return {};
  const [candidate]=candidates;
  const strong=Boolean(party&&candidate.party&&item.timeSource==='bank'&&candidate.timeSource==='bank'&&item.date===candidate.date&&
    Math.abs(Date.parse(candidate.occurredAt)-Date.parse(item.occurredAt))<=30_000);
  return candidates.length===1&&strong?{match:candidate}:{reason:'possible_duplicate'};
}

function reviewReason(state,item,connection,today) {
  const issue=bcaBookingIssue(state.ledger,item,today);
  if(issue)return issue;
  if(connection.ending&&!item.accountEnding)return 'account_unconfirmed';
  const receipt=Object.values(item.receipts)[0];
  const age=Date.parse(receipt.receivedAt)-Date.parse(item.occurredAt);
  if(age>7*DAY||age < -BCA_WINDOW)return 'transaction_time';
  if(item.timeSource!=='bank'||!item.party)return 'details';
  const account=state.ledger.accounts.find(row=>row.id===item.account);
  if(item.date===account.openingDate&&Date.parse(item.occurredAt)<connection.updated_at*1000)return 'opening_day';
  const transfer=['ATM','Transfer','BI-FAST','m-Transfer'].includes(item.method);
  if(transfer&&item.category!=='gaji')return 'movement';
  const party=comparableParty(item.party);
  if(state.ledger.transactions.some(row=>!row.bank&&row.account===item.account&&row.date===item.date&&
    row.kind===item.kind&&row.amount===item.amountMinor/100&&comparableParty(row.label)===party))return 'possible_manual_match';
  return connection.mode==='auto'?'':'manual_review';
}

function mergeNotice(original,incoming,channel) {
  const preferEmail=channel==='EMAIL';
  const current=original.timeSource==='bank'&&!preferEmail||incoming.timeSource!=='bank';
  return {...original,reference:original.reference||incoming.reference,
    party:preferEmail&&incoming.party.length>original.party.length?incoming.party:original.party||incoming.party,
    description:preferEmail&&incoming.description.length>original.description.length?incoming.description:original.description||incoming.description,
    method:original.method&&original.method!=='Transfer'?original.method:incoming.method||original.method,
    accountEnding:original.accountEnding||incoming.accountEnding,
    ...(current?{}:{occurredAt:incoming.occurredAt,timeSource:incoming.timeSource,date:incoming.date}),
    receipts:{...original.receipts,...incoming.receipts}};
}

export function applyBcaLedger(current,command,today,context) {
  requireValue(context?.bca===true,'Gunakan pengaturan Notifikasi BCA untuk melanjutkan.');
  if(command.type==='bca-delivery') {
    const {notice:incoming,receipt,connection,channel}=context;
    if(incoming.status==='ignored'||(connection.ending&&incoming.transaction?.accountEnding&&
      incoming.transaction.accountEnding!==connection.ending)) {
      context.outcome='ignored';
      return current;
    }
    const item={id:command.id,account:connection.ledger_account,receipts:{[channel]:receipt},...incoming.transaction};
    const rows=bankNotices(current).filter(row=>row.account===item.account);
    const result=matchNotice(rows,item,channel);
    if(result.duplicate||result.match?.receipts[channel]) {
      context.outcome='duplicate_ignored';
      return current;
    }
    const next=structuredClone(current);
    if(result.match) {
      const merged=mergeNotice(result.match,item,channel);
      if(merged.status==='review'&&merged.reason!=='possible_duplicate'&&merged.reason!=='reference_conflict') {
        merged.reason=reviewReason(next,merged,connection,today)||'manual_review';
      }
      replaceNotice(next,merged);
      context.outcome='enriched';
      return next;
    }
    if(incoming.status==='unreadable') {
      storeNotice(next,{...item,status:'unreadable',reason:incoming.reason});
      context.outcome='unreadable';
      return next;
    }
    const reason=result.reason||reviewReason(next,item,connection,today);
    if(!reason) {
      const issue=postNotice(next,item,today);
      if(!issue) {
        context.outcome='posted';
        return next;
      }
    }
    storeNotice(next,{...item,status:'review',reason:reason||'capacity'});
    context.outcome='review';
    return next;
  }

  const item=current.bca?.notices.find(row=>row.id===command.id);
  if(!item||!['review','unreadable'].includes(item.status))return current;
  const next=structuredClone(current);
  if(command.type==='bca-dismiss') {
    storeNotice(next,{...item,status:'ignored'});
    return next;
  }
  requireValue(command.type==='bca-approve'&&item.status==='review','Notifikasi ini belum bisa dicatat.');
  requireValue(!item.reference||!bankNotices(current).some(other=>other.id!==item.id&&other.account===item.account&&
    other.reference===item.reference&&other.status!=='ignored'),'Nomor referensi ini sudah digunakan. Cocokkan transaksinya di BCA.');
  const issue=postNotice(next,item,today,command);
  requireValue(!issue,'Transaksi ini belum bisa dicatat ke rekening tujuan. Periksa tanggal dan nominalnya.');
  return next;
}

export function keepBcaRemoval(state,row) {
  if(row?.bank)storeNotice(state,{...row.bank,status:'removed'});
}
