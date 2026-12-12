import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { Notice, RequestNotice, Skeleton } from './feedback.jsx';
import { useCopy } from './i18n.jsx';

const passwordMin = 12;
const resetText = 'Kalau alamat itu terdaftar, tautan reset akan masuk ke email. Cek juga folder spam.';
const errors = {
  'auth/invalid-credential':'Email atau kata sandi belum cocok. Coba lagi atau gunakan Lupa kata sandi.',
  'auth/invalid-login-credentials':'Email atau kata sandi belum cocok. Coba lagi atau gunakan Lupa kata sandi.',
  'auth/wrong-password':'Email atau kata sandi belum cocok. Coba lagi atau gunakan Lupa kata sandi.',
  'auth/user-not-found':'Email atau kata sandi belum cocok. Coba lagi atau gunakan Lupa kata sandi.',
  'auth/user-disabled':'Akun ini sedang dinonaktifkan.',
  'auth/email-already-in-use':'Coba masuk dengan email ini atau atur ulang kata sandinya.',
  'auth/invalid-email':'Periksa kembali alamat emailnya.',
  'auth/weak-password':'Gunakan minimal 12 karakter untuk kata sandi.',
  'auth/password-does-not-meet-requirements':'Kata sandi belum memenuhi syarat. Gunakan minimal 12 karakter.',
  'auth/network-request-failed':'Koneksi terputus. Coba lagi setelah koneksi kembali.',
  'auth/popup-blocked':'Izinkan jendela login Google di browser ini, lalu coba lagi.',
  'auth/popup-closed-by-user':'Jendela Google ditutup. Pilih Lanjutkan dengan Google untuk mencoba lagi.',
  'auth/web-storage-unsupported':'Browser ini membatasi login Google. Coba buka di browser lain atau masuk dengan email.',
  'auth/account-exists-with-different-credential':'Alamat ini sudah memakai cara masuk lain. Coba masuk dengan email dan kata sandi.',
};
const errorFields={
  'auth/invalid-email':'email',
  'auth/weak-password':'password',
  'auth/password-does-not-meet-requirements':'password',
};
const actionMessages={
  login:{
    limited:['Terlalu banyak percobaan masuk','Tunggu sebentar, lalu coba lagi.'],
    unavailable:['Layanan masuk sedang tidak merespons','Tunggu sebentar, lalu coba masuk lagi.'],
  },
  signup:{
    limited:['Terlalu banyak percobaan membuat akun','Tunggu sebentar sebelum mencoba lagi.'],
    unavailable:['Layanan pembuatan akun sedang tidak merespons','Tunggu sebentar sebelum mencoba lagi.'],
  },
  reset:{
    limited:['Terlalu sering meminta tautan reset','Cek kotak masuk dan folder spam. Tunggu sebelum meminta tautan baru.'],
    unavailable:['Layanan reset kata sandi sedang tidak merespons','Tunggu sebentar, lalu kirim ulang permintaan.'],
  },
  resend:{
    limited:['Terlalu sering meminta tautan verifikasi','Cek kotak masuk dan folder spam. Tunggu sebelum meminta tautan baru.'],
    unavailable:['Layanan verifikasi sedang tidak merespons','Tunggu sebentar, lalu kirim ulang tautannya.'],
  },
  check:{
    limited:['Status email baru saja diperiksa beberapa kali','Tunggu sebentar, lalu periksa lagi.'],
    unavailable:['Layanan verifikasi sedang tidak merespons','Tunggu sebentar, lalu pilih Sudah verifikasi lagi.'],
  },
  google:{
    limited:['Terlalu banyak percobaan masuk dengan Google','Tunggu sebentar sebelum mencoba lagi.'],
    unavailable:['Google belum bisa dihubungi','Coba lagi atau masuk dengan email.'],
  },
};

export function AccountAuth({config,onAuthenticated,alternate,linking=false,problem}) {
  const {t,language}=useCopy();
  const [mode,setMode]=useState('login');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [visible,setVisible]=useState(false);
  const [client,setClient]=useState(null);
  const [unavailable,setUnavailable]=useState(false);
  const [busy,setBusy]=useState('');
  const [feedback,setFeedback]=useState(null);
  const fieldId=useId();
  const errorId=fieldId+'-error';
  const [pendingUser,setPendingUser]=useState(null);
  const [resendAt,setResendAt]=useState(0);
  const inFlight=useRef(false);
  const heading=useRef(null);
  const moveFocus=useRef(false);
  const signup=mode==='signup';
  const verifying=mode==='verify';
  const resetting=mode==='reset';
  const emailForm=!verifying&&!resetting;
  const Title=linking?'h3':'h1';
  const disabled=!client||!!busy;
  const title=verifying?'Periksa email':resetting?'Atur ulang kata sandi':signup?'Buat akun dengan email':linking?'Hubungkan akun':'Masuk ke Coinoy';

  useEffect(()=>{
    let current=true;
    import('./identity-client.js').then(module=>{
      if(current) setClient(module.identityClient(config,language));
    }).catch(()=>{if(current) setUnavailable(true);});
    return ()=>{current=false;};
  },[config,language]);
  useEffect(()=>{
    if(moveFocus.current){heading.current?.focus();moveFocus.current=false;}
  },[mode]);
  useEffect(()=>{
    if(!resendAt) return;
    const timer=window.setTimeout(()=>setResendAt(0),Math.max(0,resendAt-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[resendAt]);

  function change(next) {
    if(next===mode) return;
    if(verifying){setPendingUser(null);void client?.signOut().catch(()=>{});}
    moveFocus.current=true;
    setMode(next);setFeedback(null);setPassword('');setVisible(false);
  }

  function providerFeedback(action,error) {
    const messages=actionMessages[action==='email'?mode:action];
    const limited=error.code==='auth/too-many-requests';
    const known=errors[error.code];
    const [title,text]=limited?messages.limited:known?[null,known]:messages.unavailable;
    setFeedback({action,field:errorFields[error.code],tone:limited?'warning':'error',title,text});
  }

  async function run(action,operation) {
    if(!client||inFlight.current) return;
    inFlight.current=true;setBusy(action);setFeedback(null);
    try {await operation();}
    catch(error){
      if(error.status||error.code==='connection_unavailable')setFeedback({action,error});
      else providerFeedback(action,error);
    } finally {inFlight.current=false;setBusy('');}
  }

  async function complete(user) {
    try {await onAuthenticated(await user.getIdToken(true));}
    finally {await client.signOut().catch(()=>{});}
  }

  function waitForVerification(user) {
    setPendingUser(user);setPassword('');setVisible(false);
    if(!verifying){moveFocus.current=true;setMode('verify');}
  }

  async function verifyAddress(user) {
    try {
      await client.sendVerification(user);
      setResendAt(Date.now()+60000);
      setFeedback({tone:'success',text:'Tautan verifikasi dikirim.'});
    } catch(error) {providerFeedback('resend',error);}
  }

  function submit(event) {
    event.preventDefault();
    return run('email',async()=>{
      if(resetting){
        try {await client.resetPassword(email.trim());}
        catch(error){if(error.code!=='auth/user-not-found') throw error;}
        setFeedback({tone:'success',text:resetText});
        return;
      }
      const user = await client.email(email.trim(),password,signup);
      if(user.emailVerified) return complete(user);
      waitForVerification(user);
      if(signup) await verifyAddress(user);
    });
  }

  const emailError=feedback?.field==='email';
  const passwordError=feedback?.field==='password';
  const message=feedback?.error?<RequestNotice error={feedback.error}/>:
    feedback&&!feedback.field&&<Notice tone={feedback.tone} title={feedback.title} live alert={feedback.tone==='warning'}>{feedback.text}</Notice>;
  return <div className="account-auth" aria-busy={!!busy}>
    {verifying&&<span className="auth-icon"><MailCheck size={24} aria-hidden="true"/></span>}
    <Title id={linking?'link-identity-title':'auth-title'} tabIndex={-1} ref={heading}>{t(title)}</Title>
    {problem&&!feedback&&!busy&&<RequestNotice error={problem}/>}
    {!client?(unavailable?<Notice tone="error" section title="Halaman masuk belum termuat"
      action={<button className="quiet" type="button" onClick={()=>window.location.reload()}>{t('Muat ulang')}</button>}/>:
      <Skeleton label="Menyiapkan halaman masuk" layout="login"/>):<>
    {verifying?<div className="auth-form">
      <p className="muted">{t("Buka tautan verifikasi untuk")+" "}<strong className="auth-email">{pendingUser?.email}</strong>{t(", lalu kembali ke sini.")}</p>
      {message}
      <button className="btn primary" type="button" disabled={disabled} onClick={()=>run('check',async()=>{
        await pendingUser.reload();
        if(pendingUser.emailVerified) await complete(pendingUser);
        else setFeedback({tone:'error',text:'Email belum terverifikasi. Buka tautan dari kotak masuk atau kirim ulang.'});
      })}>{t(busy==='check'?'Memeriksa…':'Sudah verifikasi')}</button>
      <button className="btn secondary" type="button" disabled={disabled||!!resendAt} onClick={()=>run('resend',()=>verifyAddress(pendingUser))}>
        {t(busy==='resend'?'Mengirim…':resendAt?'Kirim ulang dalam 1 menit':'Kirim ulang tautan')}
      </button>
      <button className="quiet auth-text-action" type="button" disabled={!!busy} onClick={()=>change('login')}>{t("Kembali ke halaman masuk")}</button>
    </div>:<>
      {resetting&&<p className="muted">{t("Masukkan email akun untuk menerima tautan reset.")}</p>}
      {mode==='login'&&<>
        <button className="btn secondary google-auth" type="button" disabled={disabled} onClick={()=>run('google',async()=>complete(await client.google()))}>
          <img src="/google-g.png" width="20" height="20" alt=""/> {t(busy==='google'?'Membuka Google…':'Lanjutkan dengan Google')}
        </button>
        {feedback?.action==='google'&&message}
        <div className="auth-divider"><span>{t("atau pakai email")}</span></div>
      </>}
      <form className="auth-form" onSubmit={submit}>
        <div className="field"><label htmlFor={fieldId}>{t("Email")}</label>
          <span className="input-wrap"><input id={fieldId} type="email" name="email" autoComplete={resetting?'email':'username'}
            autoCapitalize="none" spellCheck={false} aria-invalid={emailError||undefined} aria-describedby={emailError?errorId:undefined}
            value={email} onChange={event=>{setEmail(event.target.value);if(emailError)setFeedback(null);}} required disabled={!!busy}/></span>
          {emailError&&<p className="field-error" id={errorId} role="alert">{t(feedback.text)}</p>}
        </div>
        {emailForm&&<div className="auth-password">
          <div className="auth-field-label"><label htmlFor={linking?'link-password':'account-password'}>{t("Kata sandi")}</label>
            {!signup&&<button className="quiet auth-text-action" type="button" disabled={!!busy} onClick={()=>change('reset')}>{t("Lupa kata sandi?")}</button>}
          </div>
          <div className="input-wrap password-wrap">
            <input id={linking?'link-password':'account-password'} name="password" type={visible?'text':'password'}
              autoComplete={signup?'new-password':'current-password'} minLength={signup?passwordMin:undefined} maxLength={128}
              aria-invalid={passwordError||undefined} aria-describedby={passwordError?errorId:signup?'account-password-hint':undefined}
              value={password} onChange={event=>{setPassword(event.target.value);if(passwordError)setFeedback(null);}} required disabled={!!busy}/>
            <button type="button" className="icon-btn reveal-password" aria-label={t(visible?'Sembunyikan kata sandi':'Tampilkan kata sandi')}
              onClick={()=>setVisible(current=>!current)} disabled={!!busy}>{visible?<EyeOff size={18} aria-hidden="true"/>:<Eye size={18} aria-hidden="true"/>}</button>
          </div>
          {passwordError?<p className="field-error" id={errorId} role="alert">{t(feedback.text)}</p>:
            signup&&<small id="account-password-hint" className="muted">{t("Minimal 12 karakter.")}</small>}
        </div>}
        {feedback?.action!=='google'&&message}
        <button className="btn primary" type="submit" disabled={disabled}>{t(
          busy==='email'?(resetting?'Mengirim…':'Memeriksa…'):resetting?'Kirim tautan reset':signup?'Buat akun':linking?'Hubungkan email':'Masuk'
        )}</button>
        {resetting&&<button className="quiet auth-text-action" type="button" disabled={!!busy} onClick={()=>change('login')}>{t("Kembali ke halaman masuk")}</button>}
      </form>
    </>}
    {emailForm&&<div className="auth-account-link">
      <span>{t(signup?'Sudah punya akun?':linking?'Belum punya akun email?':'Belum punya akun?')}</span>
      <button type="button" className="quiet auth-text-action" disabled={!!busy} onClick={()=>change(signup?'login':'signup')}>
        {t(signup?'Masuk':'Buat akun')}
      </button>
    </div>}
    {alternate&&mode==='login'&&<div className="auth-alternative">
      <button type="button" className="quiet auth-text-action" disabled={!!busy} onClick={()=>{
        if(pendingUser) void client?.signOut().catch(()=>{});
        alternate.onClick();
      }}>{t(alternate.label)}</button>
    </div>}
    </>}
  </div>;
}
