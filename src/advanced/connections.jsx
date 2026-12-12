import {useState} from 'react';
import {ArrowRight,Copy,ExternalLink,FileDown,FileUp,Landmark,LockKeyhole,ShieldCheck} from 'lucide-react';
import {followUpKinds} from '../../domain/private-workspace.js';
import {useFinance} from '../daily/use-finance.js';
import {useCopy} from '../i18n.jsx';
import {JourneyLinks} from '../journeys.jsx';
import {CheckField,DateField,Details,Notice,Panel,RequestNotice,Skeleton,TextField} from '../ui.jsx';
import {Choice,NamedForm,PreviewButton,TextArea} from '../preview/shared.jsx';

const readScopes=[
  {value:'cash',label:'Ringkasan kas',description:'Uang harian dan jumlah pemasukan serta pengeluaran bulan berjalan.'},
  {value:'transactions',label:'Transaksi 31 hari',description:'Tanggal, kategori, status, dan jumlah. Cakupan ini menyertakan transaksi belum selesai.'},
  {value:'plan',label:'Rencana dan perkiraan',description:'Pemasukan, anggaran, target setoran, dan perkiraan bulan tercapai dari Rencana.'},
];
const terms=[1,7,30].map(days=>({value:String(days),days}));
const statusText={draft:'Draf',submitted:'Sudah diajukan sendiri',resolved:'Selesai',closed:'Ditutup'};
const apiEndpoint='/api/v1/financial-summary';
const biSource='https://www.bi.go.id/id/statistik/informasi-kurs/transaksi-bi/Default.aspx';
const partnerFeatures=['Sinkronisasi rekening bank','Sinkronisasi dompet digital','Pembayaran lewat mitra'];

function PartnerIntegrations() {
  const {t}=useCopy();
  return <Panel title="Integrasi mitra" description="Aktivasi menunggu persetujuan dari penyedia.">
    <ul className="preview-rows">{partnerFeatures.map(feature=><li key={feature}>
      <strong>{t(feature)}</strong>
      <span className="advanced-lock"><LockKeyhole size={14} aria-hidden="true"/> {t('Terkunci')}</span>
    </li>)}</ul>
    <a className="preview-inline-link" href="#ruang-uji/koneksi">
      {t('Coba dengan data contoh')} <ArrowRight size={16} aria-hidden="true"/>
    </a>
  </Panel>;
}

function ReferenceRates({session,request}) {
  const {t,locale}=useCopy();
  const {data,error,busy,load}=useFinance(request,'/api/reference-rates',session.space);
  const format=new Intl.NumberFormat(locale,{style:'currency',currency:'IDR',minimumFractionDigits:2});
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'});
  return <Panel title="Kurs Bank Indonesia" description="Kurs transaksi dalam rupiah per satu unit mata uang asing. Pakai sebagai acuan saat meninjau saldo valas.">
    {!error&&!data&&<Skeleton label="Memuat kurs Bank Indonesia"/>}
    {error&&<RequestNotice error={error}>
      <button type="button" className="quiet" disabled={busy} onClick={()=>void load()}>{t('Muat ulang')}</button>
    </RequestNotice>}
    {data&&<>
      <p className="muted small" role="status">{t('Publikasi {date}',{date:date.format(new Date(data.date))})}</p>
      <table className="advanced-rates" aria-label={t('Kurs Bank Indonesia')}>
        <thead><tr><th scope="col">{t('Mata uang')}</th><th scope="col">{t('Kurs beli')}</th><th scope="col">{t('Kurs jual')}</th></tr></thead>
        <tbody>{data.rates.map(({currency,buy,sell})=><tr key={currency}>
          <th scope="row">{currency}</th><td>{format.format(buy)}</td><td>{format.format(sell)}</td>
        </tr>)}</tbody>
      </table>
    </>}
    <div className="preview-actions">
      <a className="preview-inline-link" href={biSource} target="_blank" rel="noreferrer">
        {t('Sumber Bank Indonesia')} <ExternalLink size={16} aria-hidden="true"/>
      </a>
      <a className="action-link" href="#harian/rekening">{t('Ke rekening')} <ArrowRight size={16} aria-hidden="true"/></a>
    </div>
  </Panel>;
}

function ReadAccess({session,request}) {
  const {t,locale}=useCopy();
  const remote=useFinance(request,'/api/read-access',session.space);
  const [label,setLabel]=useState(''),[scope,setScope]=useState('cash'),[term,setTerm]=useState('7');
  const [confirmed,setConfirmed]=useState(false),[secret,setSecret]=useState(null),[notice,setNotice]=useState('');
  const [revoke,setRevoke]=useState(null);
  const [actionType,setActionType]=useState(null);
  const scopeAvailable=scope!=='plan'||remote.data?.planAvailable;
  const expiry=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});
  const result=response=>{
    if(response?.token){setSecret(response.token);setLabel('');setConfirmed(false);}
    if(response?.revoked){setRevoke(null);setSecret(null);setNotice('Akses dicabut.');}
  };
  const save=async(action,apply)=>{
    setActionType(action.type);
    result(await remote.send(action,apply));
  };
  const update=(previous,response)=>{
    if(response.revoked)return {...previous,grants:previous.grants.map(row=>row.id===response.revoked?
      {...row,revoked:Date.now()/1000}:row)};
    return {...previous,grants:[response.grant,...previous.grants.filter(row=>row.id!==response.grant.id)]};
  };
  const issueProblem=Boolean(remote.data)&&actionType==='issue';
  const warning=<RequestNotice error={remote.error}>
    {(remote.retry||!issueProblem)&&<button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry().then(result):remote.load())}>
      {t(remote.retry?'Coba simpan lagi':'Muat ulang')}</button>}
  </RequestNotice>;
  return <Panel title="Akses API baca" description="Pilih data yang boleh dibaca oleh alat yang kamu pakai. Tetapkan masa berlaku dan cabut kapan pun.">
    {!issueProblem&&warning}
    {!remote.data&&!remote.error&&<Skeleton label="Memuat izin API"/>}
    {remote.data&&<>
      <ul className="preview-rows">{remote.data.grants.map(row=>{
        const active=!row.revoked&&row.expires>Date.now()/1000;
        const paused=active&&row.scope==='plan'&&!remote.data.planAvailable;
        const status=row.revoked?'Dicabut':paused?'Dijeda':active?'Aktif':'Kedaluwarsa';
        return <li key={row.id}><div><strong>{row.label}</strong>
          <small>{t(readScopes.find(item=>item.value===row.scope)?.label)} · {t(status)}</small>
          <small>{expiry.format(new Date(row.expires*1000))} WIB</small>
        </div>
          {active&&<button type="button" className="quiet" disabled={remote.blocked} onClick={()=>{
            if(revoke!==row.id){setRevoke(row.id);return;}
            void save({type:'revoke',id:row.id},update);
          }}>{t(revoke===row.id?'Konfirmasi cabut':'Cabut akses')}</button>}
        </li>;
      })}</ul>
      <Details title="Buat kunci baca" open={!remote.data.grants.length}>
        <NamedForm onSubmit={async()=>{
          if(!scopeAvailable)return;
          setSecret(null);setNotice('');
          await save({type:'issue',id:crypto.randomUUID(),label,scope,days:Number(term),confirmed},update);
        }}>
          <div className="preview-fields">
            <TextField label="Nama akses" value={label} onChange={setLabel} maxLength={70} placeholder="Asisten pribadi"/>
            <Choice label="Cakupan baca" value={scope} onChange={value=>{setScope(value);setConfirmed(false);}}
              items={readScopes.filter(row=>row.value!=='plan'||remote.data.planAvailable)}/>
            <Choice label="Masa berlaku akses" value={term} onChange={value=>{setTerm(value);setConfirmed(false);}}
              items={terms.map(row=>({...row,label:t('{n} hari',{n:row.days})}))}/>
          </div>
          <CheckField label="Saya mengizinkan alat yang memegang kunci membaca cakupan ini." checked={confirmed} onChange={setConfirmed}/>
          {issueProblem&&warning}
          <PreviewButton busy={remote.blocked} disabled={!label.trim()||!confirmed||!scopeAvailable}>Buat kunci baca</PreviewButton>
        </NamedForm>
      </Details>
      {secret&&<div className="preview-review">
        <p className="muted small">{t('Simpan kunci sekarang dan bagikan hanya ke alat yang kamu izinkan.')}</p>
        <label className="field"><span>{t('Kunci baca')}</span><input type="password" readOnly value={secret}/></label>
        <div className="preview-actions">
          <button type="button" className="btn secondary" onClick={async()=>{
            try {await navigator.clipboard.writeText(secret);setNotice('Kunci disalin.');}
            catch {setNotice('Izin clipboard tidak tersedia.');}
          }}><Copy size={16} aria-hidden="true"/>{t('Salin kunci')}</button>
          <button type="button" className="quiet" onClick={()=>setSecret(null)}>{t('Tutup kunci')}</button>
        </div>
      </div>}
      {notice&&<p className="muted small" role="status">{t(notice)}</p>}
      <Details title="Cara memakai API">
        <p className="muted small">{t('Kirim permintaan GET ke alamat di bawah dengan header Authorization berisi Bearer dan kunci baca.')}</p>
        <code className="advanced-api-url">{location.origin+apiEndpoint}</code>
      </Details>
    </>}
  </Panel>;
}

function FollowUp({note,mutate,busy,today}) {
  const {t}=useCopy();
  const [details,setDetails]=useState('');
  const kind=followUpKinds.find(row=>row.value===note.kind);
  return <Details title={note.label} description={t(statusText[note.status])+(note.due?' · '+note.due:'')}>
    {note.note&&<p className="muted">{note.note}</p>}
    {note.due&&note.due<today&&['draft','submitted'].includes(note.status)&&<small className="negative">{t('Lewat tanggal tindak lanjut')}</small>}
    {kind?.url&&<a className="preview-inline-link" href={kind.url} target="_blank" rel="noreferrer">
      {kind.source} <ExternalLink size={16} aria-hidden="true"/></a>}
    <ul className="preview-rows">{note.history.map(step=><li key={step.status}><div><strong>{t(statusText[step.status])}</strong>
      {step.note&&<small>{step.note}</small>}</div><time dateTime={step.date}>{step.date}</time></li>)}</ul>
    {['draft','submitted'].includes(note.status)&&<div className="preview-stack">
      <TextField label="Catatan atau nomor bukti" value={details} onChange={setDetails} maxLength={240}/>
      <div className="preview-actions">
        <button type="button" className="btn secondary" disabled={busy||!details.trim()} onClick={()=>
          void mutate({type:'follow-up-update',id:note.id,status:note.status==='draft'?'submitted':'resolved',note:details})}>
          {t(note.status==='draft'?'Catat pengajuan sendiri':'Catat hasil dan selesaikan')}
        </button>
        <button type="button" className="quiet" disabled={busy} onClick={()=>void mutate({type:'follow-up-update',id:note.id,status:'closed',note:details})}>
          {t('Tutup tindak lanjut')}</button>
      </div>
    </div>}
  </Details>;
}

export function Connections({state,today,mutate,busy,session,request}) {
  const {t}=useCopy();
  const blank={label:'',kind:'other',due:null,note:''};
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <>
    <Panel title="Koneksi dan layanan">
      <JourneyLinks items={[
        {href:'data/integrasi',label:'Integrasi',description:'Hubungkan sumber yang mengisi transaksi secara otomatis.',Icon:Landmark},
        {href:'harian/mutasi/impor',label:'Impor transaksi bank',description:'Periksa kolom dan duplikat sebelum memasukkan data ke rekening.',Icon:FileUp},
        {href:'data/laporan',label:'Bawa laporan ke spreadsheet',description:'Unduh CSV atau tambahkan laporan ke salinan Excel.',Icon:FileDown},
      ]}/>
    </Panel>
    <PartnerIntegrations/>
    <ReferenceRates {...{session,request}}/>
    <div className="preview-split">
      <Panel title="Tindak lanjut layanan" description="Catat langkah untuk menghubungi penyedia dan simpan nomor referensi dari penyedia.">
        {state.serviceNotes.toReversed().map(note=><FollowUp key={note.id} {...{note,mutate,busy,today}}/>)}
        <Details title="Tambah tindak lanjut" open={state.serviceNotes.length===0}>
          <NamedForm onSubmit={async()=>{if(await mutate({type:'follow-up',...draft}))setDraft(blank);}}>
            <TextField label="Judul tindak lanjut" value={draft.label} onChange={value=>set('label',value)} maxLength={80}/>
            <div className="preview-fields">
              <Choice label="Jenis layanan" value={draft.kind} onChange={value=>set('kind',value)} items={followUpKinds}/>
              <DateField label="Tanggal tindak lanjut" value={draft.due} onChange={value=>set('due',value)} min={today} required={false}/>
            </div>
            <TextArea label="Yang mau ditanyakan" value={draft.note} onChange={value=>set('note',value)} maxLength={240}/>
            <PreviewButton {...{busy}} disabled={!draft.label.trim()}>Simpan draf tindak lanjut</PreviewButton>
          </NamedForm>
        </Details>
      </Panel>
      <ReadAccess {...{session,request}}/>
    </div>
    <Details title="Sumber resmi">
      <ul className="preview-rows">{followUpKinds.filter(row=>row.url).map(row=><li key={row.value}>
        <span>{t(row.label)}</span><a href={row.url} target="_blank" rel="noreferrer">{row.source}</a>
      </li>)}</ul>
    </Details>
  </>;
}
