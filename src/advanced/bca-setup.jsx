import {useId,useRef,useState} from 'react';
import {ArrowRight,CheckCircle2,ChevronDown,Clipboard,ExternalLink,Landmark,Mail,RefreshCw,Settings2,Smartphone} from 'lucide-react';
import {bcaTime} from '../bca-evidence.jsx';
import {useCopy} from '../i18n.jsx';
import {Choice} from '../preview/shared.jsx';
import {ChoicePills,Details,Panel} from '../ui.jsx';

const phoneGuide='https://www.bca.co.id/id/informasi/edukatips/2026/06/19/14/11/langkah-mudah-mengatur-notifikasi-di-bca-mobile';
const emailGuide='https://www.bca.co.id/id/informasi/edukatips/2026/04/15/09/53/mudahnya-mengatur-notifikasi-transaksi-email-di-mybca';
const gmailSettings='https://mail.google.com/mail/#settings/fwdandpop';
const gmailInbox='https://mail.google.com/mail/#inbox';
const macroDroid='https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid';
const sources=[{value:'MOBILE_PUSH',label:'Notifikasi HP',Icon:Smartphone},{value:'EMAIL',label:'Email myBCA',Icon:Mail}];

export function CopySetting({label,value,secret=false}) {
  const {t}=useCopy();
  const [visible,setVisible]=useState(!secret);
  const [feedback,setFeedback]=useState('');
  return <div className="bca-copy-row">
    <div><strong>{t(label)}</strong>{visible&&<code>{value}</code>}</div>
    {secret&&<button type="button" className="quiet" onClick={()=>setVisible(!visible)}>{t(visible?'Sembunyikan':'Tampilkan')}</button>}
    <button type="button" className="quiet" aria-label={t('Salin {name}',{name:t(label)})} onClick={async()=>{
      try {await navigator.clipboard.writeText(value);setFeedback('Tersalin.');}
      catch {setVisible(true);setFeedback('Salin dari teks yang tampil.');}
    }}><Clipboard size={15} aria-hidden="true"/>{t('Salin')}</button>
    {feedback&&<small role="status">{t(feedback)}</small>}
  </div>;
}

export function GuideLink({href,label,reference=false}) {
  const {t}=useCopy();
  return <a className={reference?'bca-reference-link':'btn secondary bca-external-link'} href={href} target="_blank" rel="noreferrer">
    {t(label)} <ExternalLink size={15} aria-hidden="true"/>
    <span className="visually-hidden"> ({t('dibuka di tab baru')})</span>
  </a>;
}

function GmailFilterGuide() {
  const {t}=useCopy();
  return <>
    <GuideLink href={gmailInbox} label="Buka kotak masuk Gmail"/>
    <ol className="bca-gmail-instructions">
      <li>
        <h4>{t('Buka pengaturan filter')}</h4>
        <p>{t('Di Gmail pada komputer, centang satu email transaksi myBCA di daftar pesan. Klik menu tiga titik (More) di baris tombol di atas daftar, lalu pilih Filter messages like these (Filter pesan seperti ini).')}</p>
      </li>
      <li>
        <h4>{t('Isi kolom di Gmail')}</h4>
        <dl className="bca-gmail-fields">
          <div>
            <dt>{t('From (Dari)')}</dt>
            <dd>{t('Pakai alamat email lengkap pengirim myBCA. Kalau Gmail sudah mengisinya, cocokkan dengan alamat pada detail pengirim email transaksi itu.')}</dd>
          </div>
          <div>
            <dt>{t('Subject (Subjek)')}</dt>
            <dd>
              <p>{t('Salin bagian judul yang berulang di email transaksi sejenis. Buang tanggal, nominal, dan nomor referensi.')}</p>
              <p>{t('Misalnya, jika judulnya “Notifikasi Transfer 28/11/2026”, cukup isi “Notifikasi Transfer”.')}</p>
            </dd>
          </div>
          <div>
            <dt>{t('Kolom lainnya')}</dt>
            <dd>{t('Untuk mulai, kosongkan To, Has the words, Doesn’t have, dan Size. Biarkan Has attachment dan Don’t include chats pada setelan awal.')}</dd>
          </div>
        </dl>
        <p>{t('Klik Search (Telusuri). Pastikan hasilnya hanya berisi transaksi myBCA yang ingin diteruskan. Jika ada OTP, promosi, atau aktivitas nontransaksi, persempit Subject atau isi Has the words dengan frasa yang berulang di isi email transaksi. Klik Search lagi.')}</p>
      </li>
      <li>
        <h4>{t('Pilih Coinoy sebagai tujuan')}</h4>
        <p>{t('Buka lagi opsi penelusuran di kotak pencarian. Periksa From dan Subject, lalu klik Create filter (Buat filter). Centang Forward it to (Teruskan), pilih alamat Coinoy dari langkah 2, lalu klik Create filter lagi untuk menyimpan.')}</p>
        <p>{t('Biarkan penerusan semua email mati. Jika alamat Coinoy belum muncul, selesaikan langkah 3 dan muat ulang Gmail.')}</p>
      </li>
    </ol>
    <GuideLink href="https://support.google.com/mail/answer/10957" label="Lihat cara membuat filter Gmail" reference/>
  </>;
}

export function CheckDelivery({label,busy,check}) {
  const {t}=useCopy();
  return <button type="button" className="btn secondary bca-check" disabled={busy} aria-busy={busy} onClick={()=>void check()}>
    <RefreshCw size={15} aria-hidden="true"/> {t(label)}
  </button>;
}

export function GuideSteps({steps,initialStep=0,label='Langkah menyambungkan BCA'}) {
  const {t}=useCopy();
  const id=useId();
  const headings=useRef([]);
  const [step,setStep]=useState(initialStep);
  function choose(index) {
    setStep(index);
    headings.current[index]?.focus();
  }
  return <ol className="bca-guide" aria-label={t(label)}>
    {steps.map(({title,body,next='Lanjut',ready=true},index)=><li key={title}>
      <h3><button type="button" ref={node=>{headings.current[index]=node;}} className="bca-step-heading"
        aria-expanded={index===step} aria-current={index===step?'step':undefined} aria-controls={id+'-'+index} onClick={()=>choose(index)}>
        <span className="bca-step-number" aria-hidden="true">{index+1}</span>
        <span>{t(title)}</span><ChevronDown size={16} aria-hidden="true"/>
      </button></h3>
      <div id={id+'-'+index} className="bca-step-body" hidden={index!==step}>
        {index===step&&body}
        {index===step&&ready&&index<steps.length-1&&<div className="bca-step-footer">
          <button type="button" className="btn primary bca-next" onClick={()=>choose(index+1)}>
            {t(next)} <ArrowRight size={15} aria-hidden="true"/>
          </button>
        </div>}
      </div>
    </li>)}
  </ol>;
}

export function FirstDelivery({last,busy,check,enabled}) {
  const {t,locale}=useCopy();
  if(last)return <p className="bca-received" role="status"><CheckCircle2 size={18} aria-hidden="true"/>
    {t('Kiriman terakhir diterima {time}',{time:bcaTime(last,locale)})}</p>;
  return <>
    <p role="status">{t(busy?'Mengecek kiriman…':enabled?'Belum ada kiriman dari sumber ini. Tunggu pemberitahuan dari transaksi berikutnya yang memang kamu lakukan.':
      'Selesaikan langkah di atas dulu. Coinoy akan menampilkan kiriman pertama di sini.')}</p>
    {enabled&&<CheckDelivery label="Cek kiriman" {...{busy,check}}/>}
    {enabled&&<Details title="Belum muncul?" className="bca-step-help">
      <p>{t('Periksa apakah pemberitahuan transaksi terlihat di HP atau inbox yang kamu pilih. Kembali ke langkah sebelumnya untuk memeriksa pengaturannya.')}</p>
    </Details>}
  </>;
}

function ConnectionControls({channel,current,credential,busy,save}) {
  const {t}=useCopy();
  const [confirm,setConfirm]=useState(null);
  const phone=channel==='MOBILE_PUSH';
  if(!current.enabled)return null;
  async function change(type) {
    if(confirm!==type){setConfirm(type);return;}
    if(await save({type,channel}))setConfirm(null);
  }
  return <Details title={phone?'Pengaturan lanjutan':'Kelola sambungan email'} icon={Settings2} className="bca-advanced">
    <div className="bca-controls">
      {confirm==='enable'&&<p>{t('Kode lama akan berhenti bekerja. Pasang kode baru di aplikasi penerus.')}</p>}
      {confirm==='disable'&&<p>{t('Kiriman baru dari sumber ini akan berhenti. Catatan yang sudah disimpan tetap ada.')}</p>}
      <div className="preview-actions">
        {phone&&!credential?.key&&confirm!=='disable'&&<button type="button" className="quiet" disabled={busy} onClick={()=>void change('enable')}>
          {t(confirm==='enable'?'Ganti kode sambungan':'Ganti kode')}</button>}
        {confirm!=='enable'&&<button type="button" className="quiet negative" disabled={busy} onClick={()=>void change('disable')}>
          {t(confirm==='disable'?'Ya, putuskan':'Putuskan sambungan')}</button>}
        {confirm&&<button type="button" className="quiet" onClick={()=>setConfirm(null)}>{t('Batal')}</button>}
      </div>
    </div>
  </Details>;
}

function PhoneSettings({credential}) {
  const {t}=useCopy();
  return <>
    <p>{t('Di MacroDroid, buka Tindakan, cari HTTP Request, lalu pilih POST. Salin alamat Coinoy ke kolom URL.')}</p>
    <div className="bca-credentials">
      <CopySetting label="Alamat tujuan (URL)" value={location.origin+credential.path}/>
      <p className="bca-setting-instruction">{t('Buka bagian Headers. Tambah satu baris bernama Authorization, lalu tempel kode lengkap di kolom nilainya.')}</p>
      <CopySetting label="Kode sambungan (Authorization)" value={'Bearer '+credential.key} secret/>
      <Details title="Isian tambahan di MacroDroid" open className="bca-step-help">
        <p>{t('Di bagian Headers, tambahkan dua baris di bawah. Di bagian Body, pilih teks notifikasi dari pemicu, lalu simpan macro.')}</p>
        <CopySetting label="Content-Type" value="text/plain"/>
        <CopySetting label="X-Coinoy-App-Package" value="com.bca"/>
        <p>{t('Untuk notifikasi dari aplikasi myBCA, pilih myBCA sebagai pemicu dan pakai nama paket ini.')}</p>
        <CopySetting label="Paket myBCA" value="com.bca.mybca.omni.android"/>
      </Details>
    </div>
  </>;
}

function EmailGuide({data,busy,save,target,destination,check}) {
  const {t}=useCopy();
  const [replace,setReplace]=useState(false);
  const current=data.channels.EMAIL;
  const address=data.emailAddress;
  const delivery=<FirstDelivery {...{...current,busy,check}}/>;
  const steps=[
    {title:'Nyalakan email transaksi di myBCA',body:<>
      <p>{t('Di myBCA, buka Pengaturan. Pilih Personalisasi, Notifikasi, lalu Email. Nyalakan pemberitahuan transaksi finansial.')}</p>
      <GuideLink href={emailGuide} label="Lihat panduan BCA" reference/>
    </>},
    {title:'Tambahkan alamat Coinoy di Gmail',next:'Alamat sudah ditambahkan',ready:Boolean(address),body:address?<>
      <p>{t('Salin alamat Coinoy di bawah. Buka pengaturan Gmail di komputer dan pastikan akun yang terbuka adalah Gmail yang menerima email myBCA.')}</p>
      <CopySetting label="Alamat Coinoy" value={address}/>
      <GuideLink href={gmailSettings} label="Buka pengaturan Gmail"/>
      <p>{t('Di bagian Penerusan, klik Tambahkan alamat penerusan. Tempel alamat tadi, lalu klik Berikutnya, Lanjutkan, dan Oke. Kembali ke Coinoy untuk menyetujui tautannya.')}</p>
    </>:<>
      {current.enabled?<>
        <p>{t(replace?'Melanjutkan akan memutus pengaturan email lama. Transaksi yang sudah dicatat tetap tersimpan.':'Akun ini masih memakai pengaturan email lama. Untuk menyiapkan Gmail, buat alamat Coinoy baru.')}</p>
        <div className="preview-actions">
          <button type="button" className="btn primary" disabled={busy} onClick={async()=>{
            if(!replace){setReplace(true);return;}
            if(await save({type:'enable',channel:'EMAIL'}))setReplace(false);
          }}>{t(replace?'Ya, buat alamat baru':'Buat alamat untuk Gmail')}</button>
          {replace&&<button type="button" className="quiet" onClick={()=>setReplace(false)}>{t('Batal')}</button>}
        </div>
      </>:<>
        <p>{t('Coinoy akan membuat alamat tujuan khusus untuk menerima notifikasi transaksi myBCA kamu.')}</p>
        {destination}
        {target&&<button type="button" className="btn primary" disabled={busy}
          onClick={()=>void save({type:'start',account:target,channel:'EMAIL'})}>{t('Buat alamat Coinoy')}</button>}
      </>}
    </>},
    {title:'Setujui tautan dari Gmail',next:'Gmail sudah dikonfirmasi',ready:Boolean(address),body:<>
      <p>{t('Gmail mengirimkan tautan untuk menyetujui alamat Coinoy. Buka tautan dari sini, klik Konfirmasi di Gmail, lalu kembali ke Coinoy.')}</p>
      {data.verification?<GuideLink href={data.verification} label="Buka konfirmasi Gmail"/>:<>
        <p role="status">{t(!address?'Tambahkan alamat Coinoy di Gmail dulu.':busy?'Mengecek kiriman…':'Tautan konfirmasi belum masuk. Jika alamat sudah dikonfirmasi sebelumnya, lanjutkan ke filter.')}</p>
        {address&&<CheckDelivery label="Cek tautan konfirmasi" {...{busy,check}}/>}
      </>}
    </>},
    {title:'Teruskan hanya email transaksi myBCA',next:'Filter sudah dibuat',ready:Boolean(address),body:<GmailFilterGuide/>},
    {title:'Cek kiriman pertama',body:delivery},
  ];
  return <div className="bca-channel">
    {!data.nativeEmail?<div className="bca-unavailable">
      {current.last&&delivery}
      <h3>{t('Sambungan Gmail belum tersedia')}</h3>
      <p>{t('Coinoy belum bisa memberi kamu alamat untuk ditambahkan di Gmail. Sementara ini, kamu bisa impor riwayat transaksi kalau punya file CSV.')}</p>
      <a className="btn secondary" href="#harian/mutasi/impor">{t('Impor transaksi')} <ArrowRight size={15} aria-hidden="true"/></a>
    </div>:current.last&&address?<>
      {delivery}
      <Details title="Buka kembali panduan" className="bca-step-help"><GuideSteps steps={steps}/></Details>
    </>:<>
      {current.last&&delivery}
      <GuideSteps steps={steps} initialStep={data.verification?2:current.enabled?1:0}/>
    </>}
    <ConnectionControls channel="EMAIL" {...{current,busy,save}}/>
  </div>;
}

function PhoneGuide({data,credential,busy,save,target,destination,check}) {
  const {t}=useCopy();
  const channel='MOBILE_PUSH';
  const current=data.channels[channel];
  const delivery=<FirstDelivery {...{...current,busy,check}}/>;
  const start=label=><button type="button" className="btn primary" disabled={busy||!target}
    onClick={()=>void save({type:'start',account:target,channel})}>{t(label)}</button>;
  const phoneSteps=[
    {title:'Nyalakan pemberitahuan di BCA',body:<>
      <p>{t('Di BCA mobile, buka m-Admin, pilih Atur Notifikasi Transaksi, lalu nyalakan pemberitahuan transaksi.')}</p>
      <p>{t('Di Android, usap layar dari atas dan cek apakah pesan transaksi BCA yang baru menampilkan jumlah uang.')}</p>
      <GuideLink href={phoneGuide} label="Lihat panduan BCA" reference/>
    </>},
    {title:'Siapkan MacroDroid di Android',body:<>
      <p>{t('Pasang dan buka MacroDroid. Saat diminta, izinkan aplikasi membaca notifikasi Android.')}</p>
      <GuideLink href={macroDroid} label="Buka Google Play"/>
      <p>{t('Di MacroDroid, pilih Tambah Macro. Di bagian Pemicu, cari Notifikasi diterima (Notification Received), lalu pilih BCA mobile.')}</p>
      <p>{t('Batasi teks notifikasi ke pesan transaksi yang memuat nominal Rp atau IDR. Kecualikan pesan OTP, kode akses, dan persetujuan.')}</p>
    </>},
    {title:'Arahkan kiriman ke Coinoy',body:credential?.key?<PhoneSettings credential={credential}/>:current.enabled?<>
      <p>{t('Coinoy sudah menyiapkan kode sambungan. Jika kode belum dipasang di MacroDroid dan tidak terlihat lagi, pilih Ganti kode di Pengaturan lanjutan.')}</p>
    </>:<>
      <p>{t('Siapkan alamat dan kode sambungan. Setelah muncul, Coinoy menunjukkan di mana menempelkannya di MacroDroid.')}</p>
      {destination}
      {target&&start('Siapkan sambungan HP')}
    </>},
    {title:'Cek kiriman pertama',body:delivery},
  ];
  return <div className="bca-channel">
    {current.last?<>
      {delivery}
      <Details title="Buka kembali panduan" className="bca-step-help"><GuideSteps steps={phoneSteps}/></Details>
    </>:<GuideSteps steps={phoneSteps} initialStep={current.enabled?2:0}/>}
    <ConnectionControls {...{channel,current,credential,busy,save}}/>
  </div>;
}

export function BcaSetup({data,busy,save,credential,check}) {
  const {t}=useCopy();
  const banks=data.accounts.filter(row=>row.bank);
  const named=banks.filter(row=>/\bbca\b/i.test(row.name)||/\bmybca\b/i.test(row.name));
  const [selection,setTarget]=useState('');
  const target=data.account||(banks.some(row=>row.id===selection)?selection:named.length===1?named[0].id:banks.length===1?banks[0].id:'');
  const [channel,setChannel]=useState(data.channels.EMAIL.enabled&&!data.channels.MOBILE_PUSH.enabled?'EMAIL':'MOBILE_PUSH');
  const phone=channel==='MOBILE_PUSH';
  const targetName=banks.find(row=>row.id===target)?.name;
  const destination=data.account||banks.length===1?null:
    banks.length?<Choice label="Rekening tujuan" value={target} onChange={setTarget} disabled={busy}
      placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>:
      <a href="#harian/rekening?lanjut=bca" className="btn secondary">{t('Siapkan rekening BCA')} <ArrowRight size={16} aria-hidden="true"/></a>;
  return <Panel title="Sambungkan notifikasi" className="bca-setup">
    <ChoicePills label="Sumber notifikasi" hideLabel value={channel} onChange={setChannel} items={sources}/>
    {(phone||data.nativeEmail)&&<p className="bca-source-hint">{t(phone?'Untuk HP Android. Siapkan sekali agar pemberitahuan transaksi bisa masuk ke Coinoy.':
      'Siapkan sekali dari Gmail yang menerima email transaksi myBCA.')}</p>}
    {(phone||data.nativeEmail)&&targetName&&<p className="bca-destination"><Landmark size={16} aria-hidden="true"/>
      {t('Masuk ke {name}',{name:targetName})}</p>}
    {phone?<PhoneGuide {...{data,busy,save,target,destination,check}} credential={credential?.channel===channel?credential:null}/>:
      <EmailGuide {...{data,busy,save,target,destination,check}}/>}
  </Panel>;
}
