import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {ArrowRight,Check,ChevronLeft,FileText} from 'lucide-react';
import {comparePurchaseScenario,purchaseCashLabels,purchaseChanges,purchaseGoals,purchaseHref,purchaseOptions,scenarioInput} from '../../domain/purchase-scenarios.js';
import {offerFromText} from '../../domain/preview/decisions.js';
import {monthAfter} from '../../domain/preview/values.js';
import {useCopy} from '../i18n.jsx';
import {Choice,OutputRows} from '../preview/shared.jsx';
import {CheckField,DateField,Details,Empty,Heading,Notice,Num,Panel,TextField} from '../ui.jsx';
import {DocumentStatus} from './document-task.jsx';

const offerKinds=[{value:'ev',label:'Mobil listrik'},{value:'home',label:'KPR'},{value:'other',label:'Pembiayaan lain'}];
const termLabels={
  price:'Harga aset',down:'Uang muka',fees:'Biaya awal',payment:'Cicilan bulanan',months:'Tenor',
  rate:'Bunga tetap tahunan',floating:'Asumsi bunga mengambang',fixedMonths:'Masa bunga tetap',ownership:'Biaya kepemilikan per bulan',
};
const navSteps=['Sumber penawaran','Periksa angka','Bandingkan pilihan'];
const budgetStatus={'within-limit':'Beban bulanan di dalam batas',deficit:'Anggaran jadi defisit','under-limit':'Di bawah batas ruang bulanan',unknown:'Anggaran belum lengkap'};
const readiness={below:'Melewati batas yang kamu tetapkan',review:'Masih ada data yang perlu dicek',fits:'Kas awal dan anggaran memenuhi batas'};
const metricLabels={budget:'Ruang bulanan terendah',cash:'Saldo terendah di kalender',goal:'Perkiraan target tercapai'};
const pickTerms=offer=>Object.fromEntries(['kind','mode',...Object.keys(termLabels)].map(key=>[key,offer[key]??null]));
const blankTerms=()=>({kind:'other',mode:'fixed',...Object.fromEntries(Object.keys(termLabels).map(key=>[key,null]))});
const optionsFor=options=>options.map(({id,label})=>({value:id,label}));
const keepCurrencyTogether=value=>value.replace(' ','\u00a0');

function defaults(context,offer,doc,record,suggestion) {
  const version=record?.current;
  const goal=['wedding','emergency','home','ev'].find(key=>context.summary.targets[key]>0)??null;
  const input=version?.input??{
    label:offer?.label??doc?.title??suggestion?.label??'',terms:offer?pickTerms(offer):{...blankTerms(),...suggestion?.terms},
    date:context.today,delay:monthAfter(context.today,3),alternative:null,goal,roomLimit:0,
  };
  return {
    ...input,stage:version?2:offer||suggestion?1:0,offer:version?.offer??offer?.id??null,doc:version?.doc??doc?.id??null,
    refs:version?.refs??offer?.sourceRefs??{},conflicting:[],upload:null,watch:record?.watch??true,
  };
}

function evaluate(draft,context,stage) {
  try {
    const input=scenarioInput({...draft,alternative:stage===1?null:draft.alternative,cash:stage===1?null:draft.cash});
    return {input,output:stage===2?comparePurchaseScenario(input,context):null};
  } catch(error) {return {error:error.message};}
}

function dateLabel(value,locale) {
  return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
}

export function ReviewDifference({change,goal}) {
  const {t,money,month}=useCopy();
  const show=value=>change.metric==='goal'?(value?month(value):t('Di luar perkiraan')):money(value);
  return <OutputRows items={[[change.metric==='goal'&&goal?goal:metricLabels[change.metric],show(change.after),
    t('Sebelumnya {before} · {option}',{before:show(change.before),option:t(purchaseOptions[change.option])})]]}/>;
}

function ResultCard({row,context,goal}) {
  const {t,money,month,locale}=useCopy();
  const amount=value=>keepCurrencyTogether(money(value));
  const projection=row.goalStatus==='projected'
    ?row.goalDate?month(row.goalDate):t('Di luar perkiraan')
    :row.goalStatus==='missing-rate'?t('Perlu asumsi bunga'):row.goalStatus==='past'?t('Tanggal sudah lewat'):'—';
  return <article className="purchase-result">
    <header><h3>{t(purchaseOptions[row.id])}</h3><p>{dateLabel(row.date,locale)}</p></header>
    <p className="muted small">{t(readiness[row.outcome])}{row.estimated?' · '+t('Cicilan berupa perkiraan'):''}</p>
    <div className="purchase-result-amount"><strong>{amount(row.monthly)}</strong><span>{t('Cicilan awal dan biaya bulanan')}</span></div>
    <OutputRows items={[
      ...(row.down===null?[]:[['Uang muka',amount(row.down)]]),
      ['Total uang di awal',amount(row.upfront)],
      ['Cicilan awal per bulan',amount(row.payment)],
      ['Biaya kepemilikan per bulan',amount(row.ownership)],
      ['Ruang bulanan setelah biaya',amount(row.remaining)],
      ['Perkiraan setoran bulanan',amount(row.saving)],
      ...(row.lateMonthly!==row.monthly?[['Cicilan dan biaya setelah masa tetap',row.lateMonthly===null?t('Perlu asumsi bunga'):amount(row.lateMonthly)]]:[]),
      [row.id==='cash'?'Harga tunai dan biaya awal':'Total bayar sampai lunas',row.termTotal===null?t('Perlu asumsi bunga'):amount(row.termTotal)],
      ['Total dengan biaya kepemilikan',amount(row.total)],
      ['Saldo terendah di kalender',row.cash.minimum===null?t(purchaseCashLabels[row.cash.status]):amount(row.cash.minimum),
        row.cash.minimumDate?dateLabel(row.cash.minimumDate,locale):undefined],
      ...(row.cash.breach?[['Kekurangan kas terbesar',amount(row.cash.shortfall),t('Mulai {date}',{date:dateLabel(row.cash.breach,locale)})]]:[]),
      ...(goal?[[context.summary.goalNames[goal],projection]]:[]),
    ]}/>
    <footer>
      <small data-warning={row.budgetStatus==='deficit'||row.budgetStatus==='under-limit'}>{t(budgetStatus[row.budgetStatus])}</small>
      {row.cash.minimum!==null&&<small data-warning={row.cash.status==='below'}>{t(purchaseCashLabels[row.cash.status])}</small>}
    </footer>
  </article>;
}

function StageSteps({stage}) {
  const {t}=useCopy();
  return <ol className="purchase-steps" aria-label={t('Langkah perbandingan')}>
    {navSteps.map((label,index)=><li key={label} aria-current={stage===index?'step':undefined} data-done={index<stage}>
      <span aria-hidden="true">{index<stage?<Check size={14}/>:index+1}</span>{t(label)}
    </li>)}
  </ol>;
}

export function SavedPurchases({records,space}) {
  const {t}=useCopy();
  const visible=(records??[]).filter(row=>row.space===space).toReversed();
  if(!visible.length)return null;
  return <Panel title="Skenario pembelian tersimpan">
    <ul className="purchase-saved-list">{visible.map(({id,current,watch})=><li key={id}>
      <a href={'#'+purchaseHref({skenario:id})} data-offer-transition>
        <div><strong>{current.input.label}</strong><small>{t('Versi {n}',{n:current.version})} · {current.checkedOn}
          {watch?' · '+t('Dipantau di Beranda'):''}</small></div><ArrowRight size={18} aria-hidden="true"/>
      </a></li>)}</ul>
  </Panel>;
}

export function PurchaseWorkspace({data,params,address,documentTask,drafts,setDrafts,prompt,navigate,mutate,busy,saving,saveIssue,failed}) {
  const {t,money,month}=useCopy();
  const {state,context}=data;
  const offer=state.offers.find(item=>item.id===params.get('offer'));
  const doc=state.evidence.find(item=>item.id===params.get('doc'));
  const existing=(state.purchaseScenarios??[]).find(row=>row.id===params.get('skenario')&&row.space===context.space);
  const previous=existing?.current;
  const initial=useMemo(()=>defaults(context,offer,doc,existing,params.has('pertanyaan')||params.has('beranda')?prompt:null),[offer,doc,existing,context,params,prompt]);
  const draft=drafts[address]??initial;
  const {stage,terms}=draft;
  const [error,setError]=useState(null);
  const [confirmedInputs,setConfirmedInputs]=useState(null);
  const inputVersion=[context.today,context.planRevision,context.calendarRevision].join('/');
  const confirm=confirmedInputs===inputVersion;
  const [saveId]=useState(()=>crypto.randomUUID());
  const [pending,setPending]=useState(null);
  const title=useRef(null);
  const confirmation=useRef(null);
  const failure=useRef(null);
  const goToStep=useRef(false);
  const fileId=useId();
  const task=documentTask.task?.route===address?documentTask.task:null;
  const sourceDoc=state.evidence.find(item=>item.id===draft.doc);
  const hasPlannedGoal=purchaseGoals.some(key=>context.summary.targets[key]>0);
  const baseDraft=useMemo(()=>evaluate(draft,context,1),[draft,context]);
  const pendingAlternate=Boolean(draft.alternative&&(draft.alternative.down==null||
    terms.mode==='fixed'&&!draft.alternative.estimate&&draft.alternative.payment==null||
    terms.prepaid===1&&draft.alternative.fees==null));
  const pendingCash=Boolean(draft.cash&&(!(draft.cash.price>0)||draft.cash.fees==null));
  const comparison=useMemo(()=>stage===2?evaluate({...draft,alternative:pendingAlternate?null:draft.alternative,
    cash:pendingCash?null:draft.cash},context,stage):null,[draft,context,stage,pendingAlternate,pendingCash]);
  const out=comparison?.output;
  const changed=previous&&out?purchaseChanges(previous.output,out):null;
  const completed=pending&&(state.purchaseScenarios??[]).find(row=>row.id===pending.id&&row.current.version>=pending.version);
  const references=Object.entries(draft.refs);
  const optionalFields=terms.mode==='fixed'?['price']:['floating'];
  const requiredFields=['down','fees','months','ownership',...(terms.mode==='fixed'?['payment']:['price','fixedMonths','rate'])];
  const label=t(navSteps[stage]);

  useEffect(()=>{
    if(goToStep.current) {
      goToStep.current=false;
      title.current?.focus({preventScroll:true});
      title.current?.scrollIntoView({block:'start'});
    }
  },[stage]);
  useEffect(()=>{
    if(confirm)confirmation.current?.focus();
  },[confirm]);
  useEffect(()=>{
    if(failed)failure.current?.querySelector('button')?.focus();
  },[failed]);
  useEffect(()=>{
    if(!completed)return;
    setPending(null);
    setConfirmedInputs(null);
    setDrafts(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!==address)));
    if(task)documentTask.clear();
    navigate(purchaseHref({skenario:completed.id}),{replace:true});
  },[completed]);

  function update(change) {
    setError(null);
    setConfirmedInputs(null);
    setDrafts(old=>({...old,[address]:{...(old[address]??initial),...change}}));
  }
  function go(stage) {
    goToStep.current=true;
    update({stage});
  }
  function useSource(note,{upload=null,document=null,fileTitle}={}) {
    const parsed=offerFromText(note);
    const next={...blankTerms(),kind:terms.kind,...parsed.values};
    goToStep.current=true;
    update({stage:1,terms:next,offer:null,doc:document,upload,refs:parsed.sources,conflicting:parsed.conflicting,
      label:draft.label||fileTitle||'',alternative:null});
    if(task)documentTask.clear();
  }
  function pickOffer(id) {
    const found=state.offers.find(item=>item.id===id);
    if(!found)return;
    goToStep.current=true;
    update({stage:1,label:found.label,terms:pickTerms(found),offer:id,doc:found.doc,
      upload:null,refs:found.sourceRefs??{},conflicting:[],alternative:null});
    if(task)documentTask.clear();
  }
  function save() {
    if(!confirm||!out||busy||pendingAlternate||pendingCash||draft.date<context.today)return;
    const id=existing?.id??saveId;
    setPending({id,version:(previous?.version??0)+1});
    void mutate({type:'purchase-scenario',id,version:previous?.version??0,confirmed:true,watch:draft.watch,
      input:comparison.input,offer:draft.offer,doc:draft.doc,upload:draft.upload,checkedOn:context.today,
      planRevision:context.planRevision,calendarRevision:context.calendarRevision});
  }

  if(params.has('skenario')&&!existing)return <>
    <Heading title="Bandingkan pilihan pembelian"/>
    <Empty title="Skenario tidak tersedia" body="Pilih skenario yang tersimpan di ruang ini."
      action={<a className="btn primary" href="#keputusan/penawaran">{t('Bandingkan penawaran')}</a>}/>
  </>;

  function renderField(key) {
    const unit=key==='months'||key==='fixedMonths'?'bulan':key==='rate'||key==='floating'?'%':'Rp';
    const cited=draft.refs[key];
    return <Num key={key} label={termLabels[key]} value={terms[key]} onChange={value=>update({terms:{...terms,[key]:value}})}
      unit={unit} integer={unit!=='%'} example={{down:20000000,fees:2000000,months:48,ownership:350000,payment:3600000,price:180000000,rate:5,fixedMonths:24,floating:9}[key]}
      hint={cited?cited.text:draft.conflicting.includes(key)?'Ada beberapa angka. Cocokkan dengan penawaran.':
        key==='ownership'&&terms[key]==null?'Masukkan biaya rutin seperti listrik, servis, pajak, atau iuran. Isi 0 hanya jika memang tidak ada.':undefined}/>;
  }

  return <div className="purchase-workspace">
    <Heading title={previous?previous.input.label:'Bandingkan pilihan pembelian'}
      description={previous?t('Versi {n} · {date}',{n:previous.version,date:previous.checkedOn}):
        'Periksa angka penawaran dan lihat dampaknya sebelum mengambil keputusan.'}/>
    <StageSteps stage={stage}/>
    <h2 className="purchase-stage-title" ref={title} tabIndex={-1}>{label}</h2>

    {stage===0&&<Panel title="Pilih sumber">
      <div className="purchase-source-grid">
        <label htmlFor={fileId} className="purchase-upload">
          <FileText size={23} aria-hidden="true"/><strong>{t('Pilih PDF atau foto')}</strong><small>{t('PDF, JPG, PNG, atau TXT hingga 1 MB')}</small>
        </label>
        <input id={fileId} className="purchase-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.txt"
          onChange={event=>void documentTask.read(event.target.files?.[0],address)}/>
        <div className="purchase-source-actions">
          <button type="button" className="btn secondary" onClick={()=>{
            if(task)documentTask.clear();
            goToStep.current=true;update({stage:1,terms:{...blankTerms(),kind:terms.kind},offer:null,doc:null,upload:null,refs:{},conflicting:[],alternative:null});
          }}>{t('Isi angka sendiri')} <ArrowRight size={16} aria-hidden="true"/></button>
          {state.offers.length>0&&<Choice label="Penawaran tersimpan" value="" onChange={pickOffer}
            items={[{value:'',label:'Pilih penawaran'},...optionsFor(state.offers.toReversed())]}/>}
          {state.evidence.some(item=>item.kind==='Penawaran')&&<Choice label="Dokumen sumber" value={draft.doc} onChange={id=>update({doc:id||null,offer:null,upload:null})}
            items={[{value:'',label:'Pilih dokumen'},...optionsFor(state.evidence.filter(item=>item.kind==='Penawaran').map(item=>({...item,label:item.title})))]}/>}
        </div>
      </div>
      {sourceDoc&&<div className="purchase-actions">
        <button type="button" className="btn primary" onClick={()=>useSource(sourceDoc.note,{document:sourceDoc.id,fileTitle:sourceDoc.title})}>{t('Tinjau draf penawaran')}</button>
        <a className="action-link" href={'#data/dokumen?doc='+sourceDoc.id}>{t('Lihat dokumen sumber')} <ArrowRight size={16} aria-hidden="true"/></a>
      </div>}
      {task&&<div className="stack">
        <DocumentStatus {...{task}}/>
        {task.message&&<Notice tone="error">{t(task.message)}</Notice>}
        <div className="purchase-actions">
          {task.status!=='reading'&&task.file&&<button type="button" className="btn primary" onClick={()=>{
            const name=task.file.name.replace(/\.[a-z0-9]+$/i,'').slice(0,80)||t('Penawaran pembelian');
            useSource(task.source,{fileTitle:name,upload:{title:name,note:task.source,file:task.file}});
          }}>{t(task.status==='ready'?'Tinjau draf penawaran':'Isi angka dari dokumen')}</button>}
          <button type="button" className="quiet" onClick={documentTask.clear}>{t('Batal')}</button>
        </div>
      </div>}
    </Panel>}

    {stage===1&&<Panel title="Rincian pembelian" description="Cocokkan angka dengan penawaran. Isi 0 bila biaya memang tidak ada.">
      <div className="preview-fields">
        <TextField label="Nama skenario" value={draft.label} maxLength={80} onChange={value=>update({label:value})} placeholder="Mobil listrik"/>
        <Choice label="Jenis pembiayaan" value={terms.kind} onChange={kind=>update({terms:{...terms,kind}})} items={offerKinds}/>
        <Choice label="Metode cicilan" value={terms.mode} onChange={mode=>update({terms:{...terms,mode},alternative:null})}
          items={[{value:'fixed',label:'Jumlah cicilan dari penawaran'},{value:'rate',label:'Hitung dari periode bunga'}]}/>
      </div>
      <div className="preview-fields">{requiredFields.map(renderField)}</div>
      <CheckField label="Cicilan pertama sudah termasuk dalam biaya awal" checked={terms.prepaid===1}
        onChange={included=>update({terms:{...terms,prepaid:included?1:0}})}/>
      <Details title="Angka tambahan"><div className="preview-fields">{optionalFields.map(renderField)}</div></Details>
      {Boolean(draft.upload||sourceDoc||references.length)&&requiredFields.some(key=>terms[key]==null)&&<Notice>{t('Angka yang perlu dilengkapi · {fields}',{
        fields:requiredFields.filter(key=>terms[key]==null).map(key=>t(termLabels[key])).join(', '),
      })}</Notice>}
      {!!references.length&&<Details title="Sumber per angka">
        <ul className="preview-rows">{references.map(([key,ref])=><li key={key}><strong>{t(termLabels[key])}</strong>
          <span>{ref.text}{ref.page?' · '+t('Halaman {n}',{n:ref.page}):''}</span></li>)}</ul>
      </Details>}
      {draft.upload?.note&&<Details title="Teks sumber"><pre className="preview-source-text">{draft.upload.note}</pre></Details>}
      {terms.mode==='rate'&&terms.floating==null&&terms.months>terms.fixedMonths&&<Notice>{t('Isi asumsi bunga mengambang untuk memperkirakan total biaya dan waktu mencapai tujuan.')}</Notice>}
      {error&&<Notice tone="error" live>{t(error)}</Notice>}
      <div className="purchase-actions">
        <button type="button" className="quiet" onClick={()=>go(0)}><ChevronLeft size={16} aria-hidden="true"/>{t('Ganti sumber')}</button>
        <button type="button" className="btn primary" onClick={()=>baseDraft.error?
          setError('Periksa nama skenario dan angka wajib sebelum membandingkan.'):go(2)}>{t('Bandingkan pilihan')} <ArrowRight size={16} aria-hidden="true"/></button>
      </div>
    </Panel>}

    {stage===2&&<>
      {previous&&previous.version>0&&<Notice tone={changed?'neutral':'success'}>{t(changed?'Ada perubahan sejak skenario disimpan':'Versi {n} tersimpan.',{n:previous.version})}
        {changed&&<ReviewDifference change={changed} goal={context.summary.goalNames[draft.goal]}/>}
      </Notice>}
      <Panel title="Sesuaikan pilihan">
        <div className="preview-fields">
          <DateField label="Tanggal pembelian" value={draft.date} onChange={date=>update({date})}/>
          <DateField label="Tanggal jika ditunda" value={draft.delay} min={draft.date} onChange={delay=>update({delay})}/>
          <Choice label="Target yang dibandingkan" value={draft.goal} onChange={goal=>update({goal:goal||null})}
            items={[{value:'',label:'Tanpa target'},...purchaseGoals.filter(key=>context.summary.targets[key]>0).map(key=>({value:key,label:context.summary.goalNames[key]}))]}/>
          <Num label="Sisa uang bulanan minimal" value={draft.roomLimit} onChange={roomLimit=>update({roomLimit:roomLimit??0})} example={0}
            hint="Coinoy memberi tanda jika sisa bulanan melewati batas ini."/>
        </div>
        <Details title="Ubah uang muka" open={Boolean(draft.alternative)}>
          <div className="preview-fields">
            <Num label="DP alternatif" value={draft.alternative?.down} onChange={down=>update({alternative:{...draft.alternative,down}})} example={30000000}/>
            {terms.mode==='fixed'&&!draft.alternative?.estimate&&<Num label="Cicilan untuk DP alternatif" value={draft.alternative?.payment} example={2900000}
              onChange={payment=>update({alternative:{...draft.alternative,payment}})} hint="Isi cicilan dari penawaran atau asumsi yang sudah kamu cek."/>}
            {terms.prepaid===1&&<Num label="Biaya awal untuk DP alternatif" value={draft.alternative?.fees}
              onChange={fees=>update({alternative:{...draft.alternative,fees}})} hint="Termasuk cicilan pertama pada penawaran alternatif."/>}
          </div>
          {terms.mode==='fixed'&&terms.price>terms.down&&<CheckField label="Perkirakan cicilan dari perubahan pokok"
            checked={draft.alternative?.estimate===true}
            onChange={estimate=>update({alternative:{...draft.alternative,estimate,payment:null}})}/>}
          {draft.alternative?.estimate&&<p className="muted">{t('Perkiraan menganggap tenor tetap dan cicilan berubah sebanding dengan pokok. Cocokkan dengan penawaran baru sebelum berkomitmen.')}</p>}
          {terms.mode==='rate'&&<p className="muted">{t('Estimasi memakai bunga dan tenor dari penawaran.')}</p>}
          {draft.alternative&&<button className="quiet" type="button" onClick={()=>update({alternative:null})}>{t('Hapus DP alternatif')}</button>}
        </Details>
        <Details title="Bandingkan dengan bayar tunai" open={Boolean(draft.cash)}>
          <div className="preview-fields">
            <Num label="Harga beli tunai" value={draft.cash?.price} onChange={price=>update({cash:{...draft.cash,price}})}/>
            <Num label="Biaya awal jika tunai" value={draft.cash?.fees} onChange={fees=>update({cash:{...draft.cash,fees}})}
              hint="Isi 0 bila harga tunai sudah mencakup semua biaya awal."/>
          </div>
          {draft.cash&&<button className="quiet" type="button" onClick={()=>update({cash:null})}>{t('Hapus opsi tunai')}</button>}
        </Details>
        {(pendingAlternate||pendingCash)&&<p className="muted">{t('Lengkapi angka opsi tambahan agar bisa dibandingkan dan disimpan.')}</p>}
        <button type="button" className="quiet" onClick={()=>go(1)}><ChevronLeft size={16} aria-hidden="true"/>{t('Ubah angka penawaran')}</button>
      </Panel>
      {!context.summary.configured&&<Notice>{t('Lengkapi anggaran untuk melihat ruang bulanan dan perubahan target.')} <a className="action-link" href="#rencana/anggaran">{t('Buka anggaran')} <ArrowRight size={16} aria-hidden="true"/></a></Notice>}
      {!hasPlannedGoal&&<Notice>{t('Tambahkan tujuan untuk membandingkan kapan target bisa tercapai.')} <a className="action-link" href="#rencana/tujuan">{t('Atur tujuan')} <ArrowRight size={16} aria-hidden="true"/></a></Notice>}
      {out?<section className="purchase-output" aria-labelledby="purchase-results-title">
        <h2 id="purchase-results-title">{t('Hasil perbandingan')}</h2>
        {draft.goal&&out.baseGoalDate&&<p>{t('Perkiraan {goal} sebelum pembelian {date}.',{
          goal:t(context.summary.goalNames[draft.goal]),date:month(out.baseGoalDate)})}</p>}
        <div className="purchase-results">{out.rows.map(row=><ResultCard key={row.id} {...{row,context,goal:draft.goal}}/>)}</div>
        <Details title="Dasar perhitungan">
          <p>{t('Ruang bulanan memakai anggaran yang sudah disimpan. Perkiraan tujuan memasukkan cicilan dan biaya kepemilikan mulai bulan setelah pembelian. Uang muka dan biaya awal diperiksa melalui kalender kas.')}</p>
          <p>{t('Kalender kas mencakup 45 hari. Opsi setelah periode itu tetap dihitung untuk anggaran dan tujuan.')}</p>
          {out.baseCash&&<p>{t('Saldo terendah kalender sebelum pembelian {amount}.',{amount:money(out.baseCash.minimum)})}</p>}
        </Details>
      </section>:<Notice tone="error">{t('Periksa tanggal, opsi uang muka, dan biaya tunai agar hasil bisa dihitung.')}</Notice>}
      {draft.date<context.today&&<Notice>{t('Pilih tanggal mulai hari ini untuk menyimpan versi baru.')}</Notice>}
      <Panel title={previous?'Simpan versi baru':'Simpan skenario'}>
        {failed&&<div ref={failure}>{saveIssue}</div>}
        {confirm?<div className="stack purchase-confirm" tabIndex={-1} ref={confirmation}>
          <p>{t('Periksa sumber dan asumsi sebelum menyimpan {name}.',{name:draft.label})}</p>
          <label className="cash-check"><input type="checkbox" checked={draft.watch}
            onChange={event=>setDrafts(old=>({...old,[address]:{...draft,watch:event.target.checked}}))}/><span>{t('Pantau perubahan di Beranda')}</span></label>
          <div className="purchase-actions">
            <button type="button" disabled={busy} className="btn primary" onClick={save}>{t(saving?'Menyimpan…':previous?'Simpan versi baru':'Simpan skenario')}</button>
            <button type="button" className="quiet" disabled={saving} onClick={()=>setConfirmedInputs(null)}>{t('Batal')}</button>
          </div>
        </div>:<button type="button" className="btn primary" disabled={!out||busy||draft.date<context.today}
          onClick={()=>setConfirmedInputs(inputVersion)}>{t('Tinjau sebelum simpan')} <ArrowRight size={16} aria-hidden="true"/></button>}
      </Panel>
      {existing?.history.length>0&&<Details title="Riwayat skenario">
        <ul className="preview-rows">{existing.history.toReversed().map(version=><li key={version.version}>
          <div><strong>{t('Versi {n}',{n:version.version})} · {version.checkedOn}</strong><small>{version.input.label}</small></div>
          <strong>{money(version.output.rows[0].remaining)}</strong></li>)}</ul>
      </Details>}
      {sourceDoc&&<a className="action-link" href={'#data/dokumen?doc='+sourceDoc.id}>{t('Lihat dokumen sumber')} <ArrowRight size={16} aria-hidden="true"/></a>}
    </>}
  </div>;
}
