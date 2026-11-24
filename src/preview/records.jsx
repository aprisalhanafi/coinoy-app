import {useState} from 'react';
import {Download, FileText} from 'lucide-react';
import {businessSummary} from '../../domain/preview/records.js';
import {csvText} from '../../domain/preview/values.js';
import {dayAfter} from '../../domain/cash-calendar.js';
import {useCopy} from '../i18n.jsx';
import {DateField,Details,Notice,Num,Panel,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,PreviewButton,TextArea,download,linkTo} from './shared.jsx';

export function Documents({state,mutate,busy,params}) {
  const {t}=useCopy();
  const [title,setTitle]=useState(''),[kind,setKind]=useState('Penawaran'),[note,setNote]=useState('');
  const [file,setFile]=useState(null),[problem,setProblem]=useState(null),[fileKey,renewFile]=useState(0);
  const [remove,setRemove]=useState('');
  const selected=params.get('doc');
  const [ready,setReady]=useState(false),[reading,setReading]=useState(false);
  async function readPdf() {
    if(reading||!file)return;
    setReading(true);setProblem(null);setReady(false);
    try {
      const {extractPdfText}=await import('./pdf-text.js');
      const source=await extractPdfText(file);
      if(source) setNote(source);
      else setProblem('PDF berupa scan atau tidak memiliki teks yang bisa dibaca. Tempel teks sumber untuk menyiapkan draf.');
    } catch {setProblem('Teks PDF belum bisa dibaca. Periksa berkas atau tempel teks sumber.');}
    finally {setReading(false);}
  }
  async function load(item) {
    setProblem(null);setFile(null);setReady(false);
    if(!item)return;
    if(item.size>130000 || !['application/pdf','image/png','image/jpeg','text/plain'].includes(item.type)) {
      setProblem('Pilih PDF, JPG, PNG, atau TXT maksimal 130 KB.');return;
    }
    try {
      const bytes=new Uint8Array(await item.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      if(item.type==='text/plain'&&!note) setNote(new TextDecoder().decode(bytes).slice(0,12000));
      setFile({name:item.name.slice(0,100),type:item.type,bytes:btoa(binary)});
    } catch {
      setProblem('File sumber tidak bisa dibaca.');
    }
  }
  return <div className="preview-split">
    <Panel title="Berkas sumber" description="Simpan teks atau berkas contoh dan tautkan angka ke penawaran.">
      <div className="preview-stack">{state.evidence.map(doc=><Details key={doc.id} title={doc.title}
        description={t(doc.kind)+' · '+doc.date} open={selected?selected===doc.id:doc.id==='evidence-example'}>
        {doc.note&&<pre className="preview-source-text">{doc.note}</pre>}
        <div className="preview-actions">
          {doc.file&&<button type="button" className="btn secondary" onClick={()=>{
            const bytes=Uint8Array.from(atob(doc.file.bytes),value=>value.charCodeAt(0));
            download(doc.file.name,bytes,doc.file.type);
          }}><Download size={16} aria-hidden="true"/>{t('Unduh sumber')}</button>}
          {doc.kind==='Penawaran'&&<a className="btn secondary" href={linkTo('penawaran')+'?doc='+encodeURIComponent(doc.id)}>
            <FileText size={16} aria-hidden="true"/>{t('Buat draf penawaran')}</a>}
          {doc.kind==='Mutasi'&&<a className="btn secondary" href={linkTo('aktivitas')}>{t('Buka impor mutasi')}</a>}
          <button type="button" className="quiet" disabled={busy} onClick={async()=>{
            if(remove!==doc.id){setRemove(doc.id);return;}
            if(await mutate({type:'evidence-remove',id:doc.id}))setRemove('');
          }}>{t(remove===doc.id?'Konfirmasi hapus':'Hapus berkas uji')}</button>
        </div>
      </Details>)}</div>
    </Panel>
    <Panel title="Tambah sumber" description="Gunakan berkas contoh. Ekstraksi penawaran memakai teks yang bisa lo periksa.">
      <NamedForm onSubmit={async()=>{
        if(await mutate({type:'evidence',title,kind,note,file})){
          setTitle('');setNote('');setFile(null);setReady(false);renewFile(old=>old+1);
        }
      }}>
        <div className="preview-fields">
          <TextField label="Judul sumber" value={title} onChange={setTitle} maxLength={80}/>
          <Choice label="Jenis dokumen" value={kind} onChange={setKind} items={['Penawaran','Struk','Mutasi','Polis','Lainnya']}/>
        </div>
        <label className="field"><span>{t('Lampiran (opsional)')}</span><input key={fileKey} type="file" accept=".pdf,.jpg,.jpeg,.png,.txt"
          disabled={reading} onChange={event=>void load(event.target.files?.[0])}/></label>
        {file?.type==='application/pdf'&&<button type="button" className="btn secondary" disabled={reading} onClick={()=>void readPdf()}>
          {t(reading?'Membaca PDF…':'Ambil teks PDF')}</button>}
        <TextArea label="Teks sumber" value={note} onChange={value=>{setNote(value);setReady(false);}} maxLength={12000}
          placeholder="DP: Rp60.000.000"/>
        {problem&&<Notice tone="error">{problem}</Notice>}
        {(note.trim()||file)&&!ready&&<button type="button" className="btn secondary" disabled={reading} onClick={()=>setReady(true)}>{t('Tinjau sumber')}</button>}
        {ready&&<><Notice>{t('Sumber siap disimpan ke Ruang Uji.')}</Notice>
          <PreviewButton busy={busy} disabled={!title.trim()}>Simpan sumber</PreviewButton></>}
      </NamedForm>
    </Panel>
  </div>;
}

function BusinessForm({today,mutate,busy,business,invoice=false}) {
  const blank={label:'',party:'',amount:null,date:today,due:dayAfter(today,7),kind:'expense'};
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{
    if(await mutate({type:invoice?'invoice':'business-entry',...draft,business:business.id}))setDraft(blank);
  }}>
    <div className="preview-fields">
      <TextField label="Keterangan" value={draft.label} onChange={value=>set('label',value)}/>
      {invoice?<TextField label="Nama klien atau penyewa" value={draft.party} onChange={value=>set('party',value)}/>
        :<Choice label="Jenis transaksi" value={draft.kind} onChange={value=>set('kind',value)}
          items={[{value:'income',label:'Pemasukan'},{value:'expense',label:'Pengeluaran'}]}/>}
      <Num label="Nominal" value={draft.amount} onChange={value=>set('amount',value)} example={1250000}/>
      {invoice?<DateField label="Jatuh tempo" value={draft.due} onChange={value=>set('due',value)}/>
        :<DateField label="Tanggal" value={draft.date} onChange={value=>set('date',value)} max={today}/>}
    </div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!(draft.amount>0)||(invoice&&!draft.party.trim())}>
      {invoice?'Buat invoice uji':'Simpan transaksi usaha'}
    </PreviewButton>
  </NamedForm>;
}

export function Business({state,today,mutate,busy}) {
  const {t,money,signed}=useCopy();
  const [active,setActive]=useState(state.businesses[0]?.id);
  const [label,setLabel]=useState(''),[kind,setKind]=useState('Usaha');
  const business=state.businesses.find(row=>row.id===active);
  const results=business&&businessSummary(business);
  function report() {
    download('coinoy-usaha-uji.csv',csvText([
      [business.label,t('Tanggal'),t('Jenis transaksi'),t('Nominal'),t('Status')],
      ...business.entries.map(row=>[row.label,row.date,row.kind,row.amount,'posted']),
      ...business.invoices.map(row=>[row.number+' '+row.label,row.paid??row.due,'invoice',row.amount,row.paid?'paid':'open']),
    ]));
  }
  return <>
    <Panel title="Usaha dan properti sewa" description="Pisahkan kas usaha, biaya, invoice, dan sewa dari rekening pribadi."
      action={business&&<button type="button" className="btn secondary" onClick={report}>{t('Ekspor pembukuan')}</button>}>
      <Choice label="Pilih ruang usaha" value={active} onChange={setActive}
        items={state.businesses.map(row=>({value:row.id,label:row.label,description:row.kind}))}/>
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
          <div><strong>{row.number} · {row.label}</strong><small>{row.party} · {row.due}</small></div><strong>{money(row.amount)}</strong>
          {row.paid?<small>{t('Lunas')} · {row.paid}</small>:<button type="button" className="quiet" disabled={busy}
            onClick={()=>void mutate({type:'invoice-paid',business:business.id,id:row.id})}>{t('Tandai lunas')}</button>}
        </li>)}</ul>
        <Details title="Tambah invoice"><BusinessForm invoice {...{business,today,mutate,busy}}/></Details>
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
