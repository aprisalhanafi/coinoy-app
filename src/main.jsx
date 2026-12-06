import { lazy, StrictMode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/newsreader/index.css';
import './styles.css';
import './redesign.css';
import './motion.css';
import './home.css';
import './household.css';
import './forms.css';
import './settings.css';
import { currentMonth, flexibleBudgetItems, newState, jointAvailable, showMemberProfile, summarize, project, validateState } from '../domain/finance.js';
import { decisionSignals, progressFor } from '../domain/decisions.js';
import { importCsv } from '../domain/csv.js';
import { mergeWorkbookPlan } from '../domain/workbook.js';
import { AccessPage, AuthScreen, SignupReceipt } from './access.jsx';
import { AccountProfileProvider } from './account-profile.jsx';
import { Dashboard } from './dashboard.jsx';
import { DecisionTest } from './decision-cards.jsx';
import { FileDataPanel } from './file-data.jsx';
import { Guide } from './guide.jsx';
import { LanguageProvider,readPreference,useCopy,writePreference } from './i18n.jsx';
import { Onboarding } from './onboarding.jsx';
import { LedgerPage, PlanPage } from './planning.jsx';
import { SimulationPage } from './simulation.jsx';
import { Brand, Heading, LanguageControl, Notice, Shell, Skeleton } from './ui.jsx';
import { LensTabs } from './household.jsx';
import { useBrief } from './use-brief.js';
import { changeBrowserSession } from './session-lock.js';
import { useWorkspaceHistory } from './use-workspace-history.js';
import { CashCalendarAlert, CashCalendarPage } from './cash-calendar.jsx';
import { cashViews, workspaceRoute, workspaceTarget } from './journeys.js';
import { purchaseHref } from '../domain/purchase-scenarios.js';
import {DocumentStatus,useDocumentTask} from './advanced/document-task.jsx';
import { flushSync } from 'react-dom';
import { withPageMotion } from './motion.js';
import { setUsageSpace, track } from './usage.js';
import { PageBoundary, watchGlobalErrors } from './error-boundary.jsx';
import {LastMonthLine} from './last-month-line.jsx';
import {ChatBalanceContext} from './finance-chat.jsx';

const PreviewWorkspace=lazy(()=>import('./preview/workspace.jsx'));
const DailyWorkspace=lazy(()=>import('./daily/workspace.jsx'));
const Collaboration=lazy(()=>import('./daily/shared.jsx').then(module=>({default:module.Collaboration})));
const SharedInviteNotice=lazy(()=>import('./daily/shared.jsx').then(module=>({default:module.SharedInviteNotice})));
const PaydayAlert=lazy(()=>import('./daily/workspace.jsx').then(module=>({default:module.PaydayAlert})));
const FinanceArea=lazy(()=>import('./advanced/workspace.jsx'));
const OfferAlert=lazy(()=>import('./advanced/workspace.jsx').then(module=>({default:module.OfferAlert})));
const AssistedIntake=lazy(()=>import('./ai-intake.jsx'));
const HomeCashFlow=lazy(()=>import('./home-cashflow.jsx'));
const NotificationBell=lazy(()=>import('./notifications.jsx').then(module=>({default:module.NotificationBell})));
const SettingsWorkspace=lazy(()=>import('./settings.jsx').then(module=>({default:module.SettingsWorkspace})));
const sessionEnded='Sesi kamu berakhir. Masuk lagi untuk melanjutkan.';
const serviceUnavailable='Layanan Coinoy sedang tidak tersedia. Tunggu sebentar, lalu coba lagi.';
const unreadableResponse='Jawaban dari server tidak bisa dibaca. Coba lagi.';
const fallbackByStatus={
  401:sessionEnded,
  403:'Akun ini belum punya izin untuk membuka bagian ini. Gunakan akun yang punya akses.',
  404:'Halaman ini tidak tersedia. Buka kembali lewat menu Coinoy.',
  413:'Data yang dikirim terlalu besar. Kecilkan file atau kurangi isian, lalu coba lagi.',
  429:'Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar, lalu coba lagi.',
};

// Several Beranda cards read the same GET (the ledger is read by three of them). One request is shared while it runs,
// and a result fetched ahead by `prefetchHome` serves every reader for 10 seconds. Any write clears both.
const sharedReads=new Map(), prefetched=new Map();
// POSTs that only compute an answer and change no stored data, so cached reads stay valid.
const answersOnly=new Set(['/api/brief','/api/help','/api/ai-guide','/api/ask-coinoy','/api/finance-chat','/api/speech-to-text','/api/insight-advice','/api/nickname-ideas']);
const readKey=(path,space,profileEpoch)=>path+'|'+(space??'')+'|'+(profileEpoch??'');
// Reads made by cards that mount a moment apart (the bell and the quiet-bank notice both read /api/bca), so a finished
// result is kept for the same 10 seconds instead of being fetched again.
const keptBriefly=new Set(['/api/bca']);
let writes=0;

function withAbort(promise,signal) {
  if(!signal)return promise;
  if(signal.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(new DOMException('Aborted','AbortError'));
    signal.addEventListener('abort',stop,{once:true});
    promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
  });
}

async function api(path,options={}) {
  const {method='GET',body,space,signal,profileEpoch}=options;
  // A read that starts after a write must not receive data fetched before it.
  if(method!=='GET'||body) {
    if(!answersOnly.has(path)){prefetched.clear();sharedReads.clear();writes+=1;}
    return send(path,options);
  }
  const key=readKey(path,space,profileEpoch);
  const early=prefetched.get(key);
  if(early) {
    if(Date.now()-early.at<10000)return withAbort(early.promise,signal);
    prefetched.delete(key);
  }
  if(!sharedReads.has(key)) {
    const promise=send(path,{space,profileEpoch}).finally(()=>{if(sharedReads.get(key)===promise)sharedReads.delete(key);});
    sharedReads.set(key,promise);
    // Kept only if no write happened while it ran, so a later reader never gets data from before a change.
    const started=writes;
    if(keptBriefly.has(path))promise.then(()=>{if(writes===started)prefetched.set(key,{promise,at:Date.now()});},()=>{});
  }
  return withAbort(sharedReads.get(key),signal);
}

// Starts Beranda's reads and code together right after the session is known, instead of one after another as each
// card mounts. Failures are left for the card's own request to show.
function prefetchHome(identity) {
  const {space,profileEpoch}=identity;
  const reads=[['/api/personal-ledger'],['/api/cash-calendar'],['/api/account-profile',profileEpoch]];
  for(const [path,epoch] of reads) {
    const key=readKey(path,space,epoch);
    if(prefetched.has(key)||sharedReads.has(key))continue;
    const promise=send(path,{space,profileEpoch:epoch});
    promise.catch(()=>prefetched.delete(key));
    prefetched.set(key,{promise,at:Date.now()});
  }
  for(const load of [()=>import('./home-cashflow.jsx'),()=>import('./notifications.jsx'),()=>import('./daily/workspace.jsx'),
    ()=>import('./advanced/workspace.jsx')])void load().catch(()=>{});
}

async function send(path,{method='GET',body,space,signal,profileEpoch,onProgress}={}) {
  const headers={};
  if(body) headers['Content-Type']='application/json';
  if(space) headers['X-Ruang-Space']=space;
  if(profileEpoch) headers['X-Coinoy-Profile']=profileEpoch;
  let response;
  try {
    response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',
      headers,signal,body:body?JSON.stringify(body):undefined});
  } catch(error) {
    if(error.name==='AbortError')throw error;
    const offline=new Error('Coinoy tidak bisa terhubung. Cek koneksi internet, lalu coba lagi.',{cause:error});
    offline.code='connection_unavailable';
    throw offline;
  }
  if(response.ok&&onProgress&&response.body&&response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
    const {readFinanceEvents}=await import('./finance-events.js');
    return readFinanceEvents(response.body,onProgress);
  }
  const result=await response.json().catch(()=>null);
  if (!response.ok) {
    const fallback=fallbackByStatus[response.status]??(response.status>=500?serviceUnavailable:unreadableResponse);
    const message=typeof result?.error==='string'&&result.error.trim()?result.error:fallback;
    const error=new Error(message);
    error.status=response.status;
    error.code=result?.code;
    throw error;
  }
  if(result===null)throw new Error(unreadableResponse);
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
  const [transactionDraft,setTransactionDraft]=useState(null);
  const [guideStory,setGuideStory]=useState('');
  const [assistantHandoff,setAssistantHandoff]=useState(null);
  const guideMemory=useRef(null);
  const chatMemory=useRef(null);
  const [setupManual,setSetupManual]=useState(false);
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
  const personalSpace=Boolean(session?.workspace||session?.staging);
  const privateStage=personalSpace&&session.method==='identity';
  const sharedRoute=(root==='rencana'&&section==='bersama')||(root==='harian'&&section==='patungan');
  const canJoint=jointAvailable(draft);
  const canSeeMember=session?.role==='partner'||showMemberProfile(draft);
  const householdMode=draft.joint.mode;
  // A combined plan has one budget, so every page reads the joint view.
  // A private profile from the other person is never opened as a personal view.
  const lockedOut=scopeDraft!=='joint'&&scopeDraft!==session?.role&&draft.members[scopeDraft]?.hidden;
  const scope=personalSpace?(session.role??'owner'):householdMode==='combined'?'joint':
    (scopeDraft==='joint'&&!canJoint)||(scopeDraft==='partner'&&!canSeeMember)||lockedOut?session?.role??'owner':scopeDraft;
  const decisionDraft=decisionDrafts[scope];
  const validated=useMemo(()=>{
    try{return {value:validateState(draft),error:null};}
    catch(error){return {value:base?.state??newState(),error:error.message};}
  },[draft,base]);
  const summary=useMemo(()=>({...summarize(validated.value,scope),flexibleItems:flexibleBudgetItems(validated.value,scope)}),[validated.value,scope]);
  const projection=useMemo(()=>project(summary),[summary]);
  const progress=useMemo(()=>progressFor(validated.value,summary),[validated.value,summary]);
  const signals=useMemo(()=>decisionSignals(summary,projection),[summary,projection]);
  const needsSetup=session?.role==='owner'&&(base?.revision===0||base?.state.onboarded===false)&&
    !(privateStage&&sharedRoute);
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

  function openTarget(next,anchor,options={}) {
    withPageMotion(()=>flushSync(()=>openTargetNow(next,anchor,options)));
  }
  const openPurchase=useRef(null);
  openPurchase.current=purchase=>openTarget('keputusan','cash-purchase',{purchase});
  const addressRef=useRef('');
  addressRef.current=address;
  useEffect(()=>watchGlobalErrors(()=>addressRef.current),[]);
  useEffect(()=>{setUsageSpace(inWorkspace&&privateStage?session.space:null);},[inWorkspace,privateStage,session?.space]);
  // One count per page visit (top page and known section); the server drops anything outside its list.
  const pageName=root?(section?root+'.'+section:root):'ringkasan';
  useEffect(()=>{if(inWorkspace&&privateStage)track('page.'+pageName);},[inWorkspace,privateStage,pageName]);
  // "Tanya Coinoy" on the transactions page asks for a purchase check; the check lives in the cash calendar.
  useEffect(()=>{
    const open=event=>openPurchase.current(event.detail);
    addEventListener('coinoy:purchase',open);
    return ()=>removeEventListener('coinoy:purchase',open);
  },[]);
  function openTargetNow(next,anchor,{role,month,mode,cashDraft:cash,actualDraft,purchase,receiptDraft:receipt,goalDraft,financingDraft}={}) {
    navigate(workspaceTarget(next,anchor,{privateStage,month,mode}));
    if(role) setScope(role);
    else if(scope==='joint'&&next==='catatan'&&anchor) setScope(session.role);
    if(cash)setCashDraft(cash);
    if(purchase)setInitialPurchase(purchase);
    if(receipt)setReceiptDraft(receipt);
    if(anchor&&!receipt)setDestination({anchor,month,mode,actualDraft,role,goalDraft:goalDraft&&{...goalDraft,scope},
      financingDraft:financingDraft&&{values:financingDraft,scope}});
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
  function openOffer(prompt,source='pertanyaan') {
    const path=purchaseHref({[source]:'1'});
    setPurchasePrompt(prompt);
    setPurchaseDrafts(old=>Object.fromEntries(Object.entries(old).filter(([key])=>key!=='#'+path)));
    navigate(path);
  }
  function openGuide(story) {
    guideMemory.current=null;
    setGuideStory(story);
    navigate('bantu?topik=purchase&dari=simulasi');
  }
  function openAssistant(story) {
    const text=typeof story==='string'?story.trim().slice(0,1600):'';
    if(text)setAssistantHandoff({text});
    navigate('bantu');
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
    setSession(current=>({access,identityAuth:current?.identityAuth,workspace:current?.workspace,staging:current?.staging,
      method:access==='locked'?current?.method:undefined}));
    setBase(null);setDraft(newState());setDirty(false);setReport(null);setNewCode(null);
    setCashDraft(null);setInitialPurchase(null);setReceiptDraft(null);setDecisionDrafts({});setDraftAt(null);setDestination(null);
    setTransactionDraft(null);setGuideStory('');setAssistantHandoff(null);setSetupManual(false);guideMemory.current=null;
    chatMemory.current=null;
    setPurchaseDrafts({});setPurchasePrompt(null);documentTask.clear();
  }
  async function refreshAccess() {
    const identity=await api('/api/session');
    if(identity.access==='unlocked'){
      if(!session) setRestoring(true);
      if(identity.method==='identity'&&(identity.workspace||identity.staging))prefetchHome(identity);
      try {
        loadModel(await api('/api/state',{space:identity.space}));
        setScope(identity.role);
      } catch(error) {
        if(error.status!==401)throw error;
        discardModel();
        setSession({...identity,access:'locked'});
        setAccessError(sessionEnded);
        return;
      } finally {setRestoring(false);}
    }
    setSession(identity);
  }
  async function start() {
    setAccessError('');
    try {await refreshAccess();}
    catch(error){setAccessError(error);}
  }
  useEffect(()=>{void start();},[]);

  useEffect(()=>{
    if(session?.access!=='unlocked') return;
    const check=async()=>{
      if(document.visibilityState!=='visible') return;
      try {
        const identity=await api('/api/session');
        if(identity.access!=='unlocked') {discardModel(identity.access);setSession(identity);setAccessError(sessionEnded);}
        else if(identity.space!==session.space||identity.profileEpoch!==session.profileEpoch) {
          discardModel('locked');
          await start();
        }
      } catch { /* Offline edits stay in memory until connectivity returns. */ }
    };
    document.addEventListener('visibilitychange',check);
    const timer=window.setInterval(check,300000);
    return ()=>{document.removeEventListener('visibilitychange',check);window.clearInterval(timer);};
  },[session?.access,session?.space,session?.profileEpoch]);

  async function spaceApi(path,options) {
    try{return await api(path,{...options,space:session?.space});}
    catch(error){
      if(error.code==='space_changed') {
        discardModel('locked');
        await start();
      } else if(error.status===401) {discardModel();setAccessError(sessionEnded);}
      throw error;
    }
  }

  async function authenticate(action,payload) {
    setAuthBusy(true);setAccessError('');
    try {
      const response=await changeBrowserSession(()=>api('/api/'+action,{method:'POST',body:payload}));
      setInviteCode('');
      await start();
      if(response.accountCode) setNewCode(response.accountCode);
    } catch(error){setAccessError(error);}
    finally{setAuthBusy(false);}
  }
  async function authenticateAccount(token) {
    await changeBrowserSession(async()=>{
      await api('/api/auth/session',{method:'POST',body:{token}});
      setInviteCode('');
      setAccessError('');
      await refreshAccess();
    });
  }
  async function lock() {
    if(dirty&&!window.confirm(t('Ada perubahan yang belum disimpan. Kunci dan buang draf?'))) return;
    try {await changeBrowserSession(()=>spaceApi('/api/lock',{method:'POST'}));discardModel();setAccessError('');}
    catch(error){if(error.status!==401&&error.code!=='space_changed') setReport({tone:'error',text:error.message});}
  }
  function replaceDraft(next) {
    editRevision.current+=1;
    setDraft(next);setDirty(true);setReport(null);setDraftAt(address);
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
  async function saveHomeBasics({income,expenses,emergency},onError) {
    if(scope!==session.role||saving)return false;
    const next=structuredClone(draft);
    const member=next.members[scope];
    if(income!==undefined)member.income=income;
    if(expenses) {
      for(const [key,amount] of Object.entries(expenses)) {
        if(Object.hasOwn(member.budget,key))member.budget[key]=amount;
      }
      member.extraExpenses=member.extraExpenses.map(item=>Object.hasOwn(expenses,item.id)?{...item,amount:expenses[item.id]}:item);
      member.noExpenses=!member.extraExpenses.some(item=>item.amount>0)&&
        !Object.entries(member.budget).some(([key,amount])=>key!=='buffer'&&amount>0);
    }
    if(emergency) {
      if(emergency.target!==undefined)next.plans[scope].emergencyTarget=emergency.target;
      if(emergency.balance!==undefined) {
        const position=next.positions[scope][currentMonth()];
        if(Number.isFinite(position?.emergency))position.emergency=emergency.balance;
        else member.opening.emergency=emergency.balance;
      }
    }
    setReport(null);
    try { return await persist(next,{inline:true}); }
    catch(error) {
      if(onError)onError(error);
      else if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});
      return false;
    }
  }
  function quickSetup(income,spending) {
    return saveHomeBasics({income,expenses:spending===null?undefined:{unlisted:spending}});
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
    await persist(mergeWorkbookPlan(draft,imported));
  }
  async function onCsv(text) {
    await persist(importCsv(text,draft).state);
  }
  async function finishSetup(destination='ringkasan') {
    try{
      if(await persist({...draft,onboarded:true}))navigate(destination,{replace:true,reselect:true});
    }
    catch(error){if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});}
  }
  async function saveGuidedPlan(candidate) {
    try {
      if(await persist({...candidate,onboarded:true},{inline:true})) {
        setScope(session.role);
        navigate(needsSetup?'ringkasan':'rencana',{replace:needsSetup,reselect:true});
        setReport({tone:'success',text:'Draf tersimpan ke anggaran.'});
      }
    } catch(error){
      if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});
    }
  }
  function reviewGuidedCash(data,view) {
    setCashDraft(view==='settings'?{guided:data}:null);
    setInitialPurchase(data.purchase?{...data.purchase,guided:true}:null);
    openTarget('keputusan',view==='purchase'?'cash-purchase':'cash-settings');
  }
  function reviewGuidedCost(amount) {
    setDecisionDrafts(drafts=>{
      const current=drafts[session.role]??{};
      return {...drafts,[session.role]:{...current,mode:'recurring',amounts:{...current.amounts,recurring:amount},
        undo:null,floor:current.undo?current.undo.floor:current.floor,shifted:0,shiftSource:''}};
    });
    setScope(session.role);
    navigate(privateStage?'keputusan/anggaran':'simulasi/anggaran');
  }
  if(restoring) return <main className="setup-page"><div className="setup-layout">
    <header className="setup-bar"><Brand/><LanguageControl/></header><Skeleton label="Memuat ruang keuangan" layout="home"/>
  </div></main>;
  if(newCode) return <SignupReceipt code={newCode} onContinue={()=>setNewCode(null)}/>;
  if(session?.access!=='unlocked'||!base||activeInviteCode) return <AuthScreen session={session} initialCode={activeInviteCode}
    authenticate={authenticate} authenticateAccount={authenticateAccount} problem={accessError} retry={start} busy={authBusy}
    onMode={()=>setAccessError('')} onCancelInvite={()=>{setInviteCode('');setAccessError('');}}/>;
  const previewMode=session.staging&&route==='ruang-uji';
  const dailyMode=privateStage&&route==='harian';
  const advancedMode=privateStage&&['keputusan','data'].includes(route);
  const aiAvailable=Boolean(session.ai);
  const chatBalance=privateStage?{request:previewRequest,space:session.space}:null;
  const chat=aiAvailable&&privateStage?(body,signal,onProgress)=>spaceApi('/api/finance-chat',
    {method:'POST',body:{...body,stream:true},signal,onProgress}):null;
  const transcribe=aiAvailable&&privateStage?(body,signal)=>spaceApi('/api/speech-to-text',{method:'POST',body,signal}):null;
  const guidePage=aiAvailable&&(!setupManual||route==='bantu');
  const assisted=(setup=false)=><Suspense fallback={<Skeleton label="Memuat pengisian terpandu" layout="workspace"/>}>
    <AssistedIntake key={session.space+':'+session.role+':'+session.profileEpoch+':'+address} {...{setup,available:aiAvailable,busy:saving,dirty,chat,transcribe}}
      memory={guideMemory} memoryKey={session.space+':'+session.role+':'+address}
      sessionMemory={chatMemory} sessionKey={session.space+':'+session.role+':'+session.profileEpoch}
      workspaceRequest={privateStage?previewRequest:undefined} space={session.space}
      period={/^20\d\d-(0[1-9]|1[0-2])$/.test(params.get('bulan')??'')?params.get('bulan'):undefined}
      compare={/^(last|avg2|avg3|year|20\d\d-(0[1-9]|1[0-2]))$/.test(params.get('banding')??'')?params.get('banding'):undefined}
      validationError={validated.error}
      initialTask={setup?'plan':params.get('topik')} initialStory={params.has('dari')?guideStory:undefined}
      handoff={route==='bantu'?assistantHandoff:null} onHandoffUsed={item=>setAssistantHandoff(current=>current===item?null:current)}
      state={validated.value} scope={session.role}
      read={(body,signal)=>spaceApi('/api/ai-guide',{method:'POST',body,signal})}
      onSave={saveGuidedPlan}
      onCash={session.method==='identity'?reviewGuidedCash:undefined}
      onPurchase={privateStage?openOffer:undefined} onMonthly={reviewGuidedCost}
      onTransaction={privateStage?entry=>{setTransactionDraft(entry);navigate('harian/mutasi/catat');}:undefined}
      onManual={setup?()=>{setSetupManual(true);if(route==='bantu')navigate('ringkasan',{replace:true});}:undefined}/>
  </Suspense>;
  if(needsSetup&&!previewMode&&!dailyMode&&!advancedMode&&!(privateStage&&route==='bantu')) {
    if(guidePage)return <main className="setup-page setup-first"><div className="setup-layout">
      <header className="setup-header"><Brand/><div className="tool-links"><LanguageControl/>
        <button type="button" className="quiet setup-skip" onClick={()=>finishSetup()} disabled={saving||Boolean(validated.error)}>
          {t('Isi nanti')}
        </button>
      </div></header>
      {privateStage&&<Suspense fallback={null}><SharedInviteNotice session={session} request={previewRequest}/></Suspense>}
      {report&&<Notice tone={report.tone} live>{t(report.text)} {report.conflict&&<button type="button" className="quiet"
        onClick={async()=>{try{loadModel(await spaceApi('/api/state'));}catch(error){setReport({tone:'error',text:error.message});}}}>
        {t('Muat ulang')}
      </button>}</Notice>}
      <ChatBalanceContext.Provider value={chatBalance}>{assisted(true)}</ChatBalanceContext.Provider>
    </div></main>;
    return <Onboarding state={draft} s={summary} projection={projection} edit={edit} onComplete={finishSetup}
      onOpenCash={session.method==='identity'?()=>finishSetup('keputusan/kalender/jadwal'):undefined}
      onGuided={aiAvailable?()=>setSetupManual(false):undefined}
      onPreview={session.staging?()=>navigate('ruang-uji'):undefined}
      onImport={onImport} onCsv={onCsv} saving={saving} report={report} validationError={validated.error}/>;
  }
  const scopeControl=!personalSpace&&(canSeeMember||householdMode!=='solo')?<LensTabs state={validated.value} scope={scope} setScope={setScope}
    viewer={session.role} showMember={canSeeMember}/>:null;
  const cashView=Object.hasOwn(cashViews,detail)&&detail!=='outlook'?detail:'outlook';
  const calendar=route==='keputusan'&&(!privateStage||section==='kalender')?<CashCalendarPage request={cashCalendarRequest} session={session}
    ledgerRequest={privateStage?previewRequest:undefined} view={cashView} {...{cashDraft,initialPurchase}} budgetLines={(personalPlan??summary).budgetLines}
    onDraftApplied={()=>setCashDraft(null)} openAccess={()=>navigate(privateStage?'data/akses':'akses')}/>:null;
  const ledgerSection=root==='harian'?detail:section;
  const ledgerView=['saldo','realisasi'].includes(ledgerSection)?ledgerSection:null;
  const period=/^20\d\d-(0[1-9]|1[0-2])$/.test(params.get('bulan')??'')?params.get('bulan'):null;
  let page;
  if(previewMode)page=<Suspense fallback={<Skeleton label="Memuat Ruang Uji" layout="workspace"/>}>
    <PreviewWorkspace key={session.space} session={session} request={previewRequest} onReturn={()=>navigate('ringkasan')}/>
  </Suspense>;
  else if(route==='bantu')page=assisted();
  else if(privateStage&&sharedRoute)page=<Suspense fallback={<Skeleton label="Memuat ruang bersama" layout="workspace"/>}>
    <Collaboration key={session.space} session={session} request={previewRequest} {...{params,navigate}}/>
  </Suspense>;
  else if(personalSpace&&sharedRoute)page=<>
    <Heading title="Cara mengatur uang" description="Masuk dengan Google atau email untuk membuat dan menerima undangan ruang bersama."/>
    <a className="btn primary" href="#akses">{t('Buka pengaturan akun')}</a>
  </>;
  else if(dailyMode)page=<Suspense fallback={<Skeleton label="Memuat catatan harian" layout="workspace"/>}>
    <DailyWorkspace key={session.space} session={session} request={previewRequest} plan={personalPlan} {...{section,detail,params,receiptDraft,transactionDraft,navigate}}
      reviewCash={cashDraft=>openTarget('keputusan','cash-settings',{cashDraft})}
      reviewClaims={()=>openTarget('keputusan','cash-claims')}
      reviewMonth={(month,actualDraft)=>openTarget('catatan','ledger-actual',{month,actualDraft,role:session.role})}
      onReceiptApplied={()=>setReceiptDraft(null)} onTransactionApplied={()=>setTransactionDraft(null)}/>
  </Suspense>;
  else if(advancedMode)page=<Suspense fallback={<Skeleton label="Memuat ruang pribadi" layout="workspace"/>}>
    <FinanceArea key={session.space+route} area={route} s={summary} {...{address,calendar,session,section,detail,params,projection,scopeControl,openTarget,navigate,decisionDraft,updateDecision}}
      tour={replayGuide}
      request={previewRequest} plan={personalPlan}
      purchaseProps={{drafts:purchaseDrafts,setDrafts:setPurchaseDrafts,documentTask,prompt:purchasePrompt}}
      openOffer={openOffer} openGuide={aiAvailable?openGuide:undefined}
      renderCash={({amount,date,scenario,revision})=><CashCalendarPage key={revision} request={cashCalendarRequest} session={session} view="beli"
        embedded initialPurchase={{label:t('Pengeluaran yang diuji'),amount,date,scenario,autoCheck:!scenario}}/>}
      openCash={({label,amount})=>openTarget('keputusan','cash-purchase',{purchase:{label,amount}})}
      openReceipt={receiptDraft=>openTarget('harian/mutasi/struk',null,{receiptDraft})}/>
  </Suspense>;
  else if(route==='rencana')page=<PlanPage {...{scope,s:summary,state:draft,edit,scopeControl,save,dirty,busy:saving,privateStage,personalSpace,setScope}}
    replace={replaceDraft} viewer={session.role} goalDraft={destination?.goalDraft} request={previewRequest} space={session.space}
    guideAvailable={aiAvailable&&scope===session.role} view={section}/>;
  else if(route==='catatan')page=<LedgerPage {...{scope,state:draft,edit,scopeControl,save,dirty,busy:saving,privateStage,period,navigate}} view={ledgerView} requestedPeriod={destination}/>;
  else if(route==='simulasi'&&root==='simulasi'&&section==='anggaran')page=<>
    <Heading title="Dampak ke anggaran" description="Lihat pengaruh biaya baru atau perubahan gaji terhadap setoran bulanan."/>
    {scopeControl&&<div className="scope-row">{scopeControl}</div>}
    <DecisionTest key={scope} s={summary} {...{projection,openTarget,decisionDraft,updateDecision}} dedicated/>
  </>;
  else if(route==='simulasi')page=<SimulationPage {...{s:summary,scope,projection,scopeControl,detail}} journey={root==='keputusan'?section:null} requestedScenario={destination}/>;
  else if(route==='keputusan')page=calendar;
  else if(route==='akses'&&root==='data'&&detail==='impor'&&session.role==='owner')page=<>
    <Heading title="Impor atau ekspor rencana" description="Gunakan Excel atau CSV untuk memindahkan rencana, pemakaian, dan saldo akhir."/>
    <FileDataPanel {...{state:draft,onImport,onCsv}}/>
  </>;
  else if(route==='akses'&&privateStage&&detail!=='perangkat')page=<Suspense fallback={<Skeleton label="Memuat pengaturan akun" layout="compact"/>}>
    <SettingsWorkspace {...{detail,session,state:draft,lock,tour:replayGuide}}/>
  </Suspense>;
  else if(route==='akses')page=<AccessPage {...{session,state:draft,api:spaceApi,lock,onImport,onCsv,
    securityOnly:privateStage,onRevoked:()=>discardModel('new'),tour:replayGuide}}/>;
  else page=<Dashboard {...{s:summary,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI,privateStage,introPending,aiAvailable,session,quickSetup,saveHomeBasics}} saving={saving}
    household={validated.value}
    invitation={privateStage&&<Suspense fallback={null}><SharedInviteNotice session={session} request={previewRequest}/></Suspense>}
    cashFlow={privateStage&&<Suspense fallback={null}><HomeCashFlow session={session} request={previewRequest}/></Suspense>}
    heroActual={privateStage&&<LastMonthLine session={session} request={previewRequest}/>}
    cashRequest={cashCalendarRequest} tour={replayGuide} attention={cash=><>
      <CashCalendarAlert request={cashCalendarRequest} session={session} shared={cash} open={section=>openTarget('keputusan',section)}/>
      {privateStage&&<Suspense fallback={<Skeleton label="Memuat pembaruan Beranda" layout="compact"/>}>
        <PaydayAlert key={session.space} session={session} request={previewRequest}/>
        <OfferAlert key={session.space+'-offer'} session={session} request={previewRequest}/>
      </Suspense>}
    </>}/>;
  const workspace=<Shell openAssistant={chat?openAssistant:undefined} transcribe={transcribe} askHelp={(question,signal)=>spaceApi('/api/help',{method:'POST',body:{question},signal})} route={route==='ruang-uji'&&!previewMode||route==='harian'&&!dailyMode||route==='data'&&!advancedMode?'ringkasan':route}
    {...{address,navigate,goBack,session,name:draft.members[session.role].name}}
    notifications={privateStage&&<Suspense fallback={null}><NotificationBell session={session} request={previewRequest} current={root==='data'&&section==='notifikasi'}/></Suspense>}>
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
    <PageBoundary route={address}>{page}</PageBoundary>
    {guideOpen&&<Guide onFinish={finishGuide} onNavigate={href=>{finishGuide();navigate(href);}} privateStage={privateStage} progressKey={guideKey+'.chapters'}/>}
  </Shell>;
  return privateStage?<AccountProfileProvider key={session.profileEpoch??session.space} request={previewRequest}
    space={session.space} epoch={session.profileEpoch} navigate={navigate} allowDefault={!guideOpen}>
    <ChatBalanceContext.Provider value={chatBalance}>{workspace}</ChatBalanceContext.Provider>
  </AccountProfileProvider>:workspace;
}

createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider><PageBoundary route="app"><App/></PageBoundary></LanguageProvider></StrictMode>);
