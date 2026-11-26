import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileSpreadsheet } from 'lucide-react';
import { FileDataPanel } from './file-data.jsx';
import { BudgetInputs, GoalInputs, IncomeField, NextStep } from './plan-inputs.jsx';
import { Brand, Details, LanguageControl, MoneyRows, Notice, Panel } from './ui.jsx';
import { useCopy } from './i18n.jsx';

const steps = [
  {title:'Pemasukan',question:'Berapa uang yang masuk tiap bulan?',description:'Pakai jumlah bersih yang biasanya masuk rekening.'},
  {title:'Pengeluaran',question:'Apa pengeluaran rutinmu?',description:'Isi perkiraannya. Tambahkan pos yang belum ada bila perlu.'},
  {title:'Tujuan',question:'Apa yang ingin kamu siapkan?',description:'Pilih tujuan tabungan yang relevan. Kamu bisa menambahkannya nanti.'},
];

export function Onboarding({state,s,projection,edit,onComplete,onImport,onCsv,saving,report,validationError,onPreview,onOpenCash,onGuided}) {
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

  const active=steps[step];
  return <main className="setup-page setup-first">
    <div className="setup-layout">
      <header className="setup-header">
        <Brand/>
        <div className="tool-links"><LanguageControl/>
          <button type="button" className="quiet setup-skip" onClick={()=>onComplete()} disabled={saving||Boolean(validationError)}>{t('Isi nanti')}</button>
        </div>
      </header>
      {importing?<header className="setup-intro">
        <button type="button" className="quiet back-link" onClick={()=>toggleImport(false)}><ArrowLeft size={16} aria-hidden="true"/> {t('Kembali ke setup')}</button>
        <h1 ref={heading} tabIndex={-1}>{t('Impor Excel atau CSV')}</h1>
      </header>:<header className="setup-intro">
        <div className="setup-progress">
          <span>{t('Langkah {current} dari {total}',{current:step+1,total:steps.length})}</span>
          <progress value={step+1} max={steps.length} aria-label={t('Langkah setup')}/>
        </div>
        <h1 ref={heading} tabIndex={-1}>{t(active.question)}</h1>
        <p>{t(active.description)}</p>
      </header>}
      {report&&<Notice tone={report.tone} live>{report.text}</Notice>}
      {validationError&&!report&&<Notice tone="error">{validationError}</Notice>}
      {importing?<FileDataPanel {...{state,onImport,onCsv,setup:true}}/>:<>
        <div className="setup-first-grid">
          <Panel title={active.title}>
            {step===0&&<IncomeField person={owner} onChange={n=>edit(['members','owner','income'],n)}/>}
            {step===1&&<BudgetInputs person={owner} edit={edit} scope="owner"/>}
            {step===2&&<GoalInputs s={s} plan={state.plans.owner} scope="owner" edit={edit} person={owner}/>}
            <div className="setup-controls">
              {step>0&&<button type="button" className="quiet" onClick={()=>go(step-1)} disabled={saving}><ArrowLeft size={16} aria-hidden="true"/> {t('Kembali')}</button>}
              <button type="button" className="btn primary setup-next" onClick={last?()=>onComplete():()=>go(step+1)} disabled={saving||Boolean(validationError)}>
                {t(saving?'Menyimpan…':last?'Simpan dan buka Beranda':'Lanjut')} <ArrowRight size={16} aria-hidden="true"/>
              </button>
            </div>
            {last&&onOpenCash&&<button type="button" className="quiet" onClick={onOpenCash} disabled={saving||Boolean(validationError)}>
              {t('Simpan dan cek uang sampai gajian')} <ArrowRight size={16} aria-hidden="true"/>
            </button>}
          </Panel>
          {step>0&&s.income!==null&&<Details title="Perkiraan bulan ini" open>
            <MoneyRows items={[
              {label:'Pemasukan setelah potongan',value:rp(s.income)},
              {label:'Anggaran yang diisi',value:s.budgetReady?rp(s.committed):'—'},
              {label:'Ruang tabungan',value:rp(s.available),negative:s.available<0},
            ]}/>
            {step===2&&s.configured&&<NextStep {...{s,projection}}/>}
          </Details>}
        </div>
        {step===0&&<div className="setup-alternatives">
          {onGuided&&<button type="button" className="quiet" onClick={onGuided}>{t('Bantu isi dengan AI')}</button>}
          <button type="button" className="quiet" onClick={()=>toggleImport(true)}><FileSpreadsheet size={17} aria-hidden="true"/> {t('Impor Excel atau CSV')}</button>
          {onPreview&&<button type="button" className="quiet" onClick={onPreview}>{t('Coba data contoh')} <ArrowRight size={16} aria-hidden="true"/></button>}
        </div>}
      </>}
    </div>
  </main>;
}
