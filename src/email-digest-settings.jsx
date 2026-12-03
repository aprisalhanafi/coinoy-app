import {useEffect,useState} from 'react';
import {CalendarCheck,Mail,Send} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {CheckField,Panel,RequestNotice,Skeleton,TextField} from './ui.jsx';
import {track} from './usage.js';

const path='/api/email-digest';

async function call(space,body) {
  const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
    headers:{...(space?{'X-Ruang-Space':space}:{}),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(result?.error??'Coinoy belum bisa menyimpan. Coba lagi sebentar lagi.'),{status:response.status});
  return result;
}

// Pengaturan → Email ringkasan: a Monday summary and a few urgent alerts by email, amounts off unless chosen.
export function EmailDigestSettings({space}) {
  const {t,language}=useCopy();
  const [current,setCurrent]=useState(null);
  const [draft,setDraft]=useState(null);
  const [status,setStatus]=useState({busy:false,error:null,note:''});
  useEffect(()=>{
    let live=true;
    call(space).then(result=>{if(live){setCurrent(result);setDraft({email:result.email??'',weekly:result.weekly??true,
      alerts:result.alerts??true,monthly:result.monthly??true,amounts:result.amounts??false});}}).catch(error=>{if(live)setStatus({busy:false,error,note:''});});
    return ()=>{live=false;};
  },[space]);
  if(!current)return status.error?<RequestNotice error={status.error}/>:<Skeleton label="Memuat email ringkasan" layout="compact"/>;
  const run=async(body,note,event)=>{
    setStatus({busy:true,error:null,note:''});
    try {
      const result=await call(space,body);
      setCurrent(result);
      if(body.type==='stop')setDraft({email:'',weekly:true,alerts:true,monthly:true,amounts:false});
      setStatus({busy:false,error:null,note});
      if(event)track(event);
    } catch(error) {setStatus({busy:false,error,note:''});}
  };
  const changed=!current.enabled||draft.email!==current.email||draft.weekly!==current.weekly||draft.alerts!==current.alerts||draft.monthly!==current.monthly||
    draft.amounts!==current.amounts||(current.language??'id')!==language;
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <Panel title="Email ringkasan" description="Coinoy mengirim ringkasan tiap Senin pagi, laporan tiap awal bulan, dan peringatan saat ada yang mendesak, tanpa kamu perlu membuka aplikasi.">
    <form className="settings-form email-digest-form" onSubmit={event=>{
      event.preventDefault();
      if(changed&&!status.busy)void run({type:'save',...draft,language},current.enabled?'Perubahan tersimpan.':'Email ringkasan menyala.',
        current.enabled?null:'email.on');
    }}>
      <TextField label="Alamat email" type="email" autoComplete="email" maxLength={254} value={draft.email}
        onChange={value=>set('email',value)} disabled={status.busy}/>
      <fieldset className="email-digest-choices" disabled={status.busy}>
        <legend className="visually-hidden">{t('Yang dikirim')}</legend>
        <CheckField label="Ringkasan tiap Senin: cukup atau tidak sampai gajian, tagihan minggu ini, dan yang perlu dicek" checked={draft.weekly} onChange={value=>set('weekly',value)}/>
        <CheckField label="Peringatan saat saldo diperkirakan kurang, tagihan jatuh tempo besok, atau email bank berhenti masuk" checked={draft.alerts} onChange={value=>set('alerts',value)}/>
        <CheckField label="Laporan bulanan tiap tanggal 1: masuk, keluar, perubahan pengeluaran, dan kategori terbesar bulan lalu" checked={draft.monthly} onChange={value=>set('monthly',value)}/>
        <CheckField label="Tampilkan nominal di email" checked={draft.amounts} onChange={value=>set('amounts',value)}/>
      </fieldset>
      <small className="field-help">{t('Alamatnya disimpan terenkripsi. Tanpa pilihan nominal, email hanya berisi status dan nama tagihan.')}</small>
      <div className="settings-save email-digest-actions">
        <button className="btn primary" type="submit" disabled={!changed||status.busy}>
          <Mail size={16} aria-hidden="true"/>{t(current.enabled?'Simpan perubahan':'Nyalakan email ringkasan')}</button>
        {current.enabled&&<button className="btn secondary" type="button" disabled={status.busy||changed}
          onClick={()=>void run({type:'test'},'Email percobaan terkirim. Cek kotak masuk atau folder spam.','email.test')}>
          <Send size={16} aria-hidden="true"/>{t('Kirim email percobaan')}</button>}
        {current.enabled&&<button className="btn secondary" type="button" disabled={status.busy||changed}
          onClick={()=>void run({type:'test',kind:'monthly'},'Contoh laporan bulanan terkirim. Cek kotak masuk atau folder spam.','email.test-monthly')}>
          <CalendarCheck size={16} aria-hidden="true"/>{t('Kirim contoh laporan bulanan')}</button>}
        {current.enabled&&<button className="quiet" type="button" disabled={status.busy}
          onClick={()=>void run({type:'stop'},'Email ringkasan dimatikan dan alamatnya dihapus.','email.off')}>{t('Matikan')}</button>}
      </div>
      {status.note&&<p className="settings-note" role="status">{t(status.note)}</p>}
      {status.error&&<RequestNotice error={status.error}/>}
    </form>
  </Panel>;
}
