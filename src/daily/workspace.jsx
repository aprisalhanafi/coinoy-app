import {useEffect,useState} from 'react';
import { ArrowRight, CalendarRange, ClipboardList, FileUp, LayoutList, Plus, UsersRound, Wallet } from 'lucide-react';
import {cashFromAccounts,personalMonth,repeatExpenses} from '../../domain/personal-ledger.js';
import {useCopy} from '../i18n.jsx';
import {JourneyBack,JourneyFollowUp,JourneyIndex} from '../journeys.jsx';
import {Empty,Heading,Notice,Panel,Skeleton} from '../ui.jsx';
import {Accounts,Activity} from '../preview/ledger.jsx';
import {BigFigures,Choice,OutputRows} from '../preview/shared.jsx';
import {SharedSpace} from './shared.jsx';
import {useFinance} from './use-finance.js';
import '../preview/workspace.css';
import './workspace.css';

const groups=[{title:'Transaksi dan rekening',items:[
  {href:'harian/mutasi/catat',label:'Catat transaksi',description:'Masukkan pemasukan, pengeluaran, atau transfer.',Icon:Plus},
  {href:'harian/mutasi',label:'Riwayat transaksi',description:'Cari mutasi dan koreksi kategori.',Icon:ClipboardList},
  {href:'harian/rekening',label:'Rekening dan dompet',description:'Atur saldo awal dan rekening yang dihitung sebagai kas.',Icon:Wallet},
  {href:'harian/mutasi/impor',label:'Impor mutasi CSV',description:'Periksa kolom dan duplikat sebelum menyimpan.',Icon:FileUp},
]},{title:'Gajian dan akhir bulan',items:[
  {href:'harian/laporan/gajian',label:'Tinjau gajian',description:'Cocokkan gaji yang masuk dengan anggaran sebelum menyetor.',Icon:CalendarRange},
  {href:'harian/laporan',label:'Realisasi dari transaksi',description:'Lihat total dan kategori dari mutasi bulan ini.',Icon:LayoutList},
  {href:'harian/bulanan',label:'Catatan bulanan',description:'Catat total aktual dan saldo akhir tujuan per bulan.',Icon:ClipboardList},
]},{title:'Bareng orang lain',items:[
  {href:'harian/patungan',label:'Patungan',description:'Ajukan biaya bersama dan catat pembayaran masing-masing.',Icon:UsersRound},
]}];
const dailyViews={
  rekening:['Rekening dan dompet','Cek saldo atau tambahkan tempat uangmu disimpan.'],
  mutasi:['Riwayat transaksi','Telusuri uang masuk, pengeluaran, atau transfer yang tercatat.'],
  laporan:['Realisasi dari transaksi','Tinjau mutasi per bulan, lalu bawa hasilnya ke catatan bulanan.'],
  patungan:['Patungan','Bagi biaya, kirim undangan, dan catat pembayaran yang sudah terjadi.'],
};
const activityViews={
  catat:['Catat transaksi','Isi jumlah, rekening, dan tanggal transaksi.'],
  gaji:['Catat gaji','Gunakan nominal yang benar-benar masuk rekening.'],
  impor:['Impor mutasi CSV','Pilih rekening, pratinjau baris, lalu simpan mutasi baru.'],
  kategori:['Kategori transaksi','Atur kategori dan aturan untuk transaksi dengan keterangan serupa.'],
};
const dailyPath='/api/personal-ledger';

function LedgerBalance({ledger,today,reviewCash}) {
  const {t,money}=useCopy();
  const snapshot=cashFromAccounts(ledger);
  if(!snapshot)return null;
  return <section className="daily-cash-review">
    <div>
      <div className="daily-icon"><CalendarRange size={20} aria-hidden="true"/></div>
      <h2>{t('Bawa saldo ke kalender kas')}</h2>
      <p>{t('Periksa rekening yang dihitung, lalu cocokkan gaji dan tagihan di kalender.')}</p>
    </div>
    <div>
      <strong className="daily-cash-amount">{money(snapshot.amount)}</strong>
      <small>{t('{n} rekening kas · {date}',{n:snapshot.included.length,date:today})}</small>
      {snapshot.pending>0&&<small>{t('{n} mutasi pending belum memengaruhi saldo',{n:snapshot.pending})}</small>}
      <button type="button" className="btn secondary" onClick={()=>reviewCash({balance:{amount:snapshot.amount,date:today}})}>
        {t('Tinjau di kalender kas')} <ArrowRight size={16} aria-hidden="true"/>
      </button>
    </div>
  </section>;
}

function RepeatExpenses({ledger,today,reviewCash}) {
  const {t,money,locale}=useCopy();
  const dateLabel=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const date=value=>dateLabel.format(new Date(value));
  const matches=repeatExpenses(ledger,today);
  if(!matches.length)return null;
  return <Panel title="Cek tagihan berulang" description="Saran ini memakai tiga mutasi bulanan dengan tanggal dan nominal yang mirip. Cocokkan dengan tagihan asli.">
    <ul className="preview-rows">{matches.map(({key,label,history,...bill})=><li key={key}>
      <div><strong>{label}</strong><small>{history.map(item=>date(item.date)+' · '+money(item.amount)).join(' / ')}</small></div>
      <div className="preview-value"><strong>{money(bill.amount)}</strong><small>{t('Perkiraan {date}',{date:date(bill.date)})}</small></div>
      <button type="button" className="quiet" onClick={()=>reviewCash({bill:{label,...bill}})}>{t('Tinjau jadwal')}</button>
    </li>)}</ul>
  </Panel>;
}

function PaydayReview({values,plan}) {
  const {t,money,signed}=useCopy();
  if(values.salary<=0)return <Empty title="Gaji belum tercatat bulan ini"
    body="Catat gaji setelah uangnya benar-benar masuk. Pilih kategori Gaji supaya nominalnya muncul di sini."
    action={<a className="btn primary" href="#harian/mutasi/gaji">{t('Catat gaji')}</a>}/>;
  return <>
    <Panel title="Gaji yang sudah masuk">
      <OutputRows items={[
        ['Gaji dari mutasi bulan ini',money(values.salary)],
        ...(plan?.configured?[
          ['Selisih gaji tercatat terhadap rencana pemasukan',signed(values.salary-plan.income)],
          ['Sisa bila hanya memakai gaji tercatat',signed(values.salary-plan.committed)],
          ['Target setoran bulanan',money(plan.contribution)],
        ]:[]),
      ]}/>
      {!plan?.configured&&<p className="muted">{t('Isi anggaran untuk membandingkan gaji aktual dengan rencana setoran.')}</p>}
    </Panel>
    <JourneyFollowUp title="Sebelum menyetor" items={[
      {href:'keputusan/kalender',label:'Cek kalender kas',description:'Lihat saldo dan tagihan terdekat.',Icon:CalendarRange},
      {href:'rencana/anggaran',label:'Buka anggaran',description:'Sesuaikan rencana kalau pemasukan berubah.',Icon:Wallet},
    ]}/>
  </>;
}

function MonthlyActivity({ledger,today,plan,reviewMonth,reviewCash,reviewClaims}) {
  const {t,money,signed,month}=useCopy();
  const current=today.slice(0,7);
  const [period,setPeriod]=useState(current);
  const months=[...new Set([current,...ledger.transactions.map(row=>row.date.slice(0,7))])].sort().reverse();
  const values=personalMonth(ledger,period,today);
  if(!ledger.accounts.length)return <Empty title="Belum ada realisasi" body="Tambahkan rekening, lalu catat mutasi yang sudah masuk atau keluar."
    action={<a className="btn primary" href="#harian/rekening">{t('Ke rekening')}</a>}/>;
  return <>
    <Panel title="Realisasi dari mutasi" description="Total mengikuti transaksi yang sudah tercatat di rekening. Transfer antarrekening dikeluarkan dari arus masuk dan keluar.">
      <div className="daily-period"><Choice label="Bulan laporan" value={period} onChange={setPeriod}
        items={months.map(key=>({value:key,label:month(key)}))}/></div>
      <BigFigures items={[
        {label:'Arus bersih tercatat',value:signed(values.posted?values.net:null)},
        {label:'Pemasukan tercatat',value:money(values.posted?values.income:null)},
        {label:'Pengeluaran tercatat',value:money(values.posted?values.expense:null)},
        {label:'Mutasi pending',value:values.pending},
      ]}/>
      {!values.posted&&<p className="muted">{t('Belum ada mutasi yang sudah tercatat untuk bulan ini.')}</p>}
      {period===current&&plan?.configured&&<OutputRows items={[
        ['Rencana pemasukan bulanan',money(plan.income)],
        ['Anggaran bulan ini',money(plan.committed)],
        ['Target setoran bulanan',money(plan.contribution)],
      ]}/>}
      <div className="preview-actions">
        {values.posted>0&&<button type="button" className="btn secondary" onClick={()=>reviewMonth(period,{
          ...(values.hasIncome?{income:values.income}:{}),...(values.hasExpense?{spent:values.expense}:{}),
        })}>{t('Tinjau untuk catatan bulanan')}</button>}
      </div>
    </Panel>
    {period===current&&values.salary>0&&<JourneyFollowUp title="Gajian" items={[
      {href:'harian/laporan/gajian',label:'Tinjau gajian',description:'Cocokkan gaji yang masuk dengan anggaran sebelum menyetor.',Icon:CalendarRange},
    ]}/>}
    {Object.keys(values.byCategory).length>0&&<Panel title="Pengeluaran per kategori">
      <OutputRows items={Object.entries(values.byCategory).sort((a,b)=>b[1]-a[1]).map(([key,amount])=>[
        ledger.categories.find(row=>row.id===key)?.name??'Lainnya',money(amount),
      ])}/>
    </Panel>}
    <RepeatExpenses {...{ledger,today,reviewCash}}/>
    <div className="preview-actions">
      <a className="preview-inline-link" href={'#harian/bulanan?bulan='+period}>{t('Buka catatan bulanan')} <ArrowRight size={16} aria-hidden="true"/></a>
      <button type="button" className="quiet" onClick={reviewClaims}>{t('Cek refund dan reimburse')}</button>
    </div>
  </>;
}

function PersonalLedger({session,request,tab,detail,resume,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}) {
  const {t}=useCopy();
  const remote=useFinance(request,dailyPath,session.space);
  const data=remote.data;
  const replace=(_previous,response)=>response;
  const mutate=async action=>Boolean(await remote.send({requestId:crypto.randomUUID(),revision:data.revision,action},replace));
  const props=data&&{state:data.state,today:data.today,mutate,busy:remote.blocked,personal:true};
  const nextPath=Object.hasOwn(activityViews,resume)||resume==='struk'?'#harian/mutasi/'+resume:'#harian/mutasi';
  return <>
    {remote.error&&<Notice tone="error" live>{t(remote.error.message)}{' '}
      {remote.retry?<button className="quiet" type="button" onClick={()=>void remote.retry()}>{t('Coba simpan lagi')}</button>:
        <button className="quiet" type="button" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>}</Notice>}
    {!data&&!remote.error&&<Skeleton label="Memuat catatan harian"/>}
    {data&&tab==='rekening'&&<>
      <Accounts {...props} activityLink={nextPath} activityLabel={resume?'Lanjut ke transaksi':undefined}/>
      <LedgerBalance ledger={data.state.ledger} today={data.today} reviewCash={reviewCash}/>
    </>}
    {data&&tab==='mutasi'&&<Activity {...props} view={detail} accountsLink={'#harian/rekening'+(detail?'?lanjut='+detail:'')}
      receiptDraft={detail==='struk'?receiptDraft:null} {...{onReceiptApplied}}/>}
    {data&&tab==='laporan'&&(detail==='gajian'
      ?<PaydayReview values={personalMonth(data.state.ledger,data.today.slice(0,7),data.today)} plan={plan}/>
      :<MonthlyActivity ledger={data.state.ledger} today={data.today} {...{plan,reviewMonth,reviewCash,reviewClaims}}/>)}
  </>;
}

export function PaydayAlert({session,request}) {
  const {t,money}=useCopy();
  const {data}=useFinance(request,dailyPath+'?view=payday',session.space);
  if(!data?.salary)return null;
  return <aside className="cash-dashboard-alert" aria-label={t('Tinjau setelah gajian')}>
    <Wallet size={22} aria-hidden="true"/>
    <div><strong>{t('Sudah tercatat {amount} gaji bulan ini',{amount:money(data.salary)})}</strong>
      <p>{t('Cek anggaran dan posisi kas untuk menentukan berapa yang bisa disetor.')}</p></div>
    <a className="btn secondary" href="#harian/laporan/gajian">{t('Tinjau gajian')} <ArrowRight size={17} aria-hidden="true"/></a>
  </aside>;
}

export default function DailyWorkspace({session,request,section,detail,params,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}) {
  const tab=Object.hasOwn(dailyViews,section)?section:null;
  const candidate=tab==='patungan'?params.get('undangan'):null;
  const token=/^[A-Za-z0-9_-]{43}$/.test(candidate??'')?candidate:null;
  const [usedInvite,setUsedInvite]=useState(null);
  const invite=token!==usedInvite?token:null;
  useEffect(()=>{
    if(token)history.replaceState(null,'','#harian/patungan');
  },[token]);

  if(!tab)return <div className="journey-home">
    <Heading title="Keuangan harian" description="Catat yang benar-benar masuk dan keluar, dari satu transaksi sampai tutup bulan."/>
    <JourneyIndex {...{groups}}/>
  </div>;
  const activity=tab==='mutasi'&&Object.hasOwn(activityViews,detail)?activityViews[detail]:null;
  const receipt=tab==='mutasi'&&detail==='struk';
  const payday=tab==='laporan'&&detail==='gajian';
  const [title,description]=activity??(receipt?['Draf dari struk','Periksa hasil baca struk sebelum mencatat transaksi.']
    :payday?['Tinjau gajian','Bandingkan uang yang masuk dengan anggaran dan kewajiban terdekat.']:dailyViews[tab]);

  return <div className="preview-workspace daily-workspace">
    {activity||receipt?<JourneyBack href="harian/mutasi" label="Kembali ke riwayat transaksi"/>
      :payday?<JourneyBack href="harian/laporan" label="Kembali ke realisasi"/>
        :<JourneyBack href="harian" label="Kembali ke Harian"/>}
    <Heading {...{title,description}}/>
    {tab==='patungan'
      ? <SharedSpace {...{session,request,invite}} onInviteUsed={()=>setUsedInvite(token)}/>
      : <PersonalLedger {...{session,request,tab,detail,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}}
          resume={params.get('lanjut')}/>}
  </div>;
}
