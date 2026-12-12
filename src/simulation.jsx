import { useState } from 'react';
import { ArrowUpRight, CarFront, House, ArrowRight } from 'lucide-react';
import { jakartaDate } from '../domain/cash-calendar.js';
import { insightsFor, loan, purchase } from '../domain/finance.js';
import { financingRoom, financingSchedule } from '../domain/financing-preview.js';
import { monthAfter } from '../domain/preview/values.js';
import { BANKS, OJK_GUIDE } from './sources.js';
import { DateField, Details, Empty, Heading, MoneyRows, Notice, Num, Panel } from './ui.jsx';
import { useCopy } from './i18n.jsx';
import { formatInsightTitle } from './plan-inputs.jsx';
import { JourneyFollowUp, JourneyIndex } from './journeys.jsx';
import { durationText, GoalDuration } from './goal-fields.jsx';
import { PaymentTiming, paymentDateRows } from './financing-fields.jsx';

export function Projection({s,projection}) {
  const {t}=useCopy();
  const [horizon,setHorizon]=useState(60);
  if (!s.configured) return <Panel title="Perkiraan tujuan"><Empty title="Perkiraan belum tersedia" body="Isi pemasukan dan anggaran di Rencana untuk menghitung perubahan saldo."
    action={<a className="btn primary" href="#rencana/anggaran">{t('Buka anggaran')}</a>}/></Panel>;
  return <Panel title="Perkiraan tujuan" description="Estimasi saldo berdasarkan setoran dan asumsi di Rencana.">
    <GoalDuration label="Jangka waktu perkiraan" value={horizon} onChange={setHorizon} presets={[36,60,120,180]}/>
    {horizon!==null?<ProjectionChart {...{s,projection,horizon}}/>:<p className="muted small">{t('Pilih jangka waktu untuk melihat perkiraan.')}</p>}
  </Panel>;
}

function ProjectionChart({s,projection,horizon}) {
  const {t,money:rp,month}=useCopy();
  const rows=projection.rows.slice(0,horizon+1);
  const last=rows.at(-1);
  const today=jakartaDate();
  const span=durationText(t,horizon);
  const milestones=['emergency','wedding','ev','home'].filter(key=>s.targets[key]>0);
  const max=Math.max(1,...rows.map(row=>Math.max(row.total,row.balances.investment)));
  const paths=['total','investment'].map(key=>rows.map((row,i)=>{
    const value=key==='total'?row.total:row.balances.investment;
    return (i?'L':'M')+(i/(rows.length-1)*554+22).toFixed(2)+','+(163-(value/max)*145).toFixed(2);
  }).join(' '));
  return <>
    <div className="projection-highlight"><strong>{rp(last.total)}</strong><span>{t('Total saldo tujuan setelah {time}',{time:span})}</span></div>
    <svg className="chart" viewBox="0 0 600 189" role="img" aria-label={t('Dalam {time}, perkiraan saldo tujuan {total} dan investasi {investment}',{time:span,total:rp(last.total),investment:rp(last.balances.investment)})}>
      {[18,66,115,163].map(y=><line key={y} x1="22" y1={y} x2="576" y2={y} className="chart-grid"/>)}
      {paths.map((d,i)=><path key={i} d={d} className={i===0?'chart-main':'chart-secondary'} vectorEffect="non-scaling-stroke"/>)}
      <text x="22" y="183">{t("Sekarang")}</text><text x="576" y="183" textAnchor="end">{span}</text>
    </svg>
    <div className="chart-legend"><span><i className="dot dot-forest"/>{" "+t("Total tujuan")}</span><span><i className="dot dot-olive"/>{" "+t("Investasi")}</span></div>
    <div className="stat-strip">
      <div><small>{t("Daya beli hari ini")}</small><strong>{rp(last.realValue)}</strong></div>
      <div><small>{t("Saldo investasi")}</small><strong>{rp(last.balances.investment)}</strong></div>
      <div><small>{t("Imbal hasil simulasi")}</small><strong>{rp(last.returns)}</strong></div>
    </div>
    {milestones.length>0&&<MoneyRows items={milestones.map(key=>({label:s.goalNames[key],
      detail:t('Perkiraan target tercapai'),value:projection.firstHit[key]===0?t('Sudah tercapai'):
        projection.firstHit[key]?month(monthAfter(today,projection.firstHit[key]).slice(0,7)):t('Belum tercapai dalam perkiraan'),
    }))}/>}
  </>;
}

const VEHICLE = [
  ['evPrice','Harga kendaraan','Rp','25.000.000'],['evDown','Uang muka','%','25'],
  ['evYears','Tenor','tahun','3'],['evRate','Bunga flat per tahun','%','5'],
  ['evFees','Biaya awal selain uang muka','Rp','1.500.000'],['evRunning','Biaya operasional per bulan','Rp','300.000'],
  ['evSavings','Biaya transportasi yang tergantikan','Rp','200.000'],
];
const HOME = [
  ['homePrice','Harga rumah','Rp','500.000.000'],['homeDown','Uang muka','%','20'],
  ['homeYears','Tenor','tahun','15'],['homeRate','Bunga efektif per tahun','%','9'],
  ['homeFees','Biaya awal selain uang muka','Rp','10.000.000'],['homeRunning','Tambahan biaya tinggal per bulan','Rp','500.000'],
  ['fixedYears','Masa bunga awal','tahun','3'],['floatingRate','Bunga setelah masa awal','%','12'],
];

function FinanceCheck({mode,s,values,onField,compareOffers}) {
  const {t,money:rp,percent:pct,locale}=useCopy();
  const fields=(mode==='home'?HOME:VEHICLE).map(field=>field[0]===mode+'Down'&&Object.hasOwn(values,'downAmount')
    ?['downAmount','Uang muka (DP)','Rp','20.000.000']:field);
  const config={...s.plan};
  let invalid=false;
  for (const [key,,unit] of fields) {
    if (!Object.hasOwn(values,key)) continue;
    const raw=values[key];
    if (raw!==null&&((raw<0&&!key.endsWith('Running'))||(unit==='%'&&raw>100)||(key==='evYears'&&(raw<1||raw>15))||(key==='homeYears'&&(raw<1||raw>40)))) invalid=true;
    config[key]=raw===null&&/(Fees|Savings)$/.test(key)?0:raw;
  }
  if(config.downAmount>config[mode+'Price']&&config[mode+'Price']>0) invalid=true;
  if(mode==='home'&&config.fixedYears!==null&&config.homeYears!==null&&config.fixedYears>config.homeYears) invalid=true;
  const result=invalid?null:loan(s,mode,config);
  const room=result?financingRoom(s,result):null;
  const schedule=result?financingSchedule(result,values):null;
  const updateTiming=patch=>Object.entries(patch).forEach(([key,value])=>onField(key,value));
  const renderField=([key,label,unit,example])=><Num key={key} label={label} unit={unit} integer={unit!=='%'} example={example}
    signedValue={key.endsWith('Running')} value={Object.hasOwn(values,key)?values[key]:s.plan[key]} onChange={n=>onField(key,n)}/>;
  return <>
    <div className="form-grid loan-inputs">{fields.slice(0,4).map(renderField)}</div>
    <Details title={mode==='home'?'Biaya tambahan dan perubahan bunga':'Biaya tambahan kendaraan'} open>
      <div className="form-grid">{fields.slice(4).map(renderField)}</div>
    </Details>
    {result?.principal>0&&<Details title="Jadwal cicilan" open={Boolean(values.buyOn)}>
      <div className="form-grid">
        <DateField label="Tanggal pembelian" value={values.buyOn??null} onChange={buyOn=>updateTiming({buyOn,firstDue:null})}/>
        <PaymentTiming buyOn={values.buyOn} firstDue={values.firstDue} prepaid={values.prepaid} update={updateTiming}/>
      </div>
    </Details>}
    {result?<>
      <div className="stat-strip compact"><div><small>{t("Dana awal")}</small><strong>{rp(schedule?.upfront??result.upfront)}</strong></div>
        <div><small>{t("Cicilan awal per bulan")}</small><strong>{rp(Math.ceil(result.payment))}</strong></div>
        <div><small>{t("Sisa dengan setoran tetap")}</small><strong className={room?.flexibility<0?'negative':undefined}>{rp(room?.flexibility)}</strong></div></div>
      <MoneyRows items={[
        {label:'Uang muka',value:rp(result.down)},{label:'Biaya awal selain uang muka',value:rp(result.fees)},
        {label:'Total bunga simulasi',value:rp(result.totalInterest)},{label:'Harga, biaya awal, dan bunga',value:rp(result.totalPaid)},
        {label:'Total cicilan terhadap pemasukan',detail:t('Batas rencana {ratio}',{ratio:pct(result.ratioLimit)}),value:pct(result.debtRatio),negative:result.debtRatio>result.ratioLimit},
        ...(result.after!==null?[{label:'Cicilan setelah perubahan bunga',value:rp(Math.ceil(result.after))}]:[]),
        ...(schedule?.advance>0?[{label:'Cicilan yang dibayar di muka',value:rp(schedule.advance)}]:[]),
        ...paymentDateRows(schedule,locale).map(([label,value])=>({label,value})),
      ]}/>
      {room?.flexibility<0?<Notice tone="error">{t("Sisa bulanan negatif dengan setoran saat ini. Uji harga, uang muka, atau biaya bulanan lain.")}</Notice>:null}
      {result.running===null&&<p className="muted small">{t("Biaya tambahan bulanan belum diisi.")}</p>}
      {compareOffers&&<a className="action-link" href="#keputusan/penawaran/uji">{t('Bandingkan tunai, cicilan, atau tunda')} <ArrowRight size={16} aria-hidden="true"/></a>}
      <a className="action-link text-link" href={OJK_GUIDE} target="_blank" rel="noreferrer">{t("Panduan rasio keuangan OJK")+" "}<ArrowUpRight size={15} aria-hidden="true"/></a>
    </>:invalid?<Notice tone="error">{t(config.downAmount>config[mode+'Price']&&config[mode+'Price']>0
      ? 'Uang muka melebihi harga pembelian.' : 'Periksa persentase, tenor, dan masa bunga awal.')}</Notice>
      :<p className="muted small">{t(Object.hasOwn(values,'downAmount')
        ? 'Isi harga, tenor, dan bunga dari penawaran untuk menghitung cicilan.'
        : 'Isi harga, uang muka, tenor, dan bunga dari penawaran. Untuk pembelian tunai, isi uang muka 100%.')}</p>}
    <Details title="Sumber pembanding resmi"><div className="source-list">{BANKS[mode].map(item=><a key={item.name} href={item.href} target="_blank" rel="noreferrer">
      <span><strong>{item.name}</strong><small>{t(item.description)}</small></span><ArrowUpRight size={17} aria-hidden="true"/>
    </a>)}</div></Details>
  </>;
}

const financingTasks=[{title:'Pilih jenis pembiayaan',items:[
  {href:'keputusan/cicilan/kendaraan',label:'Cicilan kendaraan',description:'Hitung cicilan dan biaya pakai kendaraan setelah dibeli.',Icon:CarFront},
  {href:'keputusan/cicilan/kpr',label:'Simulasi KPR',description:'Uji uang muka dan cicilan setelah bunga awal berakhir.',Icon:House},
]}];

export function SimulationPage({s,scope,projection,scopeControl,requestedScenario,journey,detail}) {
  const {t,money:rp}=useCopy();
  const [selection,setSelection]=useState(null);
  const routeMode=detail==='kpr'?'home':detail==='kendaraan'?'ev':journey==='anggaran'?'purchase':null;
  const mode=journey?routeMode:selection&&selection.request===requestedScenario?selection.mode:requestedScenario?.mode??'purchase';
  const [overrides,setOverrides]=useState({});
  const draft=requestedScenario?.mode===mode&&requestedScenario?.financingDraft?.scope===scope
    ? requestedScenario.financingDraft.values : null;
  const fields={...draft,...overrides[scope+'-'+mode]};
  const check=purchase(s,fields.upfront??null,fields.monthly??null);
  const insights=insightsFor(s,projection);
  function onField(key,value) {
    const view=scope+'-'+mode;
    setOverrides(old=>({...old,[view]:{...old[view],[key]:value}}));
  }
  if(journey&&!mode)return <div className="journey-home">
    <Heading title="Hitung cicilan" description="Mulai dari rincian kendaraan atau rumah yang sedang kamu pertimbangkan."/>
    <JourneyIndex groups={financingTasks}/>
  </div>;
  const title=mode==='home'?'Simulasi KPR':mode==='ev'?'Cicilan kendaraan':'Biaya awal dan biaya rutin';
  return <>
    <Heading title={journey?title:'Simulasi'} description={journey?'Gunakan angka penawaran untuk melihat pengaruhnya ke anggaran.':'Uji satu perubahan sebelum menambah komitmen bulanan.'}/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <div className={journey?'journey-editor':'plan-grid simulation-grid'}>
      <div className="stack">
        <Panel anchor="sim-financing" title={journey?'Rincian yang akan diuji':'Uji pengeluaran'} description={journey?undefined:'Bandingkan dampak skenario terhadap sisa kas dan setoran bulanan.'}>
          {!journey&&<div className="segments simulation-tabs" role="group" aria-label={t("Jenis simulasi")}>
            {[['purchase','Belanja'],['ev','Kendaraan'],['home','Rumah']].map(([key,label])=><button key={key} type="button" onClick={()=>setSelection({request:requestedScenario,mode:key})} aria-pressed={key===mode}>{t(label)}</button>)}
          </div>}
          {mode==='purchase'?<>
            <div className="form-grid loan-inputs"><Num label="Biaya sekali bayar" value={fields.upfront} example="1.000.000" onChange={n=>onField('upfront',n)}/>
              <Num label="Tambahan biaya per bulan" value={fields.monthly} example="250.000" onChange={n=>onField('monthly',n)}/></div>
            {check?<>
              <MoneyRows items={[{label:'Sisa pada bulan pembelian',value:rp(check.first),negative:check.first<0},
                {label:'Sisa bulan berikutnya',value:rp(check.next),negative:check.next<0},
                {label:'Setoran yang muat bulan berikutnya',value:rp(check.saving)}]}/>
              <Notice tone={check.first<0?'error':'success'}>{check.status}</Notice>
            </>:<p className="muted small">{t(s.configured?'Isi salah satu biaya untuk melihat dampaknya ke arus kas.':'Lengkapi pemasukan dan anggaran di Rencana untuk menghitung dampaknya.')}</p>}
          </>:<FinanceCheck mode={mode} s={s} values={fields} onField={onField} compareOffers={journey==='cicilan'}/>}
        </Panel>
        {!journey&&<Projection {...{s,projection}}/>}
      </div>
      {!journey&&<div className="stack">
        <Panel title="Yang perlu dicek">
          <ul className="insights">{insights.map(item=><li key={item.title} className={'insight-'+item.tone}>
            <h3>{formatInsightTitle(item.title,t)}</h3>{Number.isFinite(item.amount)&&<strong>{rp(item.amount)}</strong>}<p>{t(item.text,item.values)}</p>
          </li>)}</ul>
        </Panel>
      </div>}
    </div>
    {journey==='cicilan'&&<JourneyFollowUp title="Langkah berikutnya" items={[{
      href:'keputusan/penawaran',label:'Bandingkan penawaran',description:'Simpan rincian dari penyedia dan bandingkan total biaya.',
    }]}/>}
  </>;
}
