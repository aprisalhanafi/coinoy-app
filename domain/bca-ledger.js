import {applyLedger,ensureCategory,findCategory,matchCategory,withDefaultCategories} from './preview/ledger.js';
import {requireValue} from './preview/values.js';
import {comparableParty} from './bca-notifications.js';
import {EMAIL_BANK_IDS,bankLabel,parseEmailBank} from './email-banks.js';
import {mightBeOwnMove,ownDestination,recordedTransfer} from './own-transfer.js';

export const BCA_WINDOW = 300_000;
const DAY = 86_400_000;
export const BCA_CHANNELS = ['MOBILE_PUSH','EMAIL'];
const matchingMethod = (left,right) => !left||!right||left===right||left==='Transfer'||right==='Transfer';
const hasSameAmount = (left,right) => left.amountMinor===right.amountMinor&&left.kind===right.kind;
const bankName = item => bankLabel(item.bank);
// Without a named party, the transfer type ("Transfer to BANK JAGO") says more than "Pengeluaran BCA".
// The name as the bank wrote it ("CIRCLE K - JAK0380 - QRIS"). Rules learned before names were tidied match on it.
export const rawLabelFor = item => item.party || item.counterpart?.split(' · ')[0] ||
  (item.kind!=='income'&&item.method==='ATM'?'Tarik tunai ATM':(item.kind==='income'?'Pemasukan ':'Pengeluaran ')+bankName(item));

const methodWords=/^(?:qris|debit|kredit|bi-?fast|transfer|trf|va|virtual account|edc|pos|online|m-?transfer|purchase|payment)$/i;
const branchCode=/^(?=.*\d)[a-z0-9]{3,12}$/i;
const shout=word=>word.length<=3?word:word[0]+word.slice(1).toLocaleLowerCase('id-ID');
// A merchant name without the payment method and the branch or terminal code, and in normal case when the bank wrote
// it all in capitals. A cash withdrawal names no one, so it is called what it is instead of "Pengeluaran BCA".
export function tidyName(name) {
  // "GRAB*A-123XYZ": the part after the star is an order or terminal reference.
  const parts=name.split(/\s+-\s+|\s*\|\s*/).map(part=>part.trim().replace(/^([^*]{3,})\*.*$/,'$1')).filter(part=>part&&!methodWords.test(part)&&!branchCode.test(part));
  const joined=(parts.length?parts:[name]).join(' ').replace(/\s+/g,' ').trim();
  return joined===joined.toLocaleUpperCase('id-ID')&&/[A-Z]/.test(joined)?joined.split(' ').map(shout).join(' '):joined;
}
export const labelFor = item => {
  const raw=rawLabelFor(item);
  return item.party||item.counterpart?tidyName(raw).slice(0,80)||raw:raw;
};
export const isBcaAccount = row => row?.kind==='Bank'&&row.currency==='IDR';
// "Terima semua" books only notices whose suggestion can stand on its own; doubtful ones stay for a closer look.
const needsLook = new Set(['reference_conflict','possible_duplicate','possible_manual_match','transaction_time',
  'account','opening_date','future_date','fractional','capacity']);
export const bulkApprovable = item => item?.status==='review'&&!needsLook.has(item.reason)&&item.reader!=='ai';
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

function postNotice(state,item,today,selection={},auto=false) {
  const issue=bcaBookingIssue(state.ledger,item,today);
  if(issue)return issue;
  const label=labelFor(item);
  const tidyRule=findCategory(state.ledger,label);
  const rule=tidyRule==='lain'?findCategory(state.ledger,rawLabelFor(item)):tidyRule;
  // Older ledgers gain the default groups here; a guessed group maps onto the person's own category of the same name.
  state.ledger.categories=withDefaultCategories(state.ledger.categories);
  // A category typed during review ("Rokok") is created with the booking.
  const category=selection.newCategory?ensureCategory(state.ledger,selection.newCategory)
    :matchCategory(state.ledger.categories,selection.category||(rule==='lain'?item.category:rule));
  // A transfer from this account can be booked as an internal movement. Without an explicit choice ('' means
  // "record as expense"), a move to the person's own account follows the suggestion.
  const destination=selection.destination===undefined?ownDestination(state.ledger.accounts,item):selection.destination;
  const kind=destination&&item.kind==='expense'?'transfer':item.kind;
  const target=state.ledger.accounts.find(row=>row.id===destination);
  requireValue(kind!=='transfer'||(target&&target.id!==item.account&&target.currency==='IDR'&&
    (!target.openingDate||item.date>=target.openingDate)),'Pilih rekening rupiah lain yang aktif pada tanggal transaksi.');
  // The bank fee on a move is spent, not moved: the other account receives the amount without it.
  const fee=kind==='transfer'?item.feeMinor??0:0;
  applyLedger(state.ledger,{type:'transaction',kind,category,account:item.account,amount:(item.amountMinor-fee)/100,
    destination:target?.id,date:item.date,label,note:item.description},today,{requireOpeningDate:true});
  const row=state.ledger.transactions.at(-1);
  // `auto` marks what was booked without the person looking, so the Notifications page can list it for a second look.
  row.bank={...item,status:'posted',reason:'',...(auto?{auto:true}:{})};
  if(fee)applyLedger(state.ledger,{type:'transaction',kind:'expense',category:matchCategory(state.ledger.categories,'tagihan'),
    account:item.account,amount:fee/100,date:item.date,label:'Biaya transfer',note:label},today,{requireOpeningDate:true});
  if(state.bca)state.bca.notices=state.bca.notices.filter(notice=>notice.id!==item.id).map(notice=>
    // The receiving account's own notice for this money is now covered by the transfer.
    kind==='transfer'&&notice.status==='review'&&recordedTransfer([row],notice)?{...notice,status:'ignored',reason:'own_transfer'}:notice);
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

// Changes the category of a transaction booked from a bank notice. With a named party (a merchant, a payee), the choice
// is remembered as a rule, so the next notice from that party is booked into the same category.
function recategorize(current,command) {
  const found=current.ledger.transactions.find(row=>row.id===command.id&&row.bank);
  requireValue(found&&found.kind!=='transfer'&&!found.splits.length,'Kategori transaksi ini diubah dari halaman Transaksi.');
  const next=structuredClone(current);
  const row=next.ledger.transactions.find(item=>item.id===command.id);
  next.ledger.categories=withDefaultCategories(next.ledger.categories);
  const category=command.newCategory?ensureCategory(next.ledger,command.newCategory):command.category;
  requireValue(next.ledger.categories.some(item=>item.id===category),'Pilih kategori transaksi yang valid.');
  row.category=category;
  row.reviewed=true;
  row.batch=undefined;
  const match=row.bank.party?labelFor(row.bank).slice(0,45).trim():'';
  if(match) {
    const same=rule=>rule.match.toLocaleLowerCase('id-ID')===match.toLocaleLowerCase('id-ID');
    const rules=next.ledger.rules.filter(rule=>!same(rule));
    next.ledger.rules=[...rules.slice(-69),{id:crypto.randomUUID(),match,category}];
  }
  return next;
}

function reviewReason(state,item,connection,today) {
  const issue=bcaBookingIssue(state.ledger,item,today);
  if(issue)return issue;
  // AI read a layout no built-in reader knows; a person checks it before it counts, even in automatic mode.
  if(item.reader==='ai')return 'ai_read';
  if(connection.ending&&!item.accountEnding&&!(item.accountTail&&connection.ending.endsWith(item.accountTail)))return 'account_unconfirmed';
  const receipt=Object.values(item.receipts)[0];
  const age=Date.parse(receipt.receivedAt)-Date.parse(item.occurredAt);
  if(age>7*DAY||age < -BCA_WINDOW)return 'transaction_time';
  const auto=connection.mode==='auto';
  // Automatic recording means the person chose not to look at each one: a notice without a named party (a card
  // payment, a cash withdrawal) or with only the email's arrival time is still booked; review mode keeps asking.
  if(!auto&&(item.timeSource!=='bank'||!item.party))return 'details';
  const account=state.ledger.accounts.find(row=>row.id===item.account);
  if(item.date===account.openingDate&&Date.parse(item.occurredAt)<connection.updated_at*1000)return 'opening_day';
  const transfer=['ATM','Transfer','BI-FAST','m-Transfer'].includes(item.method);
  // A move that may be to one of the person's own accounts is held, since booking it as spending would inflate the
  // month. In automatic mode, money clearly sent to someone else (or withdrawn) is booked as an expense.
  if(transfer&&item.category!=='gaji'&&!ownDestination(state.ledger.accounts,item)&&
    (!auto||mightBeOwnMove(state.ledger.accounts,item)))return 'movement';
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
    accountTail:original.accountTail||incoming.accountTail,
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
    // The bank is kept even when the notice cannot be read, so pasting the email later uses that bank's reader.
    const item={id:command.id,account:connection.ledger_account,...(context.bank?{bank:context.bank}:{}),receipts:{[channel]:receipt},...incoming.transaction};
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
    // Money arriving from the person's other account that is already recorded as a transfer.
    if(incoming.status==='parsed'&&recordedTransfer(current.ledger.transactions,item)) {
      storeNotice(next,{...item,status:'ignored',reason:'own_transfer'});
      context.outcome='ignored';
      return next;
    }
    if(incoming.status==='unreadable') {
      storeNotice(next,{...item,status:'unreadable',reason:incoming.reason});
      context.outcome='unreadable';
      return next;
    }
    const reason=result.reason||reviewReason(next,item,connection,today);
    if(!reason) {
      const issue=postNotice(next,item,today,{},true);
      if(!issue) {
        context.outcome='posted';
        return next;
      }
    }
    storeNotice(next,{...item,status:'review',reason:reason||'capacity'});
    context.outcome='review';
    return next;
  }

  if(command.type==='bca-approve-many') {
    requireValue(Array.isArray(command.ids)&&command.ids.length<=100,'Pilih notifikasi untuk dicatat.');
    // Each notice is booked on a copy first, so one that cannot be booked is skipped without undoing the rest.
    let working=structuredClone(current),posted=0;
    for(const id of command.ids) {
      const item=working.bca?.notices.find(row=>row.id===id);
      if(!bulkApprovable(item)||(item.reference&&bankNotices(working).some(other=>other.id!==item.id&&
        other.account===item.account&&other.reference===item.reference&&other.status!=='ignored')))continue;
      const attempt=structuredClone(working);
      try {
        if(!postNotice(attempt,item,today)){working=attempt;posted++;}
      } catch { /* Left in review with its reason. */ }
    }
    if(context)context.posted=posted;
    return posted?working:current;
  }

  if(command.type==='bca-recategorize')return recategorize(current,command);

  const item=current.bca?.notices.find(row=>row.id===command.id);
  if(!item||!['review','unreadable'].includes(item.status))return current;
  if(command.type==='bca-reread') {
    // A notice saved before the parser could read its format, read again from the email text the person pastes.
    // The text itself is not stored; only the parsed transaction replaces the unreadable one, keeping its receipts.
    requireValue(item.status==='unreadable'&&typeof command.text==='string'&&command.text.trim().length>0&&command.text.length<=20_000,
      'Tempel isi email transaksi untuk dibaca ulang.');
    const receivedAt=Object.values(item.receipts??{}).map(receipt=>receipt.receivedAt).sort().at(-1)??'';
    const input={title:typeof command.title==='string'?command.title.slice(0,240):'',text:command.text,date:receivedAt};
    // Unreadable notices saved before the bank was kept carry none, so each reader is tried; Jago's and the receipt
    // banks' results name their bank.
    // The worker passes an AI reading only when no reader understood the text.
    const parsed=(item.bank?[item.bank]:['jago','bca',...EMAIL_BANK_IDS.filter(id=>id!=='jago')]).map(bank=>parseEmailBank(bank,input)).find(row=>row.status==='parsed')??
      (['ai','format'].includes(command.transaction?.reader)?{status:'parsed',transaction:command.transaction}:{status:'unreadable'});
    requireValue(parsed.status==='parsed','Isi email ini masih belum terbaca. Salin seluruh isi email transaksinya, termasuk tanggal dan jumlah.');
    const reread={...item,...parsed.transaction,...(item.bank?{bank:item.bank}:{}),status:'review'};
    const age=receivedAt?Date.parse(receivedAt)-Date.parse(reread.occurredAt):0;
    const others=bankNotices(current).filter(row=>row.id!==item.id&&row.account===item.account&&row.status!=='ignored');
    reread.reason=bcaBookingIssue(current.ledger,reread,today)||
      (reread.reference&&others.some(row=>row.reference===reread.reference)?'possible_duplicate':'')||
      (age>7*DAY||age< -BCA_WINDOW?'transaction_time':'')||(reread.reader==='ai'?'ai_read':'manual_review');
    const next=structuredClone(current);
    storeNotice(next,reread);
    return next;
  }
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
