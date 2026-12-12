import {useState} from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import {readCashQuestion} from '../../domain/cash-question.js';
import {budgetView} from '../../domain/preview/planning.js';
import {previewActions} from '../../domain/preview/model.js';
import {useCopy} from '../i18n.jsx';
import {Notice,Panel,TextField} from '../ui.jsx';
import {Choice,NamedForm,OutputRows,linkTo} from './shared.jsx';
import {TransactionForm} from './ledger.jsx';

export function Recommended({items,mutate,busy,dismiss=true}) {
  const {t,money}=useCopy();
  if(!items.length) return <p className="muted">{t('Belum ada tindakan yang membutuhkan perhatian di sini.')}</p>;
  return <ul className="preview-recommendations">{items.map(action=><li key={action.id}>
    <div><strong>{t(action.heading)}</strong><p>{t(action.detail)}{action.date?' · '+action.date:''}</p></div>
    <strong className={action.tone==='danger'?'negative':undefined}>{money(action.money)}</strong>
    <div className="preview-actions">
      <a className="preview-inline-link" href={linkTo(action.route)}>{t('Lihat opsi')}<ArrowRight size={15} aria-hidden="true"/></a>
      {dismiss&&<button type="button" className="quiet" disabled={busy} onClick={()=>void mutate({type:'dismiss',key:action.id})}>{t('Tunda 7 hari')}</button>}
    </div>
  </li>)}</ul>;
}

function understand(raw,state,today) {
  const question=raw.trim().toLowerCase();
  if (/\b(catat|log|record)\b/.test(question)) {
    const value=readCashQuestion(question,today);
    if(value.date>today) throw new RangeError('Tanggal ini masih di depan. Gunakan kalender untuk menjadwalkannya.');
    return {kind:'transaction',initial:{...value,kind:/\b(gaji|masuk|income)\b/.test(question)?'income':'expense'}};
  }
  if (/\b(beli|pay|buy|bayar)\b/.test(question)&&!/(kpr|mobil listrik)/.test(question)) {
    return {kind:'purchase',...readCashQuestion(question,today)};
  }
  if(/\b(kpr|mobil|mortgage|car|kredit|credit)\b/.test(question)) {
    return {kind:'route',tab:'penawaran',message:'Bandingkan biaya awal, cicilan, dan total pembayaran sebelum memilih.'};
  }
  if(/\b(patungan|pasangan|split|couple|partner)\b/.test(question)) {
    return {kind:'route',tab:'bersama',message:'Lihat bagian yang sudah disetujui dan kekurangan patungan.'};
  }
  if(/\b(gaji|payday|saldo|budget|anggaran|tabungan)\b/.test(question)) {
    const view=budgetView(state,today);
    return {kind:'budget',available:view.available,spent:view.actual.expense,committed:view.committed};
  }
  if(/\b(tagihan|langganan|bill|subscription)\b/.test(question)) {
    return {kind:'route',tab:'anggaran',message:'Cek kenaikan, trial, dan tanggal yang paling dekat.'};
  }
  return {kind:'priority'};
}

export function Assistant({state,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [question,setQuestion]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(null),[edit,setEdit]=useState(false);
  const [scope,setScope]=useState('all');
  const actions=previewActions(state,today);
  function run(value) {
    setError(null);setEdit(false);setQuestion(value);
    try {setResult(understand(value,state,today));}
    catch(issue) {setError(issue.message);setResult(null);}
  }
  return <div className="preview-split">
    <Panel title="Tanya Coinoy" description="Asisten uji memakai aturan dan angka yang bisa dilihat. Periksa draf sebelum menyimpan.">
      <NamedForm onSubmit={()=>run(question)}>
        <TextField label="Apa yang ingin kamu cek?" value={question} onChange={setQuestion}
          placeholder="Contoh: bisa beli Rp750.000 besok?" maxLength={180}/>
        <button className="btn primary" type="submit" disabled={!question.trim()}><Sparkles size={16} aria-hidden="true"/>{t('Tanya Coinoy')}</button>
      </NamedForm>
      <div className="preview-actions prompt-examples">{['Berapa sisa gaji ini?','Bisa beli Rp750.000 besok?','Catat makan Rp50.000 hari ini','Bandingkan KPR dan mobil listrik']
        .map(sample=><button key={sample} className="quiet" type="button" onClick={()=>run(sample)}>{t(sample)}</button>)}</div>
      {error&&<Notice tone="error">{error}</Notice>}
      {result&&<div className="preview-review" aria-live="polite">
        {result.kind==='purchase'&&<>
          <h3>{t('Draf uji pengeluaran')}</h3><p>{money(result.amount)} · {result.date}</p>
          <a className="btn secondary" href={linkTo('kalender')+'?amount='+result.amount+'&date='+result.date}>{t('Hitung di kalender kas')}</a>
        </>}
        {result.kind==='transaction'&&<>
          <h3>{t('Draf transaksi')}</h3><p>{money(result.initial.amount)} · {result.initial.date}</p>
          {!edit?<button className="btn secondary" type="button" onClick={()=>setEdit(true)}>{t('Tinjau draf transaksi')}</button>:
            <TransactionForm ledger={state.ledger} initial={result.initial} {...{today,mutate,busy}} onDone={()=>{setEdit(false);setResult(null);}}/>}
        </>}
        {result.kind==='budget'&&<>
          <OutputRows items={[
            ['Sisa untuk dialokasikan',money(result.available)],['Anggaran siklus',money(result.committed)],['Pengeluaran tercatat',money(result.spent)],
          ]}/>
          <a className="preview-inline-link" href={linkTo('tujuan')}>{t('Buka pembagian gaji')}<ArrowRight size={16} aria-hidden="true"/></a>
        </>}
        {result.kind==='route'&&<><p>{t(result.message)}</p><a className="preview-inline-link" href={linkTo(result.tab)}>{t('Lihat opsi')}<ArrowRight size={16} aria-hidden="true"/></a></>}
        {result.kind==='priority'&&<Recommended items={actions.slice(0,1)} {...{mutate,busy}} dismiss={false}/>}
      </div>}
    </Panel>
    <Panel title="Saran dari aktivitas" description="Jumlah dan tanggal berasal dari tagihan, anggaran, atau target yang terlihat.">
      <Choice label="Lihat saran tentang" value={scope} onChange={setScope} items={[
        {value:'all',label:'Semua'},{value:'anggaran',label:'Anggaran dan tagihan'},
        {value:'tujuan',label:'Tujuan dan gajian'},{value:'bersama',label:'Patungan'},
      ]}/>
      <Recommended items={actions.filter(row=>scope==='all'||row.route===scope)} {...{mutate,busy}}/>
    </Panel>
  </div>;
}
