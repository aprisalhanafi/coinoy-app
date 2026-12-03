import {StrictMode,useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/styles.css';
import '../../src/redesign.css';
import '../../src/motion.css';
import '../../src/home.css';
import '../../src/forms.css';
import {LanguageProvider} from '../../src/i18n.jsx';
import {applyPersonalLedger,newPersonalLedger} from '../../domain/personal-ledger.js';
import {readAsk} from '../../domain/ask-coinoy.js';
import {TransactionInbox} from '../../src/transaction-inbox.jsx';
import {BalanceCheck} from '../../src/balance-check.jsx';
import {AskCoinoy} from '../../src/ask-coinoy.jsx';
import {BankHealthNotice} from '../../src/bank-health.jsx';
import {PageBoundary} from '../../src/error-boundary.jsx';
import {YearReviewPage} from '../../src/year-review.jsx';
import {YearReviewLink} from '../../src/year-review-link.jsx';
import {EmailDigestSettings} from '../../src/email-digest-settings.jsx';
import {TaxAssistant} from '../../src/tax-assistant.jsx';
import {newPrivateWorkspace} from '../../domain/private-workspace.js';
import {applyAssets} from '../../domain/preview/assets.js';
import '../../src/settings.css';
import {BudgetBills} from '../../src/cash-calendar.jsx';

// Fixture for the browser smoke test (test/smoke.e2e.mjs): sample data only, served by Vite, never built into dist.
const today=new Date().toISOString().slice(0,10);
let start=newPersonalLedger();
const run=action=>{start=applyPersonalLedger(start,action,today);};
run({type:'account',name:'Bank contoh',kind:'Bank',currency:'IDR',opening:0,openingDate:today,cash:true});
const account=start.ledger.accounts[0].id;
run({type:'ledger-import',account,label:'Impor contoh',
  csv:'tanggal,keterangan,nominal\n'+today+',Warung Contoh,-40000\n'+today+',Toko Contoh,-60000\n'+today+',Kopi Contoh,-25000'});

// A year of sample months for Kilas Balik, ending last month.
let year=newPersonalLedger();
const yearRun=action=>{year=applyPersonalLedger(year,action,today);};
const reviewed=Number(today.slice(0,4))-(today.slice(5,7)==='01'?1:0);
yearRun({type:'account',name:'Bank contoh',kind:'Bank',currency:'IDR',opening:0,openingDate:reviewed+'-01-01',cash:true});
const yearAccount=year.ledger.accounts[0].id;
for(let month=1;month<=11;month++) {
  const day=reviewed+'-'+String(month).padStart(2,'0');
  yearRun({type:'transaction',kind:'income',date:day+'-01',account:yearAccount,label:'Gaji contoh',amount:8_000_000,category:'gaji'});
  yearRun({type:'transaction',kind:'expense',date:day+'-05',account:yearAccount,label:'Warung Contoh',amount:900_000+month*40_000,category:'makan'});
  yearRun({type:'transaction',kind:'expense',date:day+'-09',account:yearAccount,label:'Listrik contoh',amount:450_000,category:'tagihan'});
}

// Sample investments and assets for the tax helper.
const taxWorkspace=newPrivateWorkspace();
applyAssets(taxWorkspace,{type:'holding',name:'Reksa dana pasar uang contoh dengan nama panjang',kind:'Reksa dana'},today);
applyAssets(taxWorkspace,{type:'trade',id:taxWorkspace.holdings[0].id,trade:'buy',date:reviewed+'-02-10',units:1000,price:1500,fee:0},today);
applyAssets(taxWorkspace,{type:'asset',label:'Motor contoh',kind:'Kendaraan',value:15_000_000,date:reviewed+'-03-01'},today);
applyAssets(taxWorkspace,{type:'asset',label:'Pinjaman keluarga contoh',kind:'Utang',value:2_000_000,date:reviewed+'-04-01'},today);

// Dated budget lines for "Jadwalkan dari anggaran"; one is a name the person typed.
const budgetLines=[{id:'housing',label:'Tempat tinggal',amount:1_500_000},{id:'bills',label:'Langganan streaming contoh',amount:150_000,custom:true},
  {id:'workMeals',label:'Makan dan belanja harian',amount:2_000_000}];

const quietView={channels:{EMAIL:{enabled:true,last:new Date(Date.now()-5*86_400_000).toISOString()}},banks:{}};

function Thrower() {
  throw new Error('smoke test render failure');
}

function Fixture() {
  const [state,setState]=useState(start);
  const [broken,setBroken]=useState(false);
  const [settings,setSettings]=useState({entries:[]});
  const mutate=async action=>{setState(current=>applyPersonalLedger(current,action,today));return true;};
  const ask=async text=>({draft:readAsk(text,state.ledger,today),today});
  return <main className="page smoke" style={{display:'grid',gap:16,padding:16}}>
    <AskCoinoy ledger={state.ledger} today={today} ask={ask} mutate={mutate} busy={false}/>
    <BankHealthNotice view={quietView}/>
    <section data-smoke="budget-bills"><BudgetBills budgetLines={budgetLines} settings={settings} today={today} busy={false}
      onAction={action=>setSettings(action.settings)}/></section>
    <BalanceCheck ledger={state.ledger} today={today} mutate={mutate} busy={false}/>
    <TransactionInbox ledger={state.ledger} today={today} mutate={mutate} busy={false}/>
    <button type="button" data-smoke="break" onClick={()=>setBroken(true)}>Break</button>
    <YearReviewLink ledger={year.ledger} today={today}/>
    <section data-smoke="year-review"><YearReviewPage ledger={year.ledger} today={today} year={reviewed}/></section>
    <section data-smoke="tax"><TaxAssistant ledger={year.ledger} workspace={taxWorkspace} today={today}/></section>
    <section data-smoke="email-digest"><EmailDigestSettings space="smoke"/></section>
    <PageBoundary route="harian">{broken?<Thrower/>:<p data-smoke="healthy">Healthy</p>}</PageBoundary>
  </main>;
}

createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider><Fixture/></LanguageProvider></StrictMode>);
