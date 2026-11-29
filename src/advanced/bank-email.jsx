import {useRef,useState} from 'react';
import {ArrowRight,Check,FlaskConical,Landmark,Settings2} from 'lucide-react';
import {EMAIL_BANKS} from '../../domain/email-banks.js';
import {useCopy} from '../i18n.jsx';
import {bcaTime} from '../bca-evidence.jsx';
import {useFinance,useVisibleFinanceRefresh} from '../daily/use-finance.js';
import {Choice,NamedForm,PreviewButton} from '../preview/shared.jsx';
import {EmailSource} from './email-source.jsx';
import {ChoicePills,Details,Heading,Panel,RequestNotice,Skeleton} from '../ui.jsx';
import {CheckDelivery,CopySetting,FirstDelivery,GuideLink,GuideSteps} from './bca-setup.jsx';
import {BcaReviewList,NoticeAmount,announceNoticeChange,bcaReasons} from './bca-review.jsx';
import './bca.css';

// Jago, Mandiri and SeaBank share the BCA endpoint and forwarding address; the sender's domain decides the account.
const endpoint='/api/bca';
const gmailSettings='https://mail.google.com/mail/#settings/fwdandpop';
// What differs per bank: how its app turns email on, what it leaves out, and how to recognise its account by name.
const guides={
  jago:{named:/\bjago\b/i,senderLabel:'Pengirim Jago',
    enable:'Di aplikasi Jago, nyalakan notifikasi email untuk transaksi. Jago mengirimnya dari alamat di bawah.',
    filter:'Email promosi Jago datang dari alamat lain, jadi tidak ikut diteruskan. Email keamanan dan perpindahan antar kantong diabaikan Coinoy.',
    hint:'Jago tidak menyebut nama toko untuk transaksi kartu debit, jadi transaksi kartu debit selalu ditinjau dulu sebelum dicatat.'},
  mandiri:{named:/\bmandiri\b|\blivin/i,senderLabel:'Domain pengirim Mandiri',
    enable:"Di Livin' by Mandiri, pastikan alamat email di profilmu sudah terdaftar dan terverifikasi. Livin' mengirim bukti transaksi ke email itu untuk transaksi yang kamu lakukan di aplikasi.",
    filter:'Isi From (Dari) dengan domain di bawah supaya semua alamat pengirim bank ini ikut. Email promosi yang ikut diteruskan dikenali dan diabaikan Coinoy.',
    hint:"Livin' mengirim bukti untuk transaksi yang kamu lakukan di aplikasinya. Uang masuk dan transaksi kartu bisa tidak dikirim lewat email, jadi cocokkan sesekali dengan mutasi."},
  seabank:{named:/\bsea ?bank\b/i,senderLabel:'Domain pengirim SeaBank',
    enable:'Di aplikasi SeaBank, pastikan alamat emailmu sudah terverifikasi dan notifikasi transaksi lewat email aktif.',
    filter:'Isi From (Dari) dengan domain di bawah supaya semua alamat pengirim bank ini ikut. Email promosi yang ikut diteruskan dikenali dan diabaikan Coinoy.',
    hint:'SeaBank hanya mengirim email untuk transaksi tertentu di atas batas yang mereka tentukan, jadi transaksi kecil bisa tidak muncul.'},
};

function AccountPicker({bank,data,busy,save}) {
  const {t}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const current=data.banks?.[bank]?.account??'';
  const taken=new Set([data.account,...Object.entries(data.banks??{}).filter(([id])=>id!==bank).map(([,row])=>row.account)].filter(Boolean));
  const banks=data.accounts.filter(row=>row.bank&&!taken.has(row.id));
  const named=banks.filter(row=>guides[bank].named.test(row.name));
  const [account,setAccount]=useState(current||(named.length===1?named[0].id:banks.length===1?banks[0].id:''));
  if(!banks.length)return <div className="bca-empty"><Landmark size={20} aria-hidden="true"/>
    <p>{t('Buat rekening bank dalam rupiah untuk menampung transaksi dari {bank}.',{bank:name})}</p>
    <a className="btn primary" href={`#harian/rekening?lanjut=${bank}`}>{t('Tambah rekening bank')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  // Once chosen, the account stays fixed while connected, as on the BCA page.
  if(current)return <div className="bca-setting-field">
    <Choice label="Masuk ke rekening mana?" value={current} disabled onChange={()=>{}}
      placeholder="Pilih rekening" items={data.accounts.filter(row=>row.id===current).map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
    <small className="muted">{t('Putuskan setiap jalur yang aktif untuk mengganti rekening.')}</small>
  </div>;
  return <>
    <Choice label="Masuk ke rekening mana?" value={account} disabled={busy} onChange={setAccount}
      placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
    <div className="preview-actions">
      <button type="button" className="btn primary" disabled={busy||!account||account===current}
        onClick={()=>void save({type:'bank-configure',bank,account})}>{t('Simpan rekening {bank}',{bank:name})}</button>
    </div>
  </>;
}

// The same recording settings as BCA: which account receives the bank's transactions, and review first or record
// automatically. Unclear notices (no payee, no bank time, a transfer to someone else) still wait for review.
function BankSettings({bank,data,busy,save}) {
  const {t}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const route=data.banks[bank];
  const taken=new Set([data.account,...Object.entries(data.banks).filter(([id])=>id!==bank).map(([,row])=>row.account)].filter(Boolean));
  const banks=data.accounts.filter(row=>row.bank&&!taken.has(row.id));
  const [mode,setMode]=useState(route.mode);
  const [ending,setEnding]=useState(route.ending??'');
  const changed=mode!==route.mode||ending!==(route.ending??'');
  // As on the BCA page, the account stays fixed while the connection is active; disconnect to choose another.
  return <NamedForm className="bca-account-form" onSubmit={()=>save({type:'bank-configure',bank,account:route.account,mode,ending})}>
    <div className="bca-setting-field">
      <Choice label="Masuk ke rekening mana?" value={route.account} disabled onChange={()=>{}}
        placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
      <small className="muted">{t('Putuskan setiap jalur yang aktif untuk mengganti rekening.')}</small>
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
    <div className="preview-actions"><PreviewButton disabled={!changed||(ending.length>0&&ending.length!==4)} busy={busy}>
      {t('Simpan pengaturan {bank}',{bank:name})}
    </PreviewButton></div>
  </NamedForm>;
}

function BankConnection({bank,busy,save}) {
  const {t}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const [confirm,setConfirm]=useState(false);
  return <Details title="Kelola sambungan email" icon={Settings2} className="bca-advanced">
    <div className="bca-controls">
      {confirm&&<p>{t('Email {bank} yang masuk setelah ini diabaikan. Transaksi yang sudah dicatat tetap ada, dan email bank lain tetap berjalan.',{bank:name})}</p>}
      <div className="preview-actions">
        <button type="button" className="quiet negative" disabled={busy} onClick={async()=>{
          if(!confirm){setConfirm(true);return;}
          if(await save({type:'bank-disconnect',bank}))setConfirm(false);
        }}>{t(confirm?'Ya, putuskan':'Putuskan sambungan')}</button>
        {confirm&&<button type="button" className="quiet" onClick={()=>setConfirm(false)}>{t('Batal')}</button>}
      </div>
    </div>
  </Details>;
}

// Paste one real email before relying on the route: shows exactly what Coinoy reads from it, without saving anything.
// Paste or drop one real email. A layout Coinoy does not know yet is read once by AI, which proposes a format; "Pakai
// format ini" keeps it so the engine reads the same layout from then on, without AI.
function FormatCheck({bank,request,space,save,learned=0,blocked=false}) {
  const {t,locale}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const [text,setText]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(null),[busy,setBusy]=useState(false);
  const [kept,setKept]=useState(false);
  async function run(value=text) {
    setBusy(true);setResult(null);setError(null);setKept(false);
    try {setResult((await request(endpoint,space,{method:'POST',body:{type:'preview',bank,text:value}})).preview);}
    catch(failure) {setError(failure);}
    finally {setBusy(false);}
  }
  const row=result?.transaction;
  return <Details title="Cek format email" description="Pilih screenshot atau tempel satu email transaksi. Format yang belum dikenal bisa dipelajari sekali." icon={FlaskConical} className="bca-format-test">
    {learned>0&&<p className="bca-field-hint">{t('{n} format email {bank} sudah dipelajari dan dibaca otomatis.',{n:learned,bank:name})}</p>}
    <EmailSource value={text} onChange={setText} busy={busy} onText={value=>void run(value)}/>
    <div className="preview-actions"><button type="button" className="btn secondary" disabled={busy||!text.trim()} onClick={()=>void run()}>
      {t(busy?'Mengecek…':'Cek format')}</button></div>
    {error&&<RequestNotice error={error}/>}
    {row&&<div className="bca-test-result" role="status">
      <div className="bca-review-heading"><strong>{row.party||t('Jumlah terbaca')}</strong><NoticeAmount item={row}/></div>
      <p>{[t(row.kind==='income'?'Pemasukan':'Pengeluaran'),row.method,bcaTime(row.occurredAt,locale)].filter(Boolean).join(' · ')}</p>
      <small>{t(kept?'Format tersimpan. Email {bank} berikutnya dengan format ini dibaca otomatis tanpa AI.':
        row.reader==='ai'&&result.format?'Format baru. Kalau jumlah, tanggal, dan pihaknya sudah benar, simpan formatnya supaya email sejenis dibaca otomatis.':
        row.reader==='ai'?'Isinya terbaca, tapi formatnya belum bisa dipelajari dari email ini. Coba email transaksi lain dari bank yang sama.':
        row.reader==='format'?'Terbaca dengan format yang sudah dipelajari. Riwayat transaksi tidak berubah.':
        'Format ini terbaca. Riwayat transaksi tidak berubah.',{bank:name})}</small>
      {row.reader==='ai'&&result.format&&!kept&&<div className="preview-actions">
        <button type="button" className="btn primary" disabled={blocked} onClick={async()=>{
          if(await save({type:'format-save',bank,text,format:result.format}))setKept(true);
        }}>{t('Pakai format ini')}</button>
      </div>}
    </div>}
    {result&&!row&&<p className="bca-test-result" role="status">{t(result.status==='ignored'?
      'Email ini dianggap bukan transaksi, jadi akan diabaikan.':bcaReasons[result.reason]??bcaReasons.format)}</p>}
  </Details>;
}

function Guide({bank,data,busy,save,check}) {
  const {t}=useCopy();
  const {name,app,filter}=EMAIL_BANKS[bank], guide=guides[bank];
  const address=data.emailAddress;
  const route=data.banks?.[bank]??{account:'',last:''};
  const chosen=Boolean(route.account);
  const delivery=<FirstDelivery last={route.last} enabled={Boolean(address&&chosen)} {...{busy,check}}/>;
  const steps=[
    {title:t('Pilih rekening {bank} di Coinoy',{bank:name}),ready:chosen,body:<AccountPicker {...{bank,data,busy,save}} key={route.account}/>},
    {title:t('Nyalakan email transaksi di {app}',{app}),body:<>
      <p>{t(guide.enable)}</p>
      <CopySetting label={guide.senderLabel} value={filter}/>
    </>},
    {title:'Pakai alamat Coinoy di Gmail',next:'Alamat sudah siap',ready:Boolean(address),body:address?<>
      <p>{t('Alamat ini sama dengan alamat untuk email bank lain di Coinoy. Kalau sudah ditambahkan dan dikonfirmasi di Gmail, lanjut ke langkah berikutnya.')}</p>
      <CopySetting label="Alamat Coinoy" value={address}/>
      <Details title="Belum pernah menambahkan alamat ini di Gmail?" className="bca-step-help">
        <p>{t('Buka pengaturan Gmail di komputer. Di bagian Penerusan, klik Tambahkan alamat penerusan, tempel alamat tadi, lalu ikuti langkahnya. Tautan konfirmasi dari Gmail akan muncul di sini.')}</p>
        <GuideLink href={gmailSettings} label="Buka pengaturan Gmail"/>
        {data.verification?<GuideLink href={data.verification} label="Buka konfirmasi Gmail"/>:
          <CheckDelivery label="Cek tautan konfirmasi" {...{busy,check}}/>}
      </Details>
    </>:<>
      <p>{t(chosen?'Coinoy akan membuat alamat khusus untuk menerima email transaksi kamu.':'Pilih rekening untuk bank ini dulu.')}</p>
      {chosen&&data.nativeEmail&&<button type="button" className="btn primary" disabled={busy}
        onClick={()=>void save({type:'bank-address',bank})}>{t('Buat alamat Coinoy')}</button>}
    </>},
    {title:t('Teruskan email transaksi {bank}',{bank:name}),next:'Filter sudah dibuat',ready:Boolean(address),body:<>
      <GuideLink href={'https://mail.google.com/mail/#search/from%3A'+encodeURIComponent(filter)} label={t('Cari email {bank} di Gmail',{bank:name})}/>
      <ol className="bca-gmail-instructions">
        <li><p>{t('Di Gmail pada komputer, buka opsi penelusuran di kotak pencarian. Isi From (Dari) dengan {sender}, kosongkan kolom lain, lalu klik Create filter (Buat filter).',{sender:filter})}</p></li>
        <li><p>{t('Centang Forward it to (Teruskan), pilih alamat Coinoy, lalu klik Create filter lagi.')}</p></li>
      </ol>
      <p>{t(guide.filter)}</p>
    </>},
    {title:'Cek kiriman pertama',body:delivery},
  ];
  const initial=!chosen?0:!address?2:route.last?4:3;
  const label=t('Langkah menyambungkan {bank}',{bank:name});
  const target=data.accounts.find(row=>row.id===route.account)?.name;
  // Like BCA: once mail has arrived, the delivery status leads and the guide folds away.
  return <Panel title={t('Sambungkan email {bank}',{bank:name})} className="bca-setup">
    <p className="bca-source-hint">{t(guide.hint)}</p>
    {target&&<p className="bca-destination"><Landmark size={16} aria-hidden="true"/>{t('Masuk ke {name}',{name:target})}</p>}
    <div className="bca-channel">
      {route.last&&address?<>
        {delivery}
        <Details title="Buka kembali panduan" className="bca-step-help"><GuideSteps steps={steps} label={label}/></Details>
      </>:<GuideSteps key={`${chosen}/${Boolean(address)}`} steps={steps} initialStep={initial} label={label}/>}
      {chosen&&<BankConnection {...{bank,busy,save}}/>}
    </div>
  </Panel>;
}

export function BankEmailWorkspace({bank,request,session,embedded=false,onChange}) {
  const {t}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const remote=useFinance(request,endpoint,session.space);
  const {data}=remote;
  const [message,setMessage]=useState('');
  const [showSettings,setShowSettings]=useState(false);
  const latest=useRef('');
  const route=data?.banks?.[bank];
  useVisibleFinanceRefresh(remote.refresh,Boolean(route?.account&&!remote.error));
  async function save(values) {
    setMessage('');latest.current=values.type;
    const settings=values.type==='bank-configure'&&values.mode!==undefined;
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    if(response)onChange?.();
    if(response&&settings)setShowSettings(false);
    if(response&&values.type==='format-save')return true;
    if(response)setMessage(({'bank-configure':settings?t('Pengaturan {bank} tersimpan.',{bank:name}):t('Rekening {bank} tersimpan.',{bank:name}),
      'bank-address':t('Alamat Coinoy siap.'),'bank-disconnect':t('Sambungan {bank} diputus.',{bank:name}),approve:t('Transaksi tersimpan.'),
      dismiss:t('Notifikasi diabaikan.'),reread:t('Notifikasi terbaca. Periksa sarannya, lalu simpan.')})[latest.current]??'');
    if(response&&['approve','dismiss','reread'].includes(values.type))announceNoticeChange();
    return Boolean(response);
  }
  const notices=data?.notices.filter(row=>row.bank===bank)??[];
  const account=data?.accounts.find(row=>row.id===route?.account);
  const id=`${bank}-account-settings`;
  // Inside "Notifikasi bank" the page heading and bank picker come from the parent.
  return <div className={embedded?'bank-source-detail':'preview-workspace bca-workspace'}>
    {!embedded&&<Heading title={t('Notifikasi {bank}',{bank:name})} description={t('Ambil transaksi dari email {bank} dan catat di rekening {bank}.',{bank:name})}
      actions={<a className="btn secondary" href={account?`#harian/mutasi?rekening=${encodeURIComponent(account.id)}`:'#harian/mutasi'}>
        {t('Lihat transaksi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>}
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label={t('Memuat pengaturan {bank}',{bank:name})}/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{message}</p>}
    {data&&<>
      <Guide {...{bank,data,save}} busy={remote.blocked} check={remote.load}/>
      {notices.length>0&&<Panel title="Tinjau notifikasi" description="Hanya transaksi yang tersimpan masuk ke saldo dan laporan.">
        <BcaReviewList data={data} items={notices} busy={remote.blocked} save={save}/>
      </Panel>}
      {account&&<>
        <div className="bca-account-strip">
          <Landmark size={20} aria-hidden="true"/>
          <div><strong>{account.name}</strong><small>{t(route.mode==='auto'?'Catat otomatis':'Tinjau dulu')}</small></div>
          <button type="button" className="quiet" aria-expanded={showSettings} aria-controls={id}
            onClick={()=>setShowSettings(old=>!old)}>{t(showSettings?'Tutup pengaturan':'Ubah pengaturan')}</button>
        </div>
        <div id={id} hidden={!showSettings}>{showSettings&&<Panel title="Pengaturan pencatatan">
          <BankSettings key={`${route.account}/${route.mode}/${route.ending}`} {...{bank,data,save}} busy={remote.blocked}/>
        </Panel>}</div>
      </>}
      <FormatCheck {...{bank,request,save}} space={session.space} learned={route?.formats??0} blocked={remote.blocked}/>
      <p className="bca-footnote">{t('Riwayat otomatis mengikuti email yang dikirim {bank}. Cocokkan sesekali dengan mutasi rekening.',{bank:name})}</p>
    </>}
  </div>;
}
