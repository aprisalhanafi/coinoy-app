import {useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,MessageSquareText,Sparkles} from 'lucide-react';
import {jakartaDate} from '../../domain/cash-calendar.js';
import {readWorkspaceQuestion} from '../../domain/cash-question.js';
import {DecisionTest} from '../decision-cards.jsx';
import {decisionModes} from '../decision-help.jsx';
import {useCopy} from '../i18n.jsx';
import {Projection} from '../simulation.jsx';
import {Notice,Panel} from '../ui.jsx';
import {OutputRows} from '../preview/shared.jsx';

const examples=[
  ['Dampak biaya bulanan','Kalau tambah Rp350 ribu per bulan?','What if I add IDR 350 thousand per month?'],
  ['Cek belanja besok','Bisa belanja Rp350 ribu besok?','Can I spend IDR 350 thousand tomorrow?'],
  ['Cek sebelum gajian','Saldo Rp3 juta, gajian tanggal 28, bisa beli laptop Rp2 juta besok?','Balance IDR 3 million, payday on the 28th, can I buy a laptop for IDR 2 million tomorrow?'],
  ['Bandingkan cicilan','Bandingkan mobil listrik, DP Rp20 juta, cicilan Rp3 juta, tenor 4 tahun','Compare an EV, down payment IDR 20 million, payment IDR 3 million, term 4 years'],
];

export function DecisionAssistant({s,projection,openTarget,decisionDraft,updateDecision,openOffer,openGuide,renderCash}) {
  const {t,money,number,language}=useCopy();
  const [text,setText]=useState('');
  const [result,setResult]=useState(null);
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState(null);
  const field=useId();
  const output=useRef(null);
  useEffect(()=>{if(result)output.current?.focus({preventScroll:true});},[result]);

  function show(ask) {
    setResult(ask);
    if(ask.kind==='budget')updateDecision(current=>({
      mode:ask.mode,amounts:{...current.amounts,[ask.mode]:ask.amount},floor:current.undo?current.undo.floor:current.floor,
      undo:null,shifted:0,shiftSource:'',
    }));
  }
  function ask(question) {
    setText(question);setError(null);
    setRevision(value=>value+1);
    try {show(readWorkspaceQuestion(question,jakartaDate(new Date())));}
    catch(problem){setResult(null);setError(problem.message);}
  }
  const terms=result?.terms;
  const figures=terms&&[
    ['Uang muka',terms.down,money],['Cicilan bulanan',terms.payment,money],['Tenor',terms.months,n=>t('{n} bulan',{n:number(n)})],
  ].filter(([,value])=>value!=null);
  return <section className="decision-assistant" aria-labelledby="ask-decision-title">
    <h2 id="ask-decision-title">{t('Cek keputusan')}</h2>
    <form className="decision-assistant-input" onSubmit={event=>{event.preventDefault();ask(text);}}>
      <label htmlFor={field} className="visually-hidden">{t('Apa yang ingin kamu uji?')}</label>
      <span className="input-wrap"><MessageSquareText size={18} aria-hidden="true"/><input id={field} value={text}
        maxLength={180} placeholder={t('Apa yang ingin kamu uji?')} onChange={event=>setText(event.target.value)}/></span>
      <button type="submit" className="btn primary" disabled={!text.trim()}>{t('Cek dampak')} <ArrowRight size={16} aria-hidden="true"/></button>
    </form>
    {/* Examples are suggestion chips that fill and run the check, the same look as other suggestion chips. */}
    <div className="decision-samples" role="group" aria-label={t('Contoh')}>
      <span className="decision-samples-label">{t('Contoh')}</span>
      {examples.map(([label,id,en])=><button className="decision-sample" key={label} type="button" onClick={()=>ask(language==='en'?en:id)}>
        {t(label)}</button>)}
    </div>
    {openGuide&&<button type="button" className="action-link decision-ai" onClick={()=>openGuide(text)}>
      <Sparkles size={16} aria-hidden="true"/>{t('Jelaskan situasi lebih lengkap dengan AI')}</button>}
    {error&&<Notice tone="error" live>{t(error)} <a className="action-link" href="#keputusan/kalender/beli">{t('Isi angka dan tanggal sendiri')} <ArrowRight size={16} aria-hidden="true"/></a></Notice>}
    {result&&<div className="decision-assistant-result" ref={output} tabIndex={-1}>
      {result.kind==='period'&&<fieldset className="decision-period"><legend>{t('{amount} ini untuk apa?',{amount:money(result.amount)})}</legend>
        {decisionModes.map(([mode,label])=><button type="button" className="btn secondary" key={mode}
          onClick={()=>show({...result,kind:'budget',mode})}>{t(label)}</button>)}</fieldset>}
      {result.kind==='budget'&&<DecisionTest {...{s,projection,openTarget,decisionDraft,updateDecision}} dedicated showPrompt={false}/>}
      {result.kind==='date'&&renderCash({...result,revision})}
      {result.kind==='goals'&&<Projection {...{s,projection}}/>}
      {result.kind==='offer'&&<Panel title="Draf perbandingan" description="Periksa angka dan lengkapi syarat penawaran sebelum menghitung.">
        {figures.length>0&&<OutputRows items={figures.map(([label,value,format])=>[label,format(value)])}/>}
        <button type="button" className="btn primary" onClick={()=>openOffer(result)}>{t('Periksa draf')} <ArrowRight size={16} aria-hidden="true"/></button>
      </Panel>}
    </div>}
  </section>;
}
