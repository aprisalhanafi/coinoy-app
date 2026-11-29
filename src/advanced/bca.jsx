import {useRef,useState} from 'react';
import {ArrowRight,Check,FlaskConical,Landmark} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {bcaTime} from '../bca-evidence.jsx';
import {useFinance,useVisibleFinanceRefresh} from '../daily/use-finance.js';
import {Choice,NamedForm,PreviewButton,TextArea} from '../preview/shared.jsx';
import {ChoicePills,Details,Heading,Notice,Panel,RequestNotice,Skeleton} from '../ui.jsx';
import {BcaSetup} from './bca-setup.jsx';
import {BcaReviewList,NoticeAmount,announceNoticeChange,bcaReasons as reasons} from './bca-review.jsx';
import './bca.css';

const endpoint='/api/bca';
const demo='Pembayaran QRIS Rp 28.000,00 di KOPI KENANGAN TEBET pada 27/11/2026 12:34:08';
function AccountSettings({data,busy,save}) {
  const {t}=useCopy();
  const banks=data.accounts.filter(row=>row.bank);
  const [account,setAccount]=useState(data.account||(banks.length===1?banks[0].id:''));
  const [mode,setMode]=useState(data.mode);
  const [ending,setEnding]=useState(data.ending);
  const locked=Boolean(data.account)&&Object.values(data.channels).some(row=>row.enabled);
  const changed=account!==data.account||mode!==data.mode||ending!==data.ending;
  if(!banks.length)return <div className="bca-empty"><Landmark size={20} aria-hidden="true"/>
    <p>{t('Buat rekening bank dalam rupiah untuk menampung transaksi dari BCA.')}</p>
    <a className="btn primary" href="#harian/rekening?lanjut=bca">{t('Tambah rekening bank')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  return <NamedForm className="bca-account-form" onSubmit={()=>save({type:'configure',account,mode,ending})}>
    <div className="bca-setting-field">
      <Choice label="Masuk ke rekening mana?" value={account} disabled={locked||busy} onChange={setAccount}
        placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
      {locked&&<small className="muted">{t('Putuskan setiap jalur yang aktif untuk mengganti rekening.')}</small>}
    </div>
    <div className="bca-setting-field">
      <ChoicePills label="Cara mencatat" value={mode} onChange={setMode}
        items={[{value:'review',label:'Tinjau dulu'},{value:'auto',label:'Catat otomatis'}]}/>
      <p className="bca-field-hint">{t(mode==='auto'?'Notifikasi yang jelas langsung masuk ke riwayat. Yang meragukan tetap ditahan.':
        'Periksa transaksi yang pertama masuk sebelum mengaktifkan pencatatan otomatis.')}</p>
    </div>
    <Details title="Cocokkan nomor rekening" description="Opsional. Isi empat digit terakhir.">
      <label className="field"><span>{t('Empat digit terakhir')}</span><span className="input-wrap">
        <input type="text" inputMode="numeric" value={ending} maxLength={4} autoComplete="off" placeholder="1234"
          onChange={event=>setEnding(event.currentTarget.value.replace(/\D/g,''))}/></span></label>
      <p className="bca-field-hint">{t('Jika notifikasi tidak memuat empat digit ini, Coinoy meminta kamu meninjaunya.')}</p>
    </Details>
    <div className="preview-actions"><PreviewButton disabled={!account||!changed||(ending.length>0&&ending.length!==4)} busy={busy}>
      Simpan pengaturan BCA
    </PreviewButton></div>
  </NamedForm>;
}

function FormatTest({request,space}) {
  const {t,locale}=useCopy();
  const [draft,setDraft]=useState('');
  const [result,setResult]=useState(null);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState(null);
  async function preview() {
    setSubmitting(true);setResult(null);setError(null);
    try {
      const response=await request(endpoint,space,{method:'POST',body:{type:'preview',text:draft}});
      setResult(response.preview);
    } catch(error) {
      setError(error);
    } finally {setSubmitting(false);}
  }
  return <Details title="Coba dengan contoh" description="Latihan membaca notifikasi tanpa mencatat transaksi." icon={FlaskConical} className="bca-format-test">
    <NamedForm onSubmit={preview}>
      <TextArea label="Contoh isi notifikasi" placeholder="Pembayaran QRIS Rp 28.000,00 di kedai…" value={draft} maxLength={20000}
        onChange={value=>{setDraft(value);setResult(null);setError(null);}}/>
      <div className="preview-actions">
        <button type="submit" className="btn primary" disabled={!draft.trim()||submitting}>{t('Cek format')}</button>
        <button type="button" className="quiet" disabled={submitting} onClick={()=>{setDraft(demo);setResult(null);setError(null);}}>{t('Isi contoh')}</button>
      </div>
      {submitting&&<Skeleton label="Membaca notifikasi" layout="result"/>}
      {error&&<RequestNotice error={error}/>}
      {result&&<div className="bca-test-result" role="status">
        {result.transaction?<>
          <div className="bca-review-heading"><strong>{result.transaction.party||t('Jumlah terbaca')}</strong><NoticeAmount item={result.transaction}/></div>
          <p>{[t(result.transaction.kind==='income'?'Pemasukan':'Pengeluaran'),result.transaction.method,
            bcaTime(result.transaction.occurredAt,locale)].filter(Boolean).join(' · ')}</p>
          <small>{t('Contoh berhasil dibaca. Riwayat transaksi tidak berubah.')}</small>
        </>:<p>{t(reasons[result.reason]??'Isi ini tidak dikenali sebagai transaksi yang selesai.')}</p>}
      </div>}
    </NamedForm>
  </Details>;
}

export function BcaWorkspace({session,request,embedded=false,onChange}) {
  const {t}=useCopy();
  const remote=useFinance(request,endpoint,session.space);
  const {data}=remote;
  const [credential,setCredential]=useState(null);
  const [message,setMessage]=useState('');
  const [showSettings,setShowSettings]=useState(false);
  const latestAction=useRef('');
  useVisibleFinanceRefresh(remote.refresh,Boolean(data?.account&&!remote.error));
  function complete(response) {
    if(!response)return;
    const type=latestAction.current;
    if(response.credential)setCredential(response.credential);
    if(type==='disable')setCredential(null);
    if(type==='configure')setShowSettings(false);
    setMessage(({configure:'Pengaturan BCA tersimpan.',disable:'Jalur diputuskan.',
      approve:'Transaksi tersimpan.',dismiss:'Notifikasi diabaikan.',reread:'Notifikasi terbaca. Periksa sarannya, lalu simpan.'})[type]??'');
  }
  async function save(values) {
    setMessage('');latestAction.current=values.type;
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    complete(response);
    if(response)onChange?.();
    if(response&&['approve','dismiss'].includes(values.type))announceNoticeChange();
    return Boolean(response);
  }
  const account=data?.accounts.find(row=>row.id===data.account);
  const settings=data&&<AccountSettings key={`${data.account}/${data.mode}/${data.ending}`} data={data} busy={remote.blocked} save={save}/>;
  // Inside "Notifikasi bank" the page heading and bank picker come from the parent.
  return <div className={embedded?'bank-source-detail':'preview-workspace bca-workspace'}>
    {!embedded&&<Heading title="Notifikasi BCA" description="Ambil transaksi dari notifikasi BCA dan catat di rekening tujuan."
      actions={<a className="btn secondary" href="#harian/mutasi">{t('Lihat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>}
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry().then(complete):remote.load())}>
        {t(remote.retry?'Coba lagi':'Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label="Memuat pengaturan BCA"/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{t(message)}</p>}
    {data&&<>
      <BcaSetup {...{data,save,credential}} busy={remote.blocked} check={remote.load}/>
      {data.notices.some(row=>!row.bank||row.bank==='bca')&&<Panel title="Tinjau notifikasi" description="Hanya transaksi yang tersimpan masuk ke saldo dan laporan.">
        <BcaReviewList data={data} items={data.notices.filter(row=>!row.bank||row.bank==='bca')} busy={remote.blocked} save={save}/>
      </Panel>}
      {account&&<>
        <div className="bca-account-strip">
          <Landmark size={20} aria-hidden="true"/>
          <div><strong>{account.name}</strong><small>{t(data.mode==='auto'?'Catat otomatis':'Tinjau dulu')}</small></div>
          <button type="button" className="quiet" aria-expanded={showSettings} aria-controls="bca-account-settings"
            onClick={()=>setShowSettings(old=>!old)}>{t(showSettings?'Tutup pengaturan':'Ubah pengaturan')}</button>
        </div>
        <div id="bca-account-settings" hidden={!showSettings}>{showSettings&&<Panel title="Pengaturan pencatatan">{settings}</Panel>}</div>
      </>}
      <FormatTest {...{request,space:session.space}}/>
      <p className="bca-footnote">{t('Riwayat otomatis mengikuti notifikasi yang dikirim BCA. Cocokkan sesekali dengan mutasi rekening.')}</p>
    </>}
  </div>;
}
