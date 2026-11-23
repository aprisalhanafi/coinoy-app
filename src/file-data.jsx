import { useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { csvTemplate, exportCsv, importCsv } from '../domain/csv.js';
import { Notice, Panel } from './ui.jsx';
import { useCopy } from './i18n.jsx';

export function downloadData(value, filename, type) {
  const url = URL.createObjectURL(new Blob([value],{type}));
  const link = document.createElement('a');
  link.href=url;
  link.download=filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function FileDataPanel({state,onImport,onCsv,setup=false}) {
  const {t}=useCopy();
  const [pending,setPending]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState(null);

  async function readFile(event) {
    const input=event.target;
    const file=input.files?.[0];
    if (!file) return;
    setBusy(true);setPending(null);setNotice(null);
    try {
      if (file.name.toLowerCase().endsWith('.csv')) {
        if (file.size>3_000_000) throw new Error('Ukuran CSV maksimal 3 MB.');
        const text=await file.text();
        const preview=importCsv(text,state);
        setPending({kind:'csv',text,count:preview.count});
      } else {
        const {importExcel}=await import('./excel.js');
        setPending({kind:'excel',plan:await importExcel(file)});
      }
    } catch(error) {setNotice({tone:'error',text:error.message||'File tidak bisa dibaca.'});}
    finally {setBusy(false);input.value='';}
  }

  async function apply() {
    setBusy(true);setNotice(null);
    try {
      if (pending.kind==='csv') await onCsv(pending.text);
      else await onImport(pending.plan);
      setPending(null);
      setNotice({tone:'success',text:'Data dari file sudah tersimpan.'});
    } catch(error){setNotice({tone:'error',text:error.message});}
    finally{setBusy(false);}
  }

  return <Panel title={setup?'Impor data':'Impor dan ekspor'} description="Gunakan template CSV atau workbook Excel dengan tab Input.">
    <label className="file-input"><FileSpreadsheet size={20} aria-hidden="true"/><span>{t(busy?'Memproses…':'Pilih CSV atau Excel')}</span>
      <input aria-label={t("Pilih file CSV atau Excel")} type="file" accept=".csv,.xlsx" onChange={readFile} disabled={busy}/></label>
    <div className="file-actions">
      <button className="btn secondary" type="button" onClick={()=>downloadData(csvTemplate(),'template.ruang-dana.csv','text/csv;charset=utf-8')}>
        <Download size={16} aria-hidden="true"/>{" "+t("Template CSV")}</button>
      {!setup&&<button className="btn secondary" type="button" onClick={()=>downloadData(exportCsv(state),'keuangan.ruang-dana.csv','text/csv;charset=utf-8')}>
        <Download size={16} aria-hidden="true"/>{" "+t("Ekspor CSV")}</button>}
    </div>
    {pending&&<div className="import-confirm">
      <p>{pending.kind==='csv'?t('{count} nilai dapat diimpor. Kolom nilai yang kosong dilewati.',{count:pending.count}):t('Workbook terbaca. Angka rencana masuk ke profil pemilik. Catatan web untuk bulan yang sama dipertahankan.')}</p>
      <div className="file-actions"><button type="button" className="btn primary" onClick={apply} disabled={busy}>{t("Simpan hasil impor")}</button>
        <button type="button" className="quiet" onClick={()=>setPending(null)} disabled={busy}>{t("Batal")}</button></div>
    </div>}
    {notice&&<Notice tone={notice.tone} live>{notice.text}</Notice>}
  </Panel>;
}
