import {useEffect,useMemo,useState} from 'react';
import { ArrowRight, Banknote, BellRing, CalendarCheck, CalendarRange, ChartColumn, Plus, Scale, Sparkles, Wallet } from 'lucide-react';
import {reviewReady,reviewYear} from '../../domain/year-review.js';
import {YearReviewPage} from '../year-review.jsx';
import {cashFromAccounts,ledgerBudgetPosition,personalBudget,personalMonth,repeatExpenses} from '../../domain/personal-ledger.js';
import {useCopy} from '../i18n.jsx';
import {bcaHref} from '../bca-evidence.jsx';
import {EMAIL_BANKS} from '../../domain/email-banks.js';
import {JourneyFollowUp,NextSteps} from '../journeys.jsx';
import {CategoryInsights,InsightsPage} from '../insights.jsx';
import {Details,Empty,Heading,Notice,Panel,RequestNotice,Skeleton} from '../ui.jsx';
import {Accounts,Activity} from '../preview/ledger.jsx';
import {openingMonth} from '../../domain/preview/ledger.js';
import {CashFlowFigures,Choice,OutputRows} from '../preview/shared.jsx';
import {SharedSpace} from './shared.jsx';
import {useFinance,useVisibleFinanceRefresh} from './use-finance.js';
import '../preview/workspace.css';
import './workspace.css';

// Shortcuts under Transactions. With data loaded, the step that matters now moves to the front with a short reason:
// notices waiting, no account yet, salary recorded this month, or the last/first days of a month (time to close it).
function transactionSteps(t,data,pending,review) {
  const today=data?.today, ledger=data?.state.ledger;
  const day=today?Number(today.slice(8,10)):0;
  const lastDay=today?new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7)),0)).getUTCDate():0;
  const previous=today&&new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-2,1)).toISOString().slice(0,7);
  const closing=today&&day<=3?'start':today&&day>lastDay-5?'end':null;
  const salary=today&&ledger?personalMonth(ledger,today.slice(0,7),today).salary:0;
  return [
    {href:'harian/rekening',label:'Rekening',Icon:Wallet,reason:ledger&&!ledger.accounts.length?t('Tambahkan rekening dulu'):undefined},
    {href:'harian/laporan',label:'Anggaran vs kenyataan',Icon:Scale},
    {href:'harian/grafik',label:'Grafik keuangan',Icon:ChartColumn},
    {href:'harian/laporan/gajian',label:'Gajian',Icon:Banknote,reason:salary>0?t('Gaji bulan ini sudah tercatat'):undefined},
    {href:'harian/kilas',label:'Kilas balik',Icon:Sparkles,reason:review?t('Kilas Balik {year} sudah siap',{year:reviewYear(today)}):undefined},
    {href:closing==='start'?'harian/bulanan?bulan='+previous:'harian/bulanan',label:'Tutup bulan',Icon:CalendarCheck,
      reason:closing==='start'?t('Awal bulan: rekap bulan lalu'):closing==='end'?t('Akhir bulan: rekap pemakaian dan saldo'):undefined},
    {href:pending?'data/notifikasi':'data/integrasi/bank',label:'Notifikasi bank',Icon:BellRing,badge:pending,
      reason:pending?t('{n} menunggu ditinjau',{n:pending}):undefined},
  ];
}
const dailyViews={
  rekening:['Rekening dan dompet','Uangku ada di mana saja? Tambahkan bank, e-wallet, atau uang tunai.'],
  mutasi:['Transaksi','Uangku habis ke mana? Semua uang masuk dan keluar yang sudah kamu catat.'],
  laporan:['Ringkasan transaksi','Bulan ini masuk berapa, keluar berapa, dan sesuai anggaran nggak?'],
  grafik:['Grafik keuangan','Lihat uangmu dari berbagai sisi: apa yang berubah, anggaran, arus kas, saldo, dan tren kategori.'],
  kilas:['Kilas balik tahunan','Setahun uangmu dalam satu halaman: masuk, keluar, kategori terbesar, dan yang berubah.'],
  patungan:['Ruang bersama','Undang anggota dan catat siapa membayar apa.'],
};
const activityViews={
  catat:['Catat transaksi','Cukup isi jumlah dan untuk apa. Sisanya otomatis.'],
  gaji:['Catat gaji','Gunakan jumlah yang benar-benar masuk rekening.'],
  impor:['Impor transaksi CSV','Pilih rekening, pratinjau baris, lalu simpan transaksi baru.'],
  kategori:['Kategori transaksi','Atur kategori dan aturan untuk transaksi dengan keterangan serupa.'],
  talangan:['Talangan dan uang kembali','Cek uang yang ditunggu dan catat penggantian yang sudah masuk.'],
  tinjau:['Kotak masuk transaksi','Transaksi yang tercatat otomatis. Cek sekilas, lalu geser untuk menandai benar atau menghapus.'],
};
const dailyPath='/api/personal-ledger';

function LedgerBalance({ledger,today,reviewCash}) {
  const {t,money,day}=useCopy();
  const snapshot=cashFromAccounts(ledger);
  // A negative account is a missing starting balance; the Accounts notice asks for it before anything moves to the calendar.
  if(!snapshot||snapshot.included.some(row=>row.rupiah<0&&row.kind!=='Kartu kredit'))return null;
  return <section className="daily-cash-review">
    <div>
      <div className="daily-icon"><CalendarRange size={20} aria-hidden="true"/></div>
      <h2>{t('Bawa saldo ke kalender kas')}</h2>
      <p>{t('Periksa rekening yang dihitung, lalu cocokkan gaji dan tagihan di kalender.')}</p>
    </div>
    <div>
      <strong className="daily-cash-amount">{money(snapshot.amount)}</strong>
      <small>{t('{n} rekening kas · {date}',{n:snapshot.included.length,date:day(today)})}</small>
      {snapshot.pending>0&&<small>{t('{n} transaksi yang belum selesai belum memengaruhi saldo',{n:snapshot.pending})}</small>}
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
  return <Panel title="Cek tagihan berulang" description="Saran ini memakai tiga transaksi bulanan dengan tanggal dan jumlah yang mirip. Cocokkan dengan tagihan asli.">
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
    <Panel title="Gaji yang sudah masuk" className="daily-payday-panel">
      <p className="daily-payday-amount">{money(values.salary)}</p>
      {plan?.configured?<OutputRows items={[
          ['Selisih dari rencana pemasukan',signed(values.salary-plan.income)],
          ['Sisa setelah anggaran',signed(values.salary-plan.committed)],
          ['Target setoran bulanan',money(plan.contribution)],
      ]}/>:<p className="muted">{t('Isi anggaran untuk membandingkan gaji aktual dengan rencana setoran.')}</p>}
    </Panel>
    <JourneyFollowUp title="Sebelum menyetor" items={[
      {href:'keputusan/kalender',label:'Cek kalender kas',description:'Lihat saldo dan tagihan terdekat.',Icon:CalendarRange},
      {href:'rencana/anggaran',label:'Buka anggaran',description:'Sesuaikan rencana kalau pemasukan berubah.',Icon:Wallet},
    ]}/>
  </>;
}

function BudgetActuals({ledger,today,period,plan,mutate,busy}) {
  const {t,money,signed}=useCopy();
  const summary=personalBudget(ledger,plan.budgetLines,period,today);
  const ids=new Set(plan.budgetLines.map(row=>row.id));
  const options=[{value:'',label:'Belum dipasangkan'},...plan.budgetLines.map(row=>({value:row.id,label:row.label}))];
  return <Panel title="Anggaran vs kenyataan" description="Lihat sisa tiap pos dari pengeluaran yang tercatat. Uang kembali mengurangi biaya pada pengeluaran asal.">
    {summary.lines.length>0?<OutputRows items={summary.lines.map(row=>[
      row.label,signed(row.left),
      t('Anggaran {budget} · Terpakai {spent}',{budget:money(row.amount),spent:money(row.spent)}),
    ])}/>:<p className="muted">{t('Isi pos anggaran atau catat pengeluaran untuk mulai membandingkan.')}</p>}
    {summary.unassigned.length>0&&<Notice>{t('{amount} belum dipasangkan ke pos anggaran.',{
      amount:money(summary.unassigned.reduce((total,row)=>total+row.amount,0)),
    })}</Notice>}
    {summary.categories.length>0&&<Details title="Pasangkan kategori dan pos">
      <div className="preview-fields">{summary.categories.map(row=>{
        const linked=ledgerBudgetPosition(row,ledger.categories);
        return <Choice key={row.id} label={t('Pos untuk {name}',{name:t(row.name)})} value={ids.has(linked)?linked:''}
          items={options} disabled={busy} onChange={position=>void mutate({type:'budget-category',id:row.id,position})}/>;
      })}</div>
    </Details>}
    <div className="preview-actions">
      <a className="action-link is-main" href="#harian/mutasi/catat">{t('Catat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>
      <a className="action-link" href="#rencana/anggaran">{t('Ubah anggaran')} <ArrowRight size={16} aria-hidden="true"/></a>
    </div>
  </Panel>;
}

function MonthlyActivity({ledger,today,plan,reviewMonth,reviewCash,reviewClaims,mutate,busy,session,request}) {
  const {t,money,month}=useCopy();
  const current=today.slice(0,7);
  const [period,setPeriod]=useState(()=>openingMonth(ledger,today));
  const months=[...new Set([current,...ledger.transactions.map(row=>row.date.slice(0,7))])].sort().reverse();
  const values=personalMonth(ledger,period,today);
  if(!ledger.accounts.length)return <Empty title="Belum ada pemakaian" body="Tambahkan rekening, lalu catat transaksi yang sudah masuk atau keluar."
    action={<a className="btn primary" href="#harian/rekening">{t('Ke rekening')}</a>}/>;
  const breakdown=[
    ...(values.refunds>0?[['Termasuk uang kembali',money(values.refunds)]]:[]),
    ...(values.pending>0?[['Transaksi belum selesai',values.pending]]:[]),
    ...(period===current&&plan?.configured?[
      ['Rencana pemasukan bulanan',money(plan.income)],
      ['Anggaran bulan ini',money(plan.committed)],
      [plan.plan.savingTarget===null?'Saran setoran bulanan':'Setoran yang dipilih',money(plan.contribution)],
    ]:[]),
  ];
  return <>
    <Panel title="Pemakaian dari transaksi" description="Total mengikuti transaksi yang sudah tercatat di rekening. Transfer antarrekening dikeluarkan dari arus masuk dan keluar." className="daily-activity-panel">
      <div className="daily-period"><Choice label="Bulan laporan" value={period} onChange={setPeriod}
        items={months.map(key=>({value:key,label:month(key)}))}/></div>
      <CashFlowFigures totals={values.posted?values:null}/>
      {!values.posted&&<p className="muted">{t('Belum ada transaksi yang sudah tercatat untuk bulan ini.')}</p>}
      {breakdown.length>0&&<OutputRows items={breakdown}/>}
      {values.posted>0&&<div className="preview-actions">
        <button type="button" className="btn secondary" onClick={()=>reviewMonth(period,{
          ...(values.hasIncome?{income:values.income}:{}),...(values.hasExpense?{spent:values.expense}:{}),
        })}>{t('Tinjau untuk catatan bulanan')}</button>
      </div>}
    </Panel>
    {period===current&&plan&&<BudgetActuals {...{ledger,today,period,plan,mutate,busy}}/>}
    <Panel title="Apa yang berubah?" description="Pengeluaran per kategori dibandingkan bulan lain, dihitung dari transaksi tercatat."
      action={<a className="action-link" href="#harian/grafik">{t('Lihat semua grafik')} <ArrowRight size={16} aria-hidden="true"/></a>}>
      <CategoryInsights {...{ledger,today,plan,session,request}} showChart={false}/>
    </Panel>
    {period===current&&values.salary>0&&<JourneyFollowUp title="Gajian" items={[
      {href:'harian/laporan/gajian',label:'Tinjau gajian',description:'Cocokkan gaji yang masuk dengan anggaran sebelum menyetor.',Icon:CalendarRange},
    ]}/>}
    {Object.keys(values.byCategory).length>0&&<Panel title="Pengeluaran per kategori" className="daily-category-breakdown">
      <ul className="preview-meter-list">{Object.entries(values.byCategory).sort((a,b)=>b[1]-a[1]).map(([key,amount])=><li key={key}>
        <div className="daily-category-line"><span>{t(ledger.categories.find(row=>row.id===key)?.name??'Lainnya')}</span>
          <strong>{money(amount)}</strong></div>
        {values.expense>0&&<progress max={values.expense} value={amount} aria-hidden="true"/>}
      </li>)}</ul>
    </Panel>}
    <RepeatExpenses {...{ledger,today,reviewCash}}/>
    <div className="preview-actions">
      <a className="preview-inline-link" href={'#harian/bulanan?bulan='+period}>{t('Buka catatan bulanan')} <ArrowRight size={16} aria-hidden="true"/></a>
      <button type="button" className="quiet" onClick={reviewClaims}>{t('Cek uang kembali dan penggantian biaya')}</button>
    </div>
  </>;
}

function PersonalLedger({session,request,tab,detail,resume,year,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied,
  transactionDraft,onTransactionApplied,historyHeader,navigate}) {
  const {t}=useCopy();
  const remote=useFinance(request,dailyPath,session.space);
  const data=remote.data;
  const pendingBca=(data?.state.bca?.notices??[]).filter(row=>row.status==='review'||row.status==='unreadable').length;
  useVisibleFinanceRefresh(remote.refresh,Boolean((historyHeader||tab==='laporan')&&data&&!remote.error));
  const replace=(_previous,response)=>response;
  const mutate=async action=>Boolean(await remote.send({requestId:crypto.randomUUID(),revision:data.revision,action},replace));
  const props=data&&{state:data.state,today:data.today,mutate,busy:remote.blocked,personal:true};
  const ask=text=>request('/api/ask-coinoy',session.space,{method:'POST',body:{text}});
  const partnerBank=['jago','mandiri','seabank'].includes(resume)?resume:'';
  const resumePath=resume==='bca'?bcaHref.slice(1):partnerBank?'data/integrasi/'+partnerBank:Object.hasOwn(activityViews,resume)||resume==='struk'?'harian/mutasi/'+resume:null;
  const review=useMemo(()=>Boolean(historyHeader&&data&&reviewReady(data.state.ledger,data.today)),[historyHeader,data]);
  const shortcuts=historyHeader&&<NextSteps label="Alat transaksi" items={transactionSteps(t,data,pendingBca,review)}/>;
  return <>
    {historyHeader&&<>
      <Heading {...historyHeader} actions={data?.state.ledger.accounts.length>0&&<a className="btn primary" href="#harian/mutasi/catat">
        <Plus size={18} aria-hidden="true"/>{t('Catat transaksi')}
      </a>}/>
      {!data&&shortcuts}
    </>}
    {remote.error&&<RequestNotice error={remote.error}>
      {remote.retry?<button className="quiet" type="button" onClick={()=>void remote.retry()}>{t('Coba simpan lagi')}</button>:
        <button className="quiet" type="button" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>}</RequestNotice>}
    {!data&&!remote.error&&<Skeleton label="Memuat catatan harian"/>}
    {data&&tab==='rekening'&&<>
      <Accounts {...props} bankPreset={resume==='bca'?'BCA':partnerBank?EMAIL_BANKS[partnerBank].name:undefined} activityLink={resumePath?'#'+resumePath:'#harian'} activityLabel={resume==='bca'?'Kembali ke notifikasi BCA':partnerBank?t('Kembali ke notifikasi {bank}',{bank:EMAIL_BANKS[partnerBank].name}):resumePath?'Lanjut ke transaksi':undefined}
        onAccountAdded={resumePath?()=>navigate(resumePath,{replace:true}):undefined}/>
      <LedgerBalance ledger={data.state.ledger} today={data.today} reviewCash={reviewCash}/>
    </>}
    {data&&tab==='mutasi'&&<Activity {...props} view={detail} accountsLink={'#harian/rekening?lanjut='+encodeURIComponent(historyHeader?'catat':detail)}
      receiptDraft={detail==='struk'?receiptDraft:null} transactionDraft={detail==='catat'?transactionDraft:null} budgetLines={plan?.budgetLines}
      entryFromHeader {...{shortcuts,onReceiptApplied,onTransactionApplied,ask}}/>}
    {data&&tab==='laporan'&&(detail==='gajian'
      ?<PaydayReview values={personalMonth(data.state.ledger,data.today.slice(0,7),data.today)} plan={plan}/>
      :<MonthlyActivity ledger={data.state.ledger} today={data.today} {...{plan,reviewMonth,reviewCash,reviewClaims,mutate,session,request}} busy={remote.blocked}/>)}
    {data&&tab==='grafik'&&<InsightsPage ledger={data.state.ledger} today={data.today} {...{plan,session,request}}/>}
    {data&&tab==='kilas'&&<YearReviewPage ledger={data.state.ledger} today={data.today} year={year}/>}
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

export default function DailyWorkspace({session,request,section,detail,params,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied,
  transactionDraft,onTransactionApplied,navigate}) {
  const {t}=useCopy();
  const tab=Object.hasOwn(dailyViews,section)?section:'mutasi';
  const candidate=tab==='patungan'?params.get('undangan'):null;
  const token=/^[A-Za-z0-9_-]{43}$/.test(candidate??'')?candidate:null;
  const [usedInvite,setUsedInvite]=useState(null);
  const invite=token!==usedInvite?token:null;
  useEffect(()=>{
    if(token&&usedInvite===token)window.history.replaceState(window.history.state,'','#harian/patungan');
  },[token,usedInvite]);

  const activity=tab==='mutasi'&&Object.hasOwn(activityViews,detail)?activityViews[detail]:null;
  const receipt=tab==='mutasi'&&detail==='struk';
  const payday=tab==='laporan'&&detail==='gajian';
  const isTransactionHistory=tab==='mutasi'&&!activity&&!receipt;
  const [title,description]=activity??(receipt?['Draf dari struk','Periksa hasil baca struk sebelum mencatat transaksi.']
    :payday?['Tinjau gajian','Bandingkan uang yang masuk dengan anggaran dan kewajiban terdekat.']:dailyViews[tab]);

  return <div className="preview-workspace daily-workspace">
    {!isTransactionHistory&&<Heading {...{title,description}} actions={tab==='rekening'
      ?<a className="btn secondary" href="#data/integrasi/bank">{t('Atur notifikasi bank')} <ArrowRight size={16} aria-hidden="true"/></a>
      :detail==='catat'&&session.ai&&!transactionDraft&&<a className="action-link" href="#bantu?topik=transaction">{t('Bantu isi dengan AI')} <ArrowRight size={16} aria-hidden="true"/></a>}/>}
    {tab==='patungan'
      ? <SharedSpace {...{session,request,invite}} onInviteUsed={()=>setUsedInvite(token)}/>
      : <PersonalLedger {...{session,request,tab,detail,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied,
        transactionDraft,onTransactionApplied,navigate}}
          resume={params.get('lanjut')} year={/^20\d\d$/.test(params.get('tahun')??'')?Number(params.get('tahun')):undefined} historyHeader={isTransactionHistory?{title,description}:null}/>}
  </div>;
}
