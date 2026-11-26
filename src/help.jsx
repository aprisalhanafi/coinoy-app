import { useEffect, useRef, useState } from 'react';
import { ArrowRight, LifeBuoy, Mic, Square, X } from 'lucide-react';
import { helpIntent, matchHelp } from '../domain/help-intents.js';
import { useCopy } from './i18n.jsx';
import { useDictation } from './dictation.js';
import { featureAvailable } from './navigation.js';

const examples = ['Gue mau nikah 2 tahun lagi, bisa nggak?', 'Gaji 6 juta, bisa nabung berapa?', 'Tadi jajan, mau catat', 'Mau pakai 50/30/20'];

// Ask in everyday words, get the page and the few things to fill in. Opens from the toolbar or from feature search.
export function HelpButton({ navigate, ask, privateStage, staging, role }) {
  const { t, language } = useCopy();
  const dialog = useRef(null);
  const input = useRef(null);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState(null);
  const [busy, setBusy] = useState(false);
  const available = href => featureAvailable(href, { privateStage, staging, role });
  const dictation = useDictation({ language, onFinal: phrase => setText(old => (old ? old + ' ' : '') + phrase) });
  const local = matchHelp(text, available);
  const shown = asked ? asked.map(helpIntent).filter(intent => intent && available(intent.href)) : local;

  function open(initial = '') {
    setText(initial); setAsked(null);
    if (!dialog.current.open) dialog.current.showModal();
    requestAnimationFrame(() => input.current?.focus());
    if (initial.trim()) void submit(initial);
  }
  useEffect(() => {
    const onAsk = event => open(event.detail ?? '');
    window.addEventListener('coinoy-help', onAsk);
    return () => window.removeEventListener('coinoy-help', onAsk);
  });

  async function submit(value = text) {
    const question = value.trim();
    if (!question) return;
    dictation.stop();
    setBusy(true);
    try { const answer = await ask(question); setAsked(answer?.intents ?? []); }
    catch { setAsked(matchHelp(question, available).map(intent => intent.id)); }
    finally { setBusy(false); }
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
      onClose={() => dictation.stop()} onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <header>
        <h2 id="help-title">{t('Mau ngapain? Ceritain aja')}</h2>
        <button type="button" className="icon-btn" aria-label={t('Tutup bantuan')} onClick={() => dialog.current.close()}><X size={20} aria-hidden="true"/></button>
      </header>
      <form className="help-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
        <textarea ref={input} rows={2} maxLength={400} value={dictation.listening && dictation.interim ? text + ' ' + dictation.interim : text}
          onChange={event => { setText(event.target.value); setAsked(null); }} aria-label={t('Yang mau kamu lakukan')}
          placeholder={t('Contoh: gue mau beli motor, kira-kira bisa nggak?')}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit(); } }}/>
        <div className="help-form-actions">
          {dictation.supported && <button type="button" className={'icon-btn help-mic' + (dictation.listening ? ' is-on' : '')} onClick={dictation.toggle}
            aria-pressed={dictation.listening} aria-label={t(dictation.listening ? 'Berhenti dikte' : 'Ngomong aja')}>
            {dictation.listening ? <Square size={16} aria-hidden="true"/> : <Mic size={18} aria-hidden="true"/>}</button>}
          <button type="submit" className="btn primary" disabled={busy || !text.trim()}>{t(busy ? 'Mencari…' : 'Tanya')}</button>
        </div>
        {dictation.error && <p className="negative small">{t(dictation.error)}</p>}
      </form>
      {!text.trim() && <div className="help-examples" role="group" aria-label={t('Contoh pertanyaan')}>
        {examples.map(example => <button key={example} type="button" onClick={() => { setText(t(example)); void submit(t(example)); }}>{t(example)}</button>)}
      </div>}
      <div className="help-results" aria-live="polite">
        {text.trim() && !shown.length && !busy && <p className="muted">{t(asked ? 'Belum ketemu yang pas. Coba ceritakan dengan kata lain, atau pakai Cari fitur.' : 'Tekan Tanya untuk mencari langkahnya.')}</p>}
        {shown.map((intent, index) => <article key={intent.id} className={'help-answer' + (index === 0 ? ' is-first' : '')}>
          <h3>{t(intent.title)}</h3>
          {index === 0 && <ol>{intent.steps.map(step => <li key={step}>{t(step)}</li>)}</ol>}
          <button type="button" className={index === 0 ? 'btn primary' : 'quiet'} onClick={() => go(intent)}>
            {t(intent.action)} <ArrowRight size={16} aria-hidden="true"/></button>
        </article>)}
      </div>
    </dialog>
  </>;
}
