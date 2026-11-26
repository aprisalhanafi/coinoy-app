import { useRef } from 'react';
import { ArrowRight, Check, ChevronDown, Circle, ShieldCheck } from 'lucide-react';
import { testBudgetChoice } from '../domain/decisions.js';
import { BudgetOptions, DecisionPrompt, decisionModes, decisionMonth } from './decision-help.jsx';
import { Num } from './ui.jsx';
import { useCopy } from './i18n.jsx';

const actionCopy={
  'add-income':['Mulai dari pemasukan','Masukkan uang yang biasanya diterima dalam sebulan untuk menghitung ruang keputusan.','Isi pemasukan'],
  'add-expenses':['Lengkapi anggaran bulanan','Masukkan pengeluaran rutin dan cicilan. Setelah itu, ruang untuk setoran atau biaya baru bisa dihitung.','Isi pengeluaran'],
  'close-deficit':['Tutup kekurangan anggaran','Pengeluaran yang diisi melampaui pemasukan sebesar {amount} per bulan. Pos fleksibel tercatat {flexible}.','Tinjau pengeluaran'],
  'debt-limit':['Tinjau cicilan berjalan','Bagian cicilan mencapai {ratio}. Selisih terhadap batas yang ditetapkan di rencana setara {amount} per bulan.','Lihat cicilan'],
  'actual-gap':['Tinjau selisih uang keluar','Pada {month}, pengeluaran dan setoran melampaui pemasukan sebesar {amount}. Cek pos aktual sebelum menambah komitmen.','Buka pemakaian'],
  'saving-shortfall':['Cek setoran yang tertinggal','Setoran pada {month} kurang {amount} dari target yang dicatat. Cek pemakaian sebelum menaikkan komitmen.','Buka pemakaian'],
  'goal-deadline':['Sesuaikan target tabungan','Dengan rencana saat ini, {name} diproyeksikan kurang {amount} pada tenggat bulan ke-{months}.','Ubah target atau waktu'],
  'record-emergency':['Catat saldo dana darurat','Targetnya {amount}. Isi saldo saat ini untuk melihat berapa bulan biaya wajib yang sudah tertutup.','Catat saldo'],
  'build-emergency':['Perkuat dana darurat','Saldo tercatat mencakup {coverage} bulan biaya wajib. Kurang {amount} untuk mencapai target rencana.','Tinjau target darurat'],
  'home-pressure':['Uji ulang rencana KPR','Pada simulasi KPR yang tersimpan, dibutuhkan ruang tambahan {amount} per bulan agar setoran tetap terjaga.','Buka simulasi KPR'],
  'vehicle-pressure':['Uji ulang cicilan kendaraan','Pada simulasi kendaraan yang tersimpan, dibutuhkan ruang tambahan {amount} per bulan agar setoran tetap terjaga.','Buka simulasi kendaraan'],
  'record-month':['Bandingkan dengan pemakaian','Catat uang masuk, pengeluaran, dan setoran bulan terakhir agar keputusan memakai angka yang aktual.','Catat pemakaian'],
  'pick-goal':['Beri tujuan pada setoran','Pilih tujuan yang ingin diprioritaskan. Setoran rutin akan dihitung mengikuti rencana itu.','Atur tujuan'],
  'test-commitment':['Uji biaya berikutnya','Sisa setelah setoran adalah {amount} per bulan. Coba masukkan biaya baru untuk melihat dampaknya.','Coba skenario'],
};

export function SignalAction({signal,openTarget,lead=false}) {
  const {t,money,decimal,percent,month}=useCopy();
  const [title,detail,action]=actionCopy[signal.id];
  const values={amount:money(signal.amount),flexible:money(signal.flexible),name:t(signal.name),months:signal.months,
    ratio:percent(signal.ratio),coverage:decimal(Math.round(signal.coverage*10)/10),month:month(signal.month)};
  return <div className={lead?'signal-lead':'signal-row'} data-tone={signal.severity}>
    <div><h3>{t(title)}</h3><p>{t(detail,values)}</p></div>
    <button type="button" className={lead?'btn primary':'quiet signal-action'} onClick={()=>openTarget(signal.where,signal.section,signal)}>
      {t(action)} <ArrowRight size={16} aria-hidden="true"/>
    </button>
  </div>;
}

export function DecisionTest({s,projection,openTarget,decisionDraft,updateDecision,dedicated=false,showPrompt=true}) {
  const {t,money}=useCopy();
  const {mode='recurring',amounts={},floor=null,shifted:requestedShift=0,shiftSource='',undo}=decisionDraft??{};
  const source=s.flexibleItems.find(item=>item.id===shiftSource);
  const shifted=Math.min(requestedShift,shiftSource?source?.amount??0:s.lifestyle);
  const savingFloor=floor??s.contribution;
  const amount=amounts[mode];
  const outcome=testBudgetChoice(s,projection,{mode,amount,floor:savingFloor,shifted});
  const shortfall=outcome?.flexibility<0;
  const cannotTest=!s.configured;
  const result=useRef(null);

  function setFromQuestion(ask) {
    updateDecision(current=>({mode:ask.mode,amounts:{...current.amounts,[ask.mode]:ask.amount},
      floor:undo?undo.floor:floor,shifted:0,shiftSource:'',undo:null}));
    result.current?.focus();
  }

  function chooseOption(option) {
    updateDecision(current=>({amounts:{...current.amounts,[mode]:option.amount},
      floor:option.floor===s.contribution?null:option.floor,shifted:option.shifted,
      shiftSource:option.id==='shift'?option.sourceId:shiftSource,undo:{amount,floor,shifted,shiftSource}}));
    result.current?.focus();
  }

  function undoOption() {
    updateDecision(current=>({amounts:{...current.amounts,[mode]:undo.amount},floor:undo.floor,
      shifted:undo.shifted,shiftSource:undo.shiftSource,undo:null}));
    result.current?.focus();
  }

  return <section id="decision-test" tabIndex={-1} className="decision-test" aria-labelledby="decision-test-title" data-guide="scenario">
    {dedicated?<h2 id="decision-test-title" className="visually-hidden">{t('Hasil simulasi anggaran')}</h2>:<header className="brief-section-header">
      <div><h2 id="decision-test-title">{t('Uji keputusan')}</h2><p>{t('Lihat dampaknya ke uang bulanan dan target sebelum berkomitmen.')}</p></div>
      <button type="button" className="quiet" onClick={()=>openTarget('simulasi')}>{t('Uji cicilan')} <ArrowRight size={16} aria-hidden="true"/></button>
    </header>}
    {cannotTest?<div className="decision-empty"><p>{t('Isi pemasukan dan anggaran untuk menguji biaya baru.')}</p>
      <button type="button" className="btn secondary" onClick={()=>openTarget('rencana',s.income===null?'plan-income':'plan-budget')}>
        {t('Lengkapi rencana')}<ArrowRight size={16} aria-hidden="true"/>
      </button></div>:<>
      {showPrompt&&<DecisionPrompt onBudget={setFromQuestion} onDated={({amount,date})=>openTarget('keputusan','cash-purchase',{
        purchase:{label:t('Pengeluaran yang diuji'),amount,date,autoCheck:true},
      })}/>}
      <div className="decision-test-grid">
        <div className="decision-inputs">
          <div className="decision-modes" role="group" aria-label={t('Jenis keputusan')}>
            {decisionModes.map(([id,label])=><button type="button" aria-pressed={mode===id} key={id}
              onClick={()=>{if(mode!==id)updateDecision(()=>({mode:id,shifted:0,shiftSource:'',undo:null}));}}>{t(label)}</button>)}
          </div>
          <Num key={mode} label={mode==='income'?'Pengurangan pemasukan per bulan':mode==='one-off'?'Biaya di bulan ini':'Tambahan biaya per bulan'} example="350.000"
            value={amount} onChange={next=>updateDecision(current=>({amounts:{...current.amounts,[mode]:next},shifted:0,shiftSource:'',undo:null}))}/>
          <details className="decision-floor">
            <summary><ShieldCheck size={17} className="summary-icon" aria-hidden="true"/><span>{t('Setoran yang dijaga')}</span><strong>{money(savingFloor)}</strong><ChevronDown size={16} aria-hidden="true"/></summary>
            <Num label="Setoran yang dijaga" value={floor} example={s.contribution}
              hint="Jika kosong, digunakan setoran bulanan dari rencana" onChange={floor=>updateDecision(()=>({floor,undo:null}))}/>
          </details>
          {mode==='income'&&<small>{t('Biaya rutin diasumsikan sama dengan rencana saat ini.')}</small>}
        </div>
        <div className="decision-result" ref={result} tabIndex={-1} role="status" data-verdict={outcome?.invalid?'cash-deficit':outcome?.verdict}>
          {!outcome?<p>{t('Isi jumlah untuk melihat pilihan yang masuk akal.')}</p>
            :outcome.invalid?<strong className="decision-verdict">{t('Penurunan melebihi pemasukan bulanan yang dicatat.')}</strong>
            :<>
              <strong className="decision-verdict">{t(outcome.verdict==='cash-deficit'?'Arus kas jadi minus':shortfall?'Setoran perlu disesuaikan':'Muat dengan target setoran')}</strong>
              <dl className="decision-metric">
                <dt>{t(shortfall?'Selisih yang perlu ditutup':'Sisa setelah setoran')}</dt>
                <dd>{money(shortfall?outcome.gap:outcome.flexibility)}</dd>
              </dl>
              <dl className="decision-breakdown">
                <div><dt>{t(mode==='one-off'?'Ruang di bulan ini':'Ruang setelah perubahan')}</dt><dd>{money(outcome.after)}</dd></div>
                <div><dt>{t('Setoran yang ingin dijaga')}</dt><dd>{money(outcome.savingFloor)}</dd></div>
                {shifted>0&&<div><dt>{source?t('Dialihkan dari {label}',{label:[t(source.label),source.profile].filter(Boolean).join(' · ')}):t('Dialihkan dari pos fleksibel')}</dt><dd>{money(shifted)}</dd></div>}
                {outcome.goal&&outcome.baseMonth!==outcome.scenarioMonth&&<div>
                  <dt>{t(s.goalNames[outcome.goal])}</dt><dd>{decisionMonth(t,outcome.baseMonth)} → {decisionMonth(t,outcome.scenarioMonth)}</dd>
                </div>}
              </dl>
            </>}
        </div>
      </div>
      {(undo||shifted>0)&&<div className="decision-trial-state">
        <small>{t('Penyesuaian ini berlaku di simulasi.')}</small>
        {undo?<button type="button" className="quiet" onClick={undoOption}>{t('Urungkan opsi')}</button>:
          <button type="button" className="quiet" onClick={()=>updateDecision(()=>({shifted:0,shiftSource:''}))}>{t('Lepas pengalihan')}</button>}
      </div>}
      <BudgetOptions {...{s,projection,outcome,mode,shifted}} onChoose={chooseOption} onBudget={()=>openTarget('rencana','plan-budget')}/>
    </>}
  </section>;
}

const checklistCopy={income:'Pemasukan setelah potongan',budget:'Anggaran bulanan',goals:'Tujuan keuangan',balances:'Saldo awal atau saldo aktual'};

export function CompletionRail({items,openTarget,heading=true}) {
  const {t,percent}=useCopy();
  const complete=items.filter(item=>item.done).length;
  return <section className="completion-rail" aria-label={t('Kelengkapan rencana')}>
    {heading&&<div><h2>{t('Kelengkapan rencana')}</h2><strong>{percent(complete/items.length)}</strong></div>}
    <progress value={complete} max={items.length} aria-label={t('Kelengkapan rencana')}/>
    <ul>{items.map(item=><li key={item.id} className={item.done?'completed':undefined}>
      <button type="button" className="quiet" onClick={()=>openTarget(item.where,item.section,item)}>
        {item.done?<Check size={16} aria-hidden="true"/>:<Circle size={15} aria-hidden="true"/>}<span>{t(checklistCopy[item.id])}</span>
        <small className="visually-hidden">{t(item.done?'Lengkap':'Belum lengkap')}</small>
        {!item.done&&<ArrowRight size={15} aria-hidden="true"/>}
      </button>
    </li>)}</ul>
  </section>;
}
