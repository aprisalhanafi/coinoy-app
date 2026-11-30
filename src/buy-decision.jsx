import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowUp,Banknote,CalendarClock,CheckCircle2,CircleAlert,CreditCard,Hourglass,Keyboard,Mic,MicOff,Scale,ShieldCheck,Sparkles,Square,X} from 'lucide-react';
import {buyDecision,debtRatioLimit} from '../domain/buy-decision.js';
import {balances} from '../domain/preview/ledger.js';
import {useFinance} from './daily/use-finance.js';
import {useDictation} from './dictation.js';
import {useCopy} from './i18n.jsx';
import {ChoicePills,Heading,MoneyRows,Notice,Num,TextField} from './ui.jsx';
import './ai-intake.css';
import './buy-decision.css';

const storyLimit=600;

const verdicts={
  cash:{Icon:Banknote,title:'Beli tunai',lede:'Uangnya sudah ada dan dana daruratmu tetap aman.'},
  credit:{Icon:CreditCard,title:'Ambil cicilan',lede:'Cicilan lebih masuk akal untuk kondisimu sekarang.'},
  wait:{Icon:Hourglass,title:'Tunda dulu',lede:'Belum aman dibeli sekarang, baik tunai maupun cicil.'},
};
const reasonCopy={
  'cash-ready':'Uang siap pakai cukup untuk membayar {amount} sekaligus.',
  'saves-interest':'Bayar tunai menghemat {amount} bunga dan biaya cicilan.',
  'emergency-kept':'Dana darurat tetap {amount}, tidak terpakai.',
  'zero-cost':'Cicilannya 0% tanpa biaya, jadi totalnya sama dengan harga tunai.',
  'keep-cash':'Uang {amount} tetap di rekening untuk berjaga-jaga.',
  'cash-drains':'Bayar tunai membuat dana darurat tinggal {amount}, di bawah target {target}.',
  'cash-short':'Uang siap pakai masih kurang {amount} untuk bayar tunai.',
  'installment-fits':'Cicilan {amount} per bulan masih muat; sisa uang bulananmu jadi {left}.',
  'ratio-ok':'Total cicilan {ratio} dari pemasukan, masih di bawah batas aman 30%.',
  'credit-costs':'Cicilan membuatmu membayar {amount} lebih mahal dari harga tunai.',
  'upfront-short':'Uang muka dan biaya awal cicilan masih kurang {amount}.',
  'installment-over':'Cicilan {amount} per bulan melebihi sisa uang bulananmu sebesar {over}.',
  'ratio-over':'Total cicilan {ratio} dari pemasukan, di atas batas aman 30%.',
  'save-months':'Dengan sisa uang bulanan sekarang, kekurangannya terkumpul dalam sekitar {months} bulan.',
  'no-room':'Sisa uang bulananmu belum ada, jadi kekurangannya belum bisa ditabung.',
};
const reasonTone={'cash-ready':'good','saves-interest':'good','emergency-kept':'good','zero-cost':'good','keep-cash':'good',
  'installment-fits':'good','ratio-ok':'good','save-months':'info'};
const offerModes=[{value:'none',label:'Tunai saja'},{value:'monthly',label:'Ada cicilan per bulan'},{value:'rate',label:'Ada bunga flat'}];
const blank={item:'',price:null,fees:0,cash:null,mode:'monthly',down:0,months:12,monthly:null,rate:null,admin:0};

// Reads a short story ("iPhone 20 juta, cicilan 0% 12 bulan") with the AI guide and fills the fields it found.
// Same composer as Isi dengan AI: typing or dictation, Ctrl + Enter, and the same privacy note.
function StoryFill({request,space,onFill}) {
  const {t,language,number}=useCopy();
  const [story,setStory]=useState('');
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const form=useRef(null);
  const field=useRef(null);
  // Grows with the text (like Isi dengan AI) so a longer story stays readable without scrolling inside the box.
  useLayoutEffect(()=>{
    const area=field.current;
    if(!area)return;
    if(!story){area.style.height='';return;}
    if(area.scrollHeight>area.clientHeight+1)area.style.height=Math.min(area.scrollHeight+2,420)+'px';
  },[story]);
  const dictation=useDictation({language,onFinal:phrase=>setStory(old=>((old.trimEnd()?old.trimEnd()+' ':'')+phrase).slice(0,storyLimit))});
  async function read(event) {
    event.preventDefault();
    dictation.stop();
    if(!story.trim()||busy)return;
    setBusy(true);setProblem('');
    try {
      const result=await request('/api/ai-guide',space,{method:'POST',body:{story,task:'purchase'}});
      const found=Object.fromEntries((result.facts??[]).filter(fact=>fact.amount!=null).map(fact=>[fact.kind,fact]));
      if(!Object.keys(found).length)setProblem('AI belum menemukan harga atau cicilan. Coba sebut harganya, misalnya "HP 8 juta".');
      else onFill(found);
    } catch(error) {setProblem(error.message);}
    finally {setBusy(false);}
  }
  return <form className="ai-composer buy-story" onSubmit={read} ref={form}>
    <fieldset disabled={busy} aria-busy={busy}>
      <div className="ai-box" data-listening={dictation.listening||undefined}>
        <label className="ai-box-label" htmlFor="buy-story"><Sparkles size={16} aria-hidden="true"/>{t('Ceritakan saja, AI yang mengisi')}</label>
        <textarea id="buy-story" ref={field} rows={5} maxLength={storyLimit} value={story} onChange={event=>setStory(event.target.value)}
          placeholder={t(dictation.listening?'Silakan bicara…':'Misalnya: mau beli HP 15 juta, ada cicilan 0% 12 bulan, admin 200 ribu.')}
          onKeyDown={event=>{if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();form.current?.requestSubmit();}}}/>
        {dictation.listening&&<p className="ai-interim" aria-live="polite">{dictation.interim||t('Mendengarkan…')}</p>}
        <div className="ai-box-bar">
          <div className="ai-box-tools">
            {dictation.supported&&<button type="button" className="ai-mic" data-active={dictation.listening||undefined} onClick={dictation.toggle}
              aria-pressed={dictation.listening} aria-label={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}
              title={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}>
              {dictation.listening?<Square size={14} fill="currentColor" aria-hidden="true"/>:<Mic size={18} aria-hidden="true"/>}
              {dictation.listening&&<span className="ai-wave" aria-hidden="true"><i/><i/><i/><i/></span>}
              <span className="ai-mic-label">{t(dictation.listening?'Berhenti':'Dikte')}</span>
            </button>}
            {story&&<button type="button" className="ai-tool" onClick={()=>setStory('')} aria-label={t('Hapus teks')} title={t('Hapus teks')}>
              <X size={16} aria-hidden="true"/></button>}
            <span className="ai-count" aria-live="off">{number(story.length)}/{number(storyLimit)}</span>
          </div>
          <div className="ai-box-tools">
            <span className="ai-hint"><Keyboard size={14} aria-hidden="true"/>Ctrl + Enter</span>
            <button type="submit" className="btn primary ai-send" disabled={!story.trim()||busy} aria-label={t(busy?'Sedang membaca…':'Isi dari cerita')}>
              <span>{t(busy?'Sedang membaca…':'Isi dari cerita')}</span><ArrowUp size={18} strokeWidth={2.2} aria-hidden="true"/>
            </button>
          </div>
        </div>
      </div>
      {dictation.error&&<p className="ai-mic-error" role="status"><MicOff size={15} aria-hidden="true"/>{t(dictation.error)}</p>}
    </fieldset>
    {problem&&<Notice tone="error">{t(problem)}</Notice>}
    <p className="ai-privacy"><ShieldCheck size={15} aria-hidden="true"/>
      {t('Teks dikirim ke Workers AI saat kamu menekan Isi dari cerita. Hindari menulis PIN, OTP, dan nomor rekening.')}
      {dictation.supported&&' '+t('Dikte memakai layanan suara bawaan browser.')}</p>
  </form>;
}

function Verdict({result,item}) {
  const {t,money,percent}=useCopy();
  const {Icon,title,lede}=verdicts[result.verdict];
  const format=values=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,
    key==='ratio'?percent(value):key==='months'?value:money(value)]));
  return <section className="buy-verdict" data-verdict={result.verdict} aria-live="polite">
    <div className="buy-verdict-head">
      <span className="buy-verdict-icon"><Icon size={22} aria-hidden="true"/></span>
      <div>
        <p className="buy-verdict-kicker">{item?t('Saran untuk {item}',{item}):t('Saran Coinoy')}</p>
        <h2>{t(title)}</h2>
        <p>{t(lede)}</p>
      </div>
    </div>
    <ul className="buy-reasons">{result.reasons.map(reason=>{
      const tone=reasonTone[reason.id]??'warn';
      const Mark=tone==='good'?CheckCircle2:tone==='info'?CalendarClock:CircleAlert;
      return <li key={reason.id} data-tone={tone}><Mark size={16} aria-hidden="true"/>{t(reasonCopy[reason.id],format(reason.values))}</li>;
    })}</ul>
  </section>;
}

// Before there is advice: the three outcomes it can give, and which inputs are still missing.
function Waiting({steps}) {
  const {t}=useCopy();
  return <section className="buy-empty" aria-live="polite">
    <span className="buy-empty-icon"><Scale size={22} aria-hidden="true"/></span>
    <h2>{t('Sarannya muncul di sini')}</h2>
    <p>{t('Coinoy memilih salah satu dari tiga saran ini, lengkap dengan alasannya.')}</p>
    <ul className="buy-outcomes">{Object.entries(verdicts).map(([id,{Icon,title}])=><li key={id} data-verdict={id}>
      <Icon size={16} aria-hidden="true"/>{t(title)}</li>)}</ul>
    <ol className="buy-steps">{steps.map(([done,label])=><li key={label} data-done={done||undefined}>
      {done?<CheckCircle2 size={16} aria-hidden="true"/>:<span className="buy-step-dot" aria-hidden="true"/>}{t(label)}
    </li>)}</ol>
  </section>;
}

function Compare({result}) {
  const {t,money}=useCopy();
  const {cash,credit}=result;
  return <div className="buy-compare">
    <section data-chosen={result.verdict==='cash'}>
      <h3><Banknote size={17} aria-hidden="true"/>{t('Tunai')}</h3>
      <MoneyRows items={[
        {label:'Bayar sekali',value:money(cash.needed)},
        {label:'Dana darurat setelahnya',value:money(cash.emergencyAfter)},
        ...(cash.gap>0?[{label:'Kurang',value:money(cash.gap),negative:true}]:[]),
      ]}/>
    </section>
    {credit&&<section data-chosen={result.verdict==='credit'}>
      <h3><CreditCard size={17} aria-hidden="true"/>{t('Cicilan')}</h3>
      <MoneyRows items={[
        {label:'Bayar di awal',value:money(credit.upfrontNeeded)},
        {label:'Cicilan per bulan',detail:t('{n} bulan',{n:credit.months}),value:money(credit.monthly)},
        {label:'Total dibayar',value:money(credit.total+credit.fees)},
        {label:'Lebih mahal dari tunai',value:money(Math.max(0,credit.extra))},
        ...(credit.left!==null?[{label:'Sisa uang bulanan setelah cicilan',value:money(credit.left),negative:credit.left<0}]:[]),
      ]}/>
    </section>}
  </div>;
}

export function BuyDecisionPage({s,request,session}) {
  const {t,money}=useCopy();
  const remote=useFinance(request,'/api/personal-ledger',session.space);
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const ledger=remote.data?.state?.ledger;
  const emergencyBalance=s.emergencyBalance??0;
  // Recorded account balances minus what is already set aside as the emergency fund.
  // An account below zero means its starting balance was never filled in, so the total cannot be trusted as cash.
  const {recordedCash,unreliable}=useMemo(()=>{
    if(!ledger?.accounts?.length)return {recordedCash:null,unreliable:false};
    const rows=balances(ledger);
    if(rows.some(row=>row.rupiah<0))return {recordedCash:null,unreliable:true};
    const total=rows.reduce((sum,row)=>sum+row.rupiah,0);
    return {recordedCash:Math.max(0,Math.round(total-emergencyBalance)),unreliable:false};
  },[ledger,emergencyBalance]);
  const cash=draft.cash??recordedCash;
  const offer=draft.mode==='none'?null:{down:draft.down??0,months:draft.months,admin:draft.admin??0,
    ...(draft.mode==='monthly'?{monthly:draft.monthly}:{rate:draft.rate??0})};
  const offerReady=!offer||(Number.isInteger(offer.months)&&offer.months>0&&(draft.mode==='rate'?draft.rate!=null:draft.monthly>0));
  const result=draft.price>0&&cash!=null&&offerReady?buyDecision({
    price:draft.price,fees:draft.fees??0,cash,income:s.income,available:s.available,debt:s.debt,
    emergency:{balance:emergencyBalance,target:s.targets?.emergency??0},
  },offer):null;
  const invalidOffer=offer&&offerReady&&draft.price>0&&!result?.credit;
  function fill(found) {
    setDraft(old=>({...old,
      ...(found.price?{price:found.price.amount,item:found.price.label||old.item}:{}),
      ...(found.down?{down:found.down.amount}:{}),
      ...(found.fees?{admin:found.fees.amount}:{}),
      ...(found.term?{months:Math.round(found.term.amount)}:{}),
      ...(found.payment?{monthly:found.payment.amount,mode:'monthly'}:found.term?{}:{}),
    }));
  }
  return <div className="buy-decision journey-home">
    <Heading title="Tunai atau cicil?" description="Masukkan barang yang mau dibeli. Coinoy membandingkan bayar tunai dengan cicilan memakai pemasukan, sisa bulanan, dan dana daruratmu."/>
    <div className="buy-layout">
      <div className="buy-form panel">
        {session.ai&&<StoryFill request={request} space={session.space} onFill={fill}/>}
        <div className="preview-fields">
          <TextField label="Barang" value={draft.item} onChange={value=>set('item',value)} maxLength={60} placeholder="HP, motor, laptop…"/>
          <Num label="Harga tunai" value={draft.price} onChange={value=>set('price',value)} example={15000000}/>
          <Num label="Uang siap pakai" value={cash} onChange={value=>set('cash',value)}
            hint={draft.cash==null&&recordedCash!=null?'Dari saldo rekening tercatat, di luar dana darurat.':
              unreliable&&draft.cash==null?'Saldo rekening tercatat masih minus karena saldo awalnya belum diisi. Ketik uang yang siap dipakai.':
              'Tabungan yang boleh dipakai, di luar dana darurat.'}/>
          <Num label="Biaya lain (opsional)" value={draft.fees} onChange={value=>set('fees',value)} example={0}/>
        </div>
        <ChoicePills label="Penawaran cicilan" value={draft.mode} onChange={value=>set('mode',value)} items={offerModes}/>
        {draft.mode!=='none'&&<div className="preview-fields">
          <Num label="Uang muka (DP)" value={draft.down} onChange={value=>set('down',value)} example={0}/>
          <Num label="Tenor" value={draft.months} onChange={value=>set('months',value)} unit={t('bulan')} example={12}/>
          {draft.mode==='monthly'?<Num label="Cicilan per bulan" value={draft.monthly} onChange={value=>set('monthly',value)} example={1300000}/>:
            <Num label="Bunga flat per tahun" value={draft.rate} onChange={value=>set('rate',value)} unit="%" integer={false} example={0}/>}
          <Num label="Biaya admin" value={draft.admin} onChange={value=>set('admin',value)} example={0}/>
        </div>}
        {invalidOffer&&<Notice tone="error">{t('Cek lagi angka cicilannya: uang muka harus di bawah harga dan total cicilan minimal sebesar sisa harga.')}</Notice>}
        <p className="buy-basis muted small"><ShieldCheck size={14} aria-hidden="true"/>{t('Dihitung dari rencanamu: sisa bulanan {room}, dana darurat {fund} dari target {target}, batas cicilan {limit} dari pemasukan.',{
          room:s.available==null?'—':money(s.available),fund:money(emergencyBalance),target:s.targets?.emergency?money(s.targets.emergency):'—',
          limit:Math.round(debtRatioLimit*100)+'%'})}</p>
      </div>
      <div className="buy-result">
        {result?<><Verdict result={result} item={draft.item.trim()}/><Compare result={result}/></>:
          <Waiting steps={[[draft.price>0,'Harga tunai'],[cash!=null,'Uang siap pakai'],[draft.mode==='none'||offerReady,'Penawaran cicilan (opsional)']]}/>}
      </div>
    </div>
  </div>;
}
