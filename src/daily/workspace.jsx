import {useEffect,useRef,useState} from 'react';
import { ArrowRight, CalendarRange, ClipboardList, LayoutList, UsersRound, Wallet } from 'lucide-react';
import {cashFromAccounts,personalMonth,repeatExpenses} from '../../domain/personal-ledger.js';
import {useCopy} from '../i18n.jsx';
import {Empty,Heading,Notice,Panel,Skeleton} from '../ui.jsx';
import {Accounts,Activity} from '../preview/ledger.jsx';
import {BigFigures,Choice,OutputRows} from '../preview/shared.jsx';
import {SharedSpace} from './shared.jsx';
import {useFinance} from './use-finance.js';
import '../preview/workspace.css';
import './workspace.css';

const tabs=[
  {id:'rekening',label:'Rekening',Icon:Wallet},
  {id:'mutasi',label:'Mutasi',Icon:ClipboardList},
  {id:'laporan',label:'Realisasi',Icon:LayoutList},
  {id:'patungan',label:'Patungan',Icon:UsersRound},
];
const dailyPath='/api/personal-ledger';

function locationInfo() {
  const [path,query='']=location.hash.split('?');
  const tab=tabs.find(tab=>tab.id===path.split('/')[1])??tabs[0];
  const token=tab.id==='patungan'?new URLSearchParams(query).get('undangan'):null;
  return {tab,token:/^[A-Za-z0-9_-]{43}$/.test(token??'')?token:null};
}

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
    {period===current&&values.salary>0&&<Panel title="Tinjau setelah gajian" description="Bandingkan gaji yang sudah masuk dengan anggaran. Cek saldo dan tagihan terdekat sebelum menyetor.">
      <OutputRows items={[
        ['Gaji dari mutasi bulan ini',money(values.salary)],
        ...(plan?.configured?[
          ['Selisih gaji tercatat terhadap rencana pemasukan',signed(values.salary-plan.income)],
          ['Sisa bila hanya memakai gaji tercatat',signed(values.salary-plan.committed)],
          ['Target setoran di rencana',money(plan.contribution)],
        ]:[]),
      ]}/>
      <div className="preview-actions">
        <a className="btn primary" href="#keputusan">{t('Cek kalender kas')}</a>
        <a className="btn secondary" href="#rencana">{t('Lihat pembagian gaji')}</a>
      </div>
    </Panel>}
    {Object.keys(values.byCategory).length>0&&<Panel title="Pengeluaran per kategori">
      <OutputRows items={Object.entries(values.byCategory).sort((a,b)=>b[1]-a[1]).map(([key,amount])=>[
        ledger.categories.find(row=>row.id===key)?.name??'Lainnya',money(amount),
      ])}/>
    </Panel>}
    <RepeatExpenses {...{ledger,today,reviewCash}}/>
    <div className="preview-actions">
      <a className="preview-inline-link" href="#catatan">{t('Buka catatan bulanan')} <ArrowRight size={16} aria-hidden="true"/></a>
      <button type="button" className="quiet" onClick={reviewClaims}>{t('Cek refund dan reimburse')}</button>
    </div>
  </>;
}

function PersonalLedger({session,request,tab,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}) {
  const {t}=useCopy();
  const remote=useFinance(request,dailyPath,session.space);
  const data=remote.data;
  const replace=(_previous,response)=>response;
  const mutate=async action=>Boolean(await remote.send({requestId:crypto.randomUUID(),revision:data.revision,action},replace));
  const props=data&&{state:data.state,today:data.today,mutate,busy:remote.blocked,personal:true};
  return <>
    {remote.error&&<Notice tone="error" live>{t(remote.error.message)}{' '}
      {remote.retry?<button className="quiet" type="button" onClick={()=>void remote.retry()}>{t('Coba simpan lagi')}</button>:
        <button className="quiet" type="button" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>}</Notice>}
    {!data&&!remote.error&&<Skeleton label="Memuat catatan harian"/>}
    {data&&tab==='rekening'&&<>
      <Accounts {...props} activityLink="#harian/mutasi"/>
      <LedgerBalance ledger={data.state.ledger} today={data.today} reviewCash={reviewCash}/>
    </>}
    {data&&tab==='mutasi'&&<Activity {...props} accountsLink="#harian/rekening" {...{receiptDraft,onReceiptApplied}}/>}
    {data&&tab==='laporan'&&<MonthlyActivity ledger={data.state.ledger} today={data.today} {...{plan,reviewMonth,reviewCash,reviewClaims}}/>}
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
    <a className="btn secondary" href="#harian/laporan">{t('Tinjau gajian')} <ArrowRight size={17} aria-hidden="true"/></a>
  </aside>;
}

export default function DailyWorkspace({session,request,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}) {
  const {t}=useCopy();
  const [initial]=useState(locationInfo);
  const [tab,setTab]=useState(initial.tab.id);
  const [invite,setInvite]=useState(initial.token);
  const heading=useRef(null);

  useEffect(()=>{
    function read() {
      if(!location.hash.startsWith('#harian'))return;
      const next=locationInfo();
      setTab(next.tab.id);
      if(next.token) {
        setInvite(next.token);
        history.replaceState(null,'','#harian/patungan');
      }
    }
    read();
    window.addEventListener('hashchange',read);
    return ()=>window.removeEventListener('hashchange',read);
  },[]);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[tab]);

  return <div className="preview-workspace daily-workspace">
    <Heading title="Keuangan harian" description="Kelola rekening, catat mutasi, dan lihat hasilnya terhadap rencana bulanan."/>
    <nav className="daily-nav" aria-label={t('Menu Harian')} ref={heading} tabIndex={-1}>
      {tabs.map(({id,label,Icon})=><a key={id} href={'#harian/'+id} aria-current={id===tab?'page':undefined}>
        <Icon size={18} aria-hidden="true"/><span>{t(label)}</span>
      </a>)}
    </nav>
    {tab==='patungan'
      ? <SharedSpace {...{session,request,invite}} onInviteUsed={()=>setInvite(null)}/>
      : <PersonalLedger {...{session,request,tab,plan,reviewCash,reviewMonth,reviewClaims,receiptDraft,onReceiptApplied}}/>}
  </div>;
}
