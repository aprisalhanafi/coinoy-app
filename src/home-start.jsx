import {useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,Check,Circle,ListChecks,X} from 'lucide-react';
import {PERSONAS} from '../domain/money-questions.js';
import {useCopy} from './i18n.jsx';
import {reducedMotion} from './motion.js';
import {DateField,Num,RequestNotice} from './ui.jsx';

export function focusHomeField(field) {
  const target=document.querySelector(`[data-home-field="${field}"] input`);
  if(!target)return false;
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:reducedMotion()?'instant':'smooth',block:'center'});
  return true;
}

function CashStart({data,income,request,space,onSaved,reload}) {
  const {t}=useCopy();
  const {settings}=data.calendar;
  const [balance,setBalance]=useState(settings.balance);
  const [balanceEdited,setBalanceEdited]=useState(false);
  const [date,setDate]=useState('');
  const [pay,setPay]=useState(income>0?income:null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(null);
  const existingIncome=settings.entries.some(entry=>entry.kind==='income');
  const conflict=error?.code==='calendar_changed';
  const valid=balance!==null&&(!date||pay>0)&&(balanceEdited||date!==''||!settings.balanceDate);

  async function save(event) {
    event.preventDefault();
    if(!valid||busy||conflict)return;
    const entries=date?[...settings.entries,{id:crypto.randomUUID(),kind:'income',label:t('Pemasukan berikutnya'),
      date,amount:pay,recurrence:'once',reliable:true,flexible:false,clearedThrough:null,skipped:[]}]:settings.entries;
    setBusy(true);setError(null);
    try {
      const saved=await request(space,{method:'POST',body:{requestId:crypto.randomUUID(),revision:data.revision,
        action:{type:'settings',settings:{...settings,balance,entries,confirmed:date?false:settings.confirmed,
          balanceDate:balanceEdited?data.today:settings.balanceDate??data.today}}}});
      onSaved(saved);
    } catch(problem) { setError(problem); }
    finally { setBusy(false); }
  }

  return <form className="home-cash-start" onSubmit={save}>
    <fieldset disabled={busy||conflict}>
      <Num label="Saldo yang bisa dipakai hari ini" signedValue value={balance} onChange={value=>{setBalance(value);setBalanceEdited(true);}}
        example={1500000} hint="Jumlah uang di dompet dan rekening belanja sehari-hari."/>
      {!existingIncome&&<DateField label="Tanggal pemasukan berikutnya" value={date} onChange={setDate} min={data.today} required={false}/>}
      {date&&<Num label="Jumlah pemasukan berikutnya" value={pay} onChange={setPay} example={8000000}/>}
      <p>{t(existingIncome?'Jadwal yang sudah ada tetap dipakai. Buka kalender untuk memeriksa atau mengubah tanggalnya.':
        'Isi tanggal jika pemasukan berikutnya sudah pasti. Tagihan dan jadwal berulang bisa ditambahkan di kalender kas.')}</p>
      <div className="preview-actions">
        <button className="btn primary" type="submit" disabled={!valid||busy}>{t(busy?'Menyimpan…':'Simpan saldo dan jadwal')}</button>
        <a className="action-link" href="#keputusan/kalender/jadwal">{t('Buka kalender kas')} <ArrowRight size={15} aria-hidden="true"/></a>
      </div>
    </fieldset>
    {error&&<RequestNotice error={error}>{conflict&&<button className="quiet" type="button" onClick={reload}>{t('Muat ulang')}</button>}</RequestNotice>}
  </form>;
}

function BasicsEditor({kind,s,persona,lockedEmergencyBalance,save,busy,onSaved}) {
  const {t,money}=useCopy();
  const profile=PERSONAS[persona??'worker'];
  const [income,setIncome]=useState(s.income);
  const [balance,setBalance]=useState(s.emergencyBalance);
  const [target,setTarget]=useState(s.targets.emergency>0?s.targets.emergency:null);
  const [expenses,setExpenses]=useState(()=>Object.fromEntries(s.budgetLines
    .filter(item=>item.amount>0||item.id==='unlisted').map(item=>[item.id,item.amount])));
  const [error,setError]=useState(null);
  const valid=kind==='income'?income!==null:kind==='spending'?Object.values(expenses).every(value=>value!==null):
    target>0&&balance!==null;

  async function submit(event) {
    event.preventDefault();
    if(!valid||busy)return;
    const change=kind==='income'?{income}:kind==='spending'?{expenses}:{emergency:{
      balance:lockedEmergencyBalance?undefined:balance,
      target:!s.plan.emergencyTarget&&target===s.targets.emergency?undefined:target,
    }};
    setError(null);
    if(await save(change,setError))onSaved();
  }

  return <form className="home-basics-form" onSubmit={submit}>
    <fieldset disabled={busy}>
      {kind==='income'&&<Num label={profile.income} value={income} onChange={setIncome} example={profile.incomeExample}/>}
      {kind==='spending'&&s.budgetLines.filter(item=>Object.hasOwn(expenses,item.id)).map(item=>
        <Num key={item.id} label={item.id==='unlisted'?'Pengeluaran yang belum dirinci':item.label} value={expenses[item.id]}
          onChange={amount=>setExpenses(previous=>({...previous,[item.id]:amount}))}/>)}
      {kind==='emergency'&&<>
        {lockedEmergencyBalance?<p>{t('Saldo dari catatan terakhir {amount}',{amount:money(balance)})} <a href="#catatan/saldo">{t('Perbarui saldo di riwayat')}</a></p>:
          <Num label="Saldo dana darurat" value={balance} onChange={setBalance} example={0} hint="Isi 0 kalau belum mulai menabung."/>}
        <Num label="Target dana darurat" value={target} onChange={setTarget} example={12000000}
          hint={!s.plan.emergencyTarget&&s.targets.emergency>0?'Target awal dihitung dari biaya pokok yang tercatat.':undefined}/>
      </>}
      <button className="btn primary" type="submit" disabled={!valid||busy}>{t(busy?'Menyimpan…':'Simpan')}</button>
    </fieldset>
    {error&&<RequestNotice error={error}/>}
  </form>;
}

// The quick sheets hold only the essentials; each one also opens the full page where every category or target lives.
const fullPages={
  income:{href:'#rencana/anggaran',label:'Buka anggaran lengkap'},
  spending:{href:'#rencana/anggaran',label:'Lihat semua kategori di Anggaran'},
  emergency:{href:'#rencana/tujuan',label:'Atur di Target dan setoran'},
};

function BasicsSheet({title,children,close,more}) {
  const {t}=useCopy();
  const id=useId();
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);
  return <dialog ref={dialog} className="feature-finder sheet home-basics-sheet" aria-labelledby={id}
    onCancel={event=>{event.preventDefault();close();}}>
    <header className="sheet-head"><h2 id={id}>{t(title)}</h2>
      <button type="button" className="sheet-close" onClick={close} aria-label={t('Tutup')}><X size={18} aria-hidden="true"/></button>
    </header>
    <div className="sheet-body">{children}
      {more&&<a className="btn secondary home-basics-more" href={more.href} onClick={close}>
        {t(more.label)} <ArrowRight size={16} aria-hidden="true"/></a>}
    </div>
  </dialog>;
}

export function HomeStart({s,cash,cashEnabled,lockedEmergencyBalance,request,space,persona,save,busy}) {
  const {t}=useCopy();
  const id=useId();
  const [editor,setEditor]=useState(null);
  const [saved,setSaved]=useState(false);
  const settings=cash.value?.calendar.settings;
  const items=[
    {kind:'income',title:persona==='student'?'Uang saku':'Pemasukan',done:s.income!==null},
    {kind:'spending',title:'Pengeluaran',done:s.budgetReady},
    ...(cashEnabled?[{kind:'cash',title:'Saldo kas',done:!!settings?.balanceDate&&settings.balance!==null}]:[]),
    {kind:'emergency',title:'Dana darurat',done:s.emergencyBalance!==null&&s.targets.emergency>0},
  ];
  const done=items.filter(item=>item.done).length;
  function open(item) {
    if(!item.done&&(item.kind==='income'||item.kind==='spending')&&focusHomeField(item.kind))return;
    setSaved(false);setEditor(item);
  }
  function onSaved() { setEditor(null);setSaved(true); }

  return <section className="home-start" data-guide="basics" aria-labelledby={id}>
    <header className="home-start-head">
      <h2 id={id}><ListChecks size={16} aria-hidden="true"/>{t(done===items.length?'Data dasar lengkap':'Lengkapi rencana')}</h2>
      <span>{t('{done} dari {total} selesai',{done,total:items.length})}</span>
    </header>
    <progress value={done} max={items.length} aria-labelledby={id}/>
    <ul className="home-start-actions">{items.map(item=><li key={item.kind}>
      <button className="quiet" type="button" data-done={item.done} onClick={()=>open(item)}
        aria-haspopup={item.done||item.kind==='cash'||item.kind==='emergency'?'dialog':undefined}>
        {item.done?<Check size={15} aria-hidden="true"/>:<Circle size={14} aria-hidden="true"/>}
        {t(item.title)} <span className="visually-hidden">({t(item.done?'selesai':'Belum diisi')})</span>
        {!item.done&&<ArrowRight size={14} className="home-start-arrow" aria-hidden="true"/>}
      </button>
    </li>)}</ul>
    {saved&&<p role="status">{t('Perubahan tersimpan.')}</p>}
    {editor&&<BasicsSheet title={editor.kind==='cash'?'Saldo dan jadwal':editor.title} close={()=>setEditor(null)} more={fullPages[editor.kind]}>
      {editor.kind==='cash'?cash.value?<CashStart data={cash.value} income={s.income} {...{request,space}} reload={cash.reload}
        onSaved={result=>{cash.setValue(result);onSaved();}}/>:
        cash.error?<RequestNotice error={cash.error}><button className="quiet" type="button" onClick={cash.reload}>{t('Coba lagi')}</button></RequestNotice>:
          <p role="status">{t('Memuat kalender kas')}</p>:
        <BasicsEditor kind={editor.kind} {...{s,persona,lockedEmergencyBalance,save,busy,onSaved}}/>}
    </BasicsSheet>}
  </section>;
}
