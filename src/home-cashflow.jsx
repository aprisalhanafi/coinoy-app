import {useMemo} from 'react';
import {ArrowRight,ChartColumn,ReceiptText} from 'lucide-react';
import {accountFlow,balances,dailyBalance,openingMonth} from '../domain/preview/ledger.js';
import {useCopy} from './i18n.jsx';
import {RequestNotice,Skeleton} from './ui.jsx';
import {useFinance,useVisibleFinanceRefresh} from './daily/use-finance.js';
import {AccountSwitch,CashFlowStatement,useCashAccount} from './preview/shared.jsx';
import {BalanceChart} from './balance-chart.jsx';
import {BalanceCheck} from './balance-check.jsx';
import {InboxLink} from './transaction-inbox.jsx';
import {YearReviewLink} from './year-review-link.jsx';
import {BankHealthNotice} from './bank-health.jsx';
import './preview/workspace.css';
import './home-cashflow.css';

// Day-to-day money from the person's own accounts (BCA, Jago, e-wallets…), next to the plan on Beranda.
export default function HomeCashFlow({session,request}) {
  const {t,month}=useCopy();
  const remote=useFinance(request,'/api/personal-ledger',session.space);
  useVisibleFinanceRefresh(remote.refresh,Boolean(remote.data&&!remote.error));
  const ledger=remote.data?.state.ledger;
  const mutate=async action=>Boolean(await remote.send({requestId:crypto.randomUUID(),revision:remote.data.revision,action},(_old,response)=>response));
  const today=remote.data?.today;
  const accounts=useMemo(()=>ledger?.accounts??[],[ledger]);
  const [account,setAccount]=useCashAccount(accounts);
  // The first quiet days of a month show the month that just ended instead of an empty card.
  const period=ledger&&today?openingMonth(ledger,today):today?.slice(0,7);
  const ended=Boolean(period&&today&&period!==today.slice(0,7));
  const until=ended?new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5,7)),0)).toISOString().slice(0,10):today;
  const flow=useMemo(()=>ledger&&period?accountFlow(ledger,{from:period+'-01',to:period+'-31',account}):null,[ledger,period,account]);
  const days=useMemo(()=>ledger&&period?dailyBalance(ledger,{from:period+'-01',to:until,account}):[],[ledger,period,until,account]);
  const amounts=useMemo(()=>{
    if(!ledger)return {};
    const rows=balances(ledger);
    return Object.fromEntries([['',rows.reduce((sum,row)=>sum+row.rupiah,0)],...rows.map(row=>[row.id,row.rupiah])]);
  },[ledger]);
  const chosen=accounts.find(row=>row.id===account);
  const history='#harian/mutasi'+(account?'?rekening='+encodeURIComponent(account):'');
  const heading=<header className="home-flow-heading">
    <div>
      <h2 id="home-flow-title"><ReceiptText size={17} aria-hidden="true"/>{t(ended?'Uang masuk dan keluar bulan lalu':'Uang masuk dan keluar bulan ini')}</h2>
      {period&&<p>{t(ended?'Bulan baru belum ada transaksi, jadi ini ringkasan {month}.':'Dari transaksi tercatat di rekeningmu, {month}.',{month:month(period)})}</p>}
    </div>
    {/* Two jobs, two looks: the list of transactions is the card's main way out; charts sit under the chart they extend. */}
    {accounts.length>0&&<a className="action-link is-main home-flow-primary" href={history}><ReceiptText size={16} aria-hidden="true"/>{t('Lihat transaksi')}</a>}
  </header>;
  let body;
  if(remote.error&&!remote.data)body=<RequestNotice error={remote.error}>
    <button type="button" className="quiet" onClick={()=>void remote.load()}>{t('Coba lagi')}</button></RequestNotice>;
  else if(!remote.data)body=<Skeleton label="Memuat arus kas" layout="compact"/>;
  else if(!accounts.length)body=<div className="home-flow-empty">
    <p>{t('Tambahkan rekening, lalu catat transaksi atau sambungkan notifikasi bank supaya arus kas terisi sendiri.')}</p>
    <a className="btn secondary" href="#harian/rekening">{t('Tambah rekening')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  else body=<>
    <AccountSwitch accounts={accounts} value={account} onChange={setAccount} amounts={amounts}/>
    <div className="home-flow-body">
      <CashFlowStatement totals={flow} account={Boolean(account)}/>
      {/* A month without transactions is a flat line with nothing to read, so the note below stands alone. */}
      {flow.count>0&&<BalanceChart key={account} days={days} label={chosen?t('Saldo {name} per hari',{name:chosen.name}):
        accounts.length>1?t('Saldo semua rekening per hari'):t('Saldo per hari')}/>}
    </div>
    <InboxLink ledger={ledger} today={today} className="home-inbox-link"/>
    <YearReviewLink ledger={ledger} today={today}/>
    <BankHealthNotice request={request} space={session.space}/>
    <BalanceCheck ledger={ledger} today={today} mutate={mutate} busy={remote.blocked}/>
    {remote.error&&<RequestNotice error={remote.error}/>}
    {!flow.count&&<p className="home-flow-note">{t('Belum ada transaksi bulan ini di rekening ini.')}</p>}
    <a className="home-flow-charts" href="#harian/grafik"><ChartColumn size={16} aria-hidden="true"/>{t('Lihat semua grafik')}
      <ArrowRight size={15} aria-hidden="true"/></a>
  </>;
  return <article className="home-flow" aria-labelledby="home-flow-title">{heading}{body}</article>;
}
