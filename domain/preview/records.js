import {choice,dated,integer,requireValue,rowById,text,upsert} from './values.js';

const mediaTypes=['application/pdf','image/png','image/jpeg','text/plain'];

export function evidenceFile(input,limit=130_000) {
  if(!input)return null;
  const type=choice(input.type,mediaTypes);
  const bytes=input.bytes;
  const sizeError=limit===130_000?'Pilih PDF, JPG, PNG, atau TXT maksimal 130 KB.':'Pilih PDF, JPG, PNG, atau TXT maksimal 1 MB.';
  requireValue(typeof bytes==='string' && bytes.length>0 && bytes.length<=Math.ceil(limit/3)*4 && /^[a-z0-9+/]+={0,2}$/i.test(bytes),sizeError);
  let decoded;
  try {decoded=atob(bytes);} catch {throw new RangeError('File sumber tidak bisa dibaca.');}
  requireValue(decoded.length<=limit,sizeError);
  requireValue(type==='text/plain' || (type==='application/pdf'&&decoded.startsWith('%PDF-')) ||
    (type==='image/png'&&decoded.startsWith('\x89PNG\r\n\x1a\n')) ||
    (type==='image/jpeg'&&decoded.startsWith('\xff\xd8\xff')),'Jenis file tidak sesuai dengan isinya.');
  return {name:text(input.name,100),type,bytes};
}

export function invoiceReceived(invoice) {
  return invoice.paid?invoice.amount:(invoice.receipts??[]).reduce((sum,row)=>sum+row.amount,0);
}

export function businessSummary(business) {
  const totals={income:0,expense:0,receivables:0};
  for(const row of business.entries)totals[row.kind]+=row.amount;
  for(const invoice of business.invoices) {
    const received=invoiceReceived(invoice);
    totals.income+=received;
    totals.receivables+=invoice.amount-received;
  }
  return {...totals,profit:totals.income-totals.expense};
}

export function applyRecords(state,command,today,{privateFiles=false}={}) {
  switch(command.type) {
    case 'evidence': {
      requireValue(privateFiles||!command.file||state.evidence.filter(row=>row.file).length<4,'Ruang Uji menampung paling banyak empat lampiran.');
      const note=text(command.note,12000,true);
      const file=evidenceFile(command.file,privateFiles?1_000_000:130_000);
      requireValue(note||file,'Tambahkan teks sumber atau lampiran.');
      state.evidence=upsert(state.evidence,{title:text(command.title),kind:choice(command.kind,['Penawaran','Struk','Mutasi','Polis','Lainnya']),
        date:today,note,file:privateFiles&&file?{name:file.name,type:file.type}:file},24);
      return true;
    }
    case 'evidence-remove': {
      rowById(state.evidence,command.id);
      requireValue(!state.offers.some(offer=>offer.doc===command.id),'Dokumen ini masih ditautkan ke penawaran.');
      state.evidence=state.evidence.filter(row=>row.id!==command.id);
      return true;
    }
    case 'business': {
      state.businesses=upsert(state.businesses,{label:text(command.label),kind:choice(command.kind,['Usaha','Properti sewa']),
        entries:[],invoices:[]},10);
      return true;
    }
    case 'business-entry': {
      const business=rowById(state.businesses,command.business);
      business.entries=upsert(business.entries,{label:text(command.label),kind:choice(command.kind,['income','expense']),
        amount:integer(command.amount,1),date:dated(command.date,null,today)},300);
      return true;
    }
    case 'invoice': {
      const business=rowById(state.businesses,command.business);
      const invoice={number:'INV-'+String(business.invoices.length+1).padStart(3,'0'),label:text(command.label),
        party:text(command.party),amount:integer(command.amount,1),due:dated(command.due),issued:today,paid:null};
      business.invoices=upsert(business.invoices,invoice,100);
      return true;
    }
    case 'invoice-paid': {
      const business=rowById(state.businesses,command.business);
      const invoice=rowById(business.invoices,command.id);
      requireValue(!invoice.paid,'Invoice sudah tercatat dibayar.');
      invoice.paid=today;
      return true;
    }
    case 'invoice-payment': {
      requireValue(privateFiles,'Pencatatan pembayaran invoice tersedia di ruang pribadi.');
      const invoice=rowById(rowById(state.businesses,command.business).invoices,command.id);
      const remaining=invoice.amount-invoiceReceived(invoice);
      const amount=integer(command.amount,1);
      requireValue(amount<=remaining,'Pembayaran melebihi sisa invoice.');
      const date=dated(command.date,null,today);
      invoice.receipts=upsert(invoice.receipts??[],{amount,date,note:text(command.note,120,true)},40);
      if(amount===remaining)invoice.paid=invoice.receipts.map(row=>row.date).sort().at(-1);
      return true;
    }
    default: return false;
  }
}
