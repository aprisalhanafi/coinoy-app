import {useState} from 'react';
import {Download, FileText, ArrowRight } from 'lucide-react';
import {businessSummary,invoiceReceived} from '../../domain/preview/records.js';
import {receiptDraft} from '../../domain/document-import.js';
import {csvText} from '../../domain/preview/values.js';
import {dayAfter} from '../../domain/cash-calendar.js';
import {purchaseHref} from '../../domain/purchase-scenarios.js';
import {useCopy} from '../i18n.jsx';
import {ChoicePills,DateField,Details,Empty,Notice,Num,Panel,RequestNotice,Skeleton,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,PreviewButton,TextArea,download,linkTo} from './shared.jsx';

export function Documents({state,mutate,busy,params,personal=false,fetchAttachment,openReceipt,view,navigate}) {
  const {t}=useCopy();
  const [title,setTitle]=useState(''),[kind,setKind]=useState('Penawaran'),[note,setNote]=useState('');
  const [file,setFile]=useState(null),[problem,setProblem]=useState(null),[fileKey,renewFile]=useState(0);
  const [loadingAttachment,setLoadingAttachment]=useState(false);
  const [remove,setRemove]=useState('');
  const [downloading,setDownloading]=useState(null);
  const selected=params.get('doc');
  const page=params.get('halaman');
  const adding=personal&&view==='tambah';
  const active=personal&&params.has('doc')?state.evidence.find(doc=>doc.id===selected):null;
  const [ready,setReady]=useState(false),[reading,setReading]=useState(false);
  const [progress,setProgress]=useState(null);
  async function readSource() {
    if(reading||!file)return;
    setReading(true);setProblem(null);setReady(false);setProgress(null);
    try {
      let source;
      if(file.type==='application/pdf') {
        const {extractPdfText}=await import('./pdf-text.js');
        source=await extractPdfText(file);
      }
      if(!source&&personal) {
        const {readScan}=await import('../advanced/ocr.js');
        source=await readScan(file,setProgress);
      }
      if(source) setNote(source);
      else setProblem('PDF berupa scan atau tidak memiliki teks yang bisa dibaca. Tempel teks sumber untuk menyiapkan draf.');
    } catch {setProblem('Teks sumber belum bisa dibaca. Coba berkas yang lebih jelas atau tempel teksnya.');}
    finally {setReading(false);}
  }
  async function load(item) {
    setProblem(null);setFile(null);setReady(false);
    if(!item)return;
    if(item.size>(personal?1_000_000:130_000) || !['application/pdf','image/png','image/jpeg','text/plain'].includes(item.type)) {
      setProblem(personal?'Pilih PDF, JPG, PNG, atau TXT maksimal 1 MB.':'Pilih PDF, JPG, PNG, atau TXT maksimal 130 KB.');return;
    }
    setLoadingAttachment(true);
    try {
      const bytes=new Uint8Array(await item.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      if(item.type==='text/plain') setNote(previous=>previous||new TextDecoder().decode(bytes).slice(0,12000));
      setFile({name:item.name.slice(0,100),type:item.type,bytes:btoa(binary)});
    } catch {
      setProblem('File sumber tidak bisa dibaca.');
    } finally {setLoadingAttachment(false);}
  }
  async function downloadSource(doc) {
    setProblem(null);setDownloading(doc.id);
    try {
      const file=personal?await fetchAttachment(doc.id):doc.file;
      const bytes=Uint8Array.from(atob(file.bytes),value=>value.charCodeAt(0));
      download(file.name,bytes,file.type);
    } catch(error) {setProblem(error);}
    finally {setDownloading(null);}
  }
  function actions(doc) {
    return <>
        {doc.id===selected&&/^\d{1,4}$/.test(page??'')&&<p className="muted small">{t('Rujukan penawaran · halaman {n}',{n:page})}</p>}
        {doc.note&&<pre className="preview-source-text">{doc.note}</pre>}
        <div className="preview-actions">
          {doc.file&&<button type="button" className="btn secondary" disabled={Boolean(downloading)} onClick={()=>void downloadSource(doc)}>
            <Download size={16} aria-hidden="true"/>{t(downloading===doc.id?'Mengunduh…':'Unduh sumber')}</button>}
          {doc.kind==='Penawaran'&&<a className="btn secondary" href={(personal?'#keputusan/penawaran/tambah':linkTo('penawaran'))+'?doc='+encodeURIComponent(doc.id)}>
            <FileText size={16} aria-hidden="true"/>{t('Buat draf penawaran')}</a>}
        {personal&&doc.kind==='Penawaran'&&<a className="action-link" href={'#'+purchaseHref({doc:doc.id})} data-offer-transition>
          {t('Uji pembelian dari dokumen')}
        </a>}
          {doc.kind==='Mutasi'&&<a className="btn secondary" href={personal?'#harian/mutasi/impor':linkTo('aktivitas')}>{t('Buka impor transaksi')}</a>}
          {personal&&doc.kind==='Struk'&&<button type="button" className="btn secondary" onClick={()=>
            openReceipt({...receiptDraft(doc.note),label:doc.title,note:doc.title,evidence:doc.id})}>
            {t('Tinjau draf pengeluaran')}</button>}
          <button type="button" className="quiet" disabled={busy} onClick={async()=>{
            if(remove!==doc.id){setRemove(doc.id);return;}
            if(await mutate({type:'evidence-remove',id:doc.id})){
              setRemove('');if(personal)navigate('data/dokumen');
            }
          }}>{t(remove===doc.id?'Konfirmasi hapus':personal?'Hapus dokumen':'Hapus berkas uji')}</button>
        </div>
    </>;
  }
  const form=<Panel title="Tambah sumber" description={personal?'Ambil teks dari PDF atau foto di perangkat ini, lalu periksa sebelum menyimpan.':
      'Gunakan berkas contoh. Ekstraksi penawaran memakai teks yang bisa kamu periksa.'}>
      <NamedForm onSubmit={async()=>{
        if(!ready||loadingAttachment||reading||!title.trim()||(!note.trim()&&!file))return;
        if(await mutate({type:'evidence',title,kind,note,file})){
          setTitle('');setNote('');setFile(null);setReady(false);renewFile(old=>old+1);
          if(personal)navigate('data/dokumen');
        }
      }}>
        <div className="preview-fields">
          <TextField label="Judul sumber" value={title} onChange={setTitle} maxLength={80}/>
          <Choice label="Jenis dokumen" value={kind} onChange={setKind} items={['Penawaran','Struk',{value:'Mutasi',label:'Transaksi'},'Polis','Lainnya']}/>
        </div>
        <label className="field"><span>{t('Lampiran (opsional)')}</span><input key={fileKey} type="file" accept=".pdf,.jpg,.jpeg,.png,.txt"
          disabled={loadingAttachment||reading} onChange={event=>void load(event.target.files?.[0])}/></label>
        {loadingAttachment&&<Skeleton label="Memeriksa isi file" layout="result"/>}
        {file&&(file.type==='application/pdf'||personal&&file.type.startsWith('image/'))&&
          <button type="button" className="btn secondary" disabled={reading} onClick={()=>void readSource()}>
            {t(reading?'Membaca dokumen…':file.type==='application/pdf'?'Ambil teks PDF':'Ambil teks foto')}</button>}
        {reading&&(progress==null?<Skeleton label="Membaca dokumen…" layout="compact"/>:
          <progress aria-label={t('Progres pembacaan teks')} max="100" value={progress}/>)}
        <TextArea label="Teks sumber" value={note} onChange={value=>{setNote(value);setReady(false);}} maxLength={12000}
          placeholder="DP: Rp60.000.000"/>
        {problem&&<Notice tone="error">{t(problem)}</Notice>}
        {(note.trim()||file)&&!ready&&<button type="button" className="btn secondary" disabled={loadingAttachment||reading} onClick={()=>setReady(true)}>{t('Tinjau sumber')}</button>}
        {ready&&<><Notice>{t(personal?'Periksa teks dan lampiran sebelum menyimpan.':'Sumber siap disimpan ke Ruang Uji.')}</Notice>
          <PreviewButton busy={busy||reading} disabled={!title.trim()}>Simpan sumber</PreviewButton></>}
      </NamedForm>
    </Panel>;
  if(adding)return <div className="journey-editor">{form}</div>;
  if(personal&&params.has('doc'))return active?<Panel title={active.title} description={t(active.kind)+' · '+active.date}>
    {actions(active)}
    <RequestNotice error={problem}/>
  </Panel>:<Empty title="Dokumen tidak ditemukan" body="Buka daftar untuk memilih dokumen yang masih tersimpan."
    action={<a className="btn primary" href="#data/dokumen">{t('Buka dokumen')}</a>}/>;
  if(personal)return <Panel title="Berkas tersimpan" action={state.evidence.length>0&&
    <a className="btn secondary" href="#data/dokumen/tambah">{t('Tambah dokumen')}</a>}>
    {state.evidence.length?<ul className="preview-rows">{state.evidence.toReversed().map(doc=><li key={doc.id}>
      <div><strong>{doc.title}</strong><small>{t(doc.kind==='Mutasi'?'Transaksi':doc.kind)} · {doc.date}</small></div>
      <a className="action-link" href={'#data/dokumen?doc='+encodeURIComponent(doc.id)}>{t('Buka')} <ArrowRight size={16} aria-hidden="true"/></a>
    </li>)}</ul>:<Empty title="Belum ada dokumen tersimpan" body="Tambahkan struk, penawaran, atau bukti lain untuk dipakai lagi."
      action={<a className="btn primary" href="#data/dokumen/tambah">{t('Tambah dokumen')}</a>}/>}
  </Panel>;
  return <div className="preview-split">
    <Panel title="Berkas sumber" description="Simpan teks atau berkas contoh dan tautkan angka ke penawaran.">
      <div className="preview-stack">{state.evidence.length===0&&<p className="muted">{t('Belum ada dokumen tersimpan.')}</p>}
        {state.evidence.map(doc=><Details key={doc.id} title={doc.title}
          description={t(doc.kind==='Mutasi'?'Transaksi':doc.kind)+' · '+doc.date} open={selected?selected===doc.id:doc.id==='evidence-example'}>
          {actions(doc)}
        </Details>)}</div>
    </Panel>
    {form}
  </div>;
}

function BusinessForm({today,mutate,busy,business,invoice=false,personal}) {
  const {language}=useCopy();
  const blank={label:'',party:'',amount:null,date:today,due:dayAfter(today,7),kind:'expense'};
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{
    if(await mutate({type:invoice?'invoice':'business-entry',...draft,business:business.id}))setDraft(blank);
  }}>
    {!invoice&&<ChoicePills label="Uangnya" value={draft.kind} onChange={value=>set('kind',value)}
      items={language==='en'?[{value:'expense',label:'Money out'},{value:'income',label:'Money in'}]:
        [{value:'expense',label:'Keluar'},{value:'income',label:'Masuk'}]}/>}
    <div className="preview-fields">
      <TextField label={invoice?'Tagihan untuk apa?':'Untuk apa?'} value={draft.label} onChange={value=>set('label',value)}/>
      {invoice&&<TextField label="Nama klien atau penyewa" value={draft.party} onChange={value=>set('party',value)}/>}
      <Num label="Jumlah" value={draft.amount} onChange={value=>set('amount',value)} example={1250000}/>
      {invoice?<DateField label="Jatuh tempo" value={draft.due} onChange={value=>set('due',value)}/>
        :<DateField label="Tanggal" value={draft.date} onChange={value=>set('date',value)} max={today}/>}
    </div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!(draft.amount>0)||(invoice&&!draft.party.trim())}>
      {invoice?(personal?'Buat invoice':'Buat invoice uji'):'Simpan transaksi usaha'}
    </PreviewButton>
  </NamedForm>;
}

function InvoicePayment({invoice,business,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [amount,setAmount]=useState(null),[date,setDate]=useState(today),[note,setNote]=useState('');
  const remaining=invoice.amount-invoiceReceived(invoice);
  return <Details title="Catat penerimaan invoice">
    <p className="muted small">{t('Sisa piutang {amount}',{amount:money(remaining)})}</p>
    <NamedForm onSubmit={async()=>{
      if(await mutate({type:'invoice-payment',id:invoice.id,business:business.id,amount,date,note})){
        setAmount(null);setNote('');setDate(today);
      }
    }}>
      <div className="preview-fields">
        <Num label="Nominal diterima" value={amount} onChange={setAmount} example={remaining}/>
        <DateField label="Tanggal diterima" value={date} onChange={setDate} max={today}/>
      </div>
      <TextField label="Catatan atau nomor bukti" value={note} onChange={setNote} maxLength={120}/>
      <PreviewButton {...{busy}} disabled={!(amount>0&&amount<=remaining)}>Simpan penerimaan</PreviewButton>
    </NamedForm>
  </Details>;
}

export function Business({state,today,mutate,busy,personal=false}) {
  const {t,money,signed}=useCopy();
  const [active,setActive]=useState(state.businesses[0]?.id);
  const [label,setLabel]=useState(''),[kind,setKind]=useState('Usaha');
  const business=state.businesses.find(row=>row.id===active)??state.businesses.at(-1);
  const results=business&&businessSummary(business);
  function report() {
    download(personal?'coinoy-usaha.csv':'coinoy-usaha-uji.csv',csvText([
      [business.label,t('Tanggal'),t('Jenis transaksi'),t('Jumlah'),t('Status')],
      ...business.entries.map(row=>[row.label,row.date,row.kind,row.amount,'posted']),
      ...business.invoices.map(row=>[row.number+' '+row.label,row.paid??row.due,'invoice',row.amount,row.paid?'paid':'open']),
      ...(personal?business.invoices.flatMap(invoice=>(invoice.receipts??[]).map(row=>
        [invoice.number+' '+row.note,row.date,'receipt',row.amount,'posted'])):[]),
    ]));
  }
  return <>
    <Panel title="Usaha dan properti sewa" description="Pisahkan kas usaha, biaya, invoice, dan sewa dari rekening pribadi."
      action={business&&<button type="button" className="btn secondary" onClick={report}>{t('Ekspor pembukuan')}</button>}>
      {state.businesses.length>0&&<Choice label="Pilih ruang usaha" value={business?.id} onChange={setActive}
        items={state.businesses.map(row=>({value:row.id,label:row.label,description:row.kind}))}/>}
      {results&&<BigFigures items={[{label:'Surplus usaha',value:signed(results.profit)},
        {label:'Pemasukan sudah diterima',value:money(results.income)},{label:'Biaya usaha',value:money(results.expense)},
        {label:'Piutang terbuka',value:money(results.receivables)}]}/>}
      <Details title="Tambah usaha atau properti">
        <NamedForm onSubmit={async()=>{if(await mutate({type:'business',label,kind}))setLabel('');}}>
          <div className="preview-fields"><TextField label="Nama usaha atau properti" value={label} onChange={setLabel}/>
            <Choice label="Jenis ruang" value={kind} onChange={setKind} items={['Usaha','Properti sewa']}/></div>
          <PreviewButton busy={busy} disabled={!label.trim()}>Simpan ruang usaha</PreviewButton>
        </NamedForm>
      </Details>
    </Panel>
    {business&&<div className="preview-split" key={business.id}>
      <Panel title="Invoice dan piutang">
        <ul className="preview-rows">{business.invoices.map(row=><li key={row.id}>
          <div><strong>{row.number} · {row.label}</strong><small>{row.party} · {row.due}</small>
            {personal&&!row.paid&&row.due<today&&<small className="negative">{t('Lewat jatuh tempo')}</small>}</div><strong>{money(row.amount)}</strong>
          {row.paid?<small>{t('Lunas')} · {row.paid}</small>:personal?<small>{t('Sisa piutang {amount}',{amount:money(row.amount-invoiceReceived(row))})}</small>:
            <button type="button" className="quiet" disabled={busy}
            onClick={()=>void mutate({type:'invoice-paid',business:business.id,id:row.id})}>{t('Tandai lunas')}</button>}
        </li>)}</ul>
        {personal&&business.invoices.map(invoice=><Details key={invoice.id} title={invoice.number+' · '+invoice.label}>
          {!invoice.paid&&<InvoicePayment {...{invoice,business,today,mutate,busy}}/>}
          {!!invoice.receipts?.length&&<ul className="preview-rows">{invoice.receipts.map(row=><li key={row.id}>
            <div><time dateTime={row.date}>{row.date}</time>{row.note&&<small>{row.note}</small>}</div>
            <strong>{money(row.amount)}</strong>
          </li>)}</ul>}
        </Details>)}
        <Details title="Tambah invoice"><BusinessForm invoice {...{business,today,mutate,busy,personal}}/></Details>
      </Panel>
      <Panel title="Arus kas usaha">
        <ul className="preview-rows">{business.entries.map(row=><li key={row.id}>
          <div><strong>{row.label}</strong><small>{row.date}</small></div><strong>{signed(row.amount*(row.kind==='expense'?-1:1))}</strong>
        </li>)}</ul>
        <Details title="Catat arus kas"><BusinessForm {...{business,today,mutate,busy}}/></Details>
      </Panel>
    </div>}
  </>;
}
