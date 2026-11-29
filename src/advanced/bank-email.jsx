import {useRef,useState} from 'react';
import {ArrowRight,Check,FlaskConical,Landmark} from 'lucide-react';
import {EMAIL_BANKS} from '../../domain/email-banks.js';
import {useCopy} from '../i18n.jsx';
import {bcaTime} from '../bca-evidence.jsx';
import {useFinance,useVisibleFinanceRefresh} from '../daily/use-finance.js';
import {Choice,TextArea} from '../preview/shared.jsx';
import {Details,Heading,Panel,RequestNotice,Skeleton} from '../ui.jsx';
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
    hint:'Jago tidak menyebut nama toko untuk transaksi kartu debit, jadi setiap transaksi Jago ditinjau dulu sebelum dicatat.'},
  mandiri:{named:/\bmandiri\b|\blivin/i,senderLabel:'Domain pengirim Mandiri',
    enable:"Di Livin' by Mandiri, pastikan alamat email di profilmu sudah terdaftar dan terverifikasi. Livin' mengirim bukti transaksi ke email itu untuk transaksi yang kamu lakukan di aplikasi.",
    filter:'Isi From (Dari) dengan domain di bawah supaya semua alamat pengirim bank ini ikut. Email promosi yang ikut diteruskan dikenali dan diabaikan Coinoy.',
    hint:"Livin' mengirim bukti untuk transaksi yang kamu lakukan di aplikasinya. Uang masuk dan transaksi kartu bisa tidak dikirim lewat email, jadi cocokkan sesekali dengan mutasi. Setiap transaksi ditinjau dulu sebelum dicatat."},
  seabank:{named:/\bsea ?bank\b/i,senderLabel:'Domain pengirim SeaBank',
    enable:'Di aplikasi SeaBank, pastikan alamat emailmu sudah terverifikasi dan notifikasi transaksi lewat email aktif.',
    filter:'Isi From (Dari) dengan domain di bawah supaya semua alamat pengirim bank ini ikut. Email promosi yang ikut diteruskan dikenali dan diabaikan Coinoy.',
    hint:'SeaBank hanya mengirim email untuk transaksi tertentu di atas batas yang mereka tentukan, jadi transaksi kecil bisa tidak muncul. Setiap transaksi ditinjau dulu sebelum dicatat.'},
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
  return <>
    <Choice label="Masuk ke rekening mana?" value={account} disabled={busy} onChange={setAccount}
      placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
    <div className="preview-actions">
      <button type="button" className="btn primary" disabled={busy||!account||account===current}
        onClick={()=>void save({type:'bank-configure',bank,account})}>{t('Simpan rekening {bank}',{bank:name})}</button>
    </div>
  </>;
}

// Paste one real email before relying on the route: shows exactly what Coinoy reads from it, without saving anything.
function FormatCheck({bank,request,space}) {
  const {t,locale}=useCopy();
  const [text,setText]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(null),[busy,setBusy]=useState(false);
  async function run() {
    setBusy(true);setResult(null);setError(null);
    try {setResult((await request(endpoint,space,{method:'POST',body:{type:'preview',bank,text}})).preview);}
    catch(failure) {setError(failure);}
    finally {setBusy(false);}
  }
  const row=result?.transaction;
  return <Details title="Cek format email" description="Tempel satu email transaksi untuk melihat apa yang terbaca. Tidak ada yang disimpan." icon={FlaskConical}>
    <TextArea label="Isi email" value={text} onChange={setText} rows={6} maxLength={20000}/>
    <div className="preview-actions"><button type="button" className="btn secondary" disabled={busy||!text.trim()} onClick={()=>void run()}>
      {t(busy?'Mengecek…':'Cek format')}</button></div>
    {error&&<RequestNotice error={error}/>}
    {row&&<div className="bca-test-result" role="status">
      <div className="bca-review-heading"><strong>{row.party||t('Jumlah terbaca')}</strong><NoticeAmount item={row}/></div>
      <p>{[t(row.kind==='income'?'Pemasukan':'Pengeluaran'),row.method,bcaTime(row.occurredAt,locale)].filter(Boolean).join(' · ')}</p>
      <small>{t('Format ini terbaca. Email sejenis akan masuk ke Notifikasi untuk ditinjau.')}</small>
    </div>}
    {result&&!row&&<p className="bca-test-result" role="status">{t(result.status==='ignored'?
      'Email ini dianggap bukan transaksi, jadi akan diabaikan.':bcaReasons[result.reason]??bcaReasons.format)}</p>}
  </Details>;
}

function Guide({bank,data,busy,save,check,request,space}) {
  const {t}=useCopy();
  const {name,app,filter}=EMAIL_BANKS[bank], guide=guides[bank];
  const address=data.emailAddress;
  const route=data.banks?.[bank]??{account:'',last:''};
  const chosen=Boolean(route.account);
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
    {title:'Cek kiriman pertama',body:<>
      <FirstDelivery last={route.last} enabled={Boolean(address&&chosen)} {...{busy,check}}/>
      <FormatCheck {...{bank,request,space}}/>
    </>},
  ];
  const initial=!chosen?0:!address?2:route.last?4:3;
  return <Panel title={t('Sambungkan email {bank}',{bank:name})} className="bca-setup">
    <p className="bca-source-hint">{t(guide.hint)}</p>
    {/* Remount when a step is completed so the guide opens the next one. */}
    <GuideSteps key={`${chosen}/${Boolean(address)}`} steps={steps} initialStep={initial} label={t('Langkah menyambungkan {bank}',{bank:name})}/>
  </Panel>;
}

export function BankEmailWorkspace({bank,request,session}) {
  const {t}=useCopy();
  const {name}=EMAIL_BANKS[bank];
  const remote=useFinance(request,endpoint,session.space);
  const {data}=remote;
  const [message,setMessage]=useState('');
  const [confirm,setConfirm]=useState(false);
  const latest=useRef('');
  const route=data?.banks?.[bank];
  useVisibleFinanceRefresh(remote.refresh,Boolean(route?.account&&!remote.error));
  async function save(values) {
    setMessage('');latest.current=values.type;
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    if(response)setMessage(({'bank-configure':t('Rekening {bank} tersimpan.',{bank:name}),'bank-address':t('Alamat Coinoy siap.'),
      'bank-disconnect':t('Sambungan {bank} diputus.',{bank:name}),approve:t('Transaksi tersimpan.'),dismiss:t('Notifikasi diabaikan.'),
      reread:t('Notifikasi terbaca. Periksa sarannya, lalu simpan.')})[latest.current]??'');
    if(response&&['approve','dismiss','reread'].includes(values.type))announceNoticeChange();
    return Boolean(response);
  }
  const notices=data?.notices.filter(row=>row.bank===bank)??[];
  const account=data?.accounts.find(row=>row.id===route?.account);
  return <div className="preview-workspace bca-workspace">
    <Heading title={t('Notifikasi {bank}',{bank:name})} description={t('Ambil transaksi dari email {bank} dan catat di rekening {bank}.',{bank:name})}
      actions={<a className="btn secondary" href="#data/notifikasi">{t('Buka Notifikasi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label={t('Memuat pengaturan {bank}',{bank:name})}/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{message}</p>}
    {data&&<>
      <Guide {...{bank,data,save}} busy={remote.blocked} check={remote.load} request={request} space={session.space}/>
      {notices.length>0&&<Panel title="Tinjau notifikasi" description="Hanya transaksi yang tersimpan masuk ke saldo dan laporan.">
        <BcaReviewList data={data} items={notices} busy={remote.blocked} save={save}/>
      </Panel>}
      {account&&<div className="bca-account-strip">
        <Landmark size={20} aria-hidden="true"/>
        <div><strong>{account.name}</strong><small>{t('Tinjau dulu')}</small></div>
        {confirm?<>
          <button type="button" className="quiet negative" disabled={remote.blocked}
            onClick={async()=>{if(await save({type:'bank-disconnect',bank}))setConfirm(false);}}>{t('Ya, putuskan')}</button>
          <button type="button" className="quiet" onClick={()=>setConfirm(false)}>{t('Batal')}</button>
        </>:<button type="button" className="quiet" onClick={()=>setConfirm(true)}>{t('Putuskan sambungan')}</button>}
      </div>}
      {confirm&&<p className="bca-footnote">{t('Email {bank} yang masuk setelah ini diabaikan. Transaksi yang sudah dicatat tetap ada, dan email bank lain tetap berjalan.',{bank:name})}</p>}
    </>}
  </div>;
}
