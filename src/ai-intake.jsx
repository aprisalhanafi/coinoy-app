import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight,ArrowUp,CalendarDays,Keyboard,Lightbulb,Mic,MicOff,ReceiptText,RotateCcw,ShieldCheck,ShoppingBag,Sparkles,Square,Wallet,X} from 'lucide-react';
import {changeKinds,guideKinds,guideTasks,guidedCash,guidedPlan,guidedPurchase,guidedTransaction,maxStory,monthlyGuideAmount,suggestedBudgetPosition} from '../domain/ai-guide.js';
import {EXPENSES} from '../domain/finance.js';
import {useCopy} from './i18n.jsx';
import {usePageBack} from './page-back.js';
import {Choice} from './preview/shared.jsx';
import {useDictation} from './dictation.js';
import {FinanceChat} from './finance-chat.jsx';
import {LedgerChatDraft} from './ask-coinoy.jsx';
import {CheckField,ChoicePills,DateField,Details,Heading,MoneyRows,Notice,Num,RequestNotice,Skeleton,TextField} from './ui.jsx';
import './ai-intake.css';

const taskNames={
  auto:'Bebas',plan:'Anggaran dan tujuan',cash:'Uang sampai gajian',transaction:'Catat transaksi',purchase:'Belanja atau cicilan',
};
const conversationTopics={plan:'planning',cash:'cash',transaction:'transactions',purchase:'purchase',spending:'spending'};
const entryPrompts={plan:'Bantu gue atur anggaran bulanan.',cash:'Bantu cek apa uang gue cukup sampai gajian.',
  transaction:'Gue mau catat transaksi: ',purchase:'Bantu gue bandingin bayar tunai dan cicilan untuk ',spending:'Pengeluaran gue paling banyak berubah di pos mana?'};
const stories={
  auto:['Gaji bersih 8 juta sebulan, kos 2 juta sebulan, makan 50 ribu tiap hari kerja, dan ingin punya dana darurat 12 juta.',
    'I take home 8 million a month, rent is 2 million a month, meals are 50 thousand on weekdays, and I want a 12 million emergency fund.'],
  cash:['Saldo sekarang 3 juta, gajian tanggal 28 sebesar 7 juta, dan ada tagihan listrik 400 ribu besok.',
    'My balance is 3 million, payday is on the 28th for 7 million, and a 400 thousand electricity bill is due tomorrow.'],
  transaction:['Tadi beli kopi 35 ribu dan sudah bayar.',
    'I paid 35 thousand for coffee today.'],
  purchase:['Mobil 250 juta, DP 35 juta, admin 2 juta, cicilan 4 juta per bulan selama tenor 5 tahun. Biaya pakainya belum tahu.',
    'The car is 250 million, the down payment is 35 million, upfront fees are 2 million, and installments are 4 million a month for a 5 year term. I don’t know the running costs.'],
};
const taskIcons={auto:Sparkles,plan:Wallet,cash:CalendarDays,transaction:ReceiptText,purchase:ShoppingBag};
const prompts={
  auto:[
    ['Gaji dan biaya rutin',stories.auto[0],stories.auto[1]],
    ['Cukup sampai gajian?','Saldo 2,5 juta, gajian tanggal 25 sebesar 7 juta, ada tagihan internet 350 ribu tanggal 20.',
      'Balance is 2.5 million, payday is on the 25th for 7 million, and a 350 thousand internet bill is due on the 20th.'],
    ['Mau beli motor','Mau beli motor 25 juta, DP 5 juta, cicilan 1,2 juta per bulan selama 24 bulan.',
      'I want a 25 million motorbike, 5 million down, 1.2 million a month for 24 months.'],
  ],
  plan:[
    ['Gaji dan kos',stories.auto[0],stories.auto[1]],
    ['Ada cicilan','Gaji 12 juta, cicilan motor 1,1 juta, makan 3 juta sebulan, transport 600 ribu, mau nabung 2 juta per bulan.',
      'Pay is 12 million, a 1.1 million bike installment, 3 million on food, 600 thousand on transport, and I want to save 2 million a month.'],
  ],
  cash:[
    ['Saldo dan gajian',stories.cash[0],stories.cash[1]],
    ['Banyak tagihan','Saldo 4 juta. Gajian tanggal 1 sebesar 9 juta. Tagihan listrik 450 ribu tanggal 22, kartu kredit 1,8 juta tanggal 26.',
      'Balance is 4 million. Payday on the 1st for 9 million. Electricity 450 thousand on the 22nd, credit card 1.8 million on the 26th.'],
  ],
  transaction:[
    ['Kopi tadi pagi',stories.transaction[0],stories.transaction[1]],
    ['Belanja bulanan','Kemarin belanja bulanan di supermarket 640 ribu pakai debit.',
      'Yesterday I spent 640 thousand on monthly groceries with my debit card.'],
  ],
  purchase:[
    ['Kredit mobil',stories.purchase[0],stories.purchase[1]],
    ['Laptop cicilan 0%','Laptop 18 juta, cicilan 0% 12 bulan 1,5 juta per bulan, admin 200 ribu.',
      'An 18 million laptop on 0% for 12 months at 1.5 million a month, with a 200 thousand fee.'],
  ],
};
const tips=[
  ['Sebut jumlah','Tulis seperti biasa: 8 juta, 50rb, atau Rp350.000.'],
  ['Tambahkan frekuensi','Per bulan, per minggu, atau tiap hari kerja.'],
  ['Sebut tanggal','Misalnya gajian tanggal 25 atau tagihan besok.'],
];

function Composer({task,setTask,categories,story,setStory,busy,available,result,failure,manual,onBack,onSubmit,language,transcribe}) {
  const {t,number}=useCopy();
  const field=useRef(null);
  const form=useRef(null);
  const dictation=useDictation({transcribe,onFinal:phrase=>setStory(old=>((old.trimEnd()?old.trimEnd()+' ':'')+phrase).slice(0,maxStory))});
  // Grow only when the text no longer fits, so typing never collapses and re-expands the box (which made it jump).
  useLayoutEffect(()=>{
    const area=field.current;
    if(!area)return;
    if(!story){area.style.height='';return;}
    if(area.scrollHeight>area.clientHeight+1)area.style.height=Math.min(area.scrollHeight+2,420)+'px';
  },[story]);
  useEffect(()=>{if(busy)dictation.stop();},[busy]);
  const examples=prompts[task]??prompts.auto;
  const Icon=taskIcons[task]??Sparkles;
  return <form className="ai-composer" onSubmit={event=>{if(dictation.busy)event.preventDefault();else onSubmit(event);}} ref={form}>
    <fieldset disabled={busy} aria-busy={busy}>
      {categories.length>0&&<>
        <legend className="ai-label">{t('Mau mulai dari mana?')}</legend>
        <div className="ai-topics" role="group">{categories.map(id=>{
          const TopicIcon=taskIcons[id];
          return <button key={id} type="button" className="ai-topic" aria-pressed={task===id} onClick={()=>setTask(id)}>
            <TopicIcon size={16} strokeWidth={2} aria-hidden="true"/>{t(taskNames[id])}
          </button>;
        })}</div>
      </>}
      <div className="ai-box" data-listening={dictation.listening||undefined}>
        <label className="ai-box-label" htmlFor="ai-story"><Icon size={16} aria-hidden="true"/>{t('Ceritamu')}</label>
        <textarea id="ai-story" ref={field} value={story} rows={3} maxLength={maxStory}
          placeholder={t(dictation.listening?'Silakan bicara…':'Contoh gaji 8 juta sebulan, kos 2 juta…')}
          onChange={event=>setStory(event.target.value)}
          onKeyDown={event=>{if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();form.current?.requestSubmit();}}}/>
        {dictation.busy&&<p className="ai-interim" aria-live="polite">{t(dictation.phase==='transcribing'?'Menyalin rekaman…':'Mendengarkan…')}</p>}
        <div className="ai-box-bar">
          <div className="ai-box-tools">
            {dictation.supported&&<button type="button" className="ai-mic" data-active={dictation.listening||undefined} onClick={dictation.toggle}
              disabled={dictation.busy&&!dictation.listening} aria-pressed={dictation.listening} aria-label={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}
              title={t(dictation.listening?'Berhenti mendikte':'Dikte dengan suara')}>
              {dictation.listening?<Square size={14} fill="currentColor" aria-hidden="true"/>:<Mic size={18} aria-hidden="true"/>}
              {dictation.listening&&<span className="ai-wave" aria-hidden="true"><i/><i/><i/><i/></span>}
              <span className="ai-mic-label">{t(dictation.listening?'Berhenti':'Dikte')}</span>
            </button>}
            {story&&<button type="button" className="ai-tool" onClick={()=>{setStory('');field.current?.focus();}} aria-label={t('Hapus teks')} title={t('Hapus teks')}>
              <X size={16} aria-hidden="true"/></button>}
            <span className="ai-count" aria-live="off">{number(story.length)}/{number(maxStory)}</span>
          </div>
          <div className="ai-box-tools">
            {result&&<button type="button" className="quiet ai-back" onClick={onBack}><RotateCcw size={15} aria-hidden="true"/>{t('Kembali ke draf')}</button>}
            <span className="ai-hint"><Keyboard size={14} aria-hidden="true"/>Ctrl + Enter</span>
            <button type="submit" className="btn primary ai-send" disabled={!available||!story.trim()||busy||dictation.busy}
              aria-label={t(busy?'Sedang membaca…':result?'Susun draf baru':'Susun draf')}>
              <span>{t(busy?'Sedang membaca…':result?'Susun draf baru':'Susun draf')}</span><ArrowUp size={18} strokeWidth={2.2} aria-hidden="true"/>
            </button>
          </div>
        </div>
      </div>
      {dictation.error&&<p className="ai-mic-error" role="status"><MicOff size={15} aria-hidden="true"/>{t(dictation.error)}</p>}
      {!story.trim()&&<div className="ai-suggestions">
        <span className="ai-label">{t('Coba salah satu')}</span>
        <div className="ai-suggestion-list">{examples.map(([label,id,en])=><button key={label} type="button" className="ai-suggestion"
          onClick={()=>{setStory(language==='en'?en:id);field.current?.focus();}}>
          <Sparkles size={14} aria-hidden="true"/><span><strong>{t(label)}</strong><small>{language==='en'?en:id}</small></span>
        </button>)}</div>
      </div>}
    </fieldset>
    {busy&&<Skeleton label="Menyiapkan draf dari ceritamu" layout="result"/>}
    <RequestNotice error={failure}>{manual}</RequestNotice>
    <p className="ai-privacy"><ShieldCheck size={15} aria-hidden="true"/>
      {t('Teks dikirim ke Workers AI saat kamu menekan Susun draf. Hindari menulis PIN, OTP, dan nomor rekening.')}
      {dictation.supported&&' '+t('Dikte memakai layanan suara bawaan browser.')}</p>
  </form>;
}

function Tips() {
  const {t}=useCopy();
  return <aside className="ai-tips" aria-label={t('Biar hasilnya akurat')}>
    <h2><Lightbulb size={16} aria-hidden="true"/>{t('Biar hasilnya akurat')}</h2>
    <ul>{tips.map(([title,body])=><li key={title}><strong>{t(title)}</strong><span>{t(body)}</span></li>)}</ul>
  </aside>;
}

const fields={
  monthlyIncome:'Pemasukan setelah potongan',expense:'Pengeluaran rutin',savingTarget:'Setoran yang dipilih',
  emergencyTarget:'Jumlah dana darurat',goal:'Target tabungan',
  balance:'Saldo yang bisa dipakai',minimum:'Batas saldo minimum',nextIncome:'Pemasukan berikutnya',bill:'Tagihan',
  buy:'Belanja yang mau diuji',spent:'Pengeluaran aktual',received:'Pemasukan aktual',
  price:'Harga aset',down:'Uang muka',fees:'Biaya awal',payment:'Cicilan bulanan',term:'Tenor',
  ownership:'Biaya kepemilikan per bulan',monthlyTrial:'Biaya baru yang mau diuji',
};
const effect={
  monthlyIncome:'Pakai angka bersih yang masuk rekening. Ini dasar pembagian uang bulanan.',
  expense:'Biaya ini mengurangi ruang yang bisa kamu pakai untuk tujuan lain.',
  savingTarget:'Ini setoran pilihanmu. Kalau dilewati, Coinoy hanya menunjukkan saran.',
  emergencyTarget:'Jumlah ini menentukan kapan target dana darurat tercapai.',
  goal:'Jumlah dan saldo yang sudah terkumpul menentukan perkiraan kapan target ini tercapai.',
  balance:'Pakai uang yang benar-benar bisa digunakan pada tanggal ini.',
  minimum:'Ini saldo yang ingin dijaga. Isi 0 kalau tidak ada batas khusus.',
  nextIncome:'Perkiraan gajian belum masuk hitungan kas sampai kamu menandainya cukup pasti di kalender.',
  bill:'Jumlah dan tanggal ini bisa mengubah kapan saldo mulai kurang.',
  buy:'Tanggal dan biaya pembelian dipakai untuk membandingkan saldo dengan dan tanpa pembelian.',
  spent:'Pengeluaran yang tersimpan mengurangi saldo rekening dan masuk ke pemakaian.',
  received:'Pemasukan yang tersimpan menambah saldo rekening.',
  price:'Harga aset membantu membandingkan pembelian tunai dan skenario DP.',
  down:'Ini bagian harga yang dibayar di awal, sebelum menambahkan biaya awal lain.',
  fees:'Isi biaya di luar DP. Isi 0 kalau kamu sudah memastikan memang tidak ada.',
  payment:'Pakai jumlah cicilan di penawaran. Jika belum ada, kalkulator bunga bisa memperkirakannya.',
  term:'Tenor menentukan berapa lama cicilan dibayar dan total sampai lunas.',
  ownership:'Masukkan biaya setelah barang dimiliki, misalnya servis atau pajak. Biaya ini ikut mengurangi ruang bulanan.',
  monthlyTrial:'Coinoy menghitung pengaruh biaya ini pada ruang dan setoran bulanan.',
};
const frequencies=[
  {value:'',label:'Pilih frekuensi'},{value:'monthly',label:'Per bulan'},{value:'weekly',label:'Per minggu'},
  {value:'weekdays',label:'Per hari kerja'},{value:'daily',label:'Per hari kalender'},
];
const recurring=new Set(['monthlyIncome','expense','savingTarget','monthlyTrial']);
const dated=new Set(['balance','bill','nextIncome','buy','spent','received']);
const named=new Set(['expense','goal','bill','nextIncome','buy','spent','received']);
const missing=row=>row.amount==null||recurring.has(row.kind)&&monthlyGuideAmount(row)==null||
  dated.has(row.kind)&&row.kind!=='balance'&&row.date==null;
const budgetItems=[{value:'',label:'Pos tambahan'},...EXPENSES.map(([value,label])=>({value,label}))];
const validTask=value=>guideTasks.includes(value)?value:'auto';
const routeFor={plan:'#rencana/anggaran',cash:'#keputusan/kalender/jadwal',transaction:'#harian/mutasi/catat',purchase:'#keputusan/penawaran/uji'};

function draftRow(row) {
  return {...row,id:crypto.randomUUID().replaceAll('-',''),use:true,
    position:row.kind==='expense'?suggestedBudgetPosition(row.label):undefined};
}

function titleFor(row,t) {
  return row.kind==='expense'&&row.label?row.label:t(fields[row.kind]);
}

function StoryRow({row,update,change,replaces,open,today}) {
  const {t,number,money}=useCopy();
  const perMonth=recurring.has(row.kind)?monthlyGuideAmount(row):null;
  const value=row.kind==='term'&&row.amount!=null?t('{n} bulan',{n:number(row.amount)}):money(perMonth??row.amount);
  const incomplete=missing(row)||replaces&&!row.replaceGoal;
  const verb=row.change==='add'?'Tambah {amount}':row.change==='subtract'?'Kurangi {amount}':null;
  const summary=change?.before!=null&&change.before!==change.amount?
    (verb?t(verb,{amount:value})+' · ':'')+t('Tersimpan {before} → draf {after}',{before:money(change.before),after:money(change.amount)}):
    recurring.has(row.kind)?t('{amount} / bulan',{amount:value}):value;
  return <Details title={titleFor(row,t)} description={!row.use?t('Dilewati'):incomplete?t('Perlu dilengkapi')+(row.amount==null?'':' · '+value):summary}
    open={open}>
    <div className="stack">
      <p className="muted small">{t(effect[row.kind])}</p>
      <CheckField label="Pakai angka ini" checked={row.use} onChange={use=>update({use})}/>
      {row.use&&<>
        {replaces&&<CheckField label={t('Ganti target {name} dengan target di draf ini',{name:replaces})}
          checked={Boolean(row.replaceGoal)} onChange={replaceGoal=>update({replaceGoal})}/>}
        {changeKinds.has(row.kind)&&<ChoicePills label="Cara pakai angka ini" value={row.change??'set'} onChange={value=>update({change:value})}
          items={[{value:'set',label:'Ganti nilai'},{value:'add',label:'Tambah'},{value:'subtract',label:'Kurangi'}]}/>}
        <div className="form-grid">
          {named.has(row.kind)&&<TextField label="Keterangan angka" value={row.label} onChange={label=>update({label})} maxLength={45}/>}
          <Num label={fields[row.kind]} value={row.amount} onChange={amount=>update({amount})}
            unit={row.kind==='term'?'bulan':'Rp'} signedValue={row.kind==='balance'}
            example={row.kind==='term'?36:row.kind==='monthlyIncome'?8000000:300000}/>
          {recurring.has(row.kind)&&<Choice label="Frekuensi nominal" value={row.cadence} items={frequencies}
            onChange={cadence=>update({cadence:cadence||null})}/>}
          {row.needsCount&&<Num label="Kali per periode" value={row.count} onChange={count=>update({count})}
            unit="" example={2} hint="Isi 1 kalau jumlah sudah mencakup seluruh periode."/>}
          {dated.has(row.kind)&&<DateField label={row.kind==='balance'?'Saldo dicek tanggal':'Tanggal dari cerita'}
            value={row.date} max={['balance','spent','received'].includes(row.kind)?today:undefined} required={false}
            onChange={date=>update({date:date||null})}/>}
          {row.kind==='expense'&&<Choice label="Masuk ke pos anggaran" value={row.position} items={budgetItems}
            onChange={position=>update({position})}/>}
        </div>
        {perMonth!=null&&row.count>1&&<p className="muted small">{t('{amount} × {count} per periode',{
          amount:money(row.amount),count:number(row.count),
        })}</p>}
        {perMonth!=null&&row.cadence!=='monthly'&&<small className="muted">{t(
          {weekly:'Rata-rata bulanan memakai 52 minggu dibagi 12.',weekdays:'Rata-rata bulanan memakai 260 hari kerja dibagi 12.',daily:'Rata-rata bulanan memakai 365 hari dibagi 12.'}[row.cadence],
        )} {t('{amount} / bulan',{amount:money(perMonth)})}</small>}
      </>}
      {row.source&&<p className="ai-source">{t('Dari ceritamu')} <q>{row.source}</q></p>}
    </div>
  </Details>;
}

// The budget draft's effect in one line: what is left each month before and after, then save.
function PlanOutcome({review,problem,busy,onSave,profile,dirty,validationError}) {
  const {t,money}=useCopy();
  if(problem)return <Notice tone="error">{t(problem)}</Notice>;
  const {current,previous,changes,pending}=review;
  const before=previous.available,after=current.available;
  return <>
    {current.configured?<div className="ai-effect">
      <span>{t('Sisa uang tiap bulan')}</span>
      <strong className={after<0?'negative':undefined}>
        {before!=null&&before!==after?<><span className="ai-effect-before">{money(before)}</span> <ArrowRight size={16} aria-hidden="true"/> </>:null}
        {money(after)}
      </strong>
    </div>:<p className="muted">{t(current.income==null?'Tambahkan pemasukan setelah potongan untuk menghitung ruang bulanan.':
      'Tambahkan pengeluaran rutin yang kamu tahu. Kalau memang tidak ada, tandai di Anggaran.')}</p>}
    {pending.length>0&&<p className="muted small">{t('Lengkapi baris yang mau dipakai, atau lewati yang belum kamu tahu angkanya.')}</p>}
    {validationError?<Notice tone="error">{t('Ada isian lain yang perlu diperbaiki sebelum menyimpan anggaran.')}</Notice>:
      dirty&&<p className="muted small">{t('Perubahan anggaran yang belum tersimpan juga akan ikut disimpan.')}</p>}
    <button type="button" className="btn primary" disabled={busy||Boolean(validationError)||!changes.size||pending.length>0}
      onClick={()=>onSave(review.candidate)}>{t(busy?'Menyimpan…':'Simpan ke anggaran')} <ArrowRight size={16} aria-hidden="true"/></button>
    <p className="muted small">{t('Perubahan akan masuk ke profil {profile}.',{profile})}</p>
  </>;
}

function Outcome({task,review,problem,rows,today,profile,busy,onSave,onCash,onPurchase,onTransaction,onMonthly,dirty,validationError}) {
  const {t,money}=useCopy();
  if(task==='plan')return <PlanOutcome {...{review,problem,busy,onSave,profile,dirty,validationError}}/>;
  if(task==='cash'){
    const draft=guidedCash(rows,today);
    const hasCalendar=draft.balance!==null||draft.minimum!==null||draft.entries.length>0;
    return <>
      <p>{t('Untuk cek sampai gajian, mulai dari saldo yang bisa dipakai, tanggal uang masuk berikutnya, dan tagihan sebelumnya.')}</p>
      <MoneyRows items={[
        {label:'Saldo dari cerita',value:draft.balance?money(draft.balance.amount):t('Pakai saldo di kalender jika tersedia')},
        {label:'Jadwal dari cerita',value:t('{count} pemasukan atau tagihan',{count:draft.entries.length})},
      ]}/>
      <p className="muted small">{t('Tanggal saja belum menambah saldo. Pemasukan perlu jumlah dan tanda cukup pasti di kalender. Isi batas saldo kalau ada uang yang ingin disisakan.')}</p>
      {onCash&&<div className="preview-actions">
        <button className="btn primary" type="button" onClick={()=>onCash(draft,hasCalendar?'settings':draft.purchase?'purchase':'settings')}>
          {t(hasCalendar?'Periksa draf kalender':draft.purchase?'Periksa draf belanja':'Buka saldo dan jadwal')} <ArrowRight size={16} aria-hidden="true"/>
        </button>
      </div>}
    </>;
  }
  if(task==='transaction'){
    const draft=guidedTransaction(rows);
    return <>
      <p>{t('Untuk menyimpan transaksi, cek jumlah dan tanggal lalu pilih rekening. Kategori, catatan, dan tag bisa menyusul.')}</p>
      {!draft&&<p className="muted small">{t('Pilih satu transaksi untuk dibawa ke formulir.')}</p>}
      {onTransaction&&<button className="btn primary" type="button" disabled={!draft}
        onClick={()=>onTransaction(draft)}>{t('Periksa draf transaksi')} <ArrowRight size={16} aria-hidden="true"/></button>}
    </>;
  }
  const draft=guidedPurchase(rows);
  const terms=Object.values(draft.terms).filter(value=>value!=null&&value!=='fixed').length;
  const monthly=draft.monthly&&monthlyGuideAmount(draft.monthly);
  return <>
    <p>{t('Untuk penawaran cicilan, biaya awal, cicilan, tenor, dan biaya rutin menentukan total. Kalau satu belum diketahui, kamu bisa meninjau draf dulu.')}</p>
    <div className="preview-actions">
      {onPurchase&&<button className="btn primary" type="button" disabled={!terms}
        onClick={()=>onPurchase(draft)}>{t('Periksa draf penawaran')} <ArrowRight size={16} aria-hidden="true"/></button>}
      {monthly>0&&<button className="btn secondary" type="button" onClick={()=>onMonthly(monthly)}>{t('Uji dampak bulanan')}</button>}
    </div>
  </>;
}

// A clear request ("tambahkan gaji 1 juta") needs no row-by-row review: one confirmation shows each change and saves.
function QuickConfirm({rows,review,busy,onSave,onDetails,profile}) {
  const {t,money}=useCopy();
  const used=rows.filter(row=>row.use);
  return <section className="ai-quick" aria-labelledby="ai-quick-title">
    <h3 id="ai-quick-title">{t('Siap disimpan')}</h3>
    <ul className="ai-quick-list">{used.map(row=>{
      const change=review.changes.get(row.id);
      const given=recurring.has(row.kind)?monthlyGuideAmount(row):row.amount;
      return <li key={row.id}>
        <span>{titleFor(row,t)}
          {row.change&&row.change!=='set'&&<small>{t(row.change==='add'?'Tambah {amount}':'Kurangi {amount}',{amount:money(given)})}</small>}</span>
        <strong>{change?.before!=null&&change.before!==change.amount?<>{money(change.before)} <ArrowRight size={14} aria-hidden="true"/> {money(change.amount)}</>:money(change?.amount??given)}</strong>
      </li>;
    })}</ul>
    {review.current.configured&&review.previous.available!==review.current.available&&<p className="muted small">
      {t('Sisa uang tiap bulan jadi {after} (sebelumnya {before}).',{after:money(review.current.available),before:money(review.previous.available)})}</p>}
    <div className="preview-actions">
      <button type="button" className="btn primary" disabled={busy} onClick={()=>onSave(review.candidate)}>
        {t(busy?'Menyimpan…':'Simpan')} <ArrowRight size={16} aria-hidden="true"/></button>
      <button type="button" className="quiet" onClick={onDetails}>{t('Periksa detail dulu')}</button>
    </div>
    <p className="muted small">{t('Perubahan akan masuk ke profil {profile}.',{profile})}</p>
  </section>;
}

function WhatNext({task,manual}) {
  const {t}=useCopy();
  const information={
    auto:'Mulai dari satu keputusan atau satu angka yang kamu tahu. Coinoy akan menunjukkan apa yang perlu ditanya berikutnya.',
    plan:'Pemasukan dan biaya rutin cukup untuk mulai. Tujuan, saldo tabungan, dan asumsi imbal hasil bisa diisi setelahnya.',
    cash:'Saldo, tanggal pemasukan, dan tagihan terdekat menentukan uang tersedia sebelum gajian.',
    transaction:'Ceritakan satu transaksi yang sudah terjadi. Rekening dipilih saat memeriksa draf.',
    purchase:'Mulai dari biaya yang kamu tahu. Coinoy akan meminta angka lain kalau diperlukan untuk menghitung.',
  };
  return <div className="ai-guide-next">
    <p>{t(information[task])}</p>
    {manual}
  </div>;
}

export default function AssistedIntake({setup=false,initialTask,initialStory='',state,scope,read,available,busy,dirty,validationError,onSave,onCash,onPurchase,chat,transcribe,
  onTransaction,onMonthly,onManual,memory,memoryKey,sessionMemory,sessionKey,period,compare,workspaceRequest,space,handoff,onHandoffUsed}) {
  const {t,language}=useCopy();
  const stored=memory.current?.key===memoryKey?memory.current:null;
  const [story,setStory]=useState(stored?.story??initialStory);
  const [task,setTask]=useState(stored?.task??validTask(initialTask));
  const [result,setResult]=useState(stored?.result??null);
  const [rows,setRows]=useState(stored?.rows??[]);
  const [view,setView]=useState(stored?.view??null);
  const [editing,setEditing]=useState(stored?.editing??true);
  const [busyRead,setBusyRead]=useState(false);
  const [adding,setAdding]=useState(false);
  const [showAll,setShowAll]=useState(false);
  const [detailed,setDetailed]=useState(false);
  const [failure,setFailure]=useState(null);
  const [ledgerMessage,setLedgerMessage]=useState('');
  const controller=useRef(null);
  const reviewTitle=useRef(null);
  const editor=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>{memory.current={key:memoryKey,story,task,result,rows,view,editing};},
    [memory,memoryKey,story,task,result,rows,view,editing]);
  useEffect(()=>{
    if(result)(editing?editor.current?.querySelector('textarea'):reviewTitle.current?.querySelector('h2, h1'))?.focus();
  },[result,editing]);
  const plan=useMemo(()=>{
    try{return {review:guidedPlan(state,scope,rows)};}catch(error){return {problem:error.message};}
  },[state,scope,rows]);
  const allowed=setup?['plan']:['plan',...(onCash?['cash']:[]),...(onTransaction?['transaction']:[]),...(onPurchase||onMonthly?['purchase']:[])];
  const categories=setup?[]:['auto',...allowed];
  const manual=onManual?<button type="button" className="quiet" onClick={onManual}>{t('Isi satu per satu')}</button>:
    <a className="action-link" href={chosenRoute(view??task)}>{t('Buka isian langsung')} <ArrowRight size={16} aria-hidden="true"/></a>;
  const chosen=allowed.includes(view)?view:'plan';
  function chosenRoute(task) {
    return task==='purchase'&&!onPurchase?'#simulasi/anggaran':routeFor[task]??routeFor.plan;
  }

  function selectTask(id) {
    setTask(id);setFailure(null);
  }
  function reset() {
    setStory('');setResult(null);setRows([]);setView(null);setAdding(false);setFailure(null);setEditing(true);
  }
  async function draftFrom(message,category) {
    if(!available||controller.current||!message.trim())return;
    setStory(message);setTask(category);
    const active=new AbortController();
    controller.current=active;
    setBusyRead(true);setFailure(null);
    try {
      const next=await read({story:message,task:category},active.signal);
      if(active.signal.aborted)return;
      setResult(next);
      setRows(next.facts.map(draftRow).sort((left,right)=>Number(missing(right))-Number(missing(left))));
      setView(next.task);setEditing(false);setAdding(false);setShowAll(false);setDetailed(false);
    } catch(error) {
      if(!active.signal.aborted)setFailure(error);
    } finally {
      if(controller.current===active){controller.current=null;setBusyRead(false);}
    }
  }
  function submit(event) {
    event.preventDefault();
    void draftFrom(story,task);
  }
  function add(kind) {
    if(!kind)return;
    setRows(old=>[...old,draftRow({kind,label:'',amount:null,date:null,cadence:null,source:'',change:'set'})]);
    setAdding(false);setShowAll(true);
  }
  const shown=rows.filter(row=>guideKinds[row.kind]===chosen);
  const firstIncomplete=shown.find(row=>row.use&&(missing(row)||plan.review?.pending.includes(row.id)));
  const visible=showAll?shown:shown.slice(0,5);
  const reviewing=Boolean(result&&!editing);
  // Everything the AI read is a complete budget change, so a single confirmation replaces the review.
  const quick=reviewing&&!detailed&&chosen==='plan'&&rows.length>0&&!validationError&&Boolean(plan.review)&&
    rows.every(row=>guideKinds[row.kind]==='plan'&&row.use&&!missing(row))&&
    !plan.review.pending.length&&!plan.review.replacements.size&&plan.review.changes.size>0;
  // Back steps through the draft: details → confirmation → the story, before leaving the page.
  usePageBack(reviewing,()=>{if(detailed)setDetailed(false);else setEditing(true);});
  // Only parts the story touched are offered, so the review never shows empty tabs.
  const offered=allowed.filter(id=>id===chosen||rows.some(row=>guideKinds[row.kind]===id));
  const conversational=Boolean(chat);
  const entry=setup?'plan':Object.hasOwn(conversationTopics,initialTask)?initialTask:null;
  const contextualTopic=conversationTopics[entry]??'general';
  function chatActions(message,reply,latestMessage) {
    const type=reply?.draftTask;
    const price=reply?.decision?.price??reply?.quote?.price??reply?.cashCheck?.price;
    const ledgerDraft=type==='ledger'&&workspaceRequest&&latestMessage?.length<=240;
    const canDraft=allowed.includes(type)&&message.length<=maxStory;
    if(!canDraft&&!ledgerDraft&&!(price>0&&onPurchase)&&!failure&&!busyRead)return null;
    return <div className="finance-chat-draft">
      {ledgerDraft&&<button type="button" className="btn secondary" onClick={()=>setLedgerMessage(latestMessage)}>
        <ReceiptText size={16} aria-hidden="true"/>{t('Tinjau draf')}</button>}
      {canDraft&&<button type="button" className="btn secondary" disabled={busyRead} onClick={()=>void draftFrom(message,type)}>
        <ReceiptText size={16} aria-hidden="true"/>{t('Tinjau draf')}</button>}
      {price>0&&onPurchase&&<button type="button" className="btn secondary" disabled={busyRead} onClick={()=>onPurchase({terms:{
        price,mode:'fixed',...(reply.quote?{down:reply.quote.down,fees:reply.quote.admin,payment:reply.quote.monthly,months:reply.quote.months}:{})},
      })}>{t('Buka simulasi')} <ArrowRight size={16} aria-hidden="true"/></button>}
      {busyRead&&<span className="muted small" role="status">{t('Menyiapkan draf…')}</span>}
      {failure&&<RequestNotice error={failure}/>}
    </div>;
  }
  const composer=editing&&<div className="ai-editor-layout" ref={editor}>
    <Composer {...{task,categories,story,setStory,available,result,failure,manual,language,transcribe}} busy={busyRead} setTask={selectTask}
      onBack={()=>setEditing(false)} onSubmit={submit}/>
    {!available&&<Notice>{t('Bantu isi dengan AI belum tersedia.')}</Notice>}
    <Tips/>
  </div>;
  return <div className={'ai-intake'+(setup?' ai-intake-setup':'')+(conversational?' ai-assistant':'')}>
    {conversational&&<>
      <FinanceChat send={chat} transcribe={transcribe} heading title="Asisten Coinoy" topic={contextualTopic}
        contextLabel={entry==='spending'?'Pengeluaran':taskNames[entry]} period={period} compare={compare}
        initialText={initialStory||(entry&&entryPrompts[entry]?t(entryPrompts[entry]):'')}
        sessionMemory={sessionMemory} sessionKey={sessionKey} {...{handoff,onHandoffUsed}} action={reviewing||ledgerMessage?undefined:chatActions}/>
      {setup&&onManual&&manual}
    </>}
    {ledgerMessage&&<LedgerChatDraft key={ledgerMessage} request={workspaceRequest} {...{space}} message={ledgerMessage} onClose={()=>setLedgerMessage('')}/>}
    {(!conversational||reviewing)&&<div ref={reviewTitle} className="ai-heading">
      <Heading title={quick?'Cek sekali lagi':reviewing?'Periksa draf dari ceritamu':setup?'Ceritain dulu kondisi uangmu':'Bantu isi dengan AI'}
        description={quick?'Ini yang akan diubah dari ceritamu. Simpan kalau sudah sesuai.':
          reviewing?'Buka baris untuk cek sumbernya, lihat dampaknya, atau lewati angka yang belum kamu tahu.':
          conversational?'Bahas rencanamu dengan Coinoy. Buat dan tinjau draf saat ada angka yang ingin kamu simpan.':
            'Tulis yang kamu tahu. Coinoy menyiapkan draf dan menunjukkan angka yang dibutuhkan untuk langkah berikutnya.'}/>
    </div>}
    {!conversational&&composer}
    {quick?<><QuickConfirm {...{rows,busy,onSave}} review={plan.review} profile={t(state.members[scope].name)}
      onDetails={()=>setDetailed(true)}/>{conversational&&<button type="button" className="quiet" onClick={()=>setEditing(true)}>{t('Kembali ke chat')}</button>}</>:
    reviewing?<section aria-label={t('Isian dari ceritamu')} className="ai-review">
      <div className="ai-review-heading">
        <div className="ai-editor-actions">
          <button type="button" className="quiet" onClick={()=>setEditing(true)}>{t(conversational?'Kembali ke chat':'Koreksi atau lanjutkan cerita')}</button>
          {!conversational&&<button type="button" className="quiet" onClick={reset}>{t('Mulai draf baru')}</button>}
        </div>
      </div>
    {offered.length>1&&<div className="ai-task-selector segments" role="group" aria-label={t('Bagian yang ingin ditinjau')}>
        {offered.map(id=>{
          const Icon=taskIcons[id],count=rows.filter(row=>guideKinds[row.kind]===id).length;
          return <button key={id} type="button" aria-pressed={chosen===id}
            onClick={()=>{setView(id);setAdding(false);setShowAll(false);}}>
            <Icon size={15} aria-hidden="true"/>{t(taskNames[id])}{count>0&&<span className="ai-task-count">{count}</span>}
          </button>;
        })}
      </div>}
      {!shown.length&&<p className="muted">{t('AI belum menemukan angka yang bisa dipakai untuk bagian ini. Tambah satu angka di bawah atau lengkapi ceritanya.')}</p>}
      {visible.map(row=><StoryRow key={row.id} {...{row}} today={result.today} open={row===firstIncomplete}
        change={plan.review?.changes.get(row.id)} replaces={plan.review?.replacements.get(row.id)}
        update={values=>setRows(old=>old.map(item=>item.id===row.id?{...item,...values}:item))}/>)}
      {visible.length<shown.length&&<button type="button" className="quiet" onClick={()=>setShowAll(true)}>
        {t('Lihat {count} isian lain',{count:shown.length-visible.length})}</button>}
      {adding?<Choice label="Angka yang mau ditambah" items={[{value:'',label:'Pilih angka'},
        ...Object.entries(fields).filter(([kind])=>guideKinds[kind]===chosen).map(([value,label])=>({value,label}))]} value="" onChange={add}/>:
        <button type="button" className="quiet" onClick={()=>setAdding(true)} disabled={rows.length>=24}>{t('Tambah satu angka')}</button>}
      <section className="ai-outcome" aria-labelledby="ai-outcome-title">
        <h3 id="ai-outcome-title">{t(chosen==='plan'?'Dampaknya ke anggaran':'Langkah berikutnya')}</h3>
        <Outcome task={chosen} rows={rows} today={result.today} profile={t(state.members[scope].name)}
          {...plan} {...{busy,onSave,onCash,onPurchase,onTransaction,onMonthly,dirty,validationError}}/>
        {manual}
      </section>
    </section>:!conversational&&<WhatNext task={task} manual={failure?null:manual}/>}
  </div>;
}
