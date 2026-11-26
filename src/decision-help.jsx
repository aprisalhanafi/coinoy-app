import {useEffect,useId,useRef,useState} from 'react';
import { ArrowRight, ChevronDown, MessageSquareText, Info, Scale } from 'lucide-react';
import {jakartaDate} from '../domain/cash-calendar.js';
import {readDecisionQuestion} from '../domain/cash-question.js';
import {budgetChoices,testBudgetChoice} from '../domain/decisions.js';
import {useCopy} from './i18n.jsx';
import {OptionPicker} from './option-picker.jsx';
import {MoneyRows,Notice,Num,RequestNotice,Skeleton} from './ui.jsx';

export const decisionModes=[['recurring','Biaya bulanan'],['one-off','Sekali bayar'],['income','Pemasukan turun']];

export function DecisionPrompt({onBudget,onDated}) {
  const {t,money}=useCopy();
  const [question,setQuestion]=useState('');
  const [period,setPeriod]=useState(null);
  const [error,setError]=useState('');
  const choice=useRef(null);
  const id=useId();
  useEffect(()=>{if(period!==null)choice.current?.focus();},[period]);

  function submit(event) {
    event.preventDefault();
    setError('');setPeriod(null);
    try {
      const ask=readDecisionQuestion(question,jakartaDate(new Date()));
      if(ask.kind==='date')onDated(ask);
      else if(ask.kind==='budget')onBudget(ask);
      else setPeriod(ask.amount);
    } catch(problem) {setError(problem.message);}
  }

  return <details className="decision-prompt">
    <summary><MessageSquareText size={17} aria-hidden="true"/><span>{t('Cek pakai kalimat sendiri')}</span><ChevronDown size={16} aria-hidden="true"/></summary>
    <form className="decision-question" onSubmit={submit}>
      <label className="field" htmlFor={id}><span>{t('Apa yang ingin kamu uji?')}</span><span className="input-wrap">
        <input type="text" id={id} value={question} maxLength={180} autoComplete="off"
          placeholder={t('Contoh: tambah Rp350 ribu per bulan')} aria-invalid={error?true:undefined}
          aria-describedby={error?id+'-issue':undefined} onChange={event=>{
            setQuestion(event.target.value);setError('');setPeriod(null);
          }}/>
      </span></label>
      <button className="btn secondary" type="submit" disabled={!question.trim()}>{t('Cek dampak')} <ArrowRight size={16} aria-hidden="true"/></button>
      {error&&<p id={id+'-issue'} className="decision-question-error" role="alert">{t(error)}</p>}
      {period!==null&&<fieldset className="decision-period">
        <legend>{t('{amount} ini untuk apa?',{amount:money(period)})}</legend>
        {decisionModes.map(([mode,label],index)=><button className="btn secondary" type="button" key={mode}
          ref={index===0?choice:undefined} onClick={()=>{onBudget({mode,amount:period});setPeriod(null);}}>{t(label)}</button>)}
      </fieldset>}
    </form>
  </details>;
}

export function decisionMonth(t,month) {
  if(month===0)return t('Tercapai');
  return month===null?t('Di luar perkiraan'):t('Bulan ke-{month}',{month});
}

const optionLabel={shift:'Alihkan dari pos fleksibel',price:'Coba biaya sebesar',saving:'Coba setoran sebesar'};

export function BudgetOptions({s,projection,outcome,mode,shifted,onChoose,onBudget}) {
  const {t,money,signed}=useCopy();
  const [open,setOpen]=useState(false);
  const [picked,setPicked]=useState(null);
  const [shiftDraft,setShiftDraft]=useState(null);
  const options=budgetChoices(s,outcome,mode,shifted);
  if(!outcome?.gap)return null;
  const option=options.find(item=>item.id===picked)??options[0];
  const key=JSON.stringify([mode,outcome.amount,outcome.savingFloor,s.lifestyle,shifted]);
  const current=shiftDraft?.key===key?shiftDraft:null;
  const source=s.flexibleItems.find(item=>item.id===current?.sourceId);
  const sourceId=source?.id??'';
  const limit=source?.amount??s.lifestyle;
  const proposedShift=current?.amount===undefined?option?.shifted:current.amount;
  const over=option?.id==='shift'&&proposedShift>limit;
  const proposal=option?.id==='shift'?{...option,shifted:proposedShift,sourceId}:option;
  const trial=open&&proposal&&!over&&proposal.shifted!==null?testBudgetChoice(s,projection,proposal):null;
  const earlierMonth=outcome.goal===trial?.goal?outcome.scenarioMonth:trial?.baseMonth;
  return <details className="budget-options" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary><Scale size={17} className="summary-icon" aria-hidden="true"/><span>{t('Bandingkan cara menutup selisih')}</span><ChevronDown size={16} aria-hidden="true"/></summary>
    {!options.length?<div className="budget-option-panel">
      <p>{t('Ruang kas masih negatif. Tinjau pos pengeluaran dan pemasukan yang dipakai di simulasi ini.')}</p>
      <button className="quiet" type="button" onClick={onBudget}>{t('Buka anggaran')} <ArrowRight size={16} aria-hidden="true"/></button>
    </div>:<div className="budget-option-panel">
      <div className="budget-option-list" role="group" aria-label={t('Pilihan penyesuaian')}>
        {options.map(item=><button key={item.id} type="button" aria-pressed={item.id===option.id} onClick={()=>setPicked(item.id)}>
          <span>{t(item.id==='price'&&item.amount===0?'Uji tanpa biaya ini':optionLabel[item.id])}</span>
          <strong>{money(item.id==='shift'?item.shifted:item.id==='price'?item.amount:item.floor)}</strong>
        </button>)}
      </div>
      <div className="budget-trial">
        {option.id==='shift'&&<>
          <OptionPicker label="Sumber pengalihan" value={source?.id??''} onChange={id=>{
            const source=s.flexibleItems.find(item=>item.id===id);
            setShiftDraft({key,sourceId:id,amount:Math.min(option.shifted,source?.amount??s.lifestyle)});
          }} groups={[{options:[
            {value:'',label:'Semua pos fleksibel',description:money(s.lifestyle)},
            ...s.flexibleItems.map(item=>({value:item.id,label:item.label,description:[item.profile,money(item.amount)].filter(Boolean).join(' · ')})),
          ]}]}/>
          <Num label="Jumlah pengalihan" value={proposedShift} example={option.shifted}
            onChange={amount=>setShiftDraft({key,sourceId,amount})}/>
          <p>{t(source?'Pos ini punya anggaran {amount} per bulan.':'Dari total pos fleksibel {amount} per bulan.',{amount:money(limit)})}{' '}
            {t(mode==='one-off'?'Pengalihan ini diuji untuk bulan pembelian.':'Pengalihan ini diuji tiap bulan.')}</p>
          {over&&<p className="decision-question-error" role="alert">{t('Jumlah melebihi anggaran dari sumber yang dipilih.')}</p>}
        </>}
        {trial&&<dl aria-live="polite">
          <div><dt>{t('Sisa setelah setoran')}</dt><dd>{signed(outcome.flexibility)} <span aria-hidden="true">→</span> {signed(trial.flexibility)}</dd></div>
          {trial.goal&&<div><dt>{t(s.goalNames[trial.goal])}</dt>
            <dd>{earlierMonth!==trial.scenarioMonth&&<>{decisionMonth(t,earlierMonth)} <span aria-hidden="true">→</span> </>}
              {decisionMonth(t,trial.scenarioMonth)}</dd></div>}
        </dl>}
        <button className="btn secondary" type="button" disabled={!trial} onClick={()=>onChoose(proposal)}>{t('Pakai di simulasi')}</button>
      </div>
    </div>}
  </details>;
}

function priorityFacts(signal,s,{money,percent,month,t}) {
  const amounts=(...items)=>items.map(([label,value])=>({label,value:money(value)}));
  switch(signal.id) {
    case 'close-deficit': return amounts(['Pemasukan setelah potongan',s.income],['Anggaran bulanan',s.committed],['Pengeluaran fleksibel',s.lifestyle]);
    case 'debt-limit': return [
      {label:'Bagian cicilan tercatat',value:percent(signal.ratio)},
      {label:'Batas cicilan di rencana',value:percent(s.plan.debtLimit/100)},
    ];
    case 'actual-gap':
    case 'saving-shortfall': return amounts(['Uang masuk',s.activity.income],['Pengeluaran aktual',s.activity.spent],
      ['Setoran bersih',s.activity.saved],['Target setoran',s.activity.planned]);
    case 'record-emergency':
    case 'build-emergency': return amounts(['Biaya wajib per bulan',s.essential],['Saldo dana darurat',s.emergencyBalance],['Target dana darurat',s.targets.emergency]);
    case 'goal-deadline': return [
      {label:'Tenggat rencana',value:t('Bulan ke-{month}',{month:signal.months})},
      {label:'Perkiraan selisih di tenggat',value:money(signal.amount)},
    ];
    case 'home-pressure':
    case 'vehicle-pressure': return amounts(['Ruang tambahan per bulan',signal.amount]);
    case 'record-month': return [{label:'Bulan yang perlu ditinjau',value:month(signal.month)}];
    case 'test-commitment': return amounts(['Setoran rencana',s.contribution],['Sisa setelah setoran',s.spare]);
    default: return [];
  }
}

export function PriorityBasis({signal,s,assistant,toggleAI}) {
  const copy=useCopy();
  const {t}=copy;
  const facts=priorityFacts(signal,s,copy);
  const note=assistant.focus===signal.id?assistant.note:null;
  if(!facts.length&&!assistant.available)return null;
  return <details className="priority-basis">
    <summary><Info size={17} className="summary-icon" aria-hidden="true"/><span>{t(facts.length||note?'Lihat dasar saran':'Pengaturan bantuan')}</span><ChevronDown size={16} aria-hidden="true"/></summary>
    {facts.length>0&&<MoneyRows items={facts}/>}
    {note&&<p className="priority-note"><strong>{t('Catatan AI')}</strong> {note}</p>}
    {assistant.status==='loading'&&<Skeleton label="Asisten sedang membaca rencana" layout="compact"/>}
    {assistant.status==='limited'&&<Notice tone="warning" live title="Jatah ringkasan AI hari ini habis">
      Saran dari rencana kamu masih tersedia.
    </Notice>}
    <RequestNotice error={assistant.error}/>
    {assistant.available&&<button type="button" className="quiet priority-ai" onClick={toggleAI}>
      {t(assistant.enabled?'Jeda AI':'Aktifkan AI')}
    </button>}
  </details>;
}
