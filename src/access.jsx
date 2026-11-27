import { useEffect, useId, useState } from 'react';
import { Copy, KeyRound, LockKeyhole, ShieldCheck, Smartphone, Upload, Users } from 'lucide-react';
import { Brand, Heading, LanguageControl, Notice, Panel, RequestNotice, Skeleton } from './ui.jsx';
import { FileDataPanel, downloadData } from './file-data.jsx';
import { AccountAuth } from './account-auth.jsx';
import { OptionPicker } from './option-picker.jsx';
import { BRAND,useCopy } from './i18n.jsx';

const accessOptions = [{options:[
  {value:'partner',label:'Anggota ruang',description:'Undang orang lain untuk membuka ruang ini',icon:<Users size={17} aria-hidden="true"/>},
  {value:'owner',label:'Perangkat pemilik',description:'Gunakan akses pemilik di perangkat lain',icon:<Smartphone size={17} aria-hidden="true"/>},
]}];

export function AuthScreen({session,initialCode,authenticate,authenticateAccount,problem,retry,busy,onMode,onCancelInvite}) {
  const {t}=useCopy();
  const [code,setCode]=useState(initialCode??'');
  const [name,setName]=useState('');
  const [pin,setPin]=useState('');
  const [label,setLabel]=useState('');
  const [mode,setMode]=useState(null);
  const pinId=useId();
  useEffect(()=>{setCode(initialCode??'');setPin('');},[initialCode]);
  const canUsePin=session?.access==='locked'&&session.method!=='identity';
  const view=initialCode?'code':mode??(session?.identityAuth?'account':canUsePin?'pin':'code');
  const signup=view==='signup';
  const pairing=view==='code';
  const title=initialCode?'Hubungkan perangkat':signup?'Buat akun dengan PIN':'Masuk ke Coinoy';
  const pinError=view==='pin'&&['PIN belum cocok.','PIN perangkat belum cocok. Periksa angkanya, lalu coba lagi.'].includes(problem?.message);
  function choose(next) {
    setMode(next);
    setPin('');
    onMode();
  }
  function submit(event) {
    event.preventDefault();
    const clean = code.trim().split('#pasang=').at(-1);
    if(signup) authenticate('signup',{name,pin,label});
    else if(pairing) authenticate('enroll',{code:clean,pin,label});
    else authenticate('unlock',{pin});
  }
  return <main className="entry-page">
    <header className="entry-header"><Brand/><LanguageControl/></header>
    <section className="entry-card" aria-labelledby="auth-title">
      {!session?<><h1 id="auth-title">{BRAND}</h1>{problem?<RequestNotice error={problem} section>
        <button type="button" className="quiet" onClick={retry}>{t("Coba lagi")}</button></RequestNotice>:<Skeleton label="Memeriksa akses" layout="login"/>}</>:view==='account'?<>
        <AccountAuth config={session.identityAuth} onAuthenticated={authenticateAccount} problem={problem}
          alternate={session.staging?null:{label:canUsePin?'Masuk dengan PIN':'Pakai kode akun atau undangan',onClick:()=>choose(canUsePin?'pin':'code')}}/>
      </>:<>
        <span className="auth-icon"><LockKeyhole size={25} aria-hidden="true"/></span>
        <h1 id="auth-title">{t(title)}</h1>
        <p className="muted">{t(signup?'Buat ruang keuangan dan PIN untuk perangkat ini.':pairing?'Pakai kode akun atau undangan, lalu buat PIN untuk perangkat ini.':'Masukkan PIN enam digit perangkat ini.')}</p>
        <form onSubmit={submit} className="auth-form">
          {signup&&<label className="field"><span>{t("Nama profil")}</span><span className="input-wrap"><input value={name} onChange={e=>setName(e.target.value)} maxLength={45} autoComplete="nickname" required /></span></label>}
          {pairing&&<label className="field"><span>{t("Kode akun atau undangan")}</span><span className="input-wrap"><input value={code} onChange={e=>setCode(e.target.value)} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} required /></span></label>}
          {(signup||pairing)&&<details className="device-detail"><summary><Smartphone size={16} className="summary-icon" aria-hidden="true"/>{t("Nama perangkat (opsional)")}</summary>
            <label className="field"><span>{t("Nama perangkat")+" "}<small>{t("opsional")}</small></span><span className="input-wrap"><input value={label} onChange={e=>setLabel(e.target.value)} maxLength={42} placeholder={t("Ponsel pribadi")} /></span></label>
          </details>}
          <div className="field"><label htmlFor={pinId}>{t(view==='pin'?'PIN perangkat':'Buat PIN')}</label>
            <span className="input-wrap pin-wrap"><input id={pinId} value={pin} onChange={event=>{
              setPin(event.target.value.replace(/\D/g,'').slice(0,6));
              if(pinError)onMode();
            }} aria-invalid={pinError||undefined} aria-describedby={pinError?pinId+'-error':undefined}
              type="password" autoComplete={view==='pin'?'current-password':'new-password'}
              inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required/></span>
            {pinError&&<p className="field-error" id={pinId+'-error'} role="alert">{t('PIN belum cocok. Periksa enam digitnya.')}</p>}
          </div>
          {problem&&!pinError&&<RequestNotice error={problem}/>}
          {session.locked&&view==='pin'&&!problem&&<Notice tone="warning" title="PIN terkunci sementara" alert>
            Beberapa percobaan gagal. Tunggu hingga 15 menit, lalu coba lagi.
          </Notice>}
          <button className="btn primary" type="submit" disabled={busy||pin.length!==6||(pairing&&!code.trim())||(signup&&!name.trim())}>{t(busy?'Memeriksa…':signup?'Buat akun':initialCode?'Hubungkan':'Masuk')}</button>
          {canUsePin&&!initialCode&&!signup&&<button type="button" className="quiet auth-text-action" onClick={()=>choose(pairing?'pin':'code')}>{t(pairing?'Pakai PIN perangkat':'Masuk pakai kode akun')}</button>}
          {session.identityAuth&&!initialCode&&<button type="button" className="quiet auth-text-action" onClick={()=>choose('account')}>{t("Masuk dengan Google atau email")}</button>}
          {!initialCode&&!session.identityAuth&&<button type="button" className="quiet auth-text-action" disabled={busy}
            onClick={()=>choose(signup?(canUsePin?'pin':'code'):'signup')}>{t(signup?'Kembali ke halaman masuk':'Buat akun dengan PIN')}</button>}
          {initialCode&&<button type="button" className="quiet" onClick={onCancelInvite}>{t(session.access==='unlocked'?'Kembali ke akun aktif':'Kembali ke halaman masuk')}</button>}
        </form>
      </>}
    </section>
    <footer className="entry-privacy"><ShieldCheck size={16} aria-hidden="true"/><span>{t('Ruang privat')}</span></footer>
  </main>;
}

function CodeDisplay({code}) {
  const {t}=useCopy();
  const [copied,setCopied]=useState(false);
  return <div className="invite-box">
    <label className="field"><span>{t("Kode akun")}</span><span className="input-wrap"><input aria-label={t("Kode akun")} readOnly value={code} onFocus={event=>event.target.select()} autoComplete="off"/></span></label>
    <button type="button" className="btn secondary" onClick={async()=>{
      try {await navigator.clipboard.writeText(code);setCopied(true);} catch {setCopied(false);}
    }}><Copy size={16} aria-hidden="true"/> {t(copied?'Tersalin':'Salin kode')}</button>
  </div>;
}

export function SignupReceipt({code,onContinue}) {
  const {t}=useCopy();
  return <main className="setup-page">
    <section className="panel receipt" aria-labelledby="receipt-title">
      <header className="setup-bar"><Brand/><LanguageControl/></header>
      <span className="auth-icon"><KeyRound size={24} aria-hidden="true"/></span>
      <h1 id="receipt-title">{t("Simpan kode akun")}</h1>
      <p className="muted">{t("Pakai kode ini saat masuk dari perangkat baru. Simpan di pengelola kata sandi atau tempat yang aman.")}</p>
      <CodeDisplay code={code}/>
      <button type="button" className="btn primary" onClick={onContinue}>{t("Lanjut ke setup")}</button>
    </section>
  </main>;
}

export function AccessPage({session,state,api,lock,onImport,onCsv,onRevoked,securityOnly=false,tour}) {
  const {t}=useCopy();
  const manageLegacyAccess=session.role==='owner'&&!session.staging&&!securityOnly;
  const [deviceList,setDevices]=useState([]);
  const [deviceStatus,setDeviceStatus]=useState('loading');
  const [deviceError,setDeviceError]=useState(null);
  const [role,setRole]=useState('partner');
  const [invite,setInvite]=useState(null);
  const [notice,setNotice]=useState(null);
  const [accountCode,setAccountCode]=useState(null);
  const [changingCode,setChangingCode]=useState(false);
  const [busy,setBusy]=useState(false);
  const [revokeTarget,setRevokeTarget]=useState(null);
  const [linking,setLinking]=useState(false);
  async function fetchDevices() {
    setDeviceStatus('loading');setDeviceError(null);
    try {setDevices((await api('/api/devices')).devices);setDeviceStatus('ready');}
    catch(error) {setDeviceError(error);setDeviceStatus('error');}
  }
  useEffect(()=>{void fetchDevices();},[]);

  async function createInvite() {
    setNotice(null);setBusy(true);
    try {
      const response=await api('/api/invitations',{method:'POST',body:{role}});
      setInvite(location.origin+'/#pasang='+response.code);
    } catch(error) {setNotice({tone:'error',text:error.message});}
    finally {setBusy(false);}
  }
  async function revoke(id,current) {
    setNotice(null);setBusy(true);
    try {
      await api('/api/devices/'+id,{method:'DELETE'});
      if(current){onRevoked();return;}
      setRevokeTarget(null);await fetchDevices();
    } catch(error){setNotice({tone:'error',text:error.message});}
    finally{setBusy(false);}
  }
  async function rotateCode() {
    setBusy(true);setNotice(null);
    try {setAccountCode((await api('/api/account-code',{method:'POST'})).accountCode);setChangingCode(false);}
    catch(error){setNotice({tone:'error',text:error.message});}
    finally{setBusy(false);}
  }
  async function linkAccount(token) {
    await api('/api/auth/link',{method:'POST',body:{token}});
    setLinking(false);
    setNotice({tone:'success',text:'Akun terhubung. Gunakan akun ini untuk masuk dari perangkat lain.'});
  }
  const devices=<Panel title="Perangkat aktif" description="Cabut akses kalau perangkat sudah tidak dipakai.">
    {deviceStatus==='loading'?<Skeleton label="Memuat daftar perangkat"/>:deviceStatus==='error'?<RequestNotice error={deviceError}>
      <button type="button" className="quiet" onClick={fetchDevices}>{t("Coba lagi")}</button>
    </RequestNotice>:deviceList.length?<ul className="device-list">{deviceList.map(d=><li key={d.id}><Smartphone size={19} aria-hidden="true"/>
      <div><strong>{d.label}</strong><small>{t(d.role==='owner'?'Pemilik':'Anggota')}{d.current?' · '+t('Perangkat ini'):''}</small></div>
      {revokeTarget===d.id?<span className="revoke-choices"><button type="button" className="quiet" disabled={busy} onClick={()=>revoke(d.id,d.current)}>{t("Cabut akses")}</button>
        <button type="button" className="quiet" onClick={()=>setRevokeTarget(null)}>{t("Batal")}</button></span>
        :<button className="quiet" type="button" onClick={()=>setRevokeTarget(d.id)}>{t("Cabut")}</button>}
    </li>)}</ul>:<p className="muted small">{t("Belum ada perangkat aktif.")}</p>}
  </Panel>;
  return <div className={securityOnly?'directory-workspace settings-workspace':'stack'}>
    <Heading title={securityOnly?'Keamanan dan perangkat':'Pengaturan'}
      description={securityOnly?undefined:'Atur bahasa, akses, dan perangkat.'}
      actions={!securityOnly&&<button className="btn secondary" type="button" onClick={lock}><LockKeyhole size={16} aria-hidden="true"/> {t(session.method==='identity'?'Keluar':'Kunci ruang')}</button>}/>
    {notice&&<Notice tone={notice.tone} live>{notice.text}</Notice>}
    {securityOnly&&devices}
    {(!securityOnly||manageLegacyAccess)&&<div className={securityOnly?'stack':'overview-grid'}>
      <div className="stack">
        {!securityOnly&&<Panel title="Preferensi">
          <div className="account-preference"><span>{t('Bahasa')}</span><LanguageControl/></div>
          {tour&&<button type="button" className="quiet account-tour" onClick={tour}>{t('Buka panduan')}</button>}
        </Panel>}
        {manageLegacyAccess&&session.identityAuth&&<Panel title="Cara masuk" description="Hubungkan akun Google atau email ke ruang ini.">
          {linking?<AccountAuth config={session.identityAuth} onAuthenticated={linkAccount} linking
            alternate={{label:'Kembali ke akses',onClick:()=>setLinking(false)}}/>
            :<button className="btn secondary" type="button" onClick={()=>setLinking(true)}><KeyRound size={16} aria-hidden="true"/>{" "+t("Hubungkan akun")}</button>}
        </Panel>}
        {manageLegacyAccess&&<Panel title="Undang anggota atau perangkat" description="Tautan sekali pakai berlaku 24 jam. Anggota yang bergabung dapat melihat rencana di ruang ini.">
          <OptionPicker label="Jenis akses" value={role} groups={accessOptions} onChange={setRole} disabled={busy}/>
          <button className="btn primary" type="button" onClick={createInvite} disabled={busy}><KeyRound size={17} aria-hidden="true"/>{" "+t("Buat undangan")}</button>
          {invite&&<div className="invite-box"><label className="field"><span>{t("Tautan sekali pakai")}</span><span className="input-wrap"><input aria-label={t("Tautan undangan")} readOnly value={invite}/></span></label>
            <button className="btn secondary" type="button" onClick={async()=>{
              try{await navigator.clipboard.writeText(invite);setNotice({tone:'success',text:'Tautan undangan disalin.'});}
              catch{setNotice({tone:'neutral',text:'Pilih dan salin tautan dari kolom undangan.'});}
            }}><Copy size={16} aria-hidden="true"/>{" "+t("Salin tautan")}</button></div>}
        </Panel>}
        {!securityOnly&&session.role==='owner'&&<FileDataPanel {...{state,onImport,onCsv}}/>}
      </div>
      <div className="stack">
        {manageLegacyAccess&&<Panel title="Kode akun" description="Pakai kode akun saat masuk dari perangkat baru.">
          {accountCode&&<CodeDisplay code={accountCode}/>}
          {changingCode?<>
            <p className="muted small">{t("Kode lama yang dibuat dari menu ini akan berhenti berlaku setelah diganti.")}</p>
            <div className="file-actions"><button type="button" className="btn primary" disabled={busy} onClick={rotateCode}>{t("Buat kode baru")}</button>
              <button type="button" className="quiet" onClick={()=>setChangingCode(false)}>{t("Batal")}</button></div>
          </>:<button type="button" className="btn secondary" onClick={()=>setChangingCode(true)}><KeyRound size={16} aria-hidden="true"/>{" "+t("Buat atau ganti kode")}</button>}
        </Panel>}
        {!securityOnly&&devices}
        {!securityOnly&&<Panel title="Cadangan data" description="File JSON memuat data keuangan pribadi dalam teks biasa. Simpan di tempat yang aman.">
          <button className="btn secondary" type="button" onClick={()=>downloadData(JSON.stringify(state,null,2),'cadangan.ruang-dana.json','application/json')}><Upload size={17} aria-hidden="true"/>{" "+t("Unduh JSON")}</button>
        </Panel>}
      </div>
    </div>}
  </div>;
}
