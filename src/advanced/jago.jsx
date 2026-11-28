import {useRef,useState} from 'react';
import {ArrowRight,Check,Landmark} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {useFinance,useVisibleFinanceRefresh} from '../daily/use-finance.js';
import {Choice} from '../preview/shared.jsx';
import {Details,Heading,Panel,RequestNotice,Skeleton} from '../ui.jsx';
import {CheckDelivery,CopySetting,FirstDelivery,GuideLink,GuideSteps} from './bca-setup.jsx';
import {BcaReviewList,announceNoticeChange} from './bca-review.jsx';
import './bca.css';

// Jago shares the BCA endpoint: the same Coinoy address receives both banks, and the sender decides the account.
const endpoint='/api/bca';
const jagoSender='noreply@jago.com';
const gmailSettings='https://mail.google.com/mail/#settings/fwdandpop';
const gmailSearch='https://mail.google.com/mail/#search/from%3A'+encodeURIComponent(jagoSender);

function AccountPicker({data,busy,save}) {
  const {t}=useCopy();
  const banks=data.accounts.filter(row=>row.bank&&row.id!==data.account);
  const named=banks.filter(row=>/\bjago\b/i.test(row.name));
  const [account,setAccount]=useState(data.jago.account||(named.length===1?named[0].id:banks.length===1?banks[0].id:''));
  if(!banks.length)return <div className="bca-empty"><Landmark size={20} aria-hidden="true"/>
    <p>{t('Buat rekening bank dalam rupiah untuk menampung transaksi dari Jago.')}</p>
    <a className="btn primary" href="#harian/rekening?lanjut=jago">{t('Tambah rekening bank')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  return <>
    <Choice label="Masuk ke rekening mana?" value={account} disabled={busy} onChange={setAccount}
      placeholder="Pilih rekening" items={banks.map(row=>({value:row.id,label:row.name,Icon:Landmark}))}/>
    <div className="preview-actions">
      <button type="button" className="btn primary" disabled={busy||!account||account===data.jago.account}
        onClick={()=>void save({type:'jago-configure',account})}>{t('Simpan rekening Jago')}</button>
    </div>
  </>;
}

function JagoGuide({data,busy,save,check}) {
  const {t}=useCopy();
  const address=data.emailAddress;
  const chosen=Boolean(data.jago.account);
  const steps=[
    {title:'Pilih rekening Jago di Coinoy',ready:chosen,body:<AccountPicker {...{data,busy,save}}/>},
    {title:'Nyalakan email transaksi di aplikasi Jago',body:<>
      <p>{t('Di aplikasi Jago, nyalakan notifikasi email untuk transaksi. Jago mengirimnya dari alamat di bawah.')}</p>
      <CopySetting label="Pengirim Jago" value={jagoSender}/>
    </>},
    {title:'Pakai alamat Coinoy di Gmail',next:'Alamat sudah siap',ready:Boolean(address),body:address?<>
      <p>{t('Alamat ini sama dengan alamat untuk email myBCA. Kalau sudah ditambahkan dan dikonfirmasi di Gmail, lanjut ke langkah berikutnya.')}</p>
      <CopySetting label="Alamat Coinoy" value={address}/>
      <Details title="Belum pernah menambahkan alamat ini di Gmail?" className="bca-step-help">
        <p>{t('Buka pengaturan Gmail di komputer. Di bagian Penerusan, klik Tambahkan alamat penerusan, tempel alamat tadi, lalu ikuti langkahnya. Tautan konfirmasi dari Gmail akan muncul di sini.')}</p>
        <GuideLink href={gmailSettings} label="Buka pengaturan Gmail"/>
        {data.verification?<GuideLink href={data.verification} label="Buka konfirmasi Gmail"/>:
          <CheckDelivery label="Cek tautan konfirmasi" {...{busy,check}}/>}
      </Details>
    </>:<>
      <p>{t(chosen?'Coinoy akan membuat alamat khusus untuk menerima email transaksi kamu.':'Pilih rekening Jago dulu.')}</p>
      {chosen&&data.nativeEmail&&<button type="button" className="btn primary" disabled={busy}
        onClick={()=>void save({type:'jago-address'})}>{t('Buat alamat Coinoy')}</button>}
    </>},
    {title:'Teruskan email transaksi Jago',next:'Filter sudah dibuat',ready:Boolean(address),body:<>
      <GuideLink href={gmailSearch} label="Cari email Jago di Gmail"/>
      <ol className="bca-gmail-instructions">
        <li><p>{t('Di Gmail pada komputer, buka opsi penelusuran di kotak pencarian. Isi From (Dari) dengan alamat pengirim Jago, kosongkan kolom lain, lalu klik Create filter (Buat filter).')}</p></li>
        <li><p>{t('Centang Forward it to (Teruskan), pilih alamat Coinoy, lalu klik Create filter lagi.')}</p></li>
      </ol>
      <p>{t('Email promosi Jago datang dari alamat lain, jadi tidak ikut diteruskan. Email keamanan dan perpindahan antar kantong diabaikan Coinoy.')}</p>
    </>},
    {title:'Cek kiriman pertama',body:<FirstDelivery last={data.jago.last} enabled={Boolean(address&&chosen)} {...{busy,check}}/>},
  ];
  const initial=!chosen?0:!address?2:data.jago.last?4:3;
  return <Panel title="Sambungkan email Jago" className="bca-setup">
    <p className="bca-source-hint">{t('Jago tidak menyebut nama toko untuk transaksi kartu debit, jadi setiap transaksi Jago ditinjau dulu sebelum dicatat.')}</p>
    {/* Remount when a step is completed so the guide opens the next one. */}
    <GuideSteps key={`${chosen}/${Boolean(address)}`} steps={steps} initialStep={initial} label="Langkah menyambungkan Jago"/>
  </Panel>;
}

export function JagoWorkspace({request,session}) {
  const {t}=useCopy();
  const remote=useFinance(request,endpoint,session.space);
  const {data}=remote;
  const [message,setMessage]=useState('');
  const [confirm,setConfirm]=useState(false);
  const latest=useRef('');
  useVisibleFinanceRefresh(remote.refresh,Boolean(data?.jago?.account&&!remote.error));
  async function save(values) {
    setMessage('');latest.current=values.type;
    const response=await remote.send(values,(_previous,{credential,...view})=>view);
    if(response)setMessage(({'jago-configure':'Rekening Jago tersimpan.','jago-address':'Alamat Coinoy siap.',
      'jago-disconnect':'Sambungan Jago diputus.',approve:'Transaksi tersimpan.',dismiss:'Notifikasi diabaikan.',reread:'Notifikasi terbaca. Periksa sarannya, lalu simpan.'})[latest.current]??'');
    if(response&&['approve','dismiss'].includes(values.type))announceNoticeChange();
    return Boolean(response);
  }
  const notices=data?.notices.filter(row=>row.bank==='jago')??[];
  const account=data?.accounts.find(row=>row.id===data.jago.account);
  return <div className="preview-workspace bca-workspace">
    <Heading title="Notifikasi Jago" description="Ambil transaksi dari email Bank Jago dan catat di rekening Jago."
      actions={<a className="btn secondary" href="#data/notifikasi">{t('Buka Notifikasi')} <ArrowRight size={16} aria-hidden="true"/></a>}/>
    {remote.error&&<RequestNotice error={remote.error}>
      <button type="button" className="quiet" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>
    </RequestNotice>}
    {!data&&!remote.error&&<Skeleton label="Memuat pengaturan Jago"/>}
    {message&&<p className="bca-confirmation" role="status"><Check size={16} aria-hidden="true"/>{t(message)}</p>}
    {data&&<>
      <JagoGuide {...{data,save}} busy={remote.blocked} check={remote.load}/>
      {notices.length>0&&<Panel title="Tinjau notifikasi" description="Hanya transaksi yang tersimpan masuk ke saldo dan laporan.">
        <BcaReviewList data={data} items={notices} busy={remote.blocked} save={save}/>
      </Panel>}
      {account&&<div className="bca-account-strip">
        <Landmark size={20} aria-hidden="true"/>
        <div><strong>{account.name}</strong><small>{t('Tinjau dulu')}</small></div>
        {confirm?<>
          <button type="button" className="quiet negative" disabled={remote.blocked}
            onClick={async()=>{if(await save({type:'jago-disconnect'}))setConfirm(false);}}>{t('Ya, putuskan')}</button>
          <button type="button" className="quiet" onClick={()=>setConfirm(false)}>{t('Batal')}</button>
        </>:<button type="button" className="quiet" onClick={()=>setConfirm(true)}>{t('Putuskan sambungan')}</button>}
      </div>}
      {confirm&&<p className="bca-footnote">{t('Email Jago yang masuk setelah ini diabaikan. Transaksi yang sudah dicatat tetap ada, dan email myBCA tetap berjalan.')}</p>}
    </>}
  </div>;
}
