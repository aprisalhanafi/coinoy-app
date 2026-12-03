import {useEffect,useState} from 'react';
import {Bell,BellOff,Send} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {Panel,RequestNotice,Skeleton} from './ui.jsx';
import {track} from './usage.js';

const path='/api/push';

async function call(space,body) {
  const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
    headers:{...(space?{'X-Ruang-Space':space}:{}),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(result?.error??'Coinoy belum bisa menyimpan. Coba lagi sebentar lagi.'),{status:response.status});
  return result;
}

const supported=()=>typeof window!=='undefined'&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const keyBytes=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-text.length%4)%4)),char=>char.charCodeAt(0));

async function currentSubscription() {
  const registration=await navigator.serviceWorker.getRegistration('/');
  return registration?await registration.pushManager.getSubscription():null;
}

// Pengaturan → Email dan notifikasi: browser notifications on this device for the same urgent alerts as the email.
export function PushSettings({space}) {
  const {t,language}=useCopy();
  const [state,setState]=useState(null);
  const [status,setStatus]=useState({busy:false,error:null,note:''});
  useEffect(()=>{
    if(!supported()){setState({unsupported:true});return;}
    let live=true;
    (async()=>{
      try {
        const subscription=await currentSubscription();
        const result=await call(space,{type:'status',endpoint:subscription?.endpoint??''});
        if(live)setState({...result,permission:Notification.permission});
      } catch(error) {if(live)setStatus({busy:false,error,note:''});}
    })();
    return ()=>{live=false;};
  },[space]);
  if(!state)return status.error?<RequestNotice error={status.error}/>:<Skeleton label="Memuat notifikasi" layout="compact"/>;
  const run=async(task,note,event)=>{
    setStatus({busy:true,error:null,note:''});
    try {
      const result=await task();
      if(result)setState(old=>({...old,...result,permission:Notification.permission}));
      setStatus({busy:false,error:null,note});
      if(event)track(event);
    } catch(error) {setStatus({busy:false,error,note:''});}
  };
  const enable=()=>run(async()=>{
    const permission=await Notification.requestPermission();
    if(permission!=='granted')throw new Error(t('Izin notifikasi ditolak. Buka pengaturan situs di browser untuk mengizinkan Coinoy.'));
    const registration=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
    await navigator.serviceWorker.ready;
    const subscription=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({
      userVisibleOnly:true,applicationServerKey:keyBytes(state.publicKey)});
    return call(space,{type:'subscribe',subscription:subscription.toJSON()});
  },'Notifikasi menyala di perangkat ini.','push.on');
  const disable=()=>run(async()=>{
    const subscription=await currentSubscription();
    const endpoint=subscription?.endpoint??'';
    await subscription?.unsubscribe().catch(()=>{});
    return call(space,{type:'unsubscribe',endpoint});
  },'Notifikasi di perangkat ini dimatikan.','push.off');
  const test=()=>run(()=>call(space,{type:'test',language}),'Notifikasi percobaan dikirim.','push.test');
  let body;
  if(state.unsupported)body=<p className="field-help">{t('Browser ini belum mendukung notifikasi web. Di iPhone, notifikasi web hanya tersedia untuk situs yang ditambahkan ke Layar Utama.')}</p>;
  else if(!state.available)body=<p className="field-help">{t('Notifikasi belum tersedia di Coinoy ini.')}</p>;
  else body=<>
    <p className="field-help">{t(state.here?'Menyala di perangkat ini.':state.permission==='denied'
      ?'Izin notifikasi untuk Coinoy ditolak di browser ini. Ubah di pengaturan situs browser, lalu coba lagi.'
      :'Belum menyala di perangkat ini.')}
      {state.devices>0&&' '+t('{count} perangkat menerima notifikasi.',{count:state.devices})}</p>
    <div className="settings-save email-digest-actions">
      {state.here?<>
        <button className="btn secondary" type="button" disabled={status.busy} onClick={()=>void test()}>
          <Send size={16} aria-hidden="true"/>{t('Kirim notifikasi percobaan')}</button>
        <button className="quiet" type="button" disabled={status.busy} onClick={()=>void disable()}>
          <BellOff size={16} aria-hidden="true"/>{t('Matikan di perangkat ini')}</button>
      </>:<button className="btn primary" type="button" disabled={status.busy||state.permission==='denied'} onClick={()=>void enable()}>
        <Bell size={16} aria-hidden="true"/>{t('Nyalakan notifikasi di perangkat ini')}</button>}
    </div>
  </>;
  return <Panel title="Notifikasi di perangkat ini" description="Peringatan yang sama dengan email: saldo diperkirakan kurang, tagihan besok, atau email bank berhenti masuk. Isi pesannya diambil langsung dari Coinoy, bukan lewat layanan notifikasi.">
    <div className="settings-form">
      {body}
      {status.note&&<p className="settings-note" role="status">{t(status.note)}</p>}
      {status.error&&<RequestNotice error={status.error}/>}
    </div>
  </Panel>;
}
