import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileSpreadsheet } from 'lucide-react';
import { FileDataPanel } from './file-data.jsx';
import { BudgetInputs, GoalInputs, IncomeField, NextStep } from './plan-inputs.jsx';
import { Brand, LanguageControl, MoneyRows, Notice, Panel } from './ui.jsx';
import { useCopy } from './i18n.jsx';

const steps = [
  {title:'Pemasukan'},
  {title:'Pengeluaran',description:'Masukkan perkiraan untuk pos yang berlaku. Tambah pos jika dibutuhkan.'},
  {title:'Tujuan',description:'Pilih tujuan yang ingin disiapkan. Bagian ini bisa diisi nanti.'},
];

export function Onboarding({state,s,projection,edit,onComplete,onImport,onCsv,saving,report,validationError,onPreview}) {
  const {t,money:rp}=useCopy();
  const [importing,setImporting]=useState(false);
  const [step,setStep]=useState(0);
  const heading=useRef(null);
  const moveFocus=useRef(false);
  const owner=state.members.owner;
  const last=step===steps.length-1;

  useEffect(()=>{
    if(moveFocus.current){
      heading.current?.focus({preventScroll:true});
      window.scrollTo(0,0);
      moveFocus.current=false;
    }
  },[step,importing]);

  function go(next) {
    moveFocus.current=true;
    setStep(next);
  }

  function toggleImport(value) {
    moveFocus.current=true;
    setImporting(value);
  }

  return <main className="setup-page">
    <div className="setup-layout">
      <header className="setup-header">
        <Brand/>
        <div className="tool-links"><LanguageControl/><button type="button" className="quiet setup-skip" onClick={onComplete} disabled={saving}>{t("Ke ringkasan")}</button></div>
      </header>
      <header className="page-heading"><div><h1 ref={heading} tabIndex={-1}>{t("Siapkan rencana pertama")}</h1><p>{t("Isi angka yang sudah diketahui. Rencana bisa dilengkapi kapan saja.")}</p></div></header>
      {onPreview&&<div className="preview-onboard">
        <div><strong>{t('Mau coba dengan data contoh?')}</strong><p>{t('Buka rekening, patungan, penawaran, dan layanan uji tanpa mengisi rencana pribadi.')}</p></div>
        <button className="btn secondary" type="button" onClick={onPreview}>{t('Buka Ruang Uji')}<ArrowRight size={16} aria-hidden="true"/></button>
      </div>}
      {report&&<Notice tone={report.tone} live>{report.text}</Notice>}
      {validationError&&!report&&<Notice tone="error">{validationError}</Notice>}
      {importing?<>
        <button type="button" className="quiet back-link" onClick={()=>toggleImport(false)}><ArrowLeft size={16} aria-hidden="true"/>{" "+t("Kembali ke setup")}</button>
        <FileDataPanel {...{state,onImport,onCsv,setup:true}}/>
      </>:<>
        <ol className="setup-steps" aria-label={t("Langkah setup")}>
          {steps.map(({title},index)=><li key={title} aria-current={index===step?'step':undefined}>{t(title)}</li>)}
        </ol>
        <div className="plan-grid">
          <Panel title={steps[step].title} description={steps[step].description}>
            {step===0&&<>
              <IncomeField person={owner} onChange={n=>edit(['members','owner','income'],n)}/>
              <button type="button" className="quiet import-link" onClick={()=>toggleImport(true)}><FileSpreadsheet size={16} aria-hidden="true"/>{" "+t("Impor data")}</button>
            </>}
            {step===1&&<BudgetInputs person={owner} edit={edit} scope="owner"/>}
            {step===2&&<GoalInputs s={s} plan={state.plans.owner} scope="owner" edit={edit} person={owner}/>}
            <div className="setup-controls">
              {step>0&&<button type="button" className="quiet" onClick={()=>go(step-1)} disabled={saving}><ArrowLeft size={16} aria-hidden="true"/>{" "+t("Kembali")}</button>}
              <button type="button" className="btn primary setup-next" onClick={last?onComplete:()=>go(step+1)} disabled={saving||Boolean(validationError)}>
                {t(saving?'Menyimpan…':last?'Simpan rencana':'Lanjut')}<ArrowRight size={16} aria-hidden="true"/>
              </button>
            </div>
          </Panel>
          {(s.income!==null||s.budgetReady)&&<div className="stack">
            <Panel title="Perkiraan bulanan">
              <MoneyRows items={[
                {label:'Pemasukan bersih',value:rp(s.income)},
                {label:'Anggaran yang diisi',value:s.budgetReady?rp(s.committed):'—'},
                {label:'Ruang tabungan',value:rp(s.available),negative:s.available<0},
              ]}/>
            </Panel>
            {s.configured&&<NextStep {...{s,projection}}/>}
          </div>}
        </div>
      </>}
    </div>
  </main>;
}
