import {StrictMode,useCallback,useRef,useState} from 'react';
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
import {ChatBalanceContext} from '../../src/finance-chat.jsx';
import {newCashCalendar} from '../../domain/cash-calendar.js';
import {applyCashAction} from '../../domain/cash-decisions.js';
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
import {BudgetBars} from '../../src/insights.jsx';
import AssistedIntake from '../../src/ai-intake.jsx';
import {Shell} from '../../src/ui.jsx';
import {newState} from '../../domain/finance.js';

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
  const cash=useRef({calendar:newCashCalendar(today),today,revision:0,balanceSource:'manual'});
  const balanceRequest=useCallback(async (path,_space,{body}={})=>{
    if(path!=='/api/cash-calendar')throw new Error('Unexpected balance path');
    if(body)cash.current={...cash.current,revision:cash.current.revision+1,
      calendar:applyCashAction(cash.current.calendar,body.action,today)};
    return structuredClone(cash.current);
  },[]);
  const chat=async ({history,text,confirmZero})=>{
    if(text.includes('harga HP')) {
      const amount=cash.current.calendar.settings.balance??0;
      return {answer:amount||confirmZero?'Cek saldo terbaru selesai.':'Saldo kas yang tercatat Rp 0.',
        cashCheck:{source:'calendar',confirmable:amount===0&&!confirmZero,price:20_000_000,amount,
          shortfall:amount||confirmZero?20_000_000-amount:null}};
    }
    return {answer:history.length?'Jawaban lanjutan dari percakapan.':'Mulai dengan melihat pos makan.',
      points:['Rencana dan transaksi tercatat punya sumber yang berbeda.'],question:'Ada biaya yang bisa ditunda?',
      context:{through:today,recorded:{income:1_000_000,expenses:250_000},monthlyRoom:500_000,cash:300_000}};
  };
  return <main className="page smoke" style={{display:'grid',gap:16,padding:16}}>
    <ChatBalanceContext.Provider value={{request:balanceRequest,space:'smoke'}}><AskCoinoy ledger={state.ledger} today={today} ask={ask} mutate={mutate} busy={false} chat={chat} transcribe={async payload=>{
      if(Object.keys(payload).join()!=='audio'||!atob(payload.audio).startsWith('RIFF'))throw new Error('Invalid audio payload');
      return {text:window.smokeTranscript};
    }}/></ChatBalanceContext.Provider>
    <section data-smoke="budget-actual"><BudgetBars lines={[
      {...budgetLines[0],spent:2_100_000,left:-600_000},
      {...budgetLines[1],spent:20_000,left:130_000},
      {id:'unplanned',label:'Belanja baru contoh',custom:true,amount:0,spent:250_000,left:-250_000},
    ]}/></section>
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

function AssistantFixture() {
  const [entry,setEntry]=useState(null);
  const [handoff,setHandoff]=useState(null);
  const [simulation,setSimulation]=useState(null);
  const memory=useRef(null);
  const chatMemory=useRef(null);
  const state=useRef(newState());
  const ledger=useRef({state:structuredClone(start),today,revision:0});
  const request=useCallback(async (path,_space,{body}={})=>{
    if(path==='/api/ask-coinoy')return {draft:readAsk(body.text,ledger.current.state.ledger,today)};
    if(body)ledger.current={...ledger.current,revision:ledger.current.revision+1,state:applyPersonalLedger(ledger.current.state,body.action,today)};
    return ledger.current;
  },[]);
  const chat=async ({text,history,topic},_signal,progress)=>{
    progress('context');
    if(new URLSearchParams(location.search).has('decision-audit')) {
      const response=await fetch('/api/finance-chat',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text,history,topic})});
      if(!response.ok)throw new Error('Decision test request failed');
      return response.json();
    }
    if(text.includes('Catat kopi'))return {answer:'Periksa draf transaksinya.',draftTask:'ledger'};
    if(text.includes('Rp20 juta'))return {answer:'Tunda dulu dan nabung untuk beli tunai.',
      decision:{verdict:'save',price:20_000_000,cash:{limit:null,gap:null,minimumGap:null,date:null},
        savings:{basis:'full',amount:20_000_000,pace:850_000,months:24,targets:[{months:12,monthly:1_666_667},{months:24,monthly:833_334},{months:36,monthly:555_556}]},
        credit:null,monthly:{available:850_000,installmentCap:850_000}}};
    return {answer:(history.length?'Jawaban lanjutan · ':'Jawaban awal · ')+topic};
  };
  const openAssistant=text=>{setEntry(null);setHandoff({text});};
  return <Shell route="bantu" address="#bantu" session={{workspace:true,method:'identity',role:'owner'}} name="Akun contoh"
    navigate={()=>{}} goBack={()=>{}} {...{openAssistant}}
    askHelp={()=>{throw new Error('App help must use local matching');}}>
    <nav aria-label="Pintu masuk contoh">
      <button onClick={()=>setEntry('purchase')}>Dari simulasi</button>
      <button onClick={()=>setEntry('transaction')}>Dari transaksi</button>
    </nav>
    {simulation!==null&&<p role="status">Harga diteruskan {simulation}</p>}
    <AssistedIntake key={entry??''} initialTask={entry} state={state.current} scope="owner" available chat={chat}
      onPurchase={draft=>setSimulation(draft.terms.price)} onTransaction={()=>{}} memory={memory} memoryKey={entry}
      handoff={handoff} onHandoffUsed={item=>setHandoff(current=>current===item?null:current)}
      sessionMemory={chatMemory} sessionKey="example" workspaceRequest={request} space="example"/>
  </Shell>;
}

const assistant=new URLSearchParams(location.search).has('assistant');
createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider>{assistant?<AssistantFixture/>:<Fixture/>}</LanguageProvider></StrictMode>);
