import {useMemo,useState} from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import {longProjection,offerFromText,offerNumbers} from '../../domain/preview/decisions.js';
import {currentOffers,monthsToUpfront} from '../../domain/private-workspace.js';
import {budgetView} from '../../domain/preview/planning.js';
import {purchaseHref} from '../../domain/purchase-scenarios.js';
import {useCopy} from '../i18n.jsx';
import {DateField,Details,Empty,Extras,Notice,Num,Panel,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,OutputRows,PreviewButton,linkTo} from './shared.jsx';

const offerKinds=[{value:'ev',label:'Mobil listrik'},{value:'home',label:'KPR'},{value:'other',label:'Pembiayaan lain'}];
const offerFields={
  price:'Harga aset',down:'Uang muka',fees:'Biaya awal',payment:'Cicilan bulanan',months:'Tenor',rate:'Bunga tetap tahunan',
  floating:'Asumsi bunga mengambang',fixedMonths:'Masa bunga tetap',ownership:'Biaya kepemilikan per bulan',
};

function OfferForm({state,initialDocument,mutate,busy,personal,onSaved}) {
  const {t}=useCopy();
  const zero=personal?null:0;
  const blank={label:'',kind:personal?'other':'ev',mode:'fixed',price:null,down:zero,fees:zero,payment:null,months:null,rate:null,floating:null,
    fixedMonths:null,ownership:zero,doc:null,sourcePage:null,sourceNote:'',expires:null,previous:null};
  const [draft,setDraft]=useState({...blank,doc:initialDocument||null});
  const [evidence,setEvidence]=useState({});
  const [conflicting,setConflicting]=useState([]);
  const doc=state.evidence.find(item=>item.id===draft.doc);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const numeric=(key,props={})=><Num label={offerFields[key]} value={draft[key]} onChange={value=>set(key,value)} {...props}/>;
  function selectVersion(id) {
    const prior=state.offers.find(row=>row.id===id);
    setEvidence({});
    setConflicting([]);
    setDraft(prior?{...prior,id:undefined,previous:id}:blank);
  }
  async function save() {
    const sourceStatus=draft.doc?'document':'manual';
    if(await mutate({type:'offer',...draft,sourceStatus})){
      setDraft(blank);setEvidence({});setConflicting([]);onSaved?.();
    }
  }
  return <NamedForm onSubmit={save}>
    <div className="preview-fields">
      <TextField label="Nama penawaran" value={draft.label} onChange={value=>set('label',value)} maxLength={80} placeholder="Contoh: KPR Bank A"/>
      <Choice label="Jenis pembiayaan" value={draft.kind} onChange={value=>set('kind',value)} items={offerKinds} disabled={!!draft.previous}/>
      <Choice label="Cicilannya diketahui?" value={draft.mode} onChange={value=>set('mode',value)}
        items={[{value:'fixed',label:'Ya, ada angka cicilan di penawaran'},{value:'rate',label:'Belum, hitung dari bunga'}]}/>
    </div>
    <Extras includes={['Perbarui penawaran lama','Dokumen sumber','Berlaku sampai']} open={Boolean(draft.previous||draft.doc)}>
      <div className="preview-fields">
        <Choice label="Perbarui penawaran lama" value={draft.previous} onChange={selectVersion}
          items={[{value:'',label:'Bukan, ini penawaran baru'},...(personal?currentOffers(state.offers):state.offers)
            .map(row=>({value:row.id,label:row.label+' · v'+row.version}))]}/>
        <Choice label="Dokumen sumber" value={draft.doc} onChange={value=>{set('doc',value);setEvidence({});setConflicting([]);}}
          items={[{value:'',label:'Isi sendiri'},...state.evidence.map(item=>({value:item.id,label:item.title}))]}/>
        <DateField label="Berlaku sampai" value={draft.expires} onChange={value=>set('expires',value)} required={false}/>
      </div>
    </Extras>
    {doc&&<div className="preview-stack">
      {doc.note&&<button type="button" className="btn secondary" onClick={()=>{
        const extracted=offerFromText(doc.note);
        const pages=[...new Set(Object.values(extracted.sources).map(source=>source.page).filter(Boolean))];
        setDraft(old=>({...old,...extracted.values,...(pages.length===1?{sourcePage:pages[0]}:{})}));
        setEvidence(extracted.sources);
        setConflicting(extracted.conflicting);
      }}><FileText size={16} aria-hidden="true"/>{t('Isi draf dari teks sumber')}</button>}
      <div className="preview-fields">
        <Num label="Halaman dokumen" value={draft.sourcePage} onChange={value=>set('sourcePage',value)} unit="" example={1}/>
        <TextField label="Catatan sumber" value={draft.sourceNote} onChange={value=>set('sourceNote',value)} maxLength={160}/>
      </div>
      {!!Object.keys(evidence).length&&<OutputRows items={Object.entries(evidence).map(([key,source])=>[offerFields[key],source.text,
        source.page?t('Halaman {n}',{n:source.page}):undefined])}/>}
      {conflicting.length>0&&<Notice>{t('Ada lebih dari satu angka untuk {fields}. Periksa sumber dan isi angka yang sesuai.',{
        fields:conflicting.map(field=>t(offerFields[field])).join(', '),
      })}</Notice>}
    </div>}
    <div className="preview-fields">
      {draft.mode==='rate'&&numeric('price',{example:720000000})}
      {numeric('down',{example:60000000})}
      {numeric('fees',{example:6000000})}
      {numeric('months',{unit:'bulan',example:48})}
      {draft.mode==='fixed'?numeric('payment',{example:3500000}):<>
        {numeric('fixedMonths',{unit:'bulan',example:36})}
        {numeric('rate',{unit:'%',integer:false,example:5.5})}
        {numeric('floating',{unit:'%',integer:false,example:11.5,hint:'Kosongkan jika belum ada asumsi.'})}
      </>}
      {numeric('ownership',{example:450000})}
    </div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!(draft.months>0)||draft.down==null||draft.fees==null||
      draft.ownership==null||(draft.mode==='fixed'?!(draft.payment>0):!(draft.price>draft.down)||!(draft.fixedMonths>0)||draft.rate==null)}>Simpan versi penawaran</PreviewButton>
  </NamedForm>;
}

function OfferBreakdown({offer,stress,today,available,contribution,personal,openCash,mutate,busy,setAside,monthlyDeposit,canArchive}) {
  const {t,money,signed}=useCopy();
  const [archive,setArchive]=useState(false);
  const numbers=offerNumbers(offer);
  const monthly=numbers.first+offer.ownership;
  const wait=monthsToUpfront(numbers.upfront,setAside,monthlyDeposit);
  const shocked=stress!==null&&offer.mode==='rate'&&numbers.fixed<offer.months
    ? offerNumbers(offer,stress) : null;
  const sourceLink=personal?'#data/dokumen':linkTo('dokumen');
  return <article className="preview-quote">
    <header><h3>{offer.label}</h3><small>{t('Versi {n}',{n:offer.version})} · {t(
      offer.sourceStatus==='document'?'Dokumen sumber':offer.sourceStatus==='manual'?'Input manual':'Angka contoh')}</small>
      {offer.archived&&<small>{t('Diarsipkan')}</small>}
      {offer.expires&&<small className={offer.expires<today?'negative':undefined}>
        {t(offer.expires<today?'Kedaluwarsa {date}':'Berlaku sampai {date}',{date:offer.expires})}</small>}</header>
    <strong className="preview-quote-total">{money(numbers.total)}</strong>
    <small>{t('Total pembayaran')}</small>
    <OutputRows items={[
      ['Kas awal (DP + biaya)',money(numbers.upfront)],
      ['Cicilan awal',money(numbers.first)],['Cicilan setelah masa tetap',offer.mode==='rate'&&numbers.fixed<offer.months?money(numbers.later):'—'],
      ['Tenor',t('{n} bulan',{n:offer.months})],['Total dengan biaya kepemilikan',money(numbers.ownershipTotal)],
      ['Sisa anggaran setelah cicilan + biaya',signed(available==null?null:available-monthly)],
      ...(personal&&contribution!=null?[['Sisa jika target setoran dipertahankan',signed(available-monthly-contribution)]]:[]),
      ...(personal&&wait!==null?[['Waktu hingga biaya awal terkumpul',t('{n} bulan',{n:wait})]]:[]),
      ...(shocked?[['Cicilan jika bunga berubah',money(shocked.later)],['Total dengan bunga uji',money(shocked.total)]]:[]),
    ]}/>
    {numbers.total===null&&<p className="muted small">{t('Total menunggu asumsi bunga setelah masa tetap.')}</p>}
    {offer.doc&&<a className="preview-inline-link" href={sourceLink+'?doc='+encodeURIComponent(offer.doc)}>
      {t('Lihat dokumen sumber')}{offer.sourcePage&&' · '+t('Halaman {n}',{n:offer.sourcePage})}<ArrowRight size={16} aria-hidden="true"/></a>}
    {personal&&offer.doc&&<Details title="Sumber per angka">
      {Object.keys(offer.sourceRefs??{}).length?<ul className="preview-rows">{Object.entries(offer.sourceRefs).map(([field,ref])=><li key={field}>
        <div><strong>{t(offerFields[field])}</strong><small>{ref.text}</small></div>
        <a href={sourceLink+'?doc='+encodeURIComponent(offer.doc)+(ref.page?'&halaman='+ref.page:'')}>{t(ref.page?'Halaman {n}':'Buka sumber',{n:ref.page})}</a>
      </li>)}</ul>:<p className="muted small">{t('Angka diisi manual. Buka dokumen untuk memeriksa kecocokannya.')}</p>}
    </Details>}
    {!!numbers.upfront&&(personal
      ? <button type="button" className="quiet preview-inline-link" onClick={()=>openCash({amount:numbers.upfront,label:offer.label,date:today})}>
        {t('Uji biaya awal di kalender')}<ArrowRight size={16} aria-hidden="true"/></button>
      : <a className="preview-inline-link" href={linkTo('kalender')+'?amount='+numbers.upfront}>
        {t('Uji biaya awal di kalender')}<ArrowRight size={16} aria-hidden="true"/></a>)}
    {personal&&<a className="btn secondary" href={'#'+purchaseHref({offer:offer.id})} data-offer-transition>
      {t('Bandingkan pilihan pembelian')} <ArrowRight size={16} aria-hidden="true"/>
    </a>}
    {canArchive&&<button type="button" className="quiet" disabled={busy} onClick={async()=>{
      if(!archive){setArchive(true);return;}
      if(await mutate({type:'offer-archive',id:offer.id,confirmed:true}))setArchive(false);
    }}>{t(archive?'Konfirmasi arsip':'Arsipkan penawaran')}</button>}
  </article>;
}

export function Offers({state,today,busy,mutate,params,personal=false,plan,openCash,view,navigate}) {
  const {t,signed}=useCopy();
  const [left,setLeft]=useState(params.get('offer')??null);
  const [right,setRight]=useState(null);
  const [stress,setStress]=useState(personal?null:13);
  const [setAside,setSetAside]=useState(null),[monthlyDeposit,setMonthlyDeposit]=useState(null);
  const active=personal?currentOffers(state.offers).toReversed():state.offers;
  const options=state.offers.map(row=>({value:row.id,label:row.label+' · v'+row.version,
    description:t(row.archived?'Diarsipkan':row.sourceStatus==='example'?'Angka contoh':personal?'Penawaran tersimpan':'Tersimpan di Ruang Uji')}));
  const a=state.offers.find(row=>row.id===left)??active[0]??state.offers.at(-1);
  const b=right===''?null:state.offers.find(row=>row.id===right&&row.id!==a?.id)??active.find(row=>row.id!==a?.id);
  const first=a&&offerNumbers(a), second=b&&offerNumbers(b);
  const doc=params.get('doc');
  const showImpact=first&&second;
  const available=personal?(plan?.configured?plan.available:null):budgetView(state,today).available;
  const contribution=personal&&plan?.configured?plan.contribution:null;
  const breakdown={stress,today,available,contribution,personal,openCash,mutate,busy,setAside,monthlyDeposit};
  const form=<Panel title="Rincian penawaran" description="Masukkan angka yang diketahui. Tandai dokumen dan halaman jika punya sumber.">
    <OfferForm key={doc??'blank'} {...{state,mutate,busy,personal}}
      initialDocument={state.evidence.some(item=>item.id===doc)?doc:null}
      onSaved={personal?()=>navigate('keputusan/penawaran'):undefined}/>
  </Panel>;
  if(personal&&(view==='tambah'||params.has('doc')))return form;
  return <>
    <Panel title="Penawaran tersimpan" description="Lihat uang muka, cicilan, total biaya, dan pengaruhnya ke ruang kas."
      action={personal&&options.length>0&&<a className="btn secondary" href="#keputusan/penawaran/tambah">{t('Tambah penawaran')}</a>}>
      {!options.length&&<Empty title="Belum ada penawaran" body="Masukkan rincian penawaran atau siapkan draf dari dokumen."
        action={personal&&<a className="btn primary" href="#keputusan/penawaran/tambah">{t('Tambah penawaran')}</a>}/>}
      {options.length>0&&<div className="preview-fields">
        <Choice label="Penawaran A" value={a?.id} onChange={setLeft} items={options}/>
        <Choice label="Penawaran B" value={b?.id??''} onChange={setRight} items={[{value:'',label:'Tanpa pembanding'},...options.filter(option=>option.value!==a?.id)]}/>
        {(a?.mode==='rate'||b?.mode==='rate')&&<Num label="Uji bunga mengambang" value={stress} onChange={value=>setStress(value===null?null:Math.min(80,value))}
          integer={false} unit="%" example={13}/>}
      </div>}
      {personal&&options.length>0&&<Details title="Hitung dampak kalau ditunda">
        <div className="preview-fields">
          <Num label="Dana yang sudah disiapkan" value={setAside} onChange={setSetAside} example={10000000}/>
          <Num label="Setoran per bulan untuk biaya awal" value={monthlyDeposit} onChange={setMonthlyDeposit} example={1000000}/>
        </div>
      </Details>}
      {showImpact&&<BigFigures items={[
        {label:'Selisih total B dibanding A',value:first.total==null||second.total==null?'—':signed(second.total-first.total)},
        {label:'Selisih cicilan awal',value:signed(second.first-first.first)},
        {label:'Selisih kas awal',value:signed(second.upfront-first.upfront)},
      ]}/>}
      <div className="preview-compare">
        {a&&<OfferBreakdown key={a.id} offer={a} {...breakdown} canArchive={personal&&active.includes(a)}/>}
        {b&&<OfferBreakdown key={b.id} offer={b} {...breakdown} canArchive={personal&&active.includes(b)}/>}
      </div>
      {state.offers.some(row=>row.previous)&&<Details title="Riwayat revisi">
        <ul className="preview-rows">{state.offers.filter(row=>row.previous).map(current=>{
          const previous=state.offers.find(row=>row.id===current.previous);
          const delta=offerNumbers(current).upfront-offerNumbers(previous).upfront;
          return <li key={current.id}><div><strong>{current.label}</strong><small>{t('Kas awal berubah {amount}',{amount:signed(delta)})}</small></div>
            <button type="button" className="quiet" onClick={()=>{setLeft(previous.id);setRight(current.id);}}>{t('Bandingkan revisi')}</button></li>;
        })}</ul>
      </Details>}
    </Panel>
    {!personal&&form}
  </>;
}

const scenarioFields=[
  ['label','Nama skenario',null],['opening','Saldo awal',15000000],['income','Pemasukan setelah potongan bulanan',9800000],
  ['expense','Pengeluaran bulanan',7100000],['years','Horizon tahun',15,'tahun'],
  ['returnRate','Asumsi imbal hasil tahunan',5,'%'],['incomeGrowth','Kenaikan pemasukan tahunan',3,'%'],
  ['inflation','Asumsi inflasi tahunan',3,'%'],['firstYearExpense','Biaya sekali di awal',6000000],
  ['incomeGapMonths','Bulan tanpa pemasukan di tahun pertama',2,'bulan'],
];

const emptyScenario={opening:null,income:null,expense:null,years:15,returnRate:null,incomeGrowth:null,inflation:null,
  firstYearExpense:0,incomeGapMonths:0,retireAfter:null,retireIncome:null,retireExpense:null};

function ScenarioForm({base,mutate,busy,personal,plan,onSaved}) {
  const {t}=useCopy();
  const [draft,setDraft]=useState({...emptyScenario,...base,label:''});
  const [retirement,setRetirement]=useState(personal&&base?.retireAfter!=null);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{
    if(await mutate({type:'projection',...draft,retireAfter:retirement?draft.retireAfter:null})){
      setDraft(old=>({...old,label:''}));onSaved?.();
    }
  }}>
    {personal&&plan?.configured&&<button type="button" className="btn secondary" onClick={()=>
      setDraft(old=>({...old,income:plan.income,expense:plan.committed}))}>{t('Salin pemasukan dan anggaran dari Rencana')}</button>}
    <div className="preview-fields">{scenarioFields.map(([key,label,example,unit])=>key==='label'?
      <TextField key={key} label={label} value={draft.label} onChange={value=>set(key,value)} placeholder="Contoh: pindah kerja"/>
      :<Num key={key} label={label} value={draft[key]} onChange={value=>set(key,value)} {...{example,unit}}
        integer={unit!=='%'} signedValue={key==='opening'||key==='returnRate'||key==='incomeGrowth'}/>)}</div>
    {personal&&<Details title="Simulasikan masa pensiun">
      <label className="preview-check"><input type="checkbox" checked={retirement} onChange={event=>setRetirement(event.target.checked)}/>{t('Masukkan perubahan saat pensiun')}</label>
      {retirement&&<div className="preview-fields">
        <Num label="Mulai pensiun setelah" value={draft.retireAfter} onChange={value=>set('retireAfter',value)} unit="tahun" example={25}/>
        <Num label="Pemasukan bulanan saat pensiun (nilai hari ini)" value={draft.retireIncome} onChange={value=>set('retireIncome',value)} example={0}/>
        <Num label="Pengeluaran bulanan saat pensiun (nilai hari ini)" value={draft.retireExpense} onChange={value=>set('retireExpense',value)} example={5000000}/>
      </div>}
    </Details>}
    <PreviewButton busy={busy} disabled={!draft.label.trim()||scenarioFields.some(([key])=>draft[key]==null)||
      retirement&&(draft.retireAfter==null||draft.retireAfter>=draft.years||draft.retireIncome==null||draft.retireExpense==null)}>Simpan skenario</PreviewButton>
  </NamedForm>;
}

export function Projections({state,mutate,busy,personal=false,plan,view,navigate}) {
  const {t,money,signed}=useCopy();
  const [left,setLeft]=useState(state.scenarios[0]?.id);
  const [right,setRight]=useState(personal?state.scenarios.at(-1)?.id:state.scenarios[1]?.id);
  const a=state.scenarios.find(row=>row.id===left)??state.scenarios[0];
  const b=state.scenarios.find(row=>row.id===right&&row.id!==a?.id)??state.scenarios.find(row=>row.id!==a?.id);
  const seriesA=useMemo(()=>a?longProjection(a):[],[a]);
  const seriesB=useMemo(()=>b?longProjection(b):[],[b]);
  const horizon=b?Math.min(seriesA.length,seriesB.length):seriesA.length;
  const data=seriesA.slice(0,horizon).map((row,index)=>({a:row,b:seriesB[index]??null}));
  const checkpoints=data.filter(({a})=>a.year===1||a.year%5===0||a.year===horizon);
  const last=data.at(-1);
  const options=state.scenarios.map(row=>({value:row.id,label:row.label}));
  const maxChart=Math.max(1,...checkpoints.flatMap(row=>[row.a.balance,row.b?.balance??0]));
  const form=<Panel title="Asumsi skenario"><ScenarioForm key={a?.id} base={a} {...{mutate,busy,personal,plan}}
    onSaved={personal?()=>navigate('keputusan/proyeksi'):undefined}/></Panel>;
  if(personal&&view==='skenario')return form;
  return <>
    <Panel title="Perkiraan dua skenario" description="Bandingkan sampai 60 tahun dengan asumsi yang bisa diubah. Angka riil memakai daya beli hari ini."
      action={personal&&options.length>0&&<a className="btn secondary" href="#keputusan/proyeksi/skenario">{t('Buat skenario')}</a>}>
      {!options.length?<Empty title="Belum ada skenario" body="Masukkan saldo dan asumsi, lalu simpan skenario pertama."
        action={personal&&<a className="btn primary" href="#keputusan/proyeksi/skenario">{t('Buat skenario')}</a>}/>:<div className="preview-fields">
        <Choice label="Skenario A" value={a?.id} onChange={setLeft} items={options}/>
        {options.length>1&&<Choice label="Skenario B" value={b?.id} onChange={setRight} items={options.filter(option=>option.value!==a?.id)}/>}
      </div>}
      {personal&&<p className="muted small">{t('Saldo awal dan arus kas disalin sebagai input skenario. Bunga, inflasi, dan hasil perkiraan adalah asumsi.')}</p>}
      {last&&<BigFigures items={[
        ...(last.b?[{label:'Selisih akhir B dibanding A',value:signed(last.b.balance==null||last.a.balance==null?null:last.b.balance-last.a.balance)}]:[]),
        {label:'Daya beli akhir A',value:money(last.a.real)},...(last.b?[{label:'Daya beli akhir B',value:money(last.b.real)}]:[]),
      ]}/>}
      {last&&(last.a.balance==null||last.b&&last.b.balance==null)&&<Notice>{t('Hasil melewati batas hitung. Periksa asumsi atau gunakan jangka waktu lebih pendek.')}</Notice>}
      <div className="preview-projection" aria-label={t('Perbandingan saldo per tahun')}>
        {checkpoints.map(({a,b})=><div key={a.year}>
          <strong>{t('Tahun {n}',{n:a.year})}</strong>
          <div><span>A</span><progress aria-label={t('Saldo A tahun {n}',{n:a.year})} max={maxChart} value={Math.max(0,a.balance)}/><b>{money(a.balance)}</b></div>
          {b&&<div><span>B</span><progress aria-label={t('Saldo B tahun {n}',{n:b.year})} max={maxChart} value={Math.max(0,b.balance)}/><b>{money(b.balance)}</b></div>}
        </div>)}
      </div>
      <Details title="Rincian kontribusi dan hasil">
        <ul className="preview-rows">{data.map(({a,b})=><li key={a.year}>
          <strong>{t('Tahun {n}',{n:a.year})}</strong>
          <div><small>A · {money(a.deposited)} {t('kontribusi')}</small><small>A · {signed(a.result)} {t('hasil')}</small></div>
          {b&&<div><small>B · {money(b.deposited)} {t('kontribusi')}</small><small>B · {signed(b.result)} {t('hasil')}</small></div>}
        </li>)}</ul>
      </Details>
    </Panel>
    {!personal&&form}
  </>;
}
