import {useMemo,useState} from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import {longProjection,offerFromText,offerNumbers} from '../../domain/preview/decisions.js';
import {budgetView} from '../../domain/preview/planning.js';
import {useCopy} from '../i18n.jsx';
import {DateField,Details,Num,Panel,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,OutputRows,PreviewButton,linkTo} from './shared.jsx';

const offerKinds=[{value:'ev',label:'Mobil listrik'},{value:'home',label:'KPR'},{value:'other',label:'Pembiayaan lain'}];
const offerFields={
  price:'Harga aset',down:'Uang muka',fees:'Biaya awal',payment:'Cicilan bulanan',months:'Tenor',rate:'Bunga tetap tahunan',
  floating:'Asumsi bunga mengambang',fixedMonths:'Masa bunga tetap',ownership:'Biaya kepemilikan per bulan',
};

function OfferForm({state,initialDocument,mutate,busy}) {
  const {t}=useCopy();
  const blank={label:'',kind:'ev',mode:'fixed',price:null,down:0,fees:0,payment:null,months:null,rate:null,floating:null,
    fixedMonths:null,ownership:0,doc:null,sourcePage:null,sourceNote:'',expires:null,previous:null};
  const [draft,setDraft]=useState({...blank,doc:initialDocument||null});
  const [evidence,setEvidence]=useState({});
  const doc=state.evidence.find(item=>item.id===draft.doc);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const numeric=(key,props={})=><Num label={offerFields[key]} value={draft[key]} onChange={value=>set(key,value)} {...props}/>;
  function selectVersion(id) {
    const prior=state.offers.find(row=>row.id===id);
    setEvidence({});
    setDraft(prior?{...prior,id:undefined,previous:id}:blank);
  }
  async function save() {
    const sourceStatus=draft.doc?'document':'manual';
    if(await mutate({type:'offer',...draft,sourceStatus})){setDraft(blank);setEvidence({});}
  }
  return <NamedForm onSubmit={save}>
    <div className="preview-fields">
      <Choice label="Revisi dari penawaran" value={draft.previous} onChange={selectVersion}
        items={[{value:'',label:'Penawaran baru'},...state.offers.map(row=>({value:row.id,label:row.label+' · v'+row.version}))]}/>
      <TextField label="Nama penawaran" value={draft.label} onChange={value=>set('label',value)} maxLength={80}/>
      <Choice label="Jenis pembiayaan" value={draft.kind} onChange={value=>set('kind',value)} items={offerKinds} disabled={!!draft.previous}/>
      <Choice label="Metode cicilan" value={draft.mode} onChange={value=>set('mode',value)}
        items={[{value:'fixed',label:'Nominal cicilan dari penawaran'},{value:'rate',label:'Hitung dari periode bunga'}]}/>
      <Choice label="Dokumen sumber" value={draft.doc} onChange={value=>{set('doc',value);setEvidence({});}}
        items={[{value:'',label:'Input manual'},...state.evidence.map(item=>({value:item.id,label:item.title}))]}/>
      <DateField label="Berlaku sampai" value={draft.expires} onChange={value=>set('expires',value)} required={false}/>
    </div>
    {doc&&<div className="preview-stack">
      {doc.note&&<button type="button" className="btn secondary" onClick={()=>{
        const extracted=offerFromText(doc.note);
        const pages=[...new Set(Object.values(extracted.sources).map(source=>source.page).filter(Boolean))];
        setDraft(old=>({...old,...extracted.values,...(pages.length===1?{sourcePage:pages[0]}:{})}));
        setEvidence(extracted.sources);
      }}><FileText size={16} aria-hidden="true"/>{t('Isi draf dari teks sumber')}</button>}
      <div className="preview-fields">
        <Num label="Halaman dokumen" value={draft.sourcePage} onChange={value=>set('sourcePage',value)} unit="" example={1}/>
        <TextField label="Catatan sumber" value={draft.sourceNote} onChange={value=>set('sourceNote',value)} maxLength={160}/>
      </div>
      {!!Object.keys(evidence).length&&<OutputRows items={Object.entries(evidence).map(([key,source])=>[offerFields[key],source.text,
        source.page?t('Halaman {n}',{n:source.page}):undefined])}/>}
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

function OfferBreakdown({offer,stress,today,available}) {
  const {t,money,signed}=useCopy();
  const numbers=offerNumbers(offer);
  const shocked=stress!==null&&offer.mode==='rate'&&numbers.fixed<offer.months
    ? offerNumbers(offer,stress) : null;
  return <article className="preview-quote">
    <header><h3>{offer.label}</h3><small>{t('Versi {n}',{n:offer.version})} · {t(
      offer.sourceStatus==='document'?'Dokumen sumber':offer.sourceStatus==='manual'?'Input manual':'Angka contoh')}</small>
      {offer.expires&&<small className={offer.expires<today?'negative':undefined}>
        {t(offer.expires<today?'Kedaluwarsa {date}':'Berlaku sampai {date}',{date:offer.expires})}</small>}</header>
    <strong className="preview-quote-total">{money(numbers.total)}</strong>
    <small>{t('Total pembayaran')}</small>
    <OutputRows items={[
      ['Kas awal (DP + biaya)',money(numbers.upfront)],
      ['Cicilan awal',money(numbers.first)],['Cicilan setelah masa tetap',offer.mode==='rate'&&numbers.fixed<offer.months?money(numbers.later):'—'],
      ['Tenor',t('{n} bulan',{n:offer.months})],['Total dengan biaya kepemilikan',money(numbers.ownershipTotal)],
      ['Sisa anggaran setelah cicilan + biaya',signed(available-numbers.first-offer.ownership)],
      ...(shocked?[['Cicilan jika bunga berubah',money(shocked.later)],['Total dengan bunga uji',money(shocked.total)]]:[]),
    ]}/>
    {numbers.total===null&&<p className="muted small">{t('Total menunggu asumsi bunga setelah masa tetap.')}</p>}
    {offer.doc&&<a className="preview-inline-link" href={linkTo('dokumen')+'?doc='+encodeURIComponent(offer.doc)}>
      {t('Lihat dokumen sumber')}{offer.sourcePage&&' · '+t('Halaman {n}',{n:offer.sourcePage})}<ArrowRight size={16} aria-hidden="true"/></a>}
    {!!numbers.upfront&&<a className="preview-inline-link" href={linkTo('kalender')+'?amount='+numbers.upfront}>
      {t('Uji biaya awal di kalender')}<ArrowRight size={16} aria-hidden="true"/></a>}
  </article>;
}

export function Offers({state,today,busy,mutate,params}) {
  const {t,money,signed}=useCopy();
  const [left,setLeft]=useState(state.offers[0]?.id);
  const [right,setRight]=useState(state.offers[1]?.id);
  const [stress,setStress]=useState(13);
  const options=state.offers.map(row=>({value:row.id,label:row.label+' · v'+row.version,
    description:t(row.sourceStatus==='example'?'Angka contoh':'Tersimpan di Ruang Uji')}));
  const a=state.offers.find(row=>row.id===left);
  const b=state.offers.find(row=>row.id===right);
  const first=a&&offerNumbers(a), second=b&&offerNumbers(b);
  const doc=params.get('doc');
  const showImpact=first&&second&&left!==right;
  const {available}=budgetView(state,today);
  return <>
    <Panel title="Bandingkan penawaran" description="Lihat uang muka, cicilan, total biaya, dan pengaruhnya ke ruang kas.">
      <div className="preview-fields">
        <Choice label="Penawaran A" value={left} onChange={setLeft} items={options}/>
        <Choice label="Penawaran B" value={right} onChange={setRight} items={options}/>
        {(a?.mode==='rate'||b?.mode==='rate')&&<Num label="Uji bunga mengambang" value={stress} onChange={value=>setStress(value===null?null:Math.min(80,value))}
          integer={false} unit="%" example={13}/>}
      </div>
      {showImpact&&<BigFigures items={[
        {label:'Selisih total B dibanding A',value:first.total==null||second.total==null?'—':signed(second.total-first.total)},
        {label:'Selisih cicilan awal',value:signed(second.first-first.first)},
        {label:'Selisih kas awal',value:signed(second.upfront-first.upfront)},
      ]}/>}
      <div className="preview-compare">
        {a&&<OfferBreakdown offer={a} {...{stress,today,available}}/>}
        {b&&<OfferBreakdown offer={b} {...{stress,today,available}}/>}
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
    <Panel title="Tambah penawaran atau revisi" description="Masukkan angka yang diketahui. Tandai dokumen dan halaman jika punya sumber.">
      <OfferForm key={doc??'blank'} {...{state,mutate,busy,initialDocument:doc}}/>
    </Panel>
  </>;
}

const scenarioFields=[
  ['label','Nama skenario',null],['opening','Saldo awal',15000000],['income','Pemasukan bersih bulanan',9800000],
  ['expense','Pengeluaran bulanan',7100000],['years','Horizon tahun',15,'tahun'],
  ['returnRate','Asumsi imbal hasil tahunan',5,'%'],['incomeGrowth','Kenaikan pemasukan tahunan',3,'%'],
  ['inflation','Asumsi inflasi tahunan',3,'%'],['firstYearExpense','Biaya sekali di awal',6000000],
  ['incomeGapMonths','Bulan tanpa pemasukan di tahun pertama',2,'bulan'],
];

function ScenarioForm({base,mutate,busy}) {
  const [draft,setDraft]=useState({...base,label:''});
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'projection',...draft}))setDraft(old=>({...old,label:''}));}}>
    <div className="preview-fields">{scenarioFields.map(([key,label,example,unit])=>key==='label'?
      <TextField key={key} label={label} value={draft.label} onChange={value=>set(key,value)} placeholder="Contoh: pindah kerja"/>
      :<Num key={key} label={label} value={draft[key]} onChange={value=>set(key,value)} {...{example,unit}}
        integer={unit!=='%'} signedValue={key==='opening'||key==='returnRate'||key==='incomeGrowth'}/>)}</div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||scenarioFields.some(([key])=>draft[key]==null)}>Simpan skenario</PreviewButton>
  </NamedForm>;
}

export function Projections({state,mutate,busy}) {
  const {t,money,signed}=useCopy();
  const [left,setLeft]=useState(state.scenarios[0]?.id);
  const [right,setRight]=useState(state.scenarios[1]?.id);
  const a=state.scenarios.find(row=>row.id===left),b=state.scenarios.find(row=>row.id===right);
  const seriesA=useMemo(()=>a?longProjection(a):[],[a]);
  const seriesB=useMemo(()=>b?longProjection(b):[],[b]);
  const horizon=Math.min(seriesA.length,seriesB.length);
  const data=seriesA.slice(0,horizon).map((row,index)=>({a:row,b:seriesB[index]}));
  const checkpoints=data.filter(({a})=>a.year===1||a.year%5===0||a.year===horizon);
  const last=data.at(-1);
  const options=state.scenarios.map(row=>({value:row.id,label:row.label}));
  const maxChart=Math.max(1,...checkpoints.flatMap(row=>[row.a.balance,row.b.balance]));
  return <>
    <Panel title="Proyeksi dua skenario" description="Bandingkan sampai 60 tahun dengan asumsi yang bisa diubah. Angka riil memakai daya beli hari ini.">
      <div className="preview-fields">
        <Choice label="Skenario A" value={left} onChange={setLeft} items={options}/>
        <Choice label="Skenario B" value={right} onChange={setRight} items={options}/>
      </div>
      {last&&<BigFigures items={[
        {label:'Selisih akhir B dibanding A',value:signed(last.b.balance-last.a.balance)},
        {label:'Daya beli akhir A',value:money(last.a.real)},{label:'Daya beli akhir B',value:money(last.b.real)},
      ]}/>}
      <div className="preview-projection" aria-label={t('Perbandingan saldo per tahun')}>
        {checkpoints.map(({a,b})=><div key={a.year}>
          <strong>{t('Tahun {n}',{n:a.year})}</strong>
          <div><span>A</span><progress aria-label={t('Saldo A tahun {n}',{n:a.year})} max={maxChart} value={Math.max(0,a.balance)}/><b>{money(a.balance)}</b></div>
          <div><span>B</span><progress aria-label={t('Saldo B tahun {n}',{n:b.year})} max={maxChart} value={Math.max(0,b.balance)}/><b>{money(b.balance)}</b></div>
        </div>)}
      </div>
      <Details title="Rincian kontribusi dan hasil">
        <ul className="preview-rows">{data.map(({a,b})=><li key={a.year}>
          <strong>{t('Tahun {n}',{n:a.year})}</strong>
          <div><small>A · {money(a.deposited)} {t('kontribusi')}</small><small>A · {signed(a.result)} {t('hasil')}</small></div>
          <div><small>B · {money(b.deposited)} {t('kontribusi')}</small><small>B · {signed(b.result)} {t('hasil')}</small></div>
        </li>)}</ul>
      </Details>
    </Panel>
    <Panel title="Buat skenario"><ScenarioForm key={a?.id} base={a} {...{mutate,busy}}/></Panel>
  </>;
}
