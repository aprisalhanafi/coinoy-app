import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { csvTemplate, exportCsv, importCsv, planImportChanges } from '../domain/csv.js';
import { mergeWorkbookPlan } from '../domain/workbook.js';
import { Notice, Panel, RequestNotice, Skeleton } from './ui.jsx';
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
  const {t,money,number,month}=useCopy();
  const [pending,setPending]=useState(null);
  const [phase,setPhase]=useState(null);
  const busy=phase!==null;
  const [notice,setNotice]=useState(null);
  const [failure,setFailure]=useState(null);
  const [page,setPage]=useState(0);
  const size=20;
  const preview=useMemo(()=>{
    if(!pending)return null;
    try{
      const result=pending.kind==='csv'?importCsv(pending.text,state):{state:mergeWorkbookPlan(state,pending.plan)};
      return {changes:planImportChanges(state,result.state),count:result.count};
    } catch(error){return {error:error.message};}
  },[pending,state]);
  const pages=Math.max(1,Math.ceil((preview?.changes?.length??0)/size));
  const current=Math.min(page,pages-1);
  const sections={profil:'Profil',budget:'Anggaran',label_pos:'Nama pos',pos_tambahan:'Pos tambahan',saldo_awal:'Saldo awal',
    target:'Tujuan dan setoran',realisasi:'Pemakaian',saldo_akhir:'Saldo akhir',bersama:'Rencana bersama'};
  const profiles={pemilik:'Profil pemilik',anggota:'Profil anggota',bersama:'Gabungan'};
  const changes={add:'Ditambahkan',replace:'Diganti',clear:'Dikosongkan'};
  function valueFor(value,unit) {
    if(value==null||value==='')return '—';
    if(typeof value==='boolean')return t(value?'Ya':'Tidak');
    if(typeof value==='number')return unit==='Rp'?money(value):number(value)+(unit==='%'?'%':' '+t(unit));
    return t(value);
  }

  async function readFile(event) {
    const input=event.target;
    const file=input.files?.[0];
    if (!file) return;
    setPhase('reading');setPending(null);setNotice(null);setFailure(null);setPage(0);
    try {
      if (file.name.toLowerCase().endsWith('.csv')) {
        if (file.size>3_000_000) throw new Error('Ukuran CSV maksimal 3 MB.');
        const text=await file.text();
        importCsv(text,state);
        setPending({kind:'csv',text,name:file.name});
      } else {
        const {importExcel}=await import('./excel.js');
        setPending({kind:'excel',plan:await importExcel(file),name:file.name});
      }
    } catch(error) {setFailure(error.message||'File tidak bisa dibaca.');}
    finally {setPhase(null);input.value='';}
  }

  async function apply() {
    setPhase('saving');setNotice(null);setFailure(null);
    try {
      if (pending.kind==='csv') await onCsv(pending.text);
      else await onImport(pending.plan);
      setPending(null);
      setNotice('Data dari file sudah tersimpan.');
    } catch(error){setFailure(error);}
    finally{setPhase(null);}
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
    {!setup&&<p className="muted small">{t('CSV ekspor berisi angka dan catatan keuangan. Simpan file di tempat yang hanya bisa diakses orang yang kamu izinkan.')}</p>}
    {phase==='reading'&&<Skeleton label="Memeriksa isi file" layout="result"/>}
    {pending&&<div className="import-confirm">
      <h3>{t('Periksa perubahan sebelum menyimpan')}</h3>
      {preview.error?<Notice tone="error" live>{t(preview.error)}</Notice>:<>
        <p className="muted">{pending.name} · {t('{count} perubahan',{count:preview.changes.length})}</p>
        <p>{t(pending.kind==='csv'?'Baris kosong dilewati. Periksa nilai lama dan baru untuk setiap pos.':
          'Angka dari Excel masuk ke profil pemilik. Pemakaian dan saldo akhir web pada bulan yang sama tetap dipakai.')}</p>
        {!preview.changes.length&&<p>{t('Semua nilai yang dibaca sudah sama dengan rencana kamu.')}</p>}
        {preview.changes.length>0&&<ul className="import-changes" aria-label={t('Daftar perubahan impor')}>
          {preview.changes.slice(current*size,(current+1)*size).map(row=><li key={row.id}>
            <div><strong>{t(row.label)}</strong>
              <small>{[t(sections[row.section]),t(profiles[row.profile]),row.month?month(row.month):null,t(changes[row.action])].filter(Boolean).join(' · ')}</small>
            </div>
            <dl><div><dt>{t('Sebelumnya')}</dt><dd>{valueFor(row.previous,row.unit)}</dd></div>
              <div><dt>{t('Setelah impor')}</dt><dd>{valueFor(row.value,row.unit)}</dd></div></dl>
          </li>)}
        </ul>}
        {pages>1&&<div className="file-actions">
          <button type="button" className="quiet" disabled={busy||current===0} onClick={()=>setPage(current-1)}>{t('Sebelumnya')}</button>
          <span aria-live="polite">{t('Halaman {page} dari {pages}',{page:current+1,pages})}</span>
          <button type="button" className="quiet" disabled={busy||current===pages-1} onClick={()=>setPage(current+1)}>{t('Berikutnya')}</button>
        </div>}
      </>}
      <div className="file-actions"><button type="button" className="btn primary" onClick={apply}
        disabled={busy||Boolean(preview.error)||(!preview.changes?.length&&!setup)}>{t(phase==='saving'?'Menyimpan…':'Simpan hasil impor')}</button>
        <button type="button" className="quiet" onClick={()=>setPending(null)} disabled={busy}>{t("Batal")}</button></div>
    </div>}
    <RequestNotice error={failure}/>
    {notice&&<Notice tone="success" live>{notice}</Notice>}
  </Panel>;
}
