import {useEffect,useRef,useState} from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ChevronRight, Download, GripVertical, Pencil, Plus, Settings2, Trash2, Wallet, ArrowRight } from 'lucide-react';
import {BalanceCheck,freshness} from '../balance-check.jsx';
import {InboxLink,TransactionInbox} from '../transaction-inbox.jsx';
import {track} from '../usage.js';
import {DragGhost,DropDock,SelectionBar,UndoToast,useListGestures,useRowDrag,useStagedRemoval} from '../transaction-gestures.jsx';
import {accountFlow,activity,openingMonth,accountKinds,guessAccountKind,balances,exportActivity,findCategory,previewImport,refundStatus,sumActivity,toRupiah,transactionAmount} from '../../domain/preview/ledger.js';
import {currencies} from '../../domain/preview/values.js';
import {useCopy} from '../i18n.jsx';
import {BcaEvidence,bcaTime} from '../bca-evidence.jsx';
import {CheckField,ChoicePills,DateField,Details,Empty,Extras,Notice,Num,Panel,Skeleton,TextField} from '../ui.jsx';
import {AccountSwitch,useCashAccount,BigFigures,CashFlowFigures,Choice,LedgerAccount,LedgerCategory,NamedForm,NativeAmount,OutputRows,PreviewButton,TextArea,download,linkTo,newCategoryInput,newCategoryName,statusLabel} from './shared.jsx';


function AccountForm({existing,mutate,busy,onDone,personal,today,continueAfterSave,bankPreset}) {
  const {t}=useCopy();
  const blank={name:bankPreset??'',kind:'Bank',currency:'IDR',rate:1,opening:personal?null:0,openingDate:today,cash:true};
  const [draft,setDraft]=useState(existing??blank);
  const [kindChosen,setKindChosen]=useState(Boolean(existing||bankPreset));
  const [cashChosen,setCashChosen]=useState(Boolean(existing));
  const update=(key,value)=>setDraft(old=>({...old,[key]:value}));
  function rename(name) {
    setDraft(old=>{
      const kind=kindChosen?old.kind:guessAccountKind(name);
      return {...old,name,kind,cash:cashChosen?old.cash:kind!=='Kartu kredit'&&kind!=='Tabungan'};
    });
  }
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'account',...draft})){if(onDone)onDone();else{setDraft(blank);setKindChosen(false);setCashChosen(false);}}}}>
    <div className="preview-fields">
      <TextField label="Nama rekening atau dompet" value={draft.name} onChange={rename} placeholder="Contoh: BCA, GoPay, Dompet"/>
      <div className="amount-hero"><NativeAmount label={existing?'Saldo awal':'Saldo sekarang'} currency={draft.currency} value={draft.opening}
        onChange={value=>update('opening',value)} signedValue example={1400000}/></div>
      {/* Easier than working out an old starting balance: type what the bank app shows today and Coinoy works back. */}
      {existing&&personal&&<NativeAmount label="Atau isi saldo hari ini" currency={draft.currency}
        value={draft.opening==null?null:draft.opening+(existing.balance-existing.opening)}
        onChange={value=>update('opening',value==null?null:value-(existing.balance-existing.opening))}
        hint="Lihat di aplikasi bank. Saldo awal dihitung mundur dari transaksi yang sudah tercatat." example={1400000}/>}
    </div>
    {personal&&!existing&&<p className="muted small">{t('Lihat angkanya di aplikasi bank atau dompetmu. Transaksi yang kamu catat setelah ini otomatis menambah atau mengurangi saldo ini.')}</p>}
    {draft.name.trim()&&<p className="form-note"><Wallet size={16} aria-hidden="true"/>
      <span>{t('Jenis: {kind}',{kind:t(draft.kind)})} · {t(draft.cash?'dipakai untuk belanja sehari-hari':'tidak dihitung sebagai uang belanja')}</span></p>}
    <Extras includes={['Jenis','Mata uang','Tanggal saldo','Uang belanja harian']}>
      <div className="preview-fields">
        <Choice label="Jenis" value={draft.kind} onChange={value=>{setKindChosen(true);update('kind',value);}} items={accountKinds}/>
        <Choice label="Mata uang" value={draft.currency} onChange={value=>update('currency',value)} items={Object.keys(currencies)} disabled={!!existing}/>
        {personal&&<DateField label="Saldo ini per tanggal" value={draft.openingDate} onChange={value=>update('openingDate',value)} max={today}/>}
        {draft.currency!=='IDR'&&<Num label="Kurs: 1 unit = berapa rupiah" value={draft.rate} onChange={value=>update('rate',value)} integer={false} example={15000}/>}
      </div>
      {draft.kind!=='Kartu kredit'&&<CheckField label="Uang di sini dipakai untuk belanja sehari-hari" checked={draft.cash}
        onChange={value=>{setCashChosen(true);update('cash',value);}}/>}
    </Extras>
    <PreviewButton busy={busy} disabled={!draft.name.trim()||draft.opening==null||!(draft.currency==='IDR'||draft.rate>0)}>
      {continueAfterSave?'Simpan dan lanjut':'Simpan rekening'}
    </PreviewButton>
  </NamedForm>;
}

export function Accounts({state,mutate,busy,personal=false,today,activityLink=linkTo('aktivitas'),activityLabel='Lihat transaksi rekening',onAccountAdded,bankPreset}) {
  const {t,money,locale,day}=useCopy();
  const totals=balances(state.ledger);
  const [edit,setEdit]=useState(null);
  const editor=useRef(null);
  const edited=totals.find(row=>row.id===edit);
  const all=totals.reduce((value,row)=>value+row.rupiah,0);
  const available=totals.filter(row=>row.cash).reduce((value,row)=>value+row.rupiah,0);
  useEffect(()=>{
    editor.current?.focus();
  },[edit]);
  // A bank or wallet below zero almost always means a missing starting balance; the balance check-in asks for it.
  const sameTotals=totals.every(row=>row.cash);
  return <>
    <BigFigures items={[{label:'Uang harian',value:money(totals.some(row=>row.cash)?available:null)},
      ...(sameTotals?[]:[{label:'Saldo bersih rekening',value:money(totals.length?all:null)}]),
      {label:'Rekening aktif',value:totals.length}]}/>
    {personal&&<BalanceCheck ledger={state.ledger} {...{today,mutate,busy}}/>}
    <Panel title="Rekening dan dompet" description="Saldo dihitung dari saldo awal dan transaksi yang sudah tercatat.">
      <ul className="preview-rows">{totals.map(row=><li key={row.id}>
        <div><strong>{t(row.name)}</strong><small>{t(row.kind)} · {row.currency} · {t(row.cash?'Uang harian':'Di luar uang harian')}</small></div>
        <div className="preview-value"><strong>{money(row.rupiah)}</strong>{row.currency!=='IDR'&&<small>
          {new Intl.NumberFormat(locale,{style:'currency',currency:row.currency}).format(row.balance/currencies[row.currency])}
        </small>}<small>{personal?(row.cash?freshness(t,row,today):t('Saldo awal per {date}',{date:day(row.openingDate)})):t('Dicek {date}',{date:day(row.checked)})}</small></div>
        <button className="quiet" onClick={()=>setEdit(row.id)} type="button">{t('Ubah')}</button>
      </li>)}</ul>
      {edited?<div ref={editor} tabIndex={-1}>
        <Details key={edited.id} title="Ubah rekening" open>
          <AccountForm existing={edited} {...{mutate,busy,personal,today}} onDone={()=>setEdit(null)}/>
          <button type="button" className="quiet" onClick={()=>setEdit(null)}>{t('Batal')}</button>
        </Details>
      </div>
        :<Details title="Tambah rekening" open={Boolean(bankPreset)||personal&&totals.length===0}>
          <AccountForm {...{mutate,busy,personal,today,bankPreset}} onDone={onAccountAdded} continueAfterSave={Boolean(onAccountAdded)}/>
        </Details>}
    </Panel>
    {totals.length>0&&<a className="preview-inline-link" href={activityLink}>{t(activityLabel)} <ArrowLeftRight size={16} aria-hidden="true"/></a>}
  </>;
}

function emptyTransaction(today,account) {
  return {date:today,label:'',amount:null,kind:'expense',account,destination:'',category:'',splits:[],tags:'',note:'',pending:false};
}

const kindPills=[{value:'expense',label:'Keluar',Icon:ArrowUpRight},{value:'income',label:'Masuk',Icon:ArrowDownLeft},{value:'transfer',label:'Pindah',Icon:ArrowLeftRight}];
// "Masuk" and "Keluar" mean sign in and sign out in the shared copy, so money directions get their own English words.
const flowWords={expense:'Money out',income:'Money in',transfer:'Move'};
export const flowPills=(items,language)=>language==='en'?items.map(item=>({...item,label:flowWords[item.value]??item.label})):items;

export function TransactionForm({ledger,today,mutate,busy,existing,initial,onDone,personal=false,guided=false,fixedKind=false,budgetLines=[]}) {
  const {t,language}=useCopy();
  const defaults=emptyTransaction(today,ledger.accounts[0].id);
  const [draft,setDraft]=useState(existing?{...existing,tags:existing.tags.join(', ')}:{...defaults,...initial});
  const [track,setTrack]=useState(Boolean(existing?.refundExpected));
  const sourceAccount=ledger.accounts.find(row=>row.id===draft.account);
  const {currency='IDR',openingDate}=sourceAccount??{};
  const destinationDate=draft.kind==='transfer'&&ledger.accounts.find(row=>row.id===draft.destination)?.openingDate;
  const since=[openingDate,destinationDate].filter(Boolean).sort().at(-1);
  const update=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const validSplit=!draft.splits.length || draft.splits.every(part=>part.category&&part.amount>0)
    && draft.splits.reduce((sum,part)=>sum+part.amount,0)===draft.amount;
  const singleAccount=ledger.accounts.length===1&&draft.kind!=='transfer';
  const showKind=!fixedKind&&!draft.refundFor;
  const guessed=draft.kind==='transfer'||draft.refundFor?'':draft.category||(draft.label.trim()?findCategory(ledger,draft.label):'');
  const categoryName=newCategoryName(guessed)||guessed&&t(ledger.categories.find(item=>item.id===guessed)?.name);
  function source(account) {
    if(account!==draft.account)setDraft(old=>({...old,account,amount:guided?old.amount:null,splits:[],refundExpected:0}));
  }
  function changeSplit(index,key,value) {
    setDraft(old=>({...old,splits:old.splits.map((part,i)=>i===index?{...part,[key]:value}:part)}));
  }
  async function submit() {
    // A category typed in the picker ("new:Rokok") is created together with the transaction.
    const created=draft.kind!=='transfer'&&newCategoryInput(draft.category,budgetLines);
    const ok=await mutate({type:'transaction',...draft,label:draft.label.trim()||t('Pindah uang'),
      ...(created?{category:'',newCategory:created}:{})});
    if (!ok) return;
    if(onDone)onDone();
    else setDraft({...defaults,...initial});
  }
  const extras=[...(draft.kind!=='transfer'&&!draft.refundFor?['Kategori']:[]),...(personal&&draft.kind==='expense'?['Talangan']:[]),
    'Catatan',...(draft.kind==='expense'?['Bagi ke beberapa kategori']:[]),'Belum selesai diproses'];
  return <NamedForm onSubmit={submit}>
    {showKind&&<ChoicePills label="Uangnya" value={draft.kind} onChange={value=>setDraft(old=>({...old,kind:value,splits:[]}))}
      items={flowPills(guided?kindPills.filter(kind=>kind.value!=='transfer'):kindPills,language)}/>}
    <div className="amount-hero"><NativeAmount label="Jumlah" value={draft.amount} onChange={value=>update('amount',value)} {...{currency}} example={draft.kind==='income'?8000000:250000}/></div>
    <div className="preview-fields">
      <TextField label={draft.kind==='income'?'Dari mana?':draft.kind==='transfer'?'Untuk apa? (opsional)':'Untuk apa?'} value={draft.label}
        onChange={value=>update('label',value)} maxLength={80}
        placeholder={draft.kind==='income'?'Gaji, bonus, jual barang':draft.kind==='transfer'?'Isi saldo GoPay':'Makan siang, bensin, belanja'}/>
      <DateField label="Tanggal" value={draft.date} onChange={value=>update('date',value)} min={since} max={today}/>
      {!singleAccount&&<LedgerAccount {...{ledger}} label={draft.kind==='income'?'Masuk ke':draft.kind==='transfer'?'Dari':'Pakai uang dari'}
        value={draft.account} onChange={source}/>}
      {draft.kind==='transfer'&&<LedgerAccount {...{ledger}} label="Ke" value={draft.destination} onChange={value=>update('destination',value)}/>}
    </div>
    {(singleAccount||categoryName)&&<p className="form-note"><Wallet size={16} aria-hidden="true"/><span>
      {singleAccount&&t(draft.kind==='income'?'Masuk ke {name}':'Dari {name}',{name:t(sourceAccount?.name)})}
      {singleAccount&&categoryName&&' · '}
      {categoryName&&<>{t('Kategori')} <strong>{categoryName}</strong>{!draft.category&&' '+t('(otomatis)')}</>}
    </span></p>}
    <Extras includes={extras}>
      <div className="preview-fields">
        {draft.kind!=='transfer'&&!draft.refundFor&&<LedgerCategory {...{ledger}} value={draft.category} onChange={value=>update('category',value)} automatic
          budgetLines={personal&&draft.kind==='expense'?budgetLines:[]} creatable={personal}/>}
        <TextField label="Catatan" value={draft.note} onChange={value=>update('note',value)} maxLength={220}/>
        <TextField label="Label pencarian (pisahkan dengan koma)" value={draft.tags} onChange={value=>update('tags',value)} maxLength={100}/>
      </div>
      {personal&&draft.kind==='expense'&&<>
        <CheckField label="Ini talangan: nanti ada yang mengganti uangnya" checked={track} onChange={value=>{
          setTrack(value);if(!value)update('refundExpected',0);
        }}/>
        {track&&<NativeAmount label="Berapa yang akan diganti" currency={currency} value={draft.refundExpected}
          onChange={value=>update('refundExpected',value??0)} example={100000}/>}
      </>}
      {draft.kind==='expense'&&<div className="preview-stack">
        {draft.splits.map((part,index)=><div className="preview-fields split-line" key={index}>
          <LedgerCategory ledger={ledger} label={t('Kategori bagian {n}',{n:index+1})} value={part.category}
            onChange={value=>changeSplit(index,'category',value)}/>
          <NativeAmount currency={currency} label={t('Jumlah bagian {n}',{n:index+1})} value={part.amount}
            onChange={value=>changeSplit(index,'amount',value)}/>
          <button type="button" className="quiet" onClick={()=>update('splits',draft.splits.filter((_,i)=>i!==index))}>{t('Hapus bagian')}</button>
        </div>)}
        <button type="button" className="quiet preview-inline-link" disabled={draft.splits.length>=10}
          onClick={()=>update('splits',[...draft.splits,{category:'',amount:null}])}><Plus size={16} aria-hidden="true"/> {t('Bagi ke beberapa kategori')}</button>
        {!validSplit&&<p className="negative small">{t('Jumlah semua bagian harus sama dengan total.')}</p>}
      </div>}
      <CheckField label="Belum selesai diproses (saldo belum berubah)" checked={draft.pending} onChange={value=>update('pending',value)}/>
    </Extras>
    <PreviewButton busy={busy} disabled={!sourceAccount||!draft.date||!(draft.label.trim()||draft.kind==='transfer')||!(draft.amount>0)||!validSplit||
      (personal&&track&&draft.kind==='expense'&&!(draft.refundExpected>0&&draft.refundExpected<=draft.amount))||(draft.kind==='transfer'&&
      (!draft.destination||draft.destination===draft.account))}>{draft.kind==='income'?'Simpan uang masuk':draft.kind==='transfer'?'Simpan pindah uang':'Simpan pengeluaran'}</PreviewButton>
  </NamedForm>;
}

function RecordRefund({expense,ledger,today,toRecord,mutate,busy,onDone}) {
  const {t}=useCopy();
  const [amount,setAmount]=useState(null);
  const [date,setDate]=useState(today);
  const [account,setAccount]=useState(expense.account);
  const accounts=ledger.accounts.filter(row=>row.currency===expense.currency);
  const min=[expense.date,accounts.find(row=>row.id===account)?.openingDate].filter(Boolean).sort().at(-1);
  return <NamedForm onSubmit={async()=>{
    if(await mutate({type:'transaction',kind:'income',account,amount,date,refundFor:expense.id,
      label:t('Penggantian · {name}',{name:expense.label}).slice(0,80),category:'lain'}))onDone();
  }}>
    <div className="preview-fields">
      <NativeAmount label="Jumlah yang sudah kembali" currency={expense.currency} value={amount} onChange={setAmount} example={toRecord}/>
      <Choice label="Rekening penerima" items={accounts.map(row=>({value:row.id,label:row.name}))} value={account} onChange={setAccount}/>
      <DateField label="Tanggal uang kembali" value={date} min={min} max={today} onChange={setDate}/>
    </div>
    <PreviewButton busy={busy} disabled={!(amount>0&&amount<=toRecord)}>Simpan uang kembali</PreviewButton>
  </NamedForm>;
}

function Reimbursements({ledger,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [selected,setSelected]=useState(null);
  const expenses=activity(ledger).filter(row=>!row.pending&&row.refundExpected>0);
  return <Panel title="Uang yang perlu diganti" description="Catat uang kembali pada pengeluaran asalnya. Saldo berubah saat uang benar-benar diterima.">
    {!expenses.length?<Empty title="Belum ada talangan" body="Saat mencatat pengeluaran, tandai bahwa ada uang yang akan diganti."
      action={<a className="btn primary" href="#harian/mutasi/catat">{t('Catat transaksi')}</a>}/>:<div className="preview-stack">
      {expenses.map(expense=>{
        const status=refundStatus(ledger,expense,today);
        const show=amount=>money(toRupiah(amount,expense.currency,expense.rate));
        return <article className="daily-proposal" key={expense.id}>
          <h3>{expense.label}</h3>
          <OutputRows items={[['Jumlah yang ditunggu',show(expense.refundExpected)],['Sudah kembali',show(status.received)],['Belum kembali',show(status.remaining)]]}/>
          {status.toRecord>0&&<button type="button" className="btn secondary"
            onClick={()=>setSelected(selected===expense.id?null:expense.id)}>{t(selected===expense.id?'Batal':'Catat uang kembali')}</button>}
          {selected===expense.id&&<RecordRefund key={expense.id} {...{ledger,today,expense,mutate,busy}}
            toRecord={status.toRecord} onDone={()=>setSelected(null)}/>}
          {status.refunds.length>0&&<Details title="Riwayat uang kembali">
            <ul className="preview-rows">{status.refunds.map(row=><li key={row.id}>
              <span>{row.date}{row.pending?' · '+t('Belum selesai'):''}</span><strong>{money(transactionAmount(row))}</strong>
            </li>)}</ul>
          </Details>}
        </article>;
      })}
    </div>}
    <a className="action-link" href="#harian/rekening">{t('Cek saldo rekening')} <ArrowRight size={16} aria-hidden="true"/></a>
  </Panel>;
}

function Categories({ledger,mutate,busy,dedicated=false}) {
  const {t}=useCopy();
  const [name,setName]=useState(''),[parent,setParent]=useState(''),[rule,setRule]=useState(''),[category,setCategory]=useState('');
  const Container=dedicated?Panel:Details;
  return <Container title="Kategori dan aturan">
    <NamedForm onSubmit={async()=>{if(await mutate({type:'category',name,parent})){setName('');setParent('');}}}>
      <div className="preview-fields">
        <TextField label="Kategori baru" value={name} onChange={setName} maxLength={36}/>
        <Choice label="Induk (opsional)" value={parent} onChange={setParent}
          items={[{value:'',label:'Tanpa induk'},...ledger.categories.filter(row=>!row.parent).map(row=>({value:row.id,label:row.name}))]}/>
      </div>
      <PreviewButton busy={busy} disabled={!name.trim()}>Tambah kategori</PreviewButton>
    </NamedForm>
    <NamedForm onSubmit={async()=>{if(await mutate({type:'rule',match:rule,category})){setRule('');setCategory('');}}}>
      <div className="preview-fields">
        <TextField label="Keterangan mengandung" value={rule} onChange={setRule} placeholder="Kedai" maxLength={45}/>
        <LedgerCategory {...{ledger}} value={category} onChange={setCategory}/>
      </div>
      <PreviewButton busy={busy} disabled={!rule.trim()||!category}>Simpan aturan</PreviewButton>
    </NamedForm>
    {ledger.rules.length>0&&<ul className="preview-label-list">{ledger.rules.map(item=><li key={item.id}>{item.match} → {t(ledger.categories.find(row=>row.id===item.category)?.name)}</li>)}</ul>}
  </Container>;
}

function ImportPanel({ledger,today,mutate,busy,personal,dedicated=false}) {
  const {t,money}=useCopy();
  const [body,setBody]=useState(''),[label,setLabel]=useState(personal?'Mutasi CSV':'Mutasi CSV uji'),[account,setAccount]=useState(ledger.accounts[0].id);
  const [mapping,setMapping]=useState({}),[show,setShow]=useState(false),[problem,setProblem]=useState(''),[undo,setUndo]=useState('');
  const [saved,setSaved]=useState(0);
  const [reading,setReading]=useState(false);
  const [saving,setSaving]=useState(false);
  let preview=null;
  let parseIssue='';
  if(show) {
    try {preview=previewImport(ledger,body,account,mapping,today);}
    catch(error){parseIssue=error.message;}
  }
  const count=preview?.rows.filter(row=>row.row&&!row.duplicate).length??0;
  const duplicates=preview?.rows.filter(row=>row.duplicate).length??0;
  const invalid=preview?.rows.filter(row=>row.error).length??0;
  const template='tanggal,keterangan,nominal,jenis\n'+today+',Kedai CSV contoh,52000,keluar\n'+today+',Komisi CSV contoh,400000,masuk\n';
  async function loadFile(event) {
    const input=event.target;
    const file=input.files?.[0];
    if(!file)return;
    input.value='';
    if(file.size>150_000){setProblem('CSV maksimal 150 KB.');return;}
    setReading(true);setProblem('');
    try {setBody(await file.text());setLabel(file.name.slice(0,80));setMapping({});setShow(false);setSaved(0);}
    catch{setProblem('File sumber tidak bisa dibaca.');}
    finally{setReading(false);}
  }
  const Container=dedicated?Panel:Details;
  return <Container title={dedicated?'Sumber transaksi':'Impor transaksi CSV'} description="Periksa kolom, kategori, dan duplikat sebelum menyimpan.">
    <div className="preview-form">
      <LedgerAccount {...{ledger}} value={account} onChange={setAccount}/>
      <label className="field"><span>{t('Pilih file CSV')}</span><input type="file" accept=".csv,text/csv" onChange={loadFile} disabled={reading||busy}/></label>
      {reading&&<Skeleton label="Memeriksa isi file" layout="result"/>}
      <TextArea label="Atau tempel isi CSV" value={body} onChange={value=>{setBody(value);setShow(false);setMapping({});setSaved(0);setProblem('');}}
        placeholder="tanggal,keterangan,nominal,jenis" maxLength={150000}/>
      <div className="preview-actions">
        {personal?<button type="button" className="btn secondary" onClick={()=>download('template-mutasi-coinoy.csv','tanggal,keterangan,nominal,jenis\r\n')}>{t('Template CSV')}</button>
          :<button type="button" className="btn secondary" onClick={()=>{setBody(template);setLabel('Contoh mutasi CSV');setMapping({});setShow(true);}}>{t('Isi contoh CSV')}</button>}
        <button type="button" className="btn primary" onClick={()=>{setShow(true);setSaved(0);}} disabled={reading||!body.trim()}>{t('Pratinjau impor')}</button>
      </div>
      {saved>0&&<Notice tone="success" live>{t('{n} transaksi baru tersimpan.',{n:saved})}{dedicated&&
        <a className="action-link" href="#harian/mutasi">{t('Lihat riwayat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>}</Notice>}
      {(problem||parseIssue)&&<Notice tone="error">{problem||parseIssue}</Notice>}
      {preview&&<div className="preview-stack">
        <div className="preview-fields">{[['date','Kolom tanggal'],['label','Kolom keterangan'],['amount','Kolom jumlah'],['kind','Kolom jenis']].map(([key,title])=>
          <Choice key={key} label={title} value={String(preview.column[key])} onChange={value=>setMapping(old=>({...old,[key]:Number(value)}))}
            items={[{value:'-1',label:'Belum dipilih'},...preview.columns.map((name,i)=>({value:String(i),label:name||t('Kolom {n}',{n:i+1})}))]}/>)}</div>
        {preview.needsMapping?<Notice>{t('Petakan tanggal, keterangan, dan jumlah.')}</Notice>:<>
          <p className="muted">{t('{new} baru · {duplicates} duplikat · {invalid} perlu diperbaiki',{new:count,duplicates,invalid})}</p>
          <ul className="preview-rows">{preview.rows.slice(0,8).map(item=><li key={item.line}>
            <strong>{item.row?.label??t('Baris {n}',{n:item.line})}</strong>
            <small>{item.error?t(item.error):item.duplicate?t('Duplikat'):money(transactionAmount(item.row))}</small>
          </li>)}</ul>
          <button type="button" className="btn primary" disabled={reading||busy||!count||!!invalid} onClick={async()=>{
            setSaving(true);
            try {if(await mutate({type:'ledger-import',csv:body,account,mapping,label})){setShow(false);setSaved(count);}}
            finally{setSaving(false);}
          }}>{t(saving?'Menyimpan…':'Simpan transaksi baru')}</button>
        </>}
      </div>}
      {ledger.batches.length>0&&<ul className="preview-rows">{ledger.batches.toReversed().map(batch=><li key={batch.id}>
        <div><strong>{batch.label}</strong><small>{t(statusLabel(batch.status))} · {batch.count}</small></div>
        {batch.status==='imported'&&<button className="quiet" disabled={busy} type="button" onClick={async()=>{
          if(undo!==batch.id){setUndo(batch.id);return;}
          if(await mutate({type:'ledger-undo',id:batch.id}))setUndo('');
        }}>{t(undo===batch.id?'Konfirmasi urungkan':'Urungkan impor')}</button>}
      </li>)}</ul>}
    </div>
  </Container>;
}

function EntryPanel({ledger,today,mutate,busy,view,accountsLink,receiptDraft,onReceiptApplied,transactionDraft,onTransactionApplied,budgetLines}) {
  const {t}=useCopy();
  const [saved,setSaved]=useState(false);
  const form=useRef(null);
  const onward=useRef(null);
  const restarting=useRef(false);
  const receipt=view==='struk';
  const salary=view==='gaji';
  const entryLink=salary?'#harian/laporan/gajian':'#harian';
  const receiptAccount=receipt&&ledger.accounts.find(row=>row.currency==='IDR');
  const transactionLedger=transactionDraft?{...ledger,accounts:ledger.accounts.filter(row=>row.currency==='IDR')}:ledger;
  useEffect(()=>{
    if(saved)onward.current?.focus();
    else if(restarting.current) {
      form.current?.querySelector('input')?.focus();
      restarting.current=false;
    }
  },[saved]);
  if(receipt&&!receiptDraft&&!saved)return <Empty title="Draf struk belum tersedia"
    body="Buka dokumen struk dan pilih Tinjau draf pengeluaran."
    action={<a className="btn primary" href="#data/dokumen">{t('Buka dokumen')}</a>}/>;
  if(receipt&&!receiptAccount)return <Empty title="Perlu rekening rupiah"
    body="Tambahkan rekening rupiah untuk memakai draf struk."
    action={<a className="btn primary" href={accountsLink} data-replace-route>{t('Ke rekening')}</a>}/>;
  if(transactionDraft&&!transactionLedger.accounts.length)return <Empty title="Perlu rekening rupiah"
    body="Tambah rekening rupiah untuk memakai draf transaksi ini."
    action={<a className="btn primary" href={accountsLink} data-replace-route>{t('Ke rekening')}</a>}/>;
  return <Panel title={receipt?'Periksa rincian struk':'Rincian transaksi'} className="journey-editor">
    {saved?<div className="stack">
      <Notice tone="success" live>{t('Transaksi tersimpan.')}</Notice>
      <div className="task-saved-actions">
        <a ref={onward} className="btn primary" href={entryLink}>
          {t(salary?'Tinjau gajian':'Lihat riwayat transaksi')} <ChevronRight size={16} aria-hidden="true"/>
        </a>
        {!receipt&&<button type="button" className="btn secondary" onClick={()=>{
          restarting.current=true;setSaved(false);
        }}>{t('Catat transaksi lagi')}</button>}
      </div>
    </div>:<div ref={form}>
      {receipt&&<Notice>{t('Periksa rekening, tanggal, dan jumlah dari struk sebelum menyimpan transaksi.')}</Notice>}
      {transactionDraft&&<Notice>{t('Draf dari ceritamu. Pilih rekening dan periksa tanggal serta jumlah.')}
        <button className="quiet" type="button" onClick={onTransactionApplied}>{t('Isi transaksi dari awal')}</button>
      </Notice>}
      <TransactionForm key={transactionDraft?'guided':receiptDraft?.evidence??''} ledger={transactionLedger} {...{today,mutate,busy,budgetLines}} personal
        guided={Boolean(transactionDraft)} fixedKind={salary}
        initial={receipt?{...receiptDraft,date:receiptDraft.date??'',account:receiptAccount.id}
          :salary?{kind:'income',category:'gaji',label:t('Gaji')}
          :transactionDraft?{...transactionDraft,date:transactionDraft.date??'',account:''}:undefined}
        onDone={()=>{setSaved(true);if(receipt)onReceiptApplied?.();if(transactionDraft)onTransactionApplied?.();}}/>
    </div>}
  </Panel>;
}

function linkedAccount() {
  try {return new URLSearchParams(location.hash.split('?')[1]??'').get('rekening')??'';} catch {return '';}
}

export function Activity({state,today,mutate,busy,personal=false,accountsLink=linkTo('rekening'),view='',receiptDraft,onReceiptApplied,
  transactionDraft,onTransactionApplied,entryFromHeader=false,shortcuts,budgetLines=[],assistantAvailable}) {
  const {t,money,signed,locale,month,language}=useCopy();
  const {ledger}=state;
  const [query,setQuery]=useState(''),[plainAccount,setPlainAccount]=useState(''),[edit,setEdit]=useState(null),[remove,setRemove]=useState(false);
  // Personal history opens on the account picked on Beranda, or the one named in the link (?rekening=).
  const [cashAccount,setCashAccount]=useCashAccount(ledger.accounts,personal?linkedAccount():'');
  const account=personal?cashAccount:plainAccount, setAccount=personal?setCashAccount:setPlainAccount;
  const [selected,setSelected]=useState([]),[newCategory,setNewCategory]=useState('');
  const removal=useStagedRemoval(mutate);
  const [limit,setLimit]=useState(30);
  const [period,setPeriod]=useState(()=>personal?openingMonth(ledger,today):today.slice(0,7)),[kind,setKind]=useState(''),[category,setCategory]=useState('');
  const [categoryRow,setCategoryRow]=useState(null);
  const editor=useRef(null);
  const categoryEditor=useRef(null);
  const categoryTrigger=useRef(null);
  useEffect(()=>{
    editor.current?.focus();
  },[edit]);
  useEffect(()=>{
    if(categoryRow)categoryEditor.current?.querySelector('.option-trigger')?.focus({preventScroll:true});
  },[categoryRow]);
  const months=[...new Set([today.slice(0,7),...ledger.transactions.map(row=>row.date.slice(0,7))])].sort().reverse();
  const hidden=new Set(removal.hidden);
  const results=activity(ledger,{query,account,...(personal?{from:period+'-01',to:period+'-31',category}:{})})
    .filter(row=>!hidden.has(row.id)&&(!personal||!kind||row.kind===kind))
    .sort((left,right)=>right.date.localeCompare(left.date)||(right.bank?.occurredAt??'').localeCompare(left.bank?.occurredAt??''));
  const accountTotals=personal&&account&&!category&&!kind;
  const totals=accountTotals?accountFlow(ledger,{from:period+'-01',to:period+'-31',account}):sumActivity(results,personal?category:'');
  const entry=ledger.transactions.find(row=>row.id===edit);
  const categories=Object.fromEntries(ledger.categories.map(row=>[row.id,row.name]));
  const banks=Object.fromEntries(ledger.accounts.map(row=>[row.id,row.name]));
  const shown=results.slice(0,limit);
  const order=shown.map(row=>row.id);
  const chosen=results.filter(row=>selected.includes(row.id)).map(row=>row.id);
  const recategorizable=ids=>results.filter(row=>ids.includes(row.id)&&row.kind!=='transfer'&&!row.splits.length).map(row=>row.id);
  const visibleSelections=recategorizable(chosen);
  function removeRows(ids,source) {
    removal.stage(ids,source);
    setSelected(old=>old.filter(id=>!ids.includes(id)));
    if(ids.includes(edit))setEdit(null);
    if(ids.includes(categoryRow))setCategoryRow(null);
  }
  const gestures=useListGestures({order,selected:chosen,setSelected,onRemove:removeRows});
  const dragging=useRowDrag({selected:chosen,onDrop:async(ids,target)=>{
    track('transactions.drag-drop');
    if(target==='trash')return removeRows(ids);
    const eligible=recategorizable(ids);
    if(target.startsWith('category:')&&eligible.length&&await mutate({type:'transaction-category',ids:eligible,category:target.slice(9)}))
      setSelected(old=>old.filter(id=>!eligible.includes(id)));
  }});
  // The dock offers the categories used most in this view as drop targets next to the trash.
  const usage=new Map();
  for(const row of results)if(row.kind!=='transfer'&&!row.splits.length&&row.category)usage.set(row.category,(usage.get(row.category)??0)+1);
  const dockCategories=dragging.drag&&recategorizable(dragging.drag.ids).length
    ?[...usage].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([id])=>ledger.categories.find(row=>row.id===id)).filter(Boolean):[];
  if(!ledger.accounts.length&&personal&&['catat','gaji'].includes(view))return <Panel className="journey-editor"
    title={view==='gaji'?'Gajinya masuk ke mana?':'Uangmu disimpan di mana?'}
    description="Cukup sekali. Setelah disimpan, kamu langsung lanjut mencatat.">
    <AccountForm {...{mutate,busy,today}} personal continueAfterSave onDone={()=>{}}/>
  </Panel>;
  if(!ledger.accounts.length)return <>{shortcuts}<Empty title="Belum ada rekening" body="Tambahkan rekening untuk mulai mencatat atau mengimpor mutasi."
      action={<a className="btn primary" href={accountsLink} data-replace-route={personal&&view?true:undefined}>
        {t(personal?'Tambah rekening':'Ke rekening')}
      </a>}/></>;
  if(personal&&['catat','gaji','struk'].includes(view))return <EntryPanel key={view}
    {...{ledger,today,mutate,busy,view,accountsLink,receiptDraft,onReceiptApplied,transactionDraft,onTransactionApplied,budgetLines}}/>;
  if(personal&&view==='impor')return <ImportPanel {...{ledger,today,mutate,busy,personal}} dedicated/>;
  if(personal&&view==='kategori')return <Categories {...{ledger,mutate,busy}} dedicated/>;
  if(personal&&view==='talangan')return <Reimbursements {...{ledger,today,mutate,busy}}/>;
  if(personal&&view==='tinjau')return <TransactionInbox {...{ledger,today,mutate,busy}}/>;
  const hasActual=results.some(row=>!row.pending);
  const dateLabel=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const exportButton=<button type="button" className="btn secondary" onClick={()=>download(personal?'coinoy-mutasi.csv':'coinoy-mutasi-uji.csv',exportActivity(ledger,results))}>
    <Download size={16} aria-hidden="true"/>{t('Unduh transaksi CSV')}</button>;
  function closeCategory() {
    setCategoryRow(null);
    categoryTrigger.current?.focus({preventScroll:true});
  }
  return <>
    {personal&&<AccountSwitch accounts={ledger.accounts} value={account} onChange={setAccount} amounts={Object.fromEntries([
      ['',balances(ledger).reduce((sum,row)=>sum+row.rupiah,0)],...balances(ledger).map(row=>[row.id,row.rupiah])])}/>}
    {personal&&assistantAvailable&&<a className="action-link" href="#bantu?topik=transaction">
      {t('Asisten Coinoy')} <ArrowRight size={16} aria-hidden="true"/></a>}
    {personal&&<InboxLink ledger={ledger} today={today}/>}
    {(hasActual||!entryFromHeader)&&<CashFlowFigures totals={hasActual?totals:null} account={accountTotals}/>}
    <Panel title="Transaksi rekening" className="transaction-history" action={personal?undefined:exportButton}>
      <div className="preview-stack">
        {personal&&!entryFromHeader&&<div className="preview-actions">
          <a className="btn primary" href="#harian/mutasi/catat"><Plus size={16} aria-hidden="true"/>{t('Catat transaksi')}</a>
        </div>}
        {!personal&&<>
          <Details title="Catat transaksi"><TransactionForm {...{ledger,today,mutate,busy}}/></Details>
          <ImportPanel {...{ledger,today,mutate,busy,personal}}/>
          <Categories {...{ledger,mutate,busy}}/>
        </>}
        <div className="preview-fields">
          <TextField label="Cari transaksi atau tag" value={query} onChange={setQuery} placeholder="Belanja, transportasi, atau tag"/>
          {personal?<Choice label="Bulan" value={period} onChange={setPeriod} items={months.map(key=>({value:key,label:month(key)}))}/>
            :<Choice label="Filter rekening" value={account} onChange={setAccount}
              items={[{value:'',label:'Semua rekening'},...ledger.accounts.map(row=>({value:row.id,label:row.name}))]}/>}
        </div>
        {personal&&<ChoicePills label="Arus transaksi" value={kind} onChange={setKind} items={[
          // "Masuk" and "Keluar" are also sign in and sign out in the shared copy, so these labels are picked per language.
          {value:'',label:language==='en'?'All':'Semua'},{value:'income',label:language==='en'?'Money in':'Masuk',Icon:ArrowDownLeft},
          {value:'expense',label:language==='en'?'Money out':'Keluar',Icon:ArrowUpRight},{value:'transfer',label:'Pindah',Icon:ArrowLeftRight},
        ]}/>}
        {personal&&<Details title={ledger.accounts.length>1?'Filter kategori':'Filter rekening dan kategori'} open={Boolean(category||(ledger.accounts.length<2&&account))}>
          <div className="preview-fields">
            {ledger.accounts.length<2&&<Choice label="Filter rekening" value={account} onChange={setAccount}
              items={[{value:'',label:'Semua rekening'},...ledger.accounts.map(row=>({value:row.id,label:row.name}))]}/>}
            <Choice label="Kategori" value={category} onChange={setCategory} items={[
              {value:'',label:'Semua kategori'},...ledger.categories.map(row=>({value:row.id,label:row.name})),
            ]}/>
          </div>
        </Details>}
        {personal&&<Details title="Alat transaksi lain" icon={Settings2} className="transaction-tools">
          <div className="preview-actions">
            {exportButton}
            <a className="action-link" href="#harian/mutasi/impor">{t('Impor transaksi CSV')} <ArrowRight size={16} aria-hidden="true"/></a>
            <a className="action-link" href="#harian/mutasi/talangan">{t('Talangan dan uang kembali')} <ArrowRight size={16} aria-hidden="true"/></a>
            <a className="action-link" href="#harian/mutasi/kategori">{t('Atur kategori')} <ArrowRight size={16} aria-hidden="true"/></a>
          </div>
        </Details>}
        {results.length>0?<ul className="preview-rows transaction-list" aria-label={t('Transaksi rekening')} ref={gestures.list}
          data-selecting={chosen.length>0||undefined} {...gestures.handlers}
          onKeyDown={event=>{
            if(event.target.closest('input:not([type=checkbox]),textarea,select'))return;
            if(['Delete','Backspace'].includes(event.key)&&chosen.length){event.preventDefault();removeRows(chosen);}
            if(event.key==='Escape'&&chosen.length)setSelected([]);
          }}>{shown.map(row=>{
          const transfer=row.kind==='transfer';
          const selectable=!transfer&&!row.splits.length;
          const categoryName=t(transfer?'Transfer':row.refundFor?'Uang kembali':categories[row.category]);
          const showTime=personal&&row.bank?.date===row.date;
          const categoryOpen=categoryRow===row.id;
          const categoryId='transaction-category-'+row.id;
          const amount=transactionAmount(row);
          const isChosen=chosen.includes(row.id);
          return <li key={row.id} className="transaction-row" data-row-id={row.id} data-selected={isChosen||undefined}
            data-dragging={dragging.drag?.ids.includes(row.id)||undefined}>
            <div className="transaction-swipe-under" aria-hidden="true">
              <span className="transaction-swipe-select"><Check size={18}/>{t('Pilih')}</span>
              <span className="transaction-swipe-delete">{t('Hapus')}<Trash2 size={18}/></span>
            </div>
            <div className="transaction-row-body">
              <input type="checkbox" aria-label={t('Pilih {name}',{name:row.label})}
                checked={isChosen} onChange={event=>gestures.toggle(row.id,event)}/>
              <div className="transaction-row-info">
                <strong>{row.label}</strong>
                <small><time dateTime={showTime?row.bank.occurredAt:row.date}>{dateLabel.format(new Date(row.date))}
                  {showTime&&' · '+bcaTime(row.bank.occurredAt,locale,{day:false})}</time> · {t(banks[row.account])}
                  {row.pending&&' · '+t('Belum selesai')}</small>
                <div className="transaction-row-meta">
                  {personal&&selectable&&!row.refundFor?<button className="quiet transaction-category-action" type="button"
                    aria-label={t('Ubah kategori untuk {name}',{name:row.label})} aria-expanded={categoryOpen} aria-controls={categoryOpen?categoryId:undefined}
                    onClick={event=>{
                      categoryTrigger.current=event.currentTarget;
                      setCategoryRow(categoryOpen?null:row.id);
                    }}>{categoryName} <Pencil size={12} aria-hidden="true"/></button>:<small>{categoryName}</small>}
                  {personal&&row.bank&&<BcaEvidence bank={row.bank}/>}
                </div>
                {personal&&row.refundExpected>0&&<a className="small" href="#harian/mutasi/talangan">{t('Lihat status penggantian')}</a>}
                {personal&&row.evidence&&<a className="small" href={'#data/dokumen?doc='+encodeURIComponent(row.evidence)}>{t('Buka sumber')}</a>}
              </div>
              <div className="transaction-row-end">
                <strong>{transfer?money(amount):signed(amount*(row.kind==='expense'?-1:1))}</strong>
                <div className="transaction-row-actions">
                  <button className="quiet" type="button" aria-label={t('Ubah transaksi {name}',{name:row.label})}
                    onClick={()=>{setEdit(row.id);setRemove(false);}}>{t('Ubah')}</button>
                  <button className="quiet transaction-remove" type="button" aria-label={t('Hapus transaksi {name}',{name:row.label})}
                    title={t('Hapus')} onClick={()=>removeRows([row.id])}><Trash2 size={16} aria-hidden="true"/></button>
                  <span className="transaction-grip" title={t('Seret ke tong sampah atau kategori')} aria-hidden="true" {...dragging.handle(row.id)}>
                    <GripVertical size={16}/></span>
                </div>
              </div>
              {categoryOpen&&<div className="transaction-category-editor" id={categoryId} ref={categoryEditor}>
                <Choice label="Kategori transaksi" value={row.category} disabled={busy} items={ledger.categories.map(item=>({value:item.id,label:item.name}))}
                  onChange={async chosen=>{
                    if(chosen===row.category||await mutate({type:'transaction-category',ids:[row.id],category:chosen}))closeCategory();
                  }}/>
                <button className="quiet" type="button" onClick={closeCategory}>{t('Batal')}</button>
              </div>}
            </div>
          </li>;
        })}</ul>:<Empty title="Tidak ada transaksi" body="Gunakan filter lain atau catat transaksi pertama."/>}
        {results.length>0&&!chosen.length&&<p className="transaction-gesture-hint">{t('Geser ke kiri untuk hapus, ke kanan untuk pilih. Tekan lama lalu seret untuk memilih banyak.')}</p>}
        <SelectionBar count={chosen.length} total={order.length} onAll={()=>setSelected([...new Set([...chosen,...order])])}
          onClear={()=>setSelected([])} onRemove={()=>removeRows(chosen)}>
          {visibleSelections.length>0&&<NamedForm className="transaction-selection-category" onSubmit={async()=>{
            if(await mutate({type:'transaction-category',ids:visibleSelections,category:newCategory}))setSelected([]);
          }}><LedgerCategory ledger={ledger} value={newCategory} onChange={setNewCategory}/>
            <PreviewButton busy={busy} disabled={!newCategory}>Ubah kategori terpilih</PreviewButton>
          </NamedForm>}
        </SelectionBar>
        <DropDock drag={dragging.drag} categories={dockCategories}/>
        <DragGhost drag={dragging.drag}/>
        <UndoToast toast={removal.toast} undo={removal.undo} commit={removal.commit}/>
        {results.length>limit&&<button type="button" className="btn secondary" onClick={()=>setLimit(limit+30)}>{t('Tampilkan lagi')}</button>}
        {entry&&<div ref={editor} tabIndex={-1}><Details key={entry.id} title="Ubah transaksi" description={entry.label} open>
          <TransactionForm existing={entry} {...{ledger,today,mutate,busy,personal,budgetLines}} onDone={()=>setEdit(null)}/>
          <div className="preview-actions">
            <button type="button" className="quiet" onClick={()=>setEdit(null)}>{t('Batal')}</button>
            <button type="button" className="quiet negative" disabled={busy} onClick={()=>removeRows([entry.id])}>
              <Trash2 size={16} aria-hidden="true"/>{t('Hapus transaksi')}</button>
          </div>
        </Details></div>}
      </div>
    </Panel>
    {/* Tools come after the list, so the transactions start within the first screen. */}
    {shortcuts}
  </>;
}
