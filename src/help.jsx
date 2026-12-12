import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, LifeBuoy, Mic, Square, X } from 'lucide-react';
import { helpIntent, matchHelp } from '../domain/help-intents.js';
import { useCopy } from './i18n.jsx';
import { useDictation } from './dictation.js';
import { featureAvailable } from './navigation.js';
import { Notice, RequestNotice, Skeleton } from './feedback.jsx';

const examples = ['Gue mau nikah 2 tahun lagi, bisa nggak?', 'Gaji 6 juta, bisa nabung berapa?', 'Tadi jajan, mau catat', 'Mau pakai 50/30/20'];
const guideExamples = ['Impor transaksi','Perbarui saldo','Catat pengeluaran'];

// Ask in everyday words, get the page and the few things to fill in. Opens from the toolbar or from feature search.
export function HelpButton({ navigate, ask, openAssistant, transcribe, privateStage, staging, role }) {
  const { t } = useCopy();
  const dialog = useRef(null);
  const input = useRef(null);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const available = href => featureAvailable(href, { privateStage, staging, role });
  const dictation = useDictation({ transcribe, onFinal: phrase => setText(old => ((old ? old + ' ' : '') + phrase).slice(0,400)) });
  const local = matchHelp(text, available);
  const shown = answer ? answer.intents.map(helpIntent).filter(intent => intent && available(intent.href)) : local;
  const [first, ...alternatives] = shown;
  const hasAnswer = Boolean(answer && first);
  const guideOnly=Boolean(openAssistant);

  function cancelRequest() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  }

  function open(initial = '') {
    cancelRequest();
    setText(initial); setAnswer(null);
    if (!dialog.current.open) dialog.current.showModal();
    requestAnimationFrame(() => input.current?.focus());
    if (initial.trim()) void submit(initial);
  }
  useEffect(() => {
    const onAsk = event => open(event.detail ?? '');
    window.addEventListener('coinoy-help', onAsk);
    return () => window.removeEventListener('coinoy-help', onAsk);
  });
  useEffect(() => () => request.current?.abort(), []);

  async function submit(value = text) {
    const question = value.trim();
    if (!question || request.current || dictation.busy) return;
    if(guideOnly) {
      setAnswer({intents:matchHelp(question,available).map(intent=>intent.id)});
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    dictation.stop();
    setBusy(true); setAnswer(null);
    try {
      const result = await ask(question, controller.signal);
      if (!controller.signal.aborted) setAnswer({intents:result?.intents ?? [],limited:result?.limited===true,source:result?.source});
    } catch (error) {
      if (!controller.signal.aborted) setAnswer({intents:matchHelp(question, available).map(intent => intent.id),error});
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }
  function go(intent) {
    dialog.current.close();
    navigate(intent.href);
    if (intent.anchor) setTimeout(() => document.getElementById(intent.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
  }

  return <>
    <button type="button" className="finder-trigger help-trigger" onClick={() => open()} aria-haspopup="dialog" aria-label={t('Bantuan')}>
      <LifeBuoy size={18} aria-hidden="true"/><span>{t('Bantuan')}</span>
    </button>
    <dialog ref={dialog} className="feature-finder help-dialog" aria-labelledby="help-title"
      onClose={() => { dictation.cancel(); if (!dialog.current.open) cancelRequest(); }}
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <header>
        <h2 id="help-title">{t(guideOnly?'Bantuan aplikasi':'Mau ngapain?')}</h2>
        <button type="button" className="icon-btn" aria-label={t('Tutup bantuan')} onClick={() => dialog.current.close()}><X size={20} aria-hidden="true"/></button>
      </header>
      <form className="help-form" aria-busy={busy} onSubmit={event => { event.preventDefault(); void submit(); }}>
        <textarea ref={input} rows={2} maxLength={400} value={text}
          onChange={event => { setText(event.target.value); setAnswer(null); }} readOnly={busy} aria-label={t(guideOnly?'Topik bantuan':'Yang mau kamu lakukan')}
          placeholder={t(guideOnly?'Misalnya cara impor transaksi':'Contoh: aku mau beli motor, kira-kira bisa nggak?')}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit(); } }}/>
        <div className="help-form-actions">
          {!guideOnly&&dictation.supported ? <button type="button" className="ai-mic" data-active={dictation.listening || undefined} onClick={dictation.toggle}
            disabled={busy||dictation.busy&&!dictation.listening} aria-pressed={dictation.listening} aria-label={t(dictation.listening ? 'Berhenti mendikte' : 'Dikte dengan suara')}>
            {dictation.listening ? <Square size={14} fill="currentColor" aria-hidden="true"/> : <Mic size={18} aria-hidden="true"/>}
            {dictation.listening && <span className="ai-wave" aria-hidden="true"><i/><i/><i/><i/></span>}
            <span>{t(dictation.listening ? 'Berhenti' : 'Dikte')}</span></button> : <span/>}
          <button type="submit" className={hasAnswer ? 'btn secondary' : 'btn primary'} disabled={busy || dictation.busy || !text.trim()}>
            {t(busy?'Mencari…':guideOnly?'Cari panduan':'Tanya')}
          </button>
        </div>
        {dictation.phase==='transcribing'&&<p className="muted small" role="status">{t('Menyalin rekaman…')}</p>}
        {dictation.error && <p className="negative small">{t(dictation.error)}</p>}
      </form>
      {!text.trim() && <div className="help-examples" role="group" aria-label={t(guideOnly?'Topik bantuan':'Contoh pertanyaan')}>
        {(guideOnly?guideExamples:examples).map(example => <button key={example} type="button" onClick={() => { setText(t(example)); void submit(t(example)); }}>{t(example)}</button>)}
      </div>}
      <div className="help-results">
        {busy?<Skeleton label="Mencari langkah yang cocok" layout="result"/>:<>
          {answer?.error&&<RequestNotice error={answer.error}/>}
          {answer?.limited&&<Notice tone="warning" live title="Jatah Bantuan AI hari ini habis">
            Kamu masih bisa mencari fitur dengan kata kunci.
          </Notice>}
          {(answer?.error||answer?.source==='keywords'&&!answer?.limited)&&shown.length>0&&
            <p className="muted small">{t('Hasil dari pencarian kata kunci')}</p>}
          <div className="help-answers" aria-live="polite">
            {text.trim()&&!first&&<p className="muted">{t(answer?'Belum ketemu yang pas. Coba ceritakan dengan kata lain, atau pakai Cari fitur.':
              guideOnly?'Pilih Cari panduan untuk melihat langkahnya.':'Tekan Tanya untuk mencari langkahnya.')}</p>}
            {first&&<article className="help-answer">
              <h3>{t(first.title)}</h3>
              <ol>{first.steps.map(step => <li key={step}>{t(step)}</li>)}</ol>
              <div className="help-answer-footer">
                <button type="button" className={hasAnswer ? 'btn primary' : 'btn secondary'} onClick={() => go(first)}>
                  {t(first.action)} <ArrowRight size={16} aria-hidden="true"/>
                </button>
              </div>
            </article>}
            {alternatives.length>0&&<ul className="help-alternatives">
              {alternatives.map(intent => <li key={intent.id}>
                <button type="button" onClick={() => go(intent)}>
                  <span>{t(intent.title)}</span> <ChevronRight size={16} aria-hidden="true"/>
                </button>
              </li>)}
            </ul>}
          </div>
        </>}
      </div>
      {openAssistant&&<div className="finance-chat-disclosure"><button type="button" className="action-link"
        onClick={()=>{dialog.current.close();openAssistant(text);}}>{t(text.trim()?'Lanjutkan di Asisten Coinoy':'Asisten Coinoy')} <ArrowRight size={16} aria-hidden="true"/></button></div>}
    </dialog>
  </>;
}
