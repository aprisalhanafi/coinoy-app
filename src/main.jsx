import { lazy, StrictMode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/newsreader/index.css';
import './styles.css';
import './redesign.css';
import { flexibleBudgetItems, newState, jointAvailable, showMemberProfile, summarize, project, validateState } from '../domain/finance.js';
import { decisionSignals, progressFor } from '../domain/decisions.js';
import { importCsv } from '../domain/csv.js';
import { AccessPage, AuthScreen, SignupReceipt } from './access.jsx';
import { Dashboard } from './dashboard.jsx';
import { DecisionTest } from './decision-cards.jsx';
import { FileDataPanel } from './file-data.jsx';
import { Guide } from './guide.jsx';
import { LanguageProvider,readPreference,useCopy,writePreference } from './i18n.jsx';
import { Onboarding } from './onboarding.jsx';
import { LedgerPage, PlanPage } from './planning.jsx';
import { SimulationPage } from './simulation.jsx';
import { Brand, Heading, LanguageControl, Notice, ScopeTabs, Shell, Skeleton } from './ui.jsx';
import { useBrief } from './use-brief.js';
import { useWorkspaceHistory } from './use-workspace-history.js';
import { CashCalendarAlert, CashCalendarPage } from './cash-calendar.jsx';
import { cashViews, workspaceRoute, workspaceTarget } from './journeys.js';
import { purchaseHref } from '../domain/purchase-scenarios.js';
import {DocumentStatus,useDocumentTask} from './advanced/document-task.jsx';

const PreviewWorkspace=lazy(()=>import('./preview/workspace.jsx'));
const DailyWorkspace=lazy(()=>import('./daily/workspace.jsx'));
const PaydayAlert=lazy(()=>import('./daily/workspace.jsx').then(module=>({default:module.PaydayAlert})));
const FinanceArea=lazy(()=>import('./advanced/workspace.jsx'));
const OfferAlert=lazy(()=>import('./advanced/workspace.jsx').then(module=>({default:module.OfferAlert})));

async function api(path,{method='GET',body,space,signal}={}) {
  const headers={};
  if(body) headers['Content-Type']='application/json';
  if(space) headers['X-Ruang-Space']=space;
  const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',
    headers,signal,body:body?JSON.stringify(body):undefined});
  const result=await response.json().catch(()=>({error:'Koneksi ke Coinoy sedang bermasalah.'}));
  if (!response.ok) {
    const error=new Error(result.error??'Permintaan tidak berhasil.');
    error.status=response.status;
    error.code=result.code;
    throw error;
  }
  return result;
}

function fetchBrief(space,scope,language,signal) {
  return api('/api/brief',{method:'POST',space,body:{scope,language},signal});
}

function cashCalendarRequest(space,options) {
  return api('/api/cash-calendar',{...options,space});
}

function previewRequest(path,space,options) {
  return api(path,{...options,space});
}

function readInvitation() {
  const code=location.hash.match(/^#pasang=([A-Za-z0-9_-]{43})$/)?.[1];
  if(code) history.replaceState(history.state,'',location.pathname+location.search);
  return code;
}

const initialLink=readInvitation();

function App() {
  const {t,language}=useCopy();
  const [destination,setDestination]=useState(null);
  const [cashDraft,setCashDraft]=useState(null);
  const [initialPurchase,setInitialPurchase]=useState(null);
  const [receiptDraft,setReceiptDraft]=useState(null);
  const [decisionDrafts,setDecisionDrafts]=useState({});
  const [purchaseDrafts,setPurchaseDrafts]=useState({});
  const [purchasePrompt,setPurchasePrompt]=useState(null);
  const focusedPage=useRef(null);
  const [guideChoice,setGuideChoice]=useState(null);
  const [session,setSession]=useState(null);
  const [inviteCode,setInviteCode]=useState(initialLink);
  const [newCode,setNewCode]=useState(null);
  const [accessError,setAccessError]=useState('');
  const [authBusy,setAuthBusy]=useState(false);
  const [restoring,setRestoring]=useState(false);
  const [base,setBase]=useState(null);
  const [draft,setDraft]=useState(newState);
  const [dirty,setDirty]=useState(false);
  const [draftAt,setDraftAt]=useState(null);
  const editRevision=useRef(0);
  const [saving,setSaving]=useState(false);
  const [scopeDraft,setScope]=useState('owner');
  const [report,setReport]=useState(null);
  const reportFocus=useRef(null);
  const resetPage=useCallback(()=>{setDestination(null);setReport(null);},[]);
  const checkInvite=useCallback(()=>{
    const code=readInvitation();
    if(!code)return false;
    setInviteCode(code);setAccessError('');
    return true;
  },[]);
  const {page:locationPage,navigate,goBack}=useWorkspaceHistory(resetPage,checkInvite);
  const {address}=locationPage;
  const {route,root,section,detail,params}=workspaceRoute(address);
  const canJoint=jointAvailable(draft);
  const canSeeMember=session?.role==='partner'||showMemberProfile(draft);
  const scope=(scopeDraft==='joint'&&!canJoint)||(scopeDraft==='partner'&&!canSeeMember)?session?.role??'owner':scopeDraft;
  const decisionDraft=decisionDrafts[scope];
  const validated=useMemo(()=>{
    try{return {value:validateState(draft),error:null};}
    catch(error){return {value:base?.state??newState(),error:error.message};}
  },[draft,base]);
  const summary=useMemo(()=>({...summarize(validated.value,scope),flexibleItems:flexibleBudgetItems(validated.value,scope)}),[validated.value,scope]);
  const projection=useMemo(()=>project(summary),[summary]);
  const progress=useMemo(()=>progressFor(validated.value,summary),[validated.value,summary]);
  const signals=useMemo(()=>decisionSignals(summary,projection),[summary,projection]);
  const needsSetup=session?.role==='owner'&&(base?.revision===0||base?.state.onboarded===false);
  const privateStage=session?.staging&&session.method==='identity';
  const activeInviteCode=session?.staging?'':inviteCode;
  const inWorkspace=session?.access==='unlocked'&&Boolean(base)&&!needsSetup&&!newCode&&!activeInviteCode;
  const documentTask=useDocumentTask(inWorkspace&&privateStage?session.space+':'+session.role:null);
  const savedConfigured=useMemo(()=>Boolean(base&&summarize(base.state,scope).configured),[base,scope]);
  const personalPlan=useMemo(()=>base?summarize(base.state,session?.role??'owner'):null,[base,session?.role]);
  const [remoteBrief,toggleAI]=useBrief({space:inWorkspace?session.space:null,available:Boolean(session?.ai),scope,language,
    revision:base?.revision,configured:savedConfigured,fetchBrief});
  const assistant=dirty&&remoteBrief.enabled?{...remoteBrief,status:'draft',focus:null,note:null}:remoteBrief;
  const guideKey=inWorkspace?'coinoy.guide.'+session.space+'.'+session.role:null;
  const guideOpen=route==='ringkasan'&&Boolean(guideKey)&&guideChoice?.key===guideKey&&guideChoice.open;
  const introPending=Boolean(guideKey)&&readPreference(guideKey,'new')==='new';

  function openTarget(next,anchor,{role,month,mode,cashDraft:cash,actualDraft,purchase,receiptDraft:receipt}={}) {
    navigate(workspaceTarget(next,anchor,{privateStage,month,mode}));
    if(role) setScope(role);
    else if(scope==='joint'&&next==='catatan'&&anchor) setScope(session.role);
    if(cash)setCashDraft(cash);
    if(purchase)setInitialPurchase(purchase);
    if(receipt)setReceiptDraft(receipt);
    if(anchor&&!receipt)setDestination({anchor,month,mode,actualDraft,role});
  }
  function finishGuide() {
    writePreference(guideKey,'seen');
    setGuideChoice({key:guideKey,open:false});
    window.scrollTo(0,0);
  }
  function replayGuide() {
    navigate('ringkasan');
    setGuideChoice({key:guideKey,open:true});
  }
  function updateDecision(change) {
    setDecisionDrafts(drafts=>{
      const current=drafts[scope]??{};
      return {...drafts,[scope]:{...current,...change(current)}};
    });
  }
  function openOffer(prompt) {
    const path=purchaseHref({pertanyaan:'1'});
    setPurchasePrompt(prompt);
    setPurchaseDrafts(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!=='#'+path)));
    navigate(path);
  }
  useEffect(()=>{
    if(!inWorkspace||guideOpen||(!destination&&(!locationPage.focus||focusedPage.current===locationPage)))return;
    const main=document.getElementById('content');
    if(!main)return;
    function focus() {
      const {scroll,source}=locationPage;
      const heading=main.querySelector('h1');
      const target=destination?.anchor?document.getElementById(destination.anchor):heading;
      if(!target||target.closest('[hidden]'))return false;
      if(destination?.anchor){
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
      } else {
        if(scroll>document.documentElement.scrollHeight-window.innerHeight&&main.querySelector('.skeleton-state'))return false;
        window.scrollTo(0,scroll??0);
        const previous=source&&main.querySelector('a[href="'+CSS.escape(source)+'"]');
        const control=previous&&previous.getClientRects().length?previous:scroll>0?main:target;
        control.focus({preventScroll:true});
      }
      focusedPage.current=locationPage;
      return true;
    }
    if(focus())return;
    const observer=new MutationObserver(()=>{if(focus())observer.disconnect();});
    observer.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    return ()=>observer.disconnect();
  },[locationPage,destination,inWorkspace,guideOpen]);
  useEffect(()=>{if(report?.tone==='error')reportFocus.current?.focus();},[report]);

  function loadModel(data) {
    const state=validateState(data.state);
    setBase({...data,state});setDraft(state);setDirty(false);setReport(null);setDraftAt(null);
  }
  function discardModel(access='locked') {
    setSession(current=>({access,identityAuth:current?.identityAuth,staging:current?.staging,method:access==='locked'?current?.method:undefined}));
    setBase(null);setDraft(newState());setDirty(false);setReport(null);setNewCode(null);
    setCashDraft(null);setInitialPurchase(null);setReceiptDraft(null);setDecisionDrafts({});setDraftAt(null);setDestination(null);
    setPurchaseDrafts({});setPurchasePrompt(null);documentTask.clear();
  }
  async function refreshAccess() {
    const identity=await api('/api/session');
    if(identity.access==='unlocked'){
      if(!session) setRestoring(true);
      try {
        loadModel(await api('/api/state',{space:identity.space}));
        setScope(identity.role);
      } finally {setRestoring(false);}
    }
    setSession(identity);
  }
  async function start() {
    setAccessError('');
    try {await refreshAccess();}
    catch(error){setAccessError(error.message);}
  }
  useEffect(()=>{void start();},[]);

  useEffect(()=>{
    if(session?.access!=='unlocked') return;
    const check=async()=>{
      if(document.visibilityState!=='visible') return;
      try {
        const identity=await api('/api/session');
        if(identity.access!=='unlocked') {discardModel(identity.access);setSession(identity);}
        else if(identity.space!==session.space) {
          discardModel('locked');
          await start();
        }
      } catch { /* Offline edits stay in memory until connectivity returns. */ }
    };
    document.addEventListener('visibilitychange',check);
    const timer=window.setInterval(check,300000);
    return ()=>{document.removeEventListener('visibilitychange',check);window.clearInterval(timer);};
  },[session?.access,session?.space]);

  async function spaceApi(path,options) {
    try{return await api(path,{...options,space:session?.space});}
    catch(error){
      if(error.code==='space_changed') {
        discardModel('locked');
        await start();
      } else if(error.status===401) discardModel();
      throw error;
    }
  }

  async function authenticate(action,payload) {
    setAuthBusy(true);setAccessError('');
    try {
      const response=await api('/api/'+action,{method:'POST',body:payload});
      setInviteCode('');
      await start();
      if(response.accountCode) setNewCode(response.accountCode);
    } catch(error){setAccessError(error.message);}
    finally{setAuthBusy(false);}
  }
  async function authenticateAccount(token) {
    await api('/api/auth/session',{method:'POST',body:{token}});
    setInviteCode('');
    await refreshAccess();
  }
  async function lock() {
    if(dirty&&!window.confirm(t('Ada perubahan yang belum disimpan. Kunci dan buang draf?'))) return;
    try {await spaceApi('/api/lock',{method:'POST'});discardModel();}
    catch(error){if(error.status!==401&&error.code!=='space_changed') setReport({tone:'error',text:error.message});}
  }
  function edit(path,value) {
    editRevision.current+=1;
    setDraft(old=>{
      const updated=structuredClone(old);
      const key=path.at(-1);
      let target=updated;
      for(const part of path.slice(0,-1)) target=target[part];
      target[key]=value;
      return updated;
    });
    setDirty(true);setReport(null);setDraftAt(address);
  }
  async function persist(candidate,{inline=false}={}) {
    const clean=validateState(candidate);
    const version=editRevision.current;
    setSaving(true);
    try {
      const fresh=await spaceApi('/api/state',{method:'PUT',body:{state:clean,revision:base.revision}});
      if(version===editRevision.current) {
        loadModel(fresh);
        if(!inline)setReport({tone:'success',text:'Perubahan tersimpan.'});
        return true;
      } else {
        setBase({...fresh,state:validateState(fresh.state)});
        setReport({tone:'success',text:'Rencana tersimpan. Perubahan setelahnya masih berupa draf.'});
        return false;
      }
    } catch(error) {
      if(error.status===409&&error.code!=='space_changed') setReport({tone:'error',text:error.message,conflict:true});
      throw error;
    } finally{setSaving(false);}
  }
  async function save({inline=false}={}) {
    try{return await persist(draft,{inline});}
    catch(error){
      if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});
      return false;
    }
  }
  async function onImport(imported) {
    const next=structuredClone(draft);
    next.members.owner={...imported.members.owner,name:next.members.owner.name,extraExpenses:next.members.owner.extraExpenses};
    next.plans.owner=imported.plans.owner;
    next.actual.owner={...imported.actual.owner,...next.actual.owner};
    next.positions.owner={...imported.positions.owner,...next.positions.owner};
    next.onboarded=true;
    await persist(next);
  }
  async function onCsv(text) {
    await persist(importCsv(text,draft).state);
  }
  async function finishSetup() {
    try{await persist({...draft,onboarded:true});navigate('ringkasan',{replace:true,reselect:true});}
    catch(error){if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});}
  }
  if(restoring) return <main className="setup-page"><div className="setup-layout">
    <header className="setup-bar"><Brand/><LanguageControl/></header><Skeleton label="Memuat ruang keuangan" layout="workspace"/>
  </div></main>;
  if(newCode) return <SignupReceipt code={newCode} onContinue={()=>setNewCode(null)}/>;
  if(session?.access!=='unlocked'||!base||activeInviteCode) return <AuthScreen session={session} initialCode={activeInviteCode}
    authenticate={authenticate} authenticateAccount={authenticateAccount} problem={accessError} retry={start} busy={authBusy}
    onMode={()=>setAccessError('')} onCancelInvite={()=>{setInviteCode('');setAccessError('');}}/>;
  const previewMode=session.staging&&route==='ruang-uji';
  const dailyMode=privateStage&&route==='harian';
  const advancedMode=privateStage&&['keputusan','data'].includes(route);
  if(needsSetup&&!previewMode&&!dailyMode&&!advancedMode) {
    return <Onboarding state={draft} s={summary} projection={projection} edit={edit} onComplete={finishSetup}
      onPreview={session.staging?()=>navigate('ruang-uji'):undefined}
      onImport={onImport} onCsv={onCsv} saving={saving} report={report} validationError={validated.error}/>;
  }
  const scopeControl=canSeeMember?<ScopeTabs scope={scope} setScope={setScope} names={{owner:draft.members.owner.name,partner:draft.members.partner.name}} joint={canJoint}/>:null;
  const cashView=Object.hasOwn(cashViews,detail)&&detail!=='outlook'?detail:'outlook';
  const calendar=route==='keputusan'&&(!privateStage||section==='kalender')?<CashCalendarPage request={cashCalendarRequest} session={session}
    view={cashView} {...{cashDraft,initialPurchase}}
    onDraftApplied={()=>setCashDraft(null)} openAccess={()=>navigate(privateStage?'data/akses':'akses')}/>:null;
  const ledgerSection=root==='harian'?detail:section;
  const ledgerView=['saldo','realisasi'].includes(ledgerSection)?ledgerSection:null;
  const period=/^20\d\d-(0[1-9]|1[0-2])$/.test(params.get('bulan')??'')?params.get('bulan'):null;
  let page;
  if(previewMode)page=<Suspense fallback={<Skeleton label="Memuat Ruang Uji" layout="workspace"/>}>
    <PreviewWorkspace key={session.space} session={session} request={previewRequest} onReturn={()=>navigate('ringkasan')}/>
  </Suspense>;
  else if(dailyMode)page=<Suspense fallback={<Skeleton label="Memuat catatan harian" layout="workspace"/>}>
    <DailyWorkspace key={session.space} session={session} request={previewRequest} plan={personalPlan} {...{section,detail,params,receiptDraft,navigate}}
      reviewCash={cashDraft=>openTarget('keputusan','cash-settings',{cashDraft})}
      reviewClaims={()=>openTarget('keputusan','cash-claims')}
      reviewMonth={(month,actualDraft)=>openTarget('catatan','ledger-actual',{month,actualDraft,role:session.role})}
      onReceiptApplied={()=>setReceiptDraft(null)}/>
  </Suspense>;
  else if(advancedMode)page=<Suspense fallback={<Skeleton label="Memuat ruang pribadi" layout="workspace"/>}>
    <FinanceArea key={session.space+route} area={route} s={summary} {...{address,calendar,session,section,detail,params,projection,scopeControl,openTarget,navigate,decisionDraft,updateDecision}}
      tour={replayGuide}
      request={previewRequest} plan={personalPlan}
      purchaseProps={{drafts:purchaseDrafts,setDrafts:setPurchaseDrafts,documentTask,prompt:purchasePrompt}}
      openOffer={openOffer}
      renderCash={({amount,date})=><CashCalendarPage key={date+':'+amount} request={cashCalendarRequest} session={session} view="beli"
        embedded initialPurchase={{label:t('Pengeluaran yang diuji'),amount,date,autoCheck:true}}/>}
      openCash={({label,amount})=>openTarget('keputusan','cash-purchase',{purchase:{label,amount}})}
      openReceipt={receiptDraft=>openTarget('harian/mutasi/struk',null,{receiptDraft})}/>
  </Suspense>;
  else if(route==='rencana')page=<PlanPage {...{scope,s:summary,state:draft,edit,scopeControl,save,dirty,busy:saving,privateStage}} view={section}/>;
  else if(route==='catatan')page=<LedgerPage {...{scope,state:draft,edit,scopeControl,save,dirty,busy:saving,privateStage,period,navigate}} view={ledgerView} requestedPeriod={destination}/>;
  else if(route==='simulasi'&&root==='simulasi'&&section==='anggaran')page=<>
    <Heading title="Dampak ke anggaran" description="Lihat pengaruh biaya baru atau perubahan gaji terhadap setoran bulanan."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <DecisionTest key={scope} s={summary} {...{projection,openTarget,decisionDraft,updateDecision}} dedicated/>
  </>;
  else if(route==='simulasi')page=<SimulationPage {...{s:summary,scope,projection,scopeControl,detail}} journey={root==='keputusan'?section:null} requestedScenario={destination}/>;
  else if(route==='keputusan')page=calendar;
  else if(route==='akses'&&root==='data'&&detail==='impor'&&session.role==='owner')page=<>
    <Heading title="Impor atau ekspor rencana" description="Gunakan Excel atau CSV untuk memindahkan rencana, realisasi, dan saldo akhir."/>
    <FileDataPanel {...{state:draft,onImport,onCsv}}/>
  </>;
  else if(route==='akses')page=<AccessPage {...{session,state:draft,api:spaceApi,lock,onImport,onCsv,skipImport:privateStage,onRevoked:()=>discardModel('new')}}
    tour={replayGuide}/>;
  else page=<Dashboard {...{s:summary,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI,privateStage,introPending}}
    tour={replayGuide} attention={<>
      <CashCalendarAlert request={cashCalendarRequest} session={session} open={section=>openTarget('keputusan',section)}/>
      {privateStage&&<Suspense fallback={null}>
        <PaydayAlert key={session.space} session={session} request={previewRequest}/>
        <OfferAlert key={session.space+'-offer'} session={session} request={previewRequest}/>
      </Suspense>}
    </>}/>;
  return <Shell route={route==='ruang-uji'&&!previewMode||route==='harian'&&!dailyMode||route==='data'&&!advancedMode?'ringkasan':route}
    {...{address,navigate,goBack,session,name:draft.members[session.role].name}}>
    {dirty&&draftAt&&!['rencana','catatan'].includes(route)&&<Notice>
      {t('Perubahan belum tersimpan')} <a href={draftAt} className="quiet">{t('Kembali ke draf')}</a>
    </Notice>}
    {validated.error&&<Notice tone="error">{t(validated.error)} {t('Hasil hitung memakai rencana terakhir yang tersimpan.')}</Notice>}
    {report&&<div ref={reportFocus} tabIndex={report.tone==='error'?-1:undefined}><Notice tone={report.tone} live>{t(report.text)} {report.conflict&&<button className="quiet" type="button" onClick={async()=>{
      if(window.confirm(t('Muat data yang tersimpan dan ganti draf di perangkat ini?'))){
        try{loadModel(await spaceApi('/api/state'));}catch(error){setReport({tone:'error',text:error.message});}
      }
    }}>{t('Muat ulang')}</button>}</Notice></div>}
    {documentTask.task&&documentTask.task.route!==address&&<DocumentStatus task={documentTask.task} link/>}
    {page}
    {guideOpen&&<Guide onFinish={finishGuide}/>}
  </Shell>;
}

createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider><App/></LanguageProvider></StrictMode>);
