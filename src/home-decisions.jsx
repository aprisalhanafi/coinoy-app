import {useState} from 'react';
import {ArrowRight,Calculator,CalendarDays,Lightbulb,PiggyBank,WalletCards} from 'lucide-react';
import {homePriority,previewHomeDecision} from '../domain/home-decisions.js';
import {SignalAction} from './decision-cards.jsx';
import {PriorityBasis} from './decision-help.jsx';
import {useCopy} from './i18n.jsx';
import {ChoicePills,DateField,Num} from './ui.jsx';

const decisionKinds=[
  {value:'once',label:'Beli sekali',Icon:CalendarDays},
  {value:'monthly',label:'Biaya bulanan',Icon:WalletCards},
  {value:'save',label:'Setoran rutin',Icon:PiggyBank},
];

export function HomeDecisions({s,projection,runway,cash,signal,assistant,toggleAI,openTarget,cashEnabled}) {
  const {t,money,locale}=useCopy();
  const [kind,setKind]=useState(cashEnabled?'once':'monthly');
  const [amounts,setAmounts]=useState({});
  const [date,setDate]=useState(null);
  const [showCuts,setCuts]=useState(false);
  // The what-if form stays folded until asked for, so Beranda shows the one next step first.
  const [testing,setTesting]=useState(false);
  const amount=amounts[kind]??null,purchaseDate=date??cash?.today??null;
  const setAmount=(type,value)=>setAmounts(old=>({...old,[type]:value}));
  const preview=previewHomeDecision({s,cash,kind,amount,date:purchaseDate,projection});
  const priority=homePriority(s,runway,cash);
  const unchecked=cash?.balanceSource==='accounts-unchecked';
  const format=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const day=value=>value?format.format(new Date(value+'T12:00:00Z')):'—';
  const goalMonth=month=>month?t('Bulan ke-{month}',{month}):t('Di luar perkiraan');
  const focus=(type,value)=>{
    setTesting(true);
    setKind(type);
    if(value>0)setAmount(type,Math.floor(value));
    requestAnimationFrame(()=>document.getElementById('home-what-if')?.scrollIntoView({block:'nearest'}));
  };
  const cutTotal=(priority?.cuts??[]).reduce((sum,item)=>sum+item.amount,0);
  let lead;
  if(priority?.id==='bridge')lead=<div className="home-decision-lead" data-state="risk">
    <h3>{priority.date&&cash?.today&&priority.date<=cash.today?t('Siapkan {amount} hari ini',{amount:money(priority.amount)}):
      t('Siapkan {amount} sebelum {date}',{amount:money(priority.amount),date:day(priority.date)})}</h3>
    <p>{t(priority.choices.length?'Tunda pos fleksibel berikut untuk menjaga saldo dan cadangan.':
      'Tahan belanja tambahan. Cek pemasukan dan tagihan yang jatuh tempo sebelum tanggal ini.')}</p>
    {priority.choices.length>0&&<ul>{priority.choices.map(item=><li key={item.id+item.date}>
      <span>{item.label} · {day(item.date)}</span><strong>{money(-item.amount)}</strong></li>)}</ul>}
    <button type="button" className="btn secondary" onClick={()=>openTarget('keputusan',priority.choices.length?null:'cash-settings')}>
      {t(priority.choices.length?'Tinjau jadwal penundaan':'Cek tanggal dan saldo')} <ArrowRight size={17} aria-hidden="true"/></button>
  </div>;
  else if(priority?.id==='deficit')lead=<div className="home-decision-lead" data-state="risk">
    <h3>{t('Kurangi biaya bulanan {amount}',{amount:money(priority.amount)})}</h3>
    <p>{t('Ini selisih anggaran terhadap pemasukan. Tutup dulu sebelum menambah tagihan baru.')}</p>
    {priority.cuts.length>0&&<button className="quiet" type="button" aria-expanded={showCuts} aria-controls="home-cut-list" onClick={()=>setCuts(!showCuts)}>
      {t(showCuts?'Tutup pilihan penghematan':'Lihat pilihan penghematan')}</button>}
    <div id="home-cut-list" hidden={!showCuts}>
      <ul>{priority.cuts.map((item,index)=><li key={index}><span>{item.label}</span><strong>−{money(item.amount)}</strong></li>)}</ul>
      <p>{t(priority.remaining?'Setelah mengurangi {amount}, masih perlu menutup {rest} per bulan.':
        'Pengurangan {amount} menutup selisih rencana.',{amount:money(cutTotal),rest:money(priority.remaining)})}</p>
    </div>
    <button className="btn secondary" type="button" onClick={()=>openTarget('rencana','plan-budget')}>{t('Tinjau pengeluaran')} <ArrowRight size={17} aria-hidden="true"/></button>
  </div>;
  else if(priority?.id==='protect')lead=<div className="home-decision-lead" data-state="risk">
    <h3>{t('Setoran melebihi ruang sebesar {amount}',{amount:money(priority.amount)})}</h3>
    <p>{t('Uji setoran {amount} per bulan, atau buka ruang yang sama dari pengeluaran.',{amount:money(priority.available)})}</p>
    <button className="btn secondary" type="button" onClick={()=>focus('save',priority.available)}>{t('Uji penyesuaian setoran')}</button>
  </div>;
  else if(priority?.id==='room')lead=<div className="home-decision-lead">
    <h3>{t(priority.saved>0?'Ada ruang {amount} setelah setoran':'Ada ruang {amount} untuk diputuskan',{amount:money(priority.amount)})}</h3>
    <p>{priority.spendable!==null?t(priority.hasPayday?'Untuk belanja sebelum gaji berikutnya, batas dari saldo dan jadwal saat ini {amount}.':
      'Dari jadwal kas yang tercatat, ada ruang belanja sebesar {amount}.',{amount:money(priority.spendable)}):
      // While an account still needs comparing, the card at the top already asks for it; asking again here repeats it.
      t(unchecked?'Angka ini berasal dari rencana bulanan.':'Angka ini berasal dari rencana bulanan. Lengkapi saldo dan jadwal untuk menilai belanja bertanggal.')}</p>
    <div className="check-actions">
      {priority.amount>0&&<button className="btn secondary" type="button" onClick={()=>focus('save',priority.saved+priority.amount)}>
        {t('Uji batas setoran')}</button>}
      {cashEnabled&&priority.spendable!==null&&priority.spendable>0&&<button className="quiet" type="button" onClick={()=>focus('once',priority.spendable)}>
        {t('Uji belanja sekali')}</button>}
    </div>
  </div>;
  else lead=signal&&<SignalAction {...{signal,openTarget}} lead/>;
  const budgetCut=preview?.budget?.gap;
  const bankReady=Boolean(cash?.today&&cash.projection?.issues?.length===0);
  const availableKinds=cashEnabled?decisionKinds:decisionKinds.slice(1);
  return <section className="home-decision-desk money-card" aria-labelledby="priority-title" data-guide="priority">
    <header><h2 id="priority-title"><Lightbulb size={17} aria-hidden="true"/>{t('Keputusan yang bisa kamu ambil')}</h2></header>
    {lead}
    <button type="button" className="quiet home-what-if-toggle" aria-expanded={testing} aria-controls="home-what-if"
      onClick={()=>setTesting(!testing)}><Calculator size={16} aria-hidden="true"/>{t(testing?'Tutup cek keputusan':'Cek keputusan sekarang')}</button>
    <div className="home-what-if" id="home-what-if" hidden={!testing}>
      <ChoicePills label="Cek keputusan sekarang" value={kind} onChange={setKind} items={availableKinds}/>
      <div className="home-decision-input">
        <Num key={kind} label={kind==='once'?'Harga belanja':kind==='monthly'?'Biaya baru per bulan':'Setoran yang ingin diuji'}
          value={amount} example={kind==='save'?s.plan.savingTarget??500000:350000} onChange={value=>setAmount(kind,value)}/>
        {kind==='once'&&bankReady&&<DateField label="Tanggal belanja" value={purchaseDate} min={cash.today}
          max={cash.projection.end} onChange={setDate}/>}
      </div>
      {kind==='once'&&!bankReady&&!unchecked&&<button className="quiet" type="button" onClick={()=>openTarget('keputusan','cash-settings')}>
        {t('Perbarui saldo, cadangan, dan jadwal kas')} <ArrowRight size={16} aria-hidden="true"/></button>}
      <div aria-live="polite">
        {preview?.state==='date-needed'&&<p>{t('Pilih tanggal dalam kalender 45 hari ini.')}</p>}
        {preview?.state==='budget-needed'&&<p>{t('Isi pemasukan dan pengeluaran untuk menilai keputusan ini.')}</p>}
        {preview?.type==='once'&&<div className="home-decision-result" data-state={preview.state}>
          <strong>{t(preview.state==='fits'?'Belanja ini muat pada {date}':'Belanja ini menekan saldo pada {date}',
            {date:day(preview.state==='fits'?purchaseDate:preview.on)})}</strong>
          <p>{t(preview.state==='fits'?'Saldo terendah setelah belanja {amount}.':
            'Butuh tambahan {amount} untuk menjaga cadangan.',{amount:money(preview.state==='fits'?preview.lowest:preview.short)})}</p>
          {preview.state==='risk'&&<div className="check-actions">
            {preview.limit>0&&<button className="btn secondary" type="button" onClick={()=>setAmount('once',preview.limit)}>
              {t('Uji batas belanja {amount}',{amount:money(preview.limit)})}</button>}
            {preview.alternative&&<button className="quiet" type="button" onClick={()=>setDate(preview.alternative)}>
              {t('Coba tanggal {date}',{date:day(preview.alternative)})}</button>}
          </div>}
        </div>}
        {preview?.budget&&<div className="home-decision-result" data-state={preview.state}>
          <strong>{t(preview.state==='fits'?'Masih tersisa {amount} per bulan':'Perlu tambah ruang {amount} per bulan',
            {amount:money(preview.state==='fits'?preview.budget.flexibility:budgetCut)})}</strong>
          {preview.budget.savingFloor>0&&<p>{t('Setoran yang dihitung {amount} per bulan.',{amount:money(preview.budget.savingFloor)})}</p>}
          {preview.budget.goal&&preview.budget.baseMonth!==preview.budget.scenarioMonth&&<p>
            {t('Perkiraan {goal}: {before} → {after}.',{goal:t(s.goalNames[preview.budget.goal]),
              before:goalMonth(preview.budget.baseMonth),after:goalMonth(preview.budget.scenarioMonth)})}
          </p>}
          {preview.state==='risk'&&preview.limit>0&&<button className="btn secondary" type="button" onClick={()=>setAmount(kind,preview.limit)}>
            {t('Uji {amount} per bulan',{amount:money(preview.limit)})}</button>}
          {preview.state==='fits'&&kind==='save'&&<button className="btn secondary" type="button" onClick={()=>openTarget('rencana','plan-goals',{
            goalDraft:{kind:'monthly-saving',name:'Setoran bulanan',amount},
          })}>{t('Bawa setoran ke rencana')}</button>}
        </div>}
      </div>
    </div>
    {signal&&<PriorityBasis {...{s,assistant,toggleAI,signal}}/>}
  </section>;
}
