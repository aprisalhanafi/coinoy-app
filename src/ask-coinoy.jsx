import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Check,Mic,Square,Tags,Wallet,X} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {useDictation} from './dictation.js';
import {FinanceChat} from './finance-chat.jsx';
import {LedgerAccount,LedgerCategory,NativeAmount} from './preview/shared.jsx';
import {Details,RequestNotice,Skeleton} from './ui.jsx';
import {useFinance} from './daily/use-finance.js';
import {track} from './usage.js';
import './ask-coinoy.css';

const examples=['Catat kopi 25rb pakai Jago','Pindahkan semua Grab ke Transportasi','Bisa nggak aku beli HP 4 juta tanggal 20?'];

export function LedgerChatDraft({request,space,message,onClose}) {
  const {t,money,signed,day}=useCopy();
  const remote=useFinance(request,'/api/personal-ledger',space);
  const [draft,setDraft]=useState(null);
  const [failed,setFailed]=useState(null);
  const [retry,setRetry]=useState(0);
  const [done,setDone]=useState('');
  const savedMessage=useRef('');
  const region=useRef(null);
  useEffect(()=>region.current?.focus(),[]);
  useEffect(()=>{
    const controller=new AbortController();
    request('/api/ask-coinoy',space,{method:'POST',body:{text:message},signal:controller.signal}).then(value=>{
      if(!controller.signal.aborted)setDraft(value.draft);
    }).catch(error=>{if(!controller.signal.aborted)setFailed(error);});
    return ()=>controller.abort();
  },[request,space,message,retry]);
  async function apply(action,confirmation) {
    savedMessage.current=confirmation;
    const result=await remote.send({action,revision:remote.data.revision,requestId:crypto.randomUUID()},(_previous,next)=>next);
    if(result)setDone(confirmation);
  }
  return <section className="ai-review" aria-label={t('Tinjau draf')} ref={region} tabIndex={-1}>
    <button type="button" className="quiet" disabled={remote.busy&&Boolean(remote.data)} onClick={onClose}>{t('Kembali ke chat')}</button>
    {failed&&<RequestNotice error={failed}><button type="button" className="quiet" onClick={()=>{setFailed(null);setRetry(old=>old+1);}}>
      {t('Coba lagi')}</button></RequestNotice>}
    {remote.error&&<RequestNotice error={remote.error}><button type="button" className="quiet" onClick={async()=>{
      if(remote.retry){if(await remote.retry())setDone(savedMessage.current);}else await remote.load();
    }}>{t(remote.retry?'Coba simpan lagi':'Muat ulang')}</button></RequestNotice>}
    {done?<p role="status">{t(done)}</p>:draft&&remote.data?
      <Draft {...{draft,t,money,signed,day,apply}} ledger={remote.data.state.ledger} today={remote.data.today}
        busy={remote.blocked} cancel={onClose}/>:!failed&&!remote.error&&<Skeleton label="Menyiapkan draf…" layout="compact"/>}
  </section>;
}

// One sentence, typed or spoken, becomes a draft. Nothing is saved until the person presses Simpan.
export function AskCoinoy({ledger,today,ask,mutate,busy,chat,transcribe}) {
  const {t}=useCopy();
  return <section className="ask-coinoy">
    {chat?<FinanceChat topic="transactions" title="Tanya Coinoy soal transaksi" send={chat} transcribe={transcribe}/>:<h2>{t('Tanya Coinoy')}</h2>}
    {chat?<Details title="Siapkan draf transaksi atau kategori" icon={Tags}>
      <DraftComposer {...{ledger,today,ask,mutate,busy,transcribe}}/>
    </Details>:<DraftComposer {...{ledger,today,ask,mutate,busy,transcribe}}/>}
  </section>;
}

function DraftComposer({ledger,today,ask,mutate,busy,transcribe}) {
  const {t,money,signed,day}=useCopy();
  const [text,setText]=useState('');
  const [draft,setDraft]=useState(null);
  const [error,setError]=useState('');
  const [waiting,setWaiting]=useState(false);
  const [done,setDone]=useState('');
  const field=useRef(null);
  const dictation=useDictation({transcribe,onFinal:phrase=>setText(old=>((old?old+' ':'')+phrase).slice(0,240))});
  async function submit(value=text) {
    const sentence=value.trim();
    if(!sentence||waiting||dictation.busy)return;
    dictation.stop();
    setWaiting(true);setError('');setDraft(null);setDone('');
    track('ask.send');
    try {
      const result=await ask(sentence);
      setDraft(result.draft);
    } catch(problem) {setError(problem.message);}
    finally {setWaiting(false);}
  }
  function close(message='') {
    setDraft(null);setDone(message);
    if(message)setText('');
    field.current?.focus({preventScroll:true});
  }
  function cancel() {track('ask.cancel');close();}
  async function apply(action,message) {
    if(await mutate(action)) {track('ask.apply');close(message);}
  }
  return <div className="ask-coinoy-draft-composer">
    <form className="ask-coinoy-form" aria-busy={waiting} onSubmit={event=>{event.preventDefault();void submit();}}>
      <input ref={field} value={text} maxLength={240} onChange={event=>{setText(event.target.value);setDone('');}} readOnly={waiting}
        aria-label={t('Yang mau kamu lakukan')} placeholder={t('Contoh: catat kopi 25rb pakai Jago')}/>
      {dictation.supported&&<button type="button" className="ai-mic" data-active={dictation.listening||undefined} onClick={dictation.toggle}
        disabled={waiting||dictation.busy&&!dictation.listening} aria-pressed={dictation.listening} aria-label={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}>
        {dictation.listening?<Square size={14} fill="currentColor" aria-hidden="true"/>:<Mic size={18} aria-hidden="true"/>}
        {dictation.listening&&<span className="ai-wave" aria-hidden="true"><i/><i/><i/><i/></span>}</button>}
      <button type="submit" className="btn primary" disabled={waiting||dictation.busy||!text.trim()}>{t(waiting?'Membaca…':'Buat draf')}</button>
    </form>
    {dictation.phase==='transcribing'&&<p className="muted small" role="status">{t('Menyalin rekaman…')}</p>}
    {dictation.error&&<p className="negative small">{t(dictation.error)}</p>}
    {!text.trim()&&!draft&&<div className="ask-coinoy-examples" role="group" aria-label={t('Contoh permintaan')}>
      {examples.map(example=><button key={example} type="button" onClick={()=>{setText(t(example));void submit(t(example));}}>{t(example)}</button>)}
    </div>}
    {error&&<p className="negative small" role="alert">{t(error)}</p>}
    {done&&<p className="ask-coinoy-done" role="status"><Check size={16} aria-hidden="true"/>{t(done)}</p>}
    {draft&&<Draft {...{draft,ledger,today,busy,apply,cancel,t,money,signed,day}}/>}
  </div>;
}

function Draft({draft,ledger,today,busy,apply,cancel,t,money,signed,day}) {
  const [row,setRow]=useState(draft.transaction??null);
  const category=id=>t(ledger.categories.find(item=>item.id===id)?.name??'');
  if(draft.intent==='record'&&row) {
    const account=ledger.accounts.find(item=>item.id===row.account);
    const ready=row.amount>0&&account;
    return <div className="ask-coinoy-draft" role="group" aria-label={t('Draf transaksi')}>
      <p className="ask-coinoy-summary"><strong>{row.amount>0?signed(row.amount*(row.kind==='expense'?-1:1)):t('Jumlah belum terbaca')}</strong>
        {' · '}{row.label} · {account?t(account.name):t('Pilih rekening')} · {category(row.category)} · {day(row.date)}</p>
      <div className="ask-coinoy-fields">
        {!(row.amount>0)&&<NativeAmount label="Jumlah" currency={account?.currency??'IDR'} value={row.amount} onChange={amount=>setRow({...row,amount})}/>}
        <LedgerAccount ledger={ledger} value={row.account} onChange={value=>setRow({...row,account:value})}/>
        {row.kind!=='transfer'&&<LedgerCategory ledger={ledger} value={row.category} onChange={value=>setRow({...row,category:value})}/>}
      </div>
      <div className="ask-coinoy-actions">
        <button type="button" className="btn primary" disabled={busy||!ready} onClick={()=>void apply({type:'transaction',...row,
          amount:Math.round(row.amount),tags:'',note:''},'Transaksi tersimpan.')}>{t('Simpan transaksi')}</button>
        <button type="button" className="quiet" onClick={cancel}><X size={16} aria-hidden="true"/>{t('Batal')}</button>
      </div>
    </div>;
  }
  if(draft.intent==='recategorize') {
    const rows=ledger.transactions.filter(item=>draft.ids.includes(item.id));
    return <div className="ask-coinoy-draft" role="group" aria-label={t('Draf pindah kategori')}>
      <p className="ask-coinoy-summary"><Tags size={16} aria-hidden="true"/>
        {rows.length?t('Pindahkan {count} transaksi "{match}" ke {category}',{count:rows.length,match:draft.match,category:category(draft.category)})
          :t('Belum ada transaksi "{match}" yang perlu dipindah. Transaksi berikutnya akan masuk ke {category}.',{match:draft.match,category:category(draft.category)})}</p>
      {rows.length>0&&<ul className="ask-coinoy-rows">{rows.slice(0,5).map(item=><li key={item.id}>
        <span>{item.label}</span><small>{day(item.date)} · {money(item.amount)}</small></li>)}
        {rows.length>5&&<li><small>{t('dan {count} lainnya',{count:rows.length-5})}</small></li>}</ul>}
      <div className="ask-coinoy-actions">
        <button type="button" className="btn primary" disabled={busy} onClick={()=>void apply(rows.length?{type:'transaction-category',ids:draft.ids,
          category:draft.category,rule:draft.match}:{type:'rule',match:draft.match,category:draft.category},rows.length?'Kategori dipindah dan diingat untuk berikutnya.':'Aturan kategori tersimpan.')}>
          {t(rows.length?'Pindahkan':'Simpan aturan')}</button>
        <button type="button" className="quiet" onClick={cancel}><X size={16} aria-hidden="true"/>{t('Batal')}</button>
      </div>
    </div>;
  }
  if(draft.intent==='afford')return <div className="ask-coinoy-draft" role="group" aria-label={t('Cek pembelian')}>
    <p className="ask-coinoy-summary"><Wallet size={16} aria-hidden="true"/>
      {draft.amount?t('Cek {amount} untuk {label} pada {date} di kalender kas',{amount:money(draft.amount),label:draft.label,date:day(draft.date)})
        :t('Sebutkan harganya, misalnya "bisa nggak beli HP 4 juta tanggal 20?"')}</p>
    <div className="ask-coinoy-actions">
      {draft.amount>0&&<button type="button" className="btn primary" onClick={()=>{
        track('ask.apply');
        dispatchEvent(new CustomEvent('coinoy:purchase',{detail:{label:draft.label,amount:draft.amount,date:draft.date<today?today:draft.date,autoCheck:true}}));
      }}>{t('Cek sekarang')} <ArrowRight size={16} aria-hidden="true"/></button>}
      <button type="button" className="quiet" onClick={cancel}><X size={16} aria-hidden="true"/>{t('Batal')}</button>
    </div>
  </div>;
  return <div className="ask-coinoy-draft" role="status">
    <p className="ask-coinoy-summary">{t(draft.reason??'Coinoy belum paham permintaan ini.')}</p>
    <div className="ask-coinoy-actions"><button type="button" className="quiet" onClick={cancel}>{t('Tutup')}</button></div>
  </div>;
}
