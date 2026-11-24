import { lazy, StrictMode, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/newsreader/index.css';
import './styles.css';
import { newState, jointAvailable, showMemberProfile, summarize, project, validateState } from '../domain/finance.js';
import { decisionSignals, progressFor } from '../domain/decisions.js';
import { importCsv } from '../domain/csv.js';
import { AccessPage, AuthScreen, SignupReceipt } from './access.jsx';
import { Dashboard } from './dashboard.jsx';
import { ContextSignal } from './decision-cards.jsx';
import { Guide } from './guide.jsx';
import { LanguageProvider,readPreference,useCopy,writePreference } from './i18n.jsx';
import { Onboarding } from './onboarding.jsx';
import { LedgerPage, PlanPage } from './planning.jsx';
import { SimulationPage } from './simulation.jsx';
import { Brand, LanguageControl, Notice, ScopeTabs, Shell, Skeleton, routeNames } from './ui.jsx';
import { useBrief } from './use-brief.js';
import { CashCalendarAlert, CashCalendarPage } from './cash-calendar.jsx';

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

function landingRoute(address) {
  const id=address.slice(1).split(/[/?]/,1)[0];
  return Object.hasOwn(routeNames,id)?id:'ringkasan';
}

function readInvitation() {
  const code=location.hash.match(/^#pasang=([A-Za-z0-9_-]{43})$/)?.[1];
  if(code) history.replaceState(null,'',location.pathname+location.search);
  return code;
}

const initialLink=readInvitation();

function App() {
  const {t,language}=useCopy();
  const [address,setAddress]=useState(()=>location.hash);
  const route=landingRoute(address);
  const [destination,setDestination]=useState(null);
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
  const [saving,setSaving]=useState(false);
  const [scopeDraft,setScope]=useState('owner');
  const [report,setReport]=useState(null);
  const canJoint=jointAvailable(draft);
  const canSeeMember=session?.role==='partner'||showMemberProfile(draft);
  const scope=(scopeDraft==='joint'&&!canJoint)||(scopeDraft==='partner'&&!canSeeMember)?session?.role??'owner':scopeDraft;
  const validated=useMemo(()=>{
    try{return {value:validateState(draft),error:null};}
    catch(error){return {value:base?.state??newState(),error:error.message};}
  },[draft,base]);
  const summary=useMemo(()=>summarize(validated.value,scope),[validated.value,scope]);
  const projection=useMemo(()=>project(summary),[summary]);
  const progress=useMemo(()=>progressFor(validated.value,summary),[validated.value,summary]);
  const signals=useMemo(()=>decisionSignals(summary,projection),[summary,projection]);
  const needsSetup=session?.role==='owner'&&(base?.revision===0||base?.state.onboarded===false);
  const activeInviteCode=session?.staging?'':inviteCode;
  const inWorkspace=session?.access==='unlocked'&&Boolean(base)&&!needsSetup&&!newCode&&!activeInviteCode;
  const savedConfigured=useMemo(()=>Boolean(base&&summarize(base.state,scope).configured),[base,scope]);
  const personalPlan=useMemo(()=>base?summarize(base.state,session?.role??'owner'):null,[base,session?.role]);
  const [remoteBrief,toggleAI]=useBrief({space:inWorkspace?session.space:null,available:Boolean(session?.ai),scope,language,
    revision:base?.revision,configured:savedConfigured,fetchBrief});
  const assistant=dirty&&remoteBrief.enabled?{...remoteBrief,status:'draft',focus:null,note:null}:remoteBrief;
  const guideKey=inWorkspace?'coinoy.guide.'+session.space+'.'+session.role:null;
  const guideOpen=route==='ringkasan'&&Boolean(guideKey)
    &&(guideChoice?.key===guideKey?guideChoice.open:readPreference(guideKey,'new')==='new');

  function navigate(next) {
    if(address==='#'+next) return;
    history.pushState(null,'','#'+next);
    setAddress('#'+next);
    setDestination(null);
    setReport(null);
    window.scrollTo(0,0);
  }
  function openTarget(next,section,{role,month,mode,cashDraft,actualDraft,purchase,receiptDraft}={}) {
    navigate(next);
    if(role) setScope(role);
    else if(scope==='joint'&&next==='catatan'&&section) setScope(session.role);
    if(section) setDestination({section,month,mode,cashDraft,actualDraft,role,purchase,receiptDraft});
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
  useEffect(()=>{
    if(!destination) return;
    const target=document.getElementById(destination.section);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start'});
  },[destination]);
  useEffect(()=>{
    const onHistory=()=>{
      const code=readInvitation();
      if(code) {setInviteCode(code);setAccessError('');return;}
      if(location.hash!=='#content'){setDestination(null);setAddress(location.hash);window.scrollTo(0,0);}
    };
    window.addEventListener('popstate',onHistory);
    window.addEventListener('hashchange',onHistory);
    return ()=>{window.removeEventListener('popstate',onHistory);window.removeEventListener('hashchange',onHistory);};
  },[]);

  function loadModel(data) {
    const state=validateState(data.state);
    setBase({...data,state});setDraft(state);setDirty(false);setReport(null);
  }
  function discardModel(access='locked') {
    setSession(current=>({access,identityAuth:current?.identityAuth,staging:current?.staging,method:access==='locked'?current?.method:undefined}));
    setBase(null);setDraft(newState());setDirty(false);setReport(null);setNewCode(null);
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
    setDraft(old=>{
      const updated=structuredClone(old);
      const key=path.at(-1);
      let target=updated;
      for(const part of path.slice(0,-1)) target=target[part];
      target[key]=value;
      return updated;
    });
    setDirty(true);setReport(null);
  }
  async function persist(candidate) {
    const clean=validateState(candidate);
    setSaving(true);
    try {
      const fresh=await spaceApi('/api/state',{method:'PUT',body:{state:clean,revision:base.revision}});
      loadModel(fresh);
      setReport({tone:'success',text:'Perubahan tersimpan.'});
    } catch(error) {
      if(error.status===409&&error.code!=='space_changed') setReport({tone:'error',text:error.message,conflict:true});
      throw error;
    } finally{setSaving(false);}
  }
  async function save() {
    try{await persist(draft);}
    catch(error){if(error.status!==401&&error.status!==409)setReport({tone:'error',text:error.message});}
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
    try{await persist({...draft,onboarded:true});navigate('ringkasan');}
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
  const privateStage=session.staging&&session.method==='identity';
  const dailyMode=privateStage&&route==='harian';
  const advancedMode=privateStage&&['keputusan','data'].includes(route);
  if(needsSetup&&!previewMode&&!dailyMode&&!advancedMode) {
    return <Onboarding state={draft} s={summary} projection={projection} edit={edit} onComplete={finishSetup}
      onPreview={session.staging?()=>navigate('ruang-uji'):undefined}
      onImport={onImport} onCsv={onCsv} saving={saving} report={report} validationError={validated.error}/>;
  }
  const scopeControl=canSeeMember?<ScopeTabs scope={scope} setScope={setScope} names={{owner:draft.members.owner.name,partner:draft.members.partner.name}} joint={canJoint}/>:null;
  const calendar=route==='keputusan'?<CashCalendarPage request={cashCalendarRequest} session={session}
    section={destination?.section} cashDraft={destination?.cashDraft} initialPurchase={destination?.purchase}
    onDraftApplied={()=>setDestination(null)} openAccess={()=>navigate('akses')}/>:null;
  let page;
  if(previewMode)page=<Suspense fallback={<Skeleton label="Memuat Ruang Uji" layout="workspace"/>}>
    <PreviewWorkspace key={session.space} session={session} request={previewRequest} onReturn={()=>navigate('ringkasan')}/>
  </Suspense>;
  else if(dailyMode)page=<Suspense fallback={<Skeleton label="Memuat catatan harian" layout="workspace"/>}>
    <DailyWorkspace key={session.space} session={session} request={previewRequest} plan={personalPlan} receiptDraft={destination?.receiptDraft}
      reviewCash={cashDraft=>openTarget('keputusan','cash-settings',{cashDraft})}
      reviewClaims={()=>openTarget('keputusan','cash-claims')}
      reviewMonth={(month,actualDraft)=>openTarget('catatan','ledger-actual',{month,actualDraft,role:session.role})}
      onReceiptApplied={()=>setDestination(null)}/>
  </Suspense>;
  else if(advancedMode)page=<Suspense fallback={<Skeleton label="Memuat ruang pribadi" layout="workspace"/>}>
    <FinanceArea key={session.space+route} area={route} address={address} calendar={calendar} session={session}
      request={previewRequest} plan={personalPlan}
      openCash={({label,amount})=>openTarget('keputusan','cash-purchase',{purchase:{label,amount}})}
      openReceipt={receiptDraft=>openTarget('harian/mutasi','ledger-receipt',{receiptDraft})}/>
  </Suspense>;
  else if(route==='rencana')page=<PlanPage {...{scope,s:summary,state:draft,edit,scopeControl,save,dirty,busy:saving}}/>;
  else if(route==='catatan')page=<LedgerPage {...{scope,state:draft,edit,scopeControl,save,dirty,busy:saving}} requestedPeriod={destination}/>;
  else if(route==='simulasi')page=<SimulationPage {...{s:summary,scope,projection,scopeControl}} requestedScenario={destination}/>;
  else if(route==='keputusan')page=calendar;
  else if(route==='akses')page=<AccessPage {...{session,state:draft,api:spaceApi,lock,onImport,onCsv,onRevoked:()=>discardModel('new')}}/>;
  else page=<><CashCalendarAlert request={cashCalendarRequest} session={session} open={section=>openTarget('keputusan',section)}/>
    {privateStage&&<Suspense fallback={null}>
      <PaydayAlert key={session.space} session={session} request={previewRequest}/>
      <OfferAlert key={session.space+'-offer'} session={session} request={previewRequest}/>
    </Suspense>}
    <Dashboard {...{s:summary,projection,openTarget,scopeControl,progress,signals,assistant,toggleAI}}/></>;
  const contextual=['rencana','catatan','simulasi'].includes(route)
    ?<ContextSignal {...{route,signals,assistant,openTarget}}/>:null;
  return <Shell route={route==='ruang-uji'&&!previewMode||route==='harian'&&!dailyMode||route==='data'&&!advancedMode?'ringkasan':route}
    {...{navigate,session,name:draft.members[session.role].name,lock,tour:replayGuide,contextual}}>
    {validated.error&&<Notice tone="error">{t(validated.error)} {t('Hasil hitung memakai rencana terakhir yang tersimpan.')}</Notice>}
    {report&&<Notice tone={report.tone} live>{t(report.text)} {report.conflict&&<button className="quiet" type="button" onClick={async()=>{
      if(window.confirm(t('Muat data yang tersimpan dan ganti draf di perangkat ini?'))){
        try{loadModel(await spaceApi('/api/state'));}catch(error){setReport({tone:'error',text:error.message});}
      }
    }}>{t('Muat ulang')}</button>}</Notice>}
    {page}
    {guideOpen&&<Guide onFinish={finishGuide}/>}
  </Shell>;
}

createRoot(document.getElementById('app')).render(<StrictMode><LanguageProvider><App/></LanguageProvider></StrictMode>);
