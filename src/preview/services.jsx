import {useState} from 'react';
import { ArrowRight, Landmark, Link2, RefreshCw, Unlink } from 'lucide-react';
import {providerLabels,serviceOptions,serviceSummary} from '../../domain/preview/services.js';
import {useCopy} from '../i18n.jsx';
import {CheckField,DateField,Details,Notice,Num,Panel,TextField} from '../ui.jsx';
import {Choice,LedgerAccount,NamedForm,OutputRows,PreviewButton,linkTo,statusLabel} from './shared.jsx';

function Provider({id,connection,mutate,busy}) {
  const {t,money}=useCopy();
  const [open,setOpen]=useState(false),[consent,setConsent]=useState(false);
  return <article className="preview-goal">
    <div className="preview-row-title"><div><h3>{t(providerLabels[id])}</h3>
      <p>{t(connection?.connected?'Terhubung di simulasi':'Belum terhubung')}</p></div><Landmark size={22} aria-hidden="true"/></div>
    {connection?.connected?<div className="preview-stack">
      {connection.error&&<Notice tone="error">{t('Sinkron uji gagal. Coba lagi tanpa menghapus riwayat.')}</Notice>}
      {connection.lastSync&&<p className="muted small">{t('Sinkron terakhir {date}',{date:connection.lastSync})}
        {id!=='portfolio'&&' · '+t('{new} baru · {changed} diperbarui · {duplicates} duplikat',
          {new:connection.added,changed:connection.updated,duplicates:connection.skipped})}</p>}
      {connection.snapshot&&<p>{t('Valuasi terakhir')} · {money(connection.snapshot.amount)}</p>}
      <div className="preview-actions">
        <button type="button" className="btn secondary" disabled={busy}
          onClick={()=>void mutate({type:'provider-sync',provider:id})}><RefreshCw size={15} aria-hidden="true"/>{t('Sinkron contoh')}</button>
        <button type="button" className="quiet" disabled={busy}
          onClick={()=>void mutate({type:'provider-sync',provider:id,fail:true})}>{t('Uji gagal sinkron')}</button>
        <button type="button" className="quiet" disabled={busy} onClick={async()=>{
          if(await mutate({type:'provider-disconnect',provider:id})){setOpen(false);setConsent(false);}
        }}><Unlink size={15} aria-hidden="true"/> {t('Putuskan')}</button>
      </div>
    </div>:open?<NamedForm onSubmit={()=>mutate({type:'provider-connect',provider:id,consent})}>
      <p>{t(id==='portfolio'?'Cakupan uji mencakup satu snapshot investasi.':'Cakupan uji mencakup transaksi dan status belum selesai.')}</p>
      <CheckField label="Izinkan data contoh untuk Ruang Uji" checked={consent} onChange={setConsent}/>
      <PreviewButton busy={busy} disabled={!consent}>Setujui koneksi uji</PreviewButton>
    </NamedForm>:<button type="button" className="btn secondary" onClick={()=>setOpen(true)}><Link2 size={16} aria-hidden="true"/>{t('Tinjau koneksi')}</button>}
  </article>;
}

function SheetSync({state,mutate,busy}) {
  const {t}=useCopy();
  const [label,setLabel]=useState(''),[platform,setPlatform]=useState('Google Sheets');
  const sheets=state.sheets??[];
  return <Panel title="Sinkron spreadsheet contoh" description="Uji sampai lima tujuan dan lihat formula contoh yang tetap tersimpan.">
    <ul className="preview-rows">{sheets.map(row=><li key={row.id}>
      <div><strong>{row.label}</strong><small>{row.platform} · {row.synced?t('Terakhir {date} · {n} baris',{date:row.synced,n:row.rows}):t('Belum sinkron')}</small>
        <code>{row.formula}</code></div>
      <button type="button" className="quiet" disabled={busy} onClick={()=>void mutate({type:'sheet-sync',id:row.id})}>{t('Sinkron contoh')}</button>
    </li>)}</ul>
    <Details title="Tambah tujuan uji">
      <NamedForm onSubmit={async()=>{if(await mutate({type:'sheet-add',label,platform}))setLabel('');}}>
        <div className="preview-fields"><TextField label="Nama workbook" value={label} onChange={setLabel}/>
          <Choice label="Platform" value={platform} onChange={setPlatform} items={['Google Sheets','Excel']}/></div>
        <PreviewButton busy={busy} disabled={!label.trim()||sheets.length>=5}>Simpan tujuan uji</PreviewButton>
      </NamedForm>
    </Details>
  </Panel>;
}

function ServiceForm({state,today,mutate,busy}) {
  const {t,money}=useCopy();
  const blank={service:'transfer',recipient:'',amount:null,date:today,account:'bank'};
  const [draft,setDraft]=useState(blank);
  const [review,setReview]=useState(null);
  const [problem,setProblem]=useState(null);
  const product=serviceOptions.find(row=>row.id===draft.service);
  const set=(key,value)=>{setReview(null);setProblem(null);setDraft(old=>({...old,[key]:value}));};
  function check() {
    try {setReview(serviceSummary(draft,state,today));setProblem(null);}
    catch(error){setProblem(error.message);}
  }
  return <NamedForm onSubmit={async()=>{
    if(!review){check();return;}
    if(await mutate({type:'service-create',...draft,confirmed:true})){setDraft(blank);setReview(null);}
  }}>
    <div className="preview-fields">
      <Choice label="Jenis layanan" value={draft.service} onChange={value=>set('service',value)}
        items={serviceOptions.map(row=>({value:row.id,label:row.label}))}/>
      <TextField label="Penerima atau tujuan uji" value={draft.recipient} onChange={value=>set('recipient',value)}
        placeholder="Contoh: Tujuan A"/>
      {product.amount&&<Num label="Jumlah uji" value={draft.amount} onChange={value=>set('amount',value)} example={150000}/>}
      {product.payment&&<LedgerAccount ledger={state.ledger} value={draft.account} onChange={value=>set('account',value)} onlyRupiah/>}
      <DateField label="Tanggal permintaan" value={draft.date} onChange={value=>set('date',value)} min={today}/>
    </div>
    {problem&&<Notice tone="error">{problem}</Notice>}
    {review&&<div className="preview-review">
      <h3>{t('Periksa permintaan uji')}</h3>
      <OutputRows items={[
        ['Jenis layanan',t(product.label)],['Penerima atau tujuan uji',review.recipient],
        ['Tanggal',review.date],...(product.amount?[['Jumlah uji',money(review.amount)]]:[]),
        ...(!product.payment?[]:[['Biaya contoh',money(review.fee)],['Total uji',money(review.amount+review.fee)]]),
      ]}/>
    </div>}
    <PreviewButton busy={busy} disabled={!draft.recipient.trim()||product.amount&&!(draft.amount>0)}>
      {review?'Konfirmasi permintaan uji':'Pratinjau permintaan'}
    </PreviewButton>
  </NamedForm>;
}

export function Services({state,today,mutate,busy}) {
  const {t,money}=useCopy();
  return <>
    <Panel title="Koneksi sumber data" description="Setujui cakupan, sinkronkan data contoh, lalu uji duplikat, kegagalan, dan pencabutan akses.">
      <div className="preview-three">{Object.keys(providerLabels).map(id=><Provider key={id} {...{id,mutate,busy}} connection={state.providers[id]}/>)}</div>
      <a className="preview-inline-link" href={linkTo('aktivitas')}>{t('Lihat hasil sinkron di transaksi')}<ArrowRight size={16} aria-hidden="true"/></a>
    </Panel>
    <div className="preview-split">
      <Panel title="Simulasi tindakan mitra" description="Coba pembayaran, simpanan, kredit, pembatalan, uang kembali, atau permintaan konsultasi dengan data uji.">
        <ServiceForm {...{state,today,mutate,busy}}/>
      </Panel>
      <Panel title="Riwayat permintaan uji" description="Pilih respons mitra contoh untuk melihat hasil, kegagalan, dan percobaan ulang.">
        {state.services.length===0&&<p className="muted">{t('Permintaan yang dikonfirmasi akan muncul di sini.')}</p>}
        <ul className="preview-rows service-log">{state.services.toReversed().map(row=><li key={row.id}>
          <div><strong>{t(serviceOptions.find(option=>option.id===row.product)?.label)} · {row.recipient}</strong>
            <small>{row.date} · {row.amount>0?money(row.amount)+' · ':''}{t(statusLabel(row.status))}
              {' · '}{t('Percobaan {n}',{n:row.attempts})}</small>{row.reason&&<small className="negative">{t(row.reason)}</small>}</div>
          {row.status==='pending'&&<div className="preview-actions">
            <button type="button" className="quiet" disabled={busy||row.date>today}
              onClick={()=>void mutate({type:'service-resolve',id:row.id,success:true})}>{t('Uji berhasil')}</button>
            <button type="button" className="quiet" disabled={busy}
              onClick={()=>void mutate({type:'service-resolve',id:row.id,success:false})}>{t('Uji gagal')}</button>
          </div>}
          {row.status==='failed'&&<button type="button" className="quiet" disabled={busy}
            onClick={()=>void mutate({type:'service-retry',id:row.id})}>{t('Coba lagi')}</button>}
        </li>)}</ul>
      </Panel>
    </div>
    <SheetSync {...{state,mutate,busy}}/>
  </>;
}
