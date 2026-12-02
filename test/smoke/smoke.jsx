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

// Fixture for the browser smoke test (test/smoke.e2e.mjs): sample data only, served by Vite, never built into dist.
const today=new Date().toISOString().slice(0,10);
let start=newPersonalLedger();
const run=action=>{start=applyPersonalLedger(start,action,today);};
run({type:'account',name:'Bank contoh',kind:'Bank',currency:'IDR',opening:0,openingDate:today,cash:true});
const account=start.ledger.accounts[0].id;
run({type:'ledger-import',account,label:'Impor contoh',
  csv:'tanggal,keterangan,nominal\n'+today+',Warung Contoh,-40000\n'+today+',Toko Contoh,-60000\n'+today+',Kopi Contoh,-25000'});

const quietView={channels:{EMAIL:{enabled:true,last:new Date(Date.now()-5*86_400_000).toISOString()}},banks:{}};

function Thrower() {
  throw new Error('smoke test render failure');
}

function Fixture() {
  const [state,setState]=useState(start);
  const [broken,setBroken]=useState(false);
  const mutate=async action=>{setState(current=>applyPersonalLedger(current,action,today));return true;};
  const ask=async text=>({draft:readAsk(text,state.ledger,today),today});
  return <main className="page smoke" style={{display:'grid',gap:16,padding:16}}>
    <AskCoinoy ledger={state.ledger} today={today} ask={ask} mutate={mutate} busy={false}/>
    <BankHealthNotice view={quietView}/>
    <BalanceCheck ledger={state.ledger} today={today} mutate={mutate} busy={false}/>
    <TransactionInbox ledger={state.ledger} today={today} mutate={mutate} busy={false}/>
    <button type="button" data-smoke="break" onClick={()=>setBroken(true)}>Break</button>
    <PageBoundary route="harian">{broken?<Thrower/>:<p data-smoke="healthy">Healthy</p>}</PageBoundary>
  </main>;
}

createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider><Fixture/></LanguageProvider></StrictMode>);
