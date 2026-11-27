import {useRef,useState} from 'react';
import {Camera,ChevronRight,Database,FolderInput,Globe,House,Link2,List,ShieldCheck,Wallet} from 'lucide-react';
import {cleanProfileName,profileMessages,profileNameLimit} from '../domain/account-profile.js';
import {AccountAvatar,useAccountProfile} from './account-profile.jsx';
import {avatarTypes,avatarUploadLimit,prepareAvatar} from './avatar-photo.js';
import {downloadData} from './file-data.jsx';
import {useCopy} from './i18n.jsx';
import {JourneyIndex} from './journeys.jsx';
import {OptionPicker} from './option-picker.jsx';
import {ChoicePills,Heading,Panel,RequestNotice,Skeleton,TextField} from './ui.jsx';

const preferenceLinks=[
  {href:'data/akses/preferensi',label:'Bahasa dan halaman awal',description:'Pilih bahasa aplikasi dan halaman yang terbuka saat masuk.',Icon:Globe},
  {href:'rencana/bersama',label:'Cara mengatur uang',description:'Undang anggota, atur izin, dan rencanakan tujuan bersama.',Icon:Wallet},
];
const dataLinks=[
  {href:'data/integrasi',label:'Integrasi',description:'Hubungkan sumber yang mengisi transaksi secara otomatis.',Icon:Link2},
  {href:'data/koneksi',label:'Kurs dan izin data',description:'Lihat kurs dan kelola izin baca data.',Icon:Globe},
  {href:'data/akses/impor?dari=pengaturan',label:'Impor atau ekspor rencana',description:'Pindahkan rencana lewat Excel atau CSV.',Icon:FolderInput,owner:true},
  {href:'data/akses/cadangan',label:'Cadangan data',description:'Unduh salinan rencana dalam format JSON.',Icon:Database},
];
const languages=[{value:'id',label:'Bahasa Indonesia'},{value:'en',label:'English'}];
const startPages=[{options:[
  {value:'ringkasan',label:'Beranda',Icon:House},
  {value:'harian',label:'Transaksi',Icon:List},
  {value:'rencana',label:'Anggaran',Icon:Wallet},
]}];

function SettingsDirectory({name,photo,session,lock,tour}) {
  const {t}=useCopy();
  const groups=[
    {title:'Akun',items:[
      {href:'data/akses/perangkat',label:'Keamanan dan perangkat',description:'Tinjau perangkat yang bisa mengakses akunmu.',Icon:ShieldCheck},
    ]},
    {title:'Preferensi',items:preferenceLinks},
    {title:'Data dan koneksi',items:dataLinks.filter(item=>!item.owner||session.role==='owner')},
  ];
  return <>
    <Heading title="Pengaturan"/>
    <a className="settings-profile-link" href="#data/akses/profil">
      <AccountAvatar name={name} photo={photo} large/>
      <span>{name&&<strong>{name}</strong>}<span>{t('Edit profil')}</span></span>
      <ChevronRight className="journey-chevron" size={20} aria-hidden="true"/>
    </a>
    <JourneyIndex groups={groups}/>
    <div className="settings-footer">
      {tour&&<button className="quiet" type="button" onClick={tour}>{t('Buka panduan')}</button>}
      <button className="quiet settings-signout" type="button" onClick={lock}>{t('Keluar')}</button>
    </div>
  </>;
}

function ProfileLoad({remote}) {
  const {t}=useCopy();
  return remote.error?<RequestNotice error={remote.error}>
    <button className="quiet" type="button" onClick={remote.error.code==='profile_session_changed'?()=>location.reload():remote.load}>
      {t(remote.error.code==='profile_session_changed'?'Muat ulang':'Coba lagi')}
    </button>
  </RequestNotice>:<Skeleton label="Memuat pengaturan akun" layout="compact"/>;
}

function useProfileSave(remote,onSaved) {
  const {t}=useCopy();
  const [saved,setSaved]=useState(false);
  async function save(action) {
    setSaved(false);
    const response=await remote.send({revision:remote.data.revision,requestId:crypto.randomUUID(),action},(_,result)=>result);
    if(response){onSaved();setSaved(true);}
  }
  const feedback=<div className="settings-feedback" aria-live="polite">
    {saved&&<span>{t('Perubahan tersimpan.')}</span>}
    {remote.error&&<RequestNotice error={remote.error}>
      {remote.error.code==='profile_session_changed'
        ?<button className="quiet" type="button" onClick={()=>location.reload()}>{t('Muat ulang')}</button>
        :remote.retry?<button className="quiet" type="button" onClick={async()=>{
          if(await remote.retry()){onSaved();setSaved(true);}
        }}>{t('Coba lagi')}</button>
        :remote.conflict?<button className="quiet" type="button" onClick={remote.load}>{t('Muat ulang')}</button>:null}
    </RequestNotice>}
  </div>;
  return {save,feedback,clearSaved:()=>setSaved(false)};
}

function ProfileEditor({remote,defaultName}) {
  const {t}=useCopy();
  const profile=remote.data.state;
  const [draftName,setName]=useState(null);
  const [draftPhoto,setPhoto]=useState(undefined);
  const [photoError,setPhotoError]=useState('');
  const [preparing,setPreparing]=useState(false);
  const input=useRef(null);
  const name=draftName??(profile.name||defaultName);
  const photo=draftPhoto===undefined?profile.avatar:draftPhoto;
  const cleaned=cleanProfileName(name);
  const nameChanged=draftName!==null&&cleaned!==(profile.name||defaultName);
  const invalidName=draftName!==null&&!cleaned;
  const avatarChanged=photo!==profile.avatar;
  const {save,feedback,clearSaved}=useProfileSave(remote,()=>{setName(null);setPhoto(undefined);});
  async function pickPhoto(event) {
    const file=event.target.files[0];
    event.target.value='';
    if(!file)return;
    clearSaved();
    setPhotoError('');
    if(!avatarTypes.includes(file.type))return setPhotoError('Pilih foto JPG, PNG, atau WebP.');
    if(file.size>avatarUploadLimit)return setPhotoError('Ukuran foto melebihi 10 MB. Pilih foto yang lebih kecil.');
    setPreparing(true);
    try {
      const photo=await prepareAvatar(file);
      if(photo)setPhoto(photo);
      else setPhotoError(profileMessages.capacity);
    } catch {setPhotoError('Foto tidak bisa dibuka. Coba pilih file lain.');}
    finally {setPreparing(false);}
  }
  return <form className="panel settings-form" onSubmit={event=>{
    event.preventDefault();
    if(invalidName||(!nameChanged&&!avatarChanged)||preparing||remote.blocked)return;
    void save({type:'profile',...(nameChanged?{name:cleaned}:{}),...(avatarChanged?{avatar:photo}:{})});
  }}>
    <div className="settings-photo">
      <AccountAvatar name={name} photo={photo} large/>
      <div>
        <div className="settings-photo-actions">
          <input type="file" ref={input} hidden accept={avatarTypes.join(',')} onChange={pickPhoto}/>
          <button className="btn secondary" type="button" onClick={()=>input.current.click()} disabled={preparing||remote.blocked}>
            <Camera size={16} aria-hidden="true"/>{t(photo?'Ganti foto':'Pilih foto')}
          </button>
          {photo&&<button className="quiet" type="button" disabled={preparing||remote.blocked} onClick={()=>{
            setPhoto(null);setPhotoError('');clearSaved();
          }}>{t('Hapus foto')}</button>}
        </div>
        <small>{t('JPG, PNG, atau WebP hingga 10 MB. Foto dipotong dari tengah.')}</small>
      </div>
    </div>
    {preparing&&<span className="muted small" role="status">{t('Menyiapkan foto…')}</span>}
    {photoError&&<RequestNotice error={photoError}/>}
    <TextField label="Nama profil" value={name} onChange={value=>{setName(value);clearSaved();}}
      autoComplete="nickname" maxLength={profileNameLimit} disabled={remote.blocked}
      error={invalidName?profileMessages.invalidName:undefined}/>
    <div className="settings-save">
      <button className="btn primary" type="submit" disabled={invalidName||(!nameChanged&&!avatarChanged)||preparing||remote.blocked}>
        {t(remote.busy?'Menyimpan…':'Simpan perubahan')}
      </button>
      {feedback}
    </div>
  </form>;
}

function PreferencesEditor({remote}) {
  const {t,language}=useCopy();
  const profile=remote.data.state;
  const [languageDraft,setLanguage]=useState(null);
  const [pageDraft,setPage]=useState(null);
  const chosenLanguage=languageDraft??profile.language??language;
  const chosenPage=pageDraft??profile.startPage;
  const changed=(languageDraft!==null&&chosenLanguage!==profile.language)||chosenPage!==profile.startPage;
  const {save,feedback,clearSaved}=useProfileSave(remote,()=>{setLanguage(null);setPage(null);});
  return <form className="panel settings-form" onSubmit={event=>{
    event.preventDefault();
    if(changed&&!remote.blocked)void save({type:'preferences',language:chosenLanguage,startPage:chosenPage});
  }}>
    <fieldset className="settings-choices" disabled={remote.blocked} aria-label={t('Preferensi')}>
      <ChoicePills label="Bahasa" value={chosenLanguage} items={languages} onChange={value=>{setLanguage(value);clearSaved();}}/>
      <OptionPicker label="Halaman awal" groups={startPages} value={chosenPage} onChange={value=>{setPage(value);clearSaved();}}
        disabled={remote.blocked}/>
      <small>{t('Pilihan ini dipakai saat kamu membuka Coinoy dari alamat utama.')}</small>
    </fieldset>
    <div className="settings-save">
      <button className="btn primary" type="submit" disabled={!changed||remote.blocked}>{t(remote.busy?'Menyimpan…':'Simpan perubahan')}</button>
      {feedback}
    </div>
  </form>;
}

export function SettingsWorkspace({detail,session,state,lock,tour}) {
  const {t}=useCopy();
  const remote=useAccountProfile();
  const profile=remote.data?.state;
  const defaultName=state.members[session.role].name;
  let content;
  if(detail==='profil')content=<>
    <Heading title="Profil" description="Nama dan foto ini mengikuti akunmu saat masuk di perangkat lain."/>
    {profile?<ProfileEditor {...{remote,defaultName}}/>:<ProfileLoad remote={remote}/>}
  </>;
  else if(detail==='preferensi')content=<>
    <Heading title="Bahasa dan halaman awal"/>
    {profile?<PreferencesEditor remote={remote}/>:<ProfileLoad remote={remote}/>}
  </>;
  else if(detail==='cadangan')content=<>
    <Heading title="Cadangan data"/>
    <Panel title="Salinan rencana" description="File JSON memuat data keuangan pribadi dalam teks biasa. Simpan di tempat yang aman.">
      <button className="btn secondary" type="button" onClick={()=>
        downloadData(JSON.stringify(state,null,2),'cadangan.ruang-dana.json','application/json')}>{t('Unduh JSON')}</button>
    </Panel>
  </>;
  else content=<SettingsDirectory {...{session,lock,tour}} name={profile?.name||defaultName} photo={profile?.avatar}/>;
  return <div className="directory-workspace settings-workspace">{content}</div>;
}
