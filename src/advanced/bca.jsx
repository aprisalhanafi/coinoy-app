import {useRef,useState} from 'react';
import {ArrowRight,Bell,Check,Clipboard,FlaskConical,Landmark,Mail,Smartphone} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {BcaEvidence,bcaTime} from '../bca-evidence.jsx';
import {useFinance,useVisibleFinanceRefresh} from '../daily/use-finance.js';
import {Choice,LedgerCategory,NamedForm,PreviewButton,TextArea} from '../preview/shared.jsx';
import {ChoicePills,Details,Heading,Notice,Panel,RequestNotice,Skeleton} from '../ui.jsx';
import './bca.css';

const endpoint='/api/bca';
const demo='Pembayaran QRIS Rp 28.000,00 di KOPI KENANGAN TEBET pada 27/11/2026 12:34:08';
const channelMeta=[['MOBILE_PUSH','Notifikasi Android',Smartphone],['EMAIL','Email myBCA',Mail]];
const reasons={
  format:'Format notifikasi belum dikenali.',
  direction:'Belum kelihatan apakah uangnya masuk atau keluar.',
  amount:'Jumlah transaksi tidak bisa dipastikan dari notifikasi.',
  time:'Tanggal atau jam transaksi tidak terbaca.',
  details:'Notifikasi belum memuat tanggal transaksi atau nama pihak lain.',
  reference_conflict:'Nomor referensi yang sama sudah ada dengan jumlah atau arah yang berbeda. Cocokkan di BCA sebelum mencatat.',
  possible_duplicate:'Ada transaksi yang mirip. Buka riwayat sebelum mencatat lagi.',
  possible_manual_match:'Ada catatan manual yang mirip di rekening ini. Abaikan jika sudah tercatat.',
  account:'Rekening tujuan tidak tersedia. Periksa rekening di Harian.',
  opening_date:'Tanggal transaksi sebelum tanggal saldo awal rekening. Cocokkan saldo awal agar jumlahnya tidak dihitung dua kali.',
  opening_day:'Transaksi ini terjadi di hari saldo awal sebelum jalur diatur. Abaikan jika jumlahnya sudah masuk ke saldo awal.',
  future_date:'Tanggal transaksi masih di masa depan.',
  fractional:'Jumlah mencakup pecahan rupiah. Harian menyimpan jumlah dalam rupiah bulat.',
  capacity:'Riwayat penuh. Ekspor catatan sebelum mengosongkan ruang.',
  account_unconfirmed:'Empat digit rekening tidak terlihat. Cocokkan rekeningnya sebelum menyimpan.',
  transaction_time:'Tanggal notifikasi dan transaksi berjauhan. Cocokkan dengan catatan BCA.',
  movement:'Kalau ini pindah antar-rekening milikmu, pilih rekening tujuan agar tidak dihitung sebagai belanja.',
  manual_review:'Periksa jumlah dan kategori sebelum dicatat.',
};
const cannotBook=new Set(['reference_conflict','account','opening_date','future_date','fractional','capacity']);

function AccountSettings({data,busy,save}) {
  const {t}=useCopy();
  const banks=data.accounts.filter(row=>row.bank);
  const [account,setAccount]=useState(data.account||(banks.length===1?banks[0].id:''));
  const [mode,setMode]=useState(data.mode);
  const [ending,setEnding]=useState(data.ending);
  const locked=Object.values(data.channels).some(row=>row.enabled);
  const changed=account!==data.account||mode!==data.mode||ending!==data.ending;
  if(!banks.length)return <div className="bca-empty"><Landmark size={20} aria-hidden="true"/>
    <p>{t('Buat rekening bank dalam rupiah untuk menampung transaksi dari BCA.')}</p>
    <a className="btn primary" href="#harian/rekening?lanjut=bca">{t('Tambah rekening bank')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  return <NamedForm className="bca-account-form" onSubmit={()=>save({type:'configure',account,mode,ending})}>
    <div className="bca-setting-field">
      <Choice label="Masuk ke rekening mana?" value={account} disabled={locked||busy} onChange={setAccount}
        items={[{value:'',label:'Pilih rekening'},...banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))]}/>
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

function CopyValue({label,value,secret=false}) {
  const {t}=useCopy();
  const [state,setState]=useState('ready');
  const [visible,setVisible]=useState(!secret);
  return <div className="bca-copy-row">
    <div><strong>{t(label)}</strong>{visible&&<code>{value}</code>}</div>
    {secret&&<button type="button" className="quiet" onClick={()=>setVisible(old=>!old)}>{t(visible?'Sembunyikan':'Tampilkan')}</button>}
    <button type="button" className="quiet" aria-label={t('Salin {name}',{name:t(label)})} onClick={async()=>{
      try {await navigator.clipboard.writeText(value);setState('copied');}
      catch {setVisible(true);setState('failed');}
    }}><Clipboard size={15} aria-hidden="true"/>{t('Salin')}</button>
    {state!=='ready'&&<small className="bca-copy-note" role="status">{t(state==='copied'?'Tersalin.':'Clipboard tidak bisa diakses. Salin dari teks yang tampil.')}</small>}
  </div>;
}

function Channel({channel,data,credential,busy,save,target}) {
  const {t,locale}=useCopy();
  const [confirm,setConfirm]=useState('');
  const android=channel==='MOBILE_PUSH';
  const {enabled,last}=data.channels[channel];
  const address=credential?.address??data.emailAddress;
  async function change(type) {
    if(enabled&&confirm!==type){setConfirm(type);return;}
    if(await save({type,channel}))setConfirm('');
  }
  return <div className="bca-channel bca-activation">
    {enabled&&<p className="bca-connection-line" role="status"><Bell size={16} aria-hidden="true"/>
      {last?t('Terakhir diterima {time}',{time:bcaTime(last,locale)}):t('Menunggu notifikasi pertama dari jalur ini.')}</p>}
    {android&&enabled?<>
      <ol className="bca-steps">
        <li><a href="https://www.bca.co.id/id/informasi/edukatips/2026/06/19/14/11/langkah-mudah-mengatur-notifikasi-di-bca-mobile" target="_blank" rel="noreferrer">
          {t('Aktifkan notifikasi transaksi BCA mobile')}</a>{' '}{t('dan cek detailnya tampil di panel notifikasi Android.')}</li>
        <li>{t('Izinkan akses notifikasi di MacroDroid, lalu pilih Notification Received khusus BCA. Teruskan transaksi selesai yang memuat nominal. Kecualikan OTP dan kode akses.')}</li>
        <li>{t('Pilih HTTP Request (POST) dan gunakan teks notifikasi sebagai isi. Salin pengaturan koneksinya di bawah.')}</li>
      </ol>
    </>:!android&&address?<ol className="bca-steps">
      <li><a href="https://www.bca.co.id/id/informasi/edukatips/2026/04/15/09/53/mudahnya-mengatur-notifikasi-transaksi-email-di-mybca" target="_blank" rel="noreferrer">
        {t('Aktifkan email transaksi di myBCA')}</a>.</li>
      <li>{t('Tambahkan alamat Coinoy ini sebagai alamat penerusan di Gmail yang menerima notifikasi.')}
        <CopyValue label="Alamat penerusan" value={address} secret/>
        <a href="https://mail.google.com/mail/#settings/fwdandpop" target="_blank" rel="noreferrer">{t('Buka pengaturan penerusan Gmail')}</a>
      </li>
      <li>{t('Jika Gmail meminta konfirmasi, buka tautannya dari Coinoy. Lanjutkan dengan filter khusus email transaksi BCA.')}{' '}
        <a href="https://support.google.com/mail/answer/6579" target="_blank" rel="noreferrer">{t('Cara membuat filter Gmail')}</a></li>
    </ol>:null}
    {!android&&data.verification&&<div className="check-actions">
      <a className="btn primary" href={data.verification} target="_blank" rel="noreferrer">{t('Buka konfirmasi Gmail')}</a>
      <button className="quiet" type="button" disabled={busy} onClick={()=>void save({type:'clear-verification'})}>{t('Sudah dikonfirmasi')}</button>
    </div>}
    {!android&&!data.nativeEmail&&<p>{t('Alamat penerusan langsung sedang belum tersedia di lingkungan ini. Jalur Android bisa dipakai sekarang.')}</p>}
    {credential?.key&&<div className="bca-credentials">
      <CopyValue label="URL webhook" value={location.origin+credential.path}/>
      <CopyValue label="Authorization" value={'Bearer '+credential.key} secret/>
      {android&&<>
        <CopyValue label="Content-Type" value="text/plain"/>
        <CopyValue label="X-Coinoy-App-Package" value="com.bca"/>
        <p className="muted small">{t('Untuk aplikasi myBCA, pakai nama paket com.bca.mybca.omni.android.')}</p>
      </>}
      <button type="button" className="quiet" onClick={()=>void save({type:'hide-credential'})}>{t('Selesai menyalin')}</button>
    </div>}
    {!android&&!data.nativeEmail&&<Details title="Penerus email yang sudah kamu kelola">
      <p>{t('Gunakan penerus yang memverifikasi pengirim BCA dan mengirim data transaksi lewat webhook.')}</p>
      {!enabled&&<button type="button" className="btn secondary" disabled={busy||!target}
        onClick={()=>void save({type:'start',account:target,channel,relay:true})}>
        {t('Buat kunci penerus email')}</button>}
    </Details>}
    {enabled&&<div className="preview-actions">
      {(android||!address)&&!credential?.key&&<button type="button" className="quiet" disabled={busy} onClick={()=>void change('enable')}>
        {t(confirm==='enable'?'Konfirmasi buat ulang':'Buat ulang kunci')}</button>}
      <button type="button" className="quiet negative" disabled={busy} onClick={()=>void change('disable')}>
        {t(confirm==='disable'?'Konfirmasi putuskan':'Putuskan jalur')}</button>
      {confirm&&<button type="button" className="quiet" onClick={()=>setConfirm('')}>{t('Batal')}</button>}
    </div>}
  </div>;
}

function BcaSetup({data,busy,save,credential}) {
  const {t}=useCopy();
  const banks=data.accounts.filter(row=>row.bank);
  const named=banks.filter(row=>/\bbca\b/i.test(row.name)||/\bmybca\b/i.test(row.name));
  const [target,setTarget]=useState(data.account||(named.length===1?named[0].id:''));
  const [channel,setChannel]=useState(data.channels.EMAIL.enabled&&!data.channels.MOBILE_PUSH.enabled?'EMAIL':'MOBILE_PUSH');
  const android=channel==='MOBILE_PUSH';
  const enabled=data.channels[channel].enabled;
  return <Panel title="Sambungkan notifikasi" description="Pilih sumber dan rekening tujuan. Mulai dengan meninjau transaksi pertama.">
    <ChoicePills label="Sumber notifikasi" value={channel} onChange={setChannel}
      items={channelMeta.map(([value,label,Icon])=>({value,label,Icon}))}/>
    {data.account?<p className="muted small">{t('Masuk ke {name}',{name:data.accounts.find(row=>row.id===data.account)?.name??t('Rekening')})}</p>:<>
      {banks.length>0&&<Choice label="Rekening tujuan" value={target} onChange={setTarget} disabled={busy}
        items={[{value:'',label:'Pilih rekening',Icon:Landmark},...banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))]}/>}
      {!named.length&&<a href="#harian/rekening?lanjut=bca" className={banks.length?'quiet':'btn primary'}>
        {t('Siapkan rekening BCA')} <ArrowRight size={16} aria-hidden="true"/></a>}
    </>}
    {!enabled&&(data.account||target)&&(android||data.nativeEmail)&&<button type="button" className="btn primary" disabled={busy}
      onClick={()=>void save({type:'start',account:data.account||target,channel})}>
      {t(android?'Siapkan sambungan Android':'Buat alamat penerusan')} <ArrowRight size={16} aria-hidden="true"/></button>}
    {android&&!enabled&&<p className="muted small">{t('Butuh HP Android dan izin notifikasi untuk aplikasi penerus. Pengguna iPhone bisa memakai email myBCA.')}</p>}
    <Channel key={channel} {...{data,busy,save,channel}} target={data.account||target} credential={credential?.channel===channel?credential:null}/>
  </Panel>;
}

function NoticeAmount({item}) {
  const {prefix,decimal}=useCopy();
  return <strong className="bca-entry-amount">
    {item.kind==='income'?'+':'−'}{prefix} {decimal(item.amountMinor/100)}
  </strong>;
}

function ReviewNotice({item,data,busy,save}) {
  const {t,locale}=useCopy();
  const [expanded,setExpanded]=useState(false);
  const [category,setCategory]=useState('');
  const [destination,setDestination]=useState('');
  const unreadable=item.status==='unreadable';
  const reason=reasons[item.reason];
  const target=data.accounts.find(row=>row.id===item.account);
  const bookable=!unreadable&&!cannotBook.has(item.reason);
  const moved=item.amountMinor&&item.kind==='expense'&&['ATM','Transfer','BI-FAST','m-Transfer'].includes(item.method);
  const alternatives=data.accounts.filter(row=>row.id!==item.account&&row.currency==='IDR'&&
    (!row.openingDate||row.openingDate<=item.date));
  const label=item.party||t(unreadable?'Notifikasi belum terbaca':item.kind==='income'?'Pemasukan BCA':'Pengeluaran BCA');
  return <li className="bca-review-item">
    <div className="bca-review-heading">
      <div><strong>{label}</strong><small>{bcaTime(item.occurredAt,locale)}{target&&` · ${target.name}`}</small></div>
      {item.amountMinor&&<NoticeAmount item={item}/>}
    </div>
    <BcaEvidence bank={item}/>
    {reason&&<p>{t(reason)}</p>}
    {bookable&&expanded&&<div className="bca-review-fields preview-fields">
      {moved&&alternatives.length>0&&<Choice label="Pindah ke rekening sendiri?" value={destination} onChange={setDestination} items={[
        {value:'',label:'Catat sebagai pengeluaran'},...alternatives.map(row=>({value:row.id,label:row.name,Icon:Landmark}))]}/>}
      {!destination&&<LedgerCategory ledger={data} value={category||item.category} onChange={setCategory}/>}
    </div>}
    <div className="preview-actions">
      {bookable&&<button type="button" className={expanded?'btn primary':'btn secondary'} disabled={busy} onClick={()=>{
        if(!expanded)setExpanded(true);
        else void save({type:'approve',id:item.id,category:category||undefined,destination:destination||undefined});
      }}>{t(expanded?'Simpan transaksi':'Tinjau transaksi')}</button>}
      {expanded&&<button type="button" className="quiet" onClick={()=>setExpanded(false)}>{t('Batal')}</button>}
      <button type="button" className="quiet" disabled={busy} onClick={()=>void save({type:'dismiss',id:item.id})}>{t('Abaikan')}</button>
      {!unreadable&&['possible_duplicate','possible_manual_match','reference_conflict'].includes(item.reason)&&
        <a className="quiet" href="#harian/mutasi">{t('Lihat riwayat transaksi')}</a>}
    </div>
  </li>;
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
  return <Details title="Uji format notifikasi" description="Cek contoh sebelum menghubungkan perangkat." icon={FlaskConical} className="bca-format-test">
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

export function BcaWorkspace({session,request}) {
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
    setMessage(({configure:'Pengaturan BCA tersimpan.',start:'Sambungan siap diatur di perangkat atau email.',enable:'Kunci jalur siap disalin.',disable:'Jalur diputuskan.',
      approve:'Transaksi tersimpan.',dismiss:'Notifikasi diabaikan.'})[type]??'');
  }
  async function save(values) {
    if(values.type==='hide-credential'){setCredential(null);return true;}
    setMessage('');latestAction.current=values.type;
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    complete(response);
    return Boolean(response);
  }
  const account=data?.accounts.find(row=>row.id===data.account);
  const settings=data&&<AccountSettings key={`${data.account}/${data.mode}/${data.ending}`} data={data} busy={remote.blocked} save={save}/>;
  return <div className="preview-workspace bca-workspace">
    <Heading title="Notifikasi BCA" description="Ambil transaksi dari notifikasi BCA dan catat di rekening tujuan."
      actions={<a className="btn secondary" href="#harian/mutasi">{t('Lihat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void (remote.retry?remote.retry().then(complete):remote.load())}>
        {t(remote.retry?'Coba lagi':'Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label="Memuat pengaturan BCA"/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{t(message)}</p>}
    {data&&<>
      <BcaSetup {...{data,save,credential}} busy={remote.blocked}/>
      {data.notices.length>0&&<Panel title="Tinjau notifikasi" description="Hanya transaksi yang tersimpan masuk ke saldo dan laporan.">
        <ul className="bca-review-list">{data.notices.map(item=><ReviewNotice key={item.id} {...{item,data,busy:remote.blocked,save}}/>)}</ul>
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
