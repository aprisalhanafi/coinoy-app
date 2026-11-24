import {choice,dated,integer,requireValue,rowById,text,upsert} from './values.js';

const mediaTypes=['application/pdf','image/png','image/jpeg','text/plain'];

export function evidenceFile(input) {
  if(!input)return null;
  const type=choice(input.type,mediaTypes);
  const bytes=input.bytes;
  requireValue(typeof bytes==='string' && bytes.length>0 && bytes.length<=173_336 && /^[a-z0-9+/]+={0,2}$/i.test(bytes),
    'Pilih PDF, JPG, PNG, atau TXT maksimal 130 KB.');
  let decoded;
  try {decoded=atob(bytes);} catch {throw new RangeError('File sumber tidak bisa dibaca.');}
  requireValue(decoded.length<=130_000,'Ukuran file sumber melebihi 130 KB.');
  requireValue(type==='text/plain' || (type==='application/pdf'&&decoded.startsWith('%PDF-')) ||
    (type==='image/png'&&decoded.startsWith('\x89PNG\r\n\x1a\n')) ||
    (type==='image/jpeg'&&decoded.startsWith('\xff\xd8\xff')),'Jenis file tidak sesuai dengan isinya.');
  return {name:text(input.name,100),type,bytes};
}

export function businessSummary(business) {
  const totals={income:0,expense:0,receivables:0};
  for(const row of business.entries)totals[row.kind]+=row.amount;
  for(const invoice of business.invoices) {
    if(invoice.paid)totals.income+=invoice.amount;
    else totals.receivables+=invoice.amount;
  }
  return {...totals,profit:totals.income-totals.expense};
}

export function applyRecords(state,command,today) {
  switch(command.type) {
    case 'evidence': {
      requireValue(state.evidence.filter(row=>row.file).length<4 || !command.file,'Ruang Uji menampung paling banyak empat lampiran.');
      const note=text(command.note,12000,true);
      const file=evidenceFile(command.file);
      requireValue(note||file,'Tambahkan teks sumber atau lampiran.');
      state.evidence=upsert(state.evidence,{title:text(command.title),kind:choice(command.kind,['Penawaran','Struk','Mutasi','Polis','Lainnya']),
        date:today,note,file},24);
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
    default: return false;
  }
}
