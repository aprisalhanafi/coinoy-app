// Privacy-preserving usage counts for the pilots: one counter per event per day, nothing about who or how much.
export const usageEvents=new Set([
  'inbox.open','inbox.confirm','inbox.confirm-all','inbox.recategorize','inbox.delete',
  'balance.match','balance.adjust',
  'bills.schedule','bills.dismiss',
  'ask.send','ask.apply','ask.cancel',
  'bank.health-open',
  'transactions.swipe-delete','transactions.batch-delete','transactions.drag-drop','transactions.undo',
  'budget.from-actual','budget.from-actual-open','balance.jump','export.download','review.share','email.on','email.test','email.off','tax.csv','push.on','push.off','push.test','email.test-monthly',
]);

// Page visits: the top-level page and, for known sub-pages only, its section. Free text from the address never passes.
const pageRoots=['ringkasan','harian','rencana','catatan','simulasi','keputusan','data','akses','bantu'];
const pageSections=['realisasi','saldo','akses','arsip','dokumen','integrasi','koneksi','laporan','notifikasi','portofolio',
  'usaha','bulanan','grafik','mutasi','patungan','rekening','anggaran','cicilan','kalender','pelunasan','penawaran',
  'proyeksi','tunai-cicil','bersama','lanjutan','target','tujuan','pengaturan','kilas','pajak'];
const pageEvent=new RegExp('^page[.](?:'+pageRoots.join('|')+')(?:[.](?:'+pageSections.join('|')+'))?$');

// Error counts carry only the kind and the top-level page, never a message or stack.
const errorEvent=/^error\.(?:render|chunk|script|promise)(?:\.(?:beranda|ringkasan|harian|rencana|catatan|simulasi|keputusan|data|akses|bantu|ruang-uji|bersama|app))?$/;

export function usageEvent(input) {
  const event=typeof input?.event==='string'?input.event:'';
  return usageEvents.has(event)||errorEvent.test(event)||pageEvent.test(event)?event:null;
}

export async function recordUsage(db,event,now) {
  const day=new Date(now*1000).toISOString().slice(0,10);
  await db.prepare(`INSERT INTO usage_counts (day, event, count) VALUES (?, ?, 1)
    ON CONFLICT (day, event) DO UPDATE SET count=count+1`).bind(day,event).run();
}
