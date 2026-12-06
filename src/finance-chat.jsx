import {createContext,useContext,useEffect,useId,useRef,useState} from 'react';
import {ArrowUp,ArrowUpRight,Mic,Plus,Search,Sparkles,Square} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {useDictation} from './dictation.js';
import {RequestNotice} from './feedback.jsx';
import {useFinance} from './daily/use-finance.js';
import {BalanceCheck} from './balance-check.jsx';
import {NativeAmount} from './preview/shared.jsx';
import './finance-chat.css';

const starters={
  general:['Gue mau beli barang. Mending tunai atau cicil?','Pengeluaran mana yang bisa gue kurangi?','Catat satu transaksi yang baru terjadi.'],
  planning:['Ke mana sisa uang bulanan sebaiknya gue bagi?','Apa bedanya rencana tabungan dan uang yang sudah gue setor?'],
  purchase:['Gue mau beli HP. Kapan lebih masuk akal bayar tunai?','Gimana bandingin cicilan 0% kalau ada biaya admin?'],
  spending:['Pos mana yang perlu gue lihat dulu?','Gimana cara baca sisa anggaran bulan ini?'],
  transactions:['Dari mana uang gue paling banyak keluar?','Pindah uang ke tabungan sendiri masuk ke mana?'],
  cash:['Cukup nggak uang gue sampai gajian berikutnya?','Kalau ada tagihan mendadak, ceknya gimana?'],
};

export const ChatBalanceContext=createContext(null);

function CashEvidence({check}) {
  const {t,money,day}=useCopy();
  const lines=check.source==='emergency'?[
    ['Dana darurat tercatat',check.emergencyBalance==null?'—':money(check.emergencyBalance)],
    ...(check.emergencyTarget!=null?[['Target dana darurat',money(check.emergencyTarget)]]:[]),
  ]:[
    [check.source==='accounts'?'Saldo rekening kas':'Saldo kalender kas',Number.isFinite(check.amount)?money(check.amount):'—'],
    ...(check.price!=null?[['Harga dari pesanmu',money(check.price)]]:[]),
    ...(check.savingsOutsideCash>0?[['Tabungan di luar kas',money(check.savingsOutsideCash)]]:[]),
    ...(check.emergencyBalance!=null?[['Dana darurat tercatat',money(check.emergencyBalance)]]:[]),
    ...(check.shortfall>0?[['Selisih dari harga',money(check.shortfall)]]:[]),
    ...(Number.isFinite(check.limit)?[['Batas belanja hari ini',money(check.limit)]]:[]),
  ];
  return <div className="finance-chat-cash">
    <dl>{lines.map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
    {check.date&&<small>{t('Saldo dicek {date}',{date:day(check.date)})}</small>}
    {check.needsSchedule&&<a className="action-link" href="#keputusan/kalender/jadwal">{t('Cek kalender kas')} <ArrowUpRight size={14} aria-hidden="true"/></a>}
  </div>;
}

function SavingScenario({scenario}) {
  const {t,money}=useCopy();
  if(!scenario)return null;
  const {kind,usesKnownBalance}=scenario;
  return <section className="finance-chat-scenario" aria-label={t('Skenario menabung')}>
    <strong>{t('Skenario menabung')}</strong>
    {kind==='options'?<dl>
      <div><dt>{t('Target 6 bulan')}</dt><dd>{t('{amount} per bulan',{amount:money(scenario.six)})}</dd></div>
      <div><dt>{t('Target 12 bulan')}</dt><dd>{t('{amount} per bulan',{amount:money(scenario.twelve)})}</dd></div>
    </dl>:<p>{t('{amount} per bulan → sekitar {months} bulan',{amount:money(scenario.monthly),months:scenario.months})}</p>}
    <small>{t(usesKnownBalance?'Dihitung dari selisih harga.':'Simulasi dari harga penuh, tanpa memakai saldo yang belum dipastikan.')}{' '}
      {kind==='remaining'&&t('Simulasi jika sisa setelah setoran rencana dialihkan ke pembelian ini.')}</small>
  </section>;
}

function ChatBalanceEditor({source,session,onSaved,onClose}) {
  const {t}=useCopy();
  const [value,setValue]=useState(null);
  const isAccounts=source==='accounts';
  const remote=useFinance(session.request,isAccounts?'/api/personal-ledger':'/api/cash-calendar',session.space);
  const data=remote.data;
  const heading=useId();
  const editor=useRef(null);
  useEffect(()=>editor.current?.focus(),[]);
  async function save(action) {
    if(!data)return false;
    const result=await remote.send({action,revision:data.revision,requestId:crypto.randomUUID()},(_previous,next)=>next);
    if(result)onSaved();
    return Boolean(result);
  }
  const accountLink=<a className="action-link" href="#harian/rekening">{t('Kelola rekening')} <ArrowUpRight size={14} aria-hidden="true"/></a>;
  return <section ref={editor} tabIndex={-1} className="finance-chat-balance" aria-labelledby={heading}>
    <div className="finance-chat-balance-heading"><h3 id={heading}>{t('Perbarui saldo')}</h3>
      <button type="button" className="quiet" disabled={remote.busy} onClick={onClose}>{t('Tutup')}</button>
    </div>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" disabled={remote.busy} onClick={async()=>{
        if(remote.retry){if(await remote.retry())onSaved();}else await remote.load();
      }}>{t(remote.retry?'Coba simpan lagi':'Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<p role="status">{t('Memuat saldo…')}</p>}
    {data&&(isAccounts||data.balanceSource==='accounts'||data.balanceSource==='accounts-unchecked')? <>
      {isAccounts&&data.state.ledger.accounts.some(account=>account.cash)&&<BalanceCheck ledger={data.state.ledger}
        today={data.today} mutate={save} busy={remote.blocked} all compact/>}
      {accountLink}
    </>:data&&<form onSubmit={event=>{
      event.preventDefault();
      if(value!=null&&!remote.blocked)void save({type:'settings',settings:{...data.calendar.settings,balance:value,balanceDate:data.today}});
    }}>
      <NativeAmount label="Saldo kas hari ini" currency="IDR" value={value} onChange={setValue}/>
      <div className="finance-chat-balance-actions">
        <button type="submit" className="btn primary" disabled={remote.blocked||value==null}>{t(remote.busy?'Menyimpan…':'Simpan dan cek lagi')}</button>
        {accountLink}
      </div>
    </form>}
  </section>;
}

function SourceLink({label,url}) {
  return <a href={url} target="_blank" rel="noreferrer">{label} <ArrowUpRight size={14} aria-hidden="true"/></a>;
}

function PublicResearch({result}) {
  const {t,money,day,locale}=useCopy();
  if(!result)return null;
  const {identity,offers,financing,catalogStatus,crypto,source}=result;
  return <section className="finance-chat-sources" aria-label={t('Sumber publik')}>
    <header><strong>{t('Sumber publik')}</strong><span>{t('Dicek {date}',{date:day(result.checkedOn)})}</span></header>
    {identity&&<p>{identity.label} · {t('Dirilis {year}',{year:identity.year})} <SourceLink label={identity.source} url={identity.url}/></p>}
    {catalogStatus==='no-exact-listing'&&<p>{t('Digimap tidak menampilkan harga untuk model persis ini.')}</p>}
    {catalogStatus==='unavailable'&&<p>{t('Katalog toko belum bisa dibaca saat ini.')}</p>}
    {offers?.length>0&&<ul>{offers.map(offer=><li key={offer.url}>
      <SourceLink label={offer.title+' · '+offer.source} url={offer.url}/>
      <span>{t('Mulai {price}',{price:money(offer.amount)})}{!offer.available?' · '+t('Stok kosong'):''}</span>
    </li>)}</ul>}
    {financing&&<div>
      <SourceLink label={financing.title} url={financing.url}/>
      {financing.zeroMonths?.length>0&&<p>{t('Iklan 0% untuk {months} bulan sampai {date}. Syarat dan persetujuan berlaku.',{
        months:financing.zeroMonths.join(', '),date:day(financing.expiry),
      })}</p>}
    </div>}
    {source&&<SourceLink label={source.title} url={source.url}/>}
    {crypto&&<p>{crypto.symbol} · {new Intl.NumberFormat(locale,{style:'currency',currency:'IDR',maximumFractionDigits:6}).format(crypto.amount)}</p>}
    {result.kind==='crypto'&&result.status==='unavailable'&&<p>{t('Harga terbaru dari CoinMarketCap belum bisa dimuat.')}</p>}
  </section>;
}

function Facts({context}) {
  const {t,money,day}=useCopy();
  if(!context)return null;
  const {recorded,monthlyRoom,through,cash}=context;
  const scale=recorded?Math.max(1,recorded.income,recorded.expenses):1;
  return <details className="finance-chat-facts">
    <summary>{t('Ringkasan akun untuk AI')}</summary>
    <dl>
      <div><dt>{t('Sisa bulanan dari rencana')}</dt><dd>{monthlyRoom===null?'—':money(monthlyRoom)}</dd></div>
      {Number.isFinite(cash)&&<div><dt>{t('Saldo untuk kalender kas')}</dt><dd>{money(cash)}</dd></div>}
      {recorded&&<>
        <div><dt>{t('Pemasukan tercatat')}</dt><dd>{money(recorded.income)}</dd>
          <meter className="finance-chat-income" min={0} max={scale} value={Math.max(0,recorded.income)} aria-hidden="true"/></div>
        <div><dt>{t('Pengeluaran tercatat')}</dt><dd>{money(recorded.expenses)}</dd>
          <meter className="finance-chat-expense" min={0} max={scale} value={Math.max(0,recorded.expenses)} aria-hidden="true"/></div>
      </>}
    </dl>
    <p>{recorded?t('Transaksi tercatat sampai {date}.',{date:day(through)}):t('Belum ada transaksi masuk atau keluar pada periode ini.')}</p>
  </details>;
}

function Quote({quote,monthlyRoom}) {
  const {t,money}=useCopy();
  const after=Number.isFinite(monthlyRoom)?monthlyRoom-quote.monthly:null;
  return <section className="finance-chat-quote" aria-label={t('Hitungan dari penawaranmu')}>
    <strong>{t('Hitungan dari penawaranmu')}</strong>
    <dl>
      <div><dt>{t('Harga tunai')}</dt><dd>{money(quote.price)}</dd></div>
      <div><dt>{t('Cicilan per bulan')}</dt><dd>{money(quote.monthly)}</dd></div>
      <div><dt>{t('Bayar di awal')}</dt><dd>{money(quote.upfront)}</dd></div>
      <div><dt>{t('Total dibayar')}</dt><dd>{money(quote.total)}</dd></div>
      {after!==null&&<div><dt>{t('Sisa rencana setelah cicilan')}</dt><dd>{money(after)}</dd></div>}
    </dl>
    <p>{t('Tenor {n} bulan. Biaya admin dihitung di awal jika disebut.',{n:quote.months})}</p>
    {(quote.admin===null||quote.down===null)&&<p>{t('Uang muka atau biaya yang belum disebut belum masuk hitungan.')}</p>}
  </section>;
}

function PurchaseComparison({decision,onOffer}) {
  const {t,money,day}=useCopy();
  const id=useId();
  const {price,cash,savings,credit,creditExample,monthly}=decision;
  return <section className="finance-chat-comparison" aria-labelledby={id}>
    <header><h3 id={id}>{t('Bandingkan cara beli')}</h3>{price!==null&&<strong>{money(price)}</strong>}</header>
    <section className="finance-chat-comparison-row">
      <h4>{t('Tunai sekarang')}</h4>
      <div>{cash.limit!==null?<p>{t('Kas yang bisa dipakai {amount}',{amount:money(cash.limit)})}</p>:
        <p>{t('Cek saldo, tagihan, dan cadangan kas.')}</p>}
      {cash.gap>0&&<small>{t('Kurang {amount} untuk bayar sekarang.',{amount:money(cash.gap)})}</small>}
      {cash.minimumGap>0&&<small>{t('Kurang setidaknya {amount} dari saldo tercatat.',{amount:money(cash.minimumGap)})}</small>}
      {cash.date&&<small>{t('Perkiraan paling awal {date}',{date:day(cash.date)})}</small>}
      {cash.limit===null&&<a className="action-link" href="#keputusan/kalender/jadwal">{t('Cek kalender kas')} <ArrowUpRight size={14} aria-hidden="true"/></a>}</div>
    </section>
    <section className="finance-chat-comparison-row">
      <h4>{t('Nabung dulu')}</h4>
      <div>{!savings?<p>{t('Target tabungan tersedia setelah harga diisi.')}</p>:
        savings.amount===0?<p>{t('Dana tunai untuk pembelian sudah cukup.')}</p>:<>
          {savings.months!==null&&<p>{t('{amount} per bulan → sekitar {months} bulan',{amount:money(savings.pace),months:savings.months})}</p>}
          {savings.paceGap>0&&<small>{t('Setoran ini melebihi ruang bulanan sebesar {amount}.',{amount:money(savings.paceGap)})}</small>}
          {savings.pace===0&&<p>{t('Rencana saat ini belum punya ruang untuk setoran tambahan.')}</p>}
          <dl className="finance-chat-comparison-targets">{savings.targets.map(target=><div key={target.months}>
            <dt>{t('Target {months} bulan',{months:target.months})}</dt><dd>{t('{amount} per bulan',{amount:money(target.monthly)})}</dd>
          </div>)}</dl>
          <small>{t(savings.basis==='full'?'Simulasi dari harga penuh.':'Simulasi dari sisa dana yang dibutuhkan.')}</small>
        </>}</div>
    </section>
    <section className="finance-chat-comparison-row">
      <h4>{t('Cicilan')}</h4>
      <div>{monthly.installmentCap!==null?<p>{t('Batas cicilan baru {amount} per bulan',{amount:money(monthly.installmentCap)})}</p>:
        monthly.available!==null?<p>{t('Sisa setelah setoran rencana {amount} per bulan',{amount:money(monthly.available)})}</p>:
          <p>{t('Isi penghasilan dan pengeluaran untuk menghitung batas cicilan.')}</p>}
      {credit?<>
        <small>{t('Bayar awal {upfront} · {term} bulan · total {total}',{upfront:money(credit.upfront),term:credit.months,total:money(credit.total)})}</small>
        <small>{t('Cicilan {amount} per bulan',{amount:money(credit.monthly)})}</small>
        {credit.extra>0&&<small>{t('Biaya di atas harga tunai {amount}',{amount:money(credit.extra)})}</small>}
        {credit.minimumIncome!==null&&<small>{t('Penghasilan bersih minimum {amount} per bulan',{amount:money(credit.minimumIncome)})}</small>}
        {credit.upfrontGap>0&&<small>{t('Biaya awal masih kurang {amount}.',{amount:money(credit.upfrontGap)})}</small>}
        {!credit.complete&&<small>{t('Perkiraan ini masih perlu konfirmasi DP dan biaya yang belum disebut.')}</small>}
      </>:<>
        {creditExample&&<small>{t('Ilustrasi 0% selama {months} bulan tanpa DP dan biaya menghasilkan {amount} per bulan.',{
          months:creditExample.months,amount:money(creditExample.monthly),
        })}</small>}
        <small>{t('Butuh penawaran untuk menghitung angsuran dan total bayar.')}</small>
      </>}
      {onOffer&&(!credit||!credit.complete)&&<button className="quiet" type="button" onClick={onOffer}>{t('Isi penawaran cicilan')}</button>}</div>
    </section>
  </section>;
}

const turnText=turn=>turn.role==='user'?turn.text:[turn.answer,...(turn.points??[]),turn.question].filter(Boolean).join('\n');
const quoteKey=quote=>quote&&JSON.stringify(quote);

const stages={
  received:'Membaca pertanyaan',
  context:'Mengecek ringkasan Coinoy',
  research:'Mengecek sumber publik',
  answer:'Menyusun jawaban',
};

export function FinanceChat({send,transcribe,topic='general',period,compare,title='Ngobrol dengan Coinoy',heading=false,
  contextLabel,initialText='',sessionMemory,sessionKey,action,handoff,onHandoffUsed}) {
  const {t,language,money}=useCopy();
  const balanceSession=useContext(ChatBalanceContext);
  const id=useId();
  const stored=sessionMemory?.current?.key===sessionKey?sessionMemory?.current:null;
  const [text,setText]=useState(handoff?.text??(stored?.text&&stored.text!==stored.seed?stored.text:initialText));
  const [turns,setTurns]=useState(stored?.turns??[]);
  const [inFlight,setInFlight]=useState('');
  const [editingBalance,setEditingBalance]=useState(false);
  const [rechecking,setRechecking]=useState(false);
  const [error,setError]=useState(null);
  const [stage,setStage]=useState('');
  const log=useRef(null);
  const request=useRef(null);
  const input=useRef(null);
  const dictation=useDictation({transcribe,onFinal:phrase=>setText(old=>[old.trimEnd(),phrase].filter(Boolean).join(' ').slice(0,1600))});
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if(!handoff||inFlight||dictation.busy)return;
    setText(handoff.text);
    onHandoffUsed?.(handoff);
    input.current?.focus({preventScroll:true});
  },[handoff,inFlight,dictation.busy,onHandoffUsed]);
  useEffect(()=>{
    if(sessionMemory)sessionMemory.current={key:sessionKey,turns,seed:initialText,text:inFlight&&!rechecking?inFlight:text};
  },[sessionMemory,sessionKey,turns,text,initialText,inFlight,rechecking]);
  useEffect(()=>{
    const list=log.current;
    if(!list)return;
    const result=!inFlight&&turns.at(-1)?.decision?list.lastElementChild:null;
    list.scrollTop=result?list.scrollTop+result.getBoundingClientRect().top-list.getBoundingClientRect().top:list.scrollHeight;
  },[turns,inFlight,stage]);
  useEffect(()=>{
    const field=input.current;
    if(!field)return;
    field.style.height='auto';
    field.style.height=Math.min(field.scrollHeight,168)+'px';
  },[text]);

  async function submit(value=text,{confirmZero=false,refresh=false}={}) {
    const message=value.trim();
    if(!message||request.current||dictation.busy||editingBalance&&!refresh)return;
    const controller=new AbortController();
    request.current=controller;
    setError(null);
    setInFlight(message);
    setRechecking(refresh);
    setEditingBalance(false);
    setStage('received');
    if(!refresh)setText('');
    const history=(refresh?turns.slice(0,-2):turns).slice(-8).map(turn=>({role:turn.role,text:turnText(turn)}));
    try {
      const response=await send({text:message,history,confirmZero,topic,language,period,compare},controller.signal,next=>{
        if(!controller.signal.aborted&&Object.hasOwn(stages,next))setStage(next);
      });
      if(!controller.signal.aborted)setTurns(old=>{
        const previous=old.findLast(turn=>turn.role==='assistant');
        return [...(refresh?old.slice(0,-2):old),{role:'user',text:message},{role:'assistant',...response,
          showQuote:Boolean(response.quote&&quoteKey(response.quote)!==quoteKey(previous?.quote))}];
      });
    } catch(problem) {
      if(!controller.signal.aborted){setError(problem);if(!refresh)setText(message);}
    } finally {
      if(request.current===controller&&!controller.signal.aborted) {
        request.current=null;
        setInFlight('');
        setRechecking(false);
        setStage('');
        requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));
      }
    }
  }
  function cancelReply() {
    request.current?.abort();
    request.current=null;
    if(!rechecking)setText(inFlight);
    setInFlight('');
    setRechecking(false);
    setStage('');
    requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));
  }
  const latest=turns.at(-1);
  const userStory=action?turns.filter(turn=>turn.role==='user').slice(-4).map(turn=>turn.text).join('\n'):'';
  const Title=heading?'h1':'h2';
  return <section className="finance-chat" aria-labelledby={id}>
    <header className="finance-chat-heading">
      <Title id={id} tabIndex={heading?-1:undefined}><Sparkles size={17} aria-hidden="true"/>{t(title)}</Title>
      {turns.length>0&&<button className="quiet" type="button" disabled={Boolean(inFlight)} onClick={()=>{
        setTurns([]);setText('');setError(null);setEditingBalance(false);input.current?.focus();
      }}><Plus size={16} aria-hidden="true"/>{t('Chat baru')}</button>}
    </header>
    {contextLabel&&<p className="finance-chat-entry">{t('Topik awal · {topic}',{topic:t(contextLabel)})}</p>}
    {!turns.length&&!inFlight&&!text.trim()&&<div className="finance-chat-start" role="group" aria-label={t('Contoh pertanyaan')}>
      {(starters[topic]??starters.general).map(line=><button type="button" key={line} disabled={dictation.busy} onClick={()=>{
        if(heading){setText(t(line));input.current?.focus();}else void submit(t(line));
      }}>{t(line)}</button>)}
    </div>}
    {(turns.length>0||inFlight)&&<div className="finance-chat-log" ref={log} role="log" aria-label={t('Percakapan dengan Coinoy')} tabIndex={0}>
      {[...turns,...(inFlight&&!rechecking?[{role:'user',text:inFlight}]:[])].map((turn,index)=>turn.role==='user'
        ?<p key={index} className="finance-chat-user"><span className="visually-hidden">{t('Pesanmu')} </span>{turn.text}</p>
        :<article key={index} className="finance-chat-answer" lang={turn.language} aria-label={t('Jawaban Coinoy')}>
          <p>{turn.answer}</p>
          {turn.decision?<PurchaseComparison decision={turn.decision} onOffer={index===turns.length-1&&!inFlight?()=>{
            setText(t('Penawaran cicilan untuk barang tadi. Harga {price}. DP Rp…, angsuran Rp… per bulan selama … bulan, biaya admin Rp…. Layak diambil?',{
              price:turn.decision.price===null?'Rp…':money(turn.decision.price),
            }));
            input.current?.focus();
          }:undefined}/>:
          <>{turn.cashCheck&&<CashEvidence check={turn.cashCheck}/>}<SavingScenario scenario={turn.scenario}/></>}
          {turn.basis&&<div className="finance-chat-basis"><strong>{t('Pertimbangannya')}</strong><p>{turn.basis}</p></div>}
          {turn.points?.length>0&&<ul>{turn.points.map((point,i)=><li key={i}>{point}</li>)}</ul>}
          {!turn.decision&&turn.showQuote&&<Quote quote={turn.quote} monthlyRoom={turn.context?.monthlyRoom}/>}
          <PublicResearch result={turn.research}/>
          {turn.question&&<p className="finance-chat-question">{turn.question}</p>}
          {!turn.cashCheck&&<Facts context={turn.context}/>}
          {turn.cashCheck&&index===turns.length-1&&!inFlight&&<div className="finance-chat-balance-actions">
            {turn.cashCheck.source==='emergency'?<a className="btn secondary" href="#rencana/tujuan">{t('Perbarui dana darurat')}</a>:
              balanceSession?<button type="button" className="btn secondary" onClick={()=>setEditingBalance(true)}
              aria-expanded={editingBalance} disabled={editingBalance||dictation.busy}>{t('Perbarui saldo')}</button>:
              <a className="btn secondary" href={turn.cashCheck.source==='accounts'?'#harian/rekening':'#keputusan/kalender/jadwal'}>{t('Perbarui saldo')}</a>}
            {turn.cashCheck.confirmable&&!editingBalance&&<button type="button" className="quiet" onClick={()=>void submit(turns.at(-2).text,{confirmZero:true,refresh:true})}>
              {t('Rp 0 sudah benar')}</button>}
          </div>}
        </article>)}
      {inFlight&&<div className="finance-chat-progress" role="status">
        {stage==='research'?<Search size={16} aria-hidden="true"/>:<Sparkles size={16} aria-hidden="true"/>}
        <span key={stage}>{t(stages[stage]??stages.received)}</span>
      </div>}
    </div>}
    {error&&<RequestNotice error={error}/>}
    {editingBalance&&balanceSession&&<ChatBalanceEditor source={turns.at(-1).cashCheck.source} session={balanceSession}
      onClose={()=>{setEditingBalance(false);input.current?.focus({preventScroll:true});}}
      onSaved={()=>void submit(turns.at(-2).text,{refresh:true,confirmZero:true})}/>}
    {action&&userStory&&!inFlight&&!editingBalance&&action(userStory,latest,turns.at(-2)?.text)}
    <form className="finance-chat-form" onSubmit={event=>{event.preventDefault();void submit();}}>
      <textarea ref={input} rows={1} maxLength={1600} aria-label={t('Pesan untuk Coinoy')} readOnly={Boolean(inFlight)||editingBalance} value={text}
        placeholder={t('Ceritakan situasimu atau lanjutkan pertanyaan…')} onChange={event=>setText(event.target.value)}
        onKeyDown={event=>{
          if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void submit();}
        }}/>
      {dictation.busy&&<p className="finance-chat-interim" role="status">{t(dictation.phase==='transcribing'?'Menyalin rekaman…':'Mendengarkan…')}</p>}
      <div className="finance-chat-controls">
        <div className="finance-chat-voice">
          {dictation.supported&&<button type="button" className="ai-mic" onClick={dictation.toggle}
            disabled={Boolean(inFlight)||editingBalance||dictation.busy&&!dictation.listening} data-active={dictation.listening||undefined} aria-pressed={dictation.listening}
            aria-label={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}>
            {dictation.listening?<Square size={14} aria-hidden="true"/>:<Mic size={17} aria-hidden="true"/>}
          </button>}
        </div>
        {inFlight?<button type="button" className="finance-chat-send" onClick={cancelReply} aria-label={t('Hentikan jawaban')} title={t('Hentikan jawaban')}>
          <Square size={15} fill="currentColor" aria-hidden="true"/>
        </button>:<button type="submit" className="finance-chat-send" disabled={dictation.busy||editingBalance||!text.trim()} aria-label={t('Kirim')} title={t('Kirim')}>
          <ArrowUp size={20} aria-hidden="true"/>
        </button>}
      </div>
    </form>
    {dictation.error&&<p className="negative small" role="status">{t(dictation.error)}</p>}
    <details className="finance-chat-privacy"><summary>{t('Tentang data chat dan dikte')}</summary>
      <p>{t('Coinoy membaca ringkasan akunmu setiap kali menjawab. Saat jawaban memakai AI, pesan dan ringkasan dikirim ke model. Perubahan saldo hanya disimpan setelah kamu mengonfirmasinya.')}</p>
      <p>{t('Saat memakai mikrofon, rekaman dikirim ke pengenal suara untuk ditranskrip. Teksnya bisa kamu ubah sebelum dikirim.')}</p>
    </details>
  </section>;
}
