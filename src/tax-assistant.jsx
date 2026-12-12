import {useMemo,useState} from 'react';
import {Check,Copy,Download,ReceiptText,TriangleAlert} from 'lucide-react';
import {taxReturn,taxReturnCsv,taxYear} from '../domain/tax-return.js';
import {downloadData} from './file-data.jsx';
import {useCopy} from './i18n.jsx';
import {ChoicePills,Details,Notice,Panel} from './ui.jsx';
import {track} from './usage.js';
import './tax-assistant.css';

const steps=[
  'Unduh bukti potong A1 di Coretax: Portal Saya → Dokumen Saya.',
  'Buat konsep SPT: Surat Pemberitahuan (SPT) → Buat Konsep SPT → PPh Orang Pribadi, tahun pajak {year}.',
  'Cocokkan bukti potong yang sudah terisi otomatis: penghasilan bruto dan PPh yang dipotong.',
  'Isi daftar harta per 31 Desember (Lampiran 1 Bagian A) dari daftar di halaman ini.',
  'Isi daftar utang kalau ada, dari daftar utang di halaman ini.',
  'Isi daftar tanggungan (Lampiran 1 Bagian C).',
  'Periksa hasil hitung, lalu kirim SPT sebelum 31 Maret {next}.',
];

// Checklist ticks only: which steps are done, kept in this browser. No amounts or names.
function useChecklist(year) {
  const key='coinoy.spt.'+year;
  const [done,setDone]=useState(()=>{
    try {return JSON.parse(localStorage.getItem(key)??'[]');} catch {return [];}
  });
  const toggle=index=>setDone(current=>{
    const next=current.includes(index)?current.filter(item=>item!==index):[...current,index];
    try {localStorage.setItem(key,JSON.stringify(next));} catch {}
    return next;
  });
  return [done,toggle];
}

function CopyAmount({value}) {
  const {t,money}=useCopy();
  const [copied,setCopied]=useState(false);
  return <span className="tax-amount">
    <strong>{money(value)}</strong>
    <button type="button" className="tax-copy" aria-label={t('Salin {amount}',{amount:money(value)})} onClick={async()=>{
      try {await navigator.clipboard.writeText(String(value));setCopied(true);setTimeout(()=>setCopied(false),1500);} catch {}
    }}>{copied?<Check size={15} aria-hidden="true"/>:<Copy size={15} aria-hidden="true"/>}<span>{t(copied?'Tersalin':'Salin')}</span></button>
  </span>;
}

function Rows({rows}) {
  return <ul className="tax-rows">{rows.map(row=><li key={row.key}>
    <span className="tax-row-name"><span>{row.name}</span>{row.note&&<small>{row.note}</small>}</span>
    {row.warning?<span className="tax-warning"><TriangleAlert size={15} aria-hidden="true"/>{row.warning}</span>:<CopyAmount value={row.value}/>}
  </li>)}</ul>;
}

export function TaxAssistant({ledger,workspace,today}) {
  const {t,money,day}=useCopy();
  const current=taxYear(today);
  const [year,setYear]=useState(current);
  const report=useMemo(()=>taxReturn({ledger,workspace,year,today}),[ledger,workspace,year,today]);
  const [done,toggle]=useChecklist(year);
  const empty=!report.cash.length&&!report.investments.length&&!report.property.length;
  return <div className="tax-assistant">
    <ChoicePills label="Tahun pajak" value={year} onChange={setYear}
      items={[current,current-1].map(option=>({value:option,label:String(option)}))}/>
    {!report.final&&<Notice tone="warning">{t('Tahun pajak {year} belum selesai. Angka di bawah posisi hari ini dan masih berubah sampai 31 Desember.',{year})}</Notice>}
    <Notice>{t('Coinoy tidak mengirim apa pun ke DJP. Halaman ini membantu menyiapkan isian; cek ulang dengan petunjuk resmi di Coretax sebelum mengirim.')}</Notice>

    <Panel title="Harta per 31 Desember" description="Kas dan setara kas memakai saldo 31 Desember. Harta lain umumnya dilaporkan sebesar harga perolehan.">
      {empty&&<p className="tax-note">{t('Belum ada rekening atau aset yang tercatat untuk tahun ini.')}</p>}
      {report.cash.length>0&&<section className="tax-group"><h3>{t('Kas dan setara kas')}</h3>
        <Rows rows={report.cash.map(row=>({key:row.id,name:row.name,note:t(row.kind),value:row.rupiah,
          warning:row.needsCheck?t('Saldo minus: cocokkan saldo awal dulu'):null}))}/>
        <p className="tax-note">{t('Coretax juga meminta nomor rekening dan nama bank; lihat di aplikasi bank.')}</p>
      </section>}
      {report.investments.length>0&&<section className="tax-group"><h3>{t('Investasi')}</h3>
        <Rows rows={report.investments.map(row=>({key:row.id,name:row.label,
          note:[t(row.group),row.acquired&&t('diperoleh {year}',{year:row.acquired}),
            row.market!==null&&t('nilai terakhir {amount}',{amount:money(row.market)})].filter(Boolean).join(' · '),value:row.cost}))}/>
        <p className="tax-note">{t('Angka yang disalin adalah harga perolehan unit yang masih dimiliki pada 31 Desember.')}</p>
      </section>}
      {report.property.length>0&&<section className="tax-group"><h3>{t('Kendaraan, tanah, bangunan, dan harta lain')}</h3>
        <Rows rows={report.property.map(row=>({key:row.id,name:row.label,note:t(row.group),value:row.value}))}/>
        <p className="tax-note">{t('Ini nilai yang kamu catat di Portofolio. Untuk SPT, isi harga dan tahun perolehannya.')}</p>
      </section>}
      {!empty&&<p className="tax-total">{t('Jumlah yang terbaca')}: <strong>{money(report.totals.assets)}</strong></p>}
    </Panel>

    <Panel title="Utang per 31 Desember" description="Sisa utang pada akhir tahun. Kalau tidak ada, jawab Tidak di induk SPT.">
      {report.debts.length?<Rows rows={report.debts.map(row=>({key:row.id+row.kind,name:row.label,
        note:[t(row.kind),row.since&&t('sejak {year}',{year:row.since})].filter(Boolean).join(' · '),value:row.amount}))}/>
        :<p className="tax-note">{t('Tidak ada utang yang tercatat di Coinoy untuk akhir tahun ini.')}</p>}
    </Panel>

    <Panel title="Penghasilan" description="Penghasilan dari bukti potong A1 biasanya sudah terisi otomatis di Coretax.">
      {report.salary?<p>{t('Gaji yang masuk rekening selama {year}: {amount} dari {count} transaksi.',
        {year,amount:money(report.salary.amount),count:report.salary.count})}</p>
        :<p className="tax-note">{t('Belum ada gaji tercatat di tahun ini.')}</p>}
      <p className="tax-note">{t('Gaji di rekening sudah dipotong pajak dan iuran, jadi biasanya lebih kecil dari penghasilan bruto di A1. Pakai angka di bukti potong untuk SPT.')}</p>
      {report.income.filter(row=>row.id!=='gaji').length>0&&<Details title="Pemasukan lain yang tercatat" icon={ReceiptText}>
        <ul className="tax-rows">{report.income.filter(row=>row.id!=='gaji').map(row=><li key={row.id}>
          <span className="tax-row-name"><span>{t(row.name)}</span><small>{t('{count} transaksi',{count:row.count})}</small></span>
          <strong>{money(row.amount)}</strong></li>)}</ul>
        <p className="tax-note">{t('Bunga deposito dan penghasilan final lain dilaporkan terpisah dari gaji.')}</p>
      </Details>}
    </Panel>

    <Panel title="Langkah di Coretax" description="Centang yang sudah selesai. Tandanya hanya disimpan di browser ini.">
      <ol className="tax-steps">{steps.map((step,index)=><li key={index}>
        <label className="cash-check"><input type="checkbox" checked={done.includes(index)} onChange={()=>toggle(index)}/>
          <span>{t(step,{year,next:year+1})}</span></label></li>)}</ol>
      <div className="tax-actions">
        <button type="button" className="btn secondary" onClick={()=>{
          downloadData(taxReturnCsv(report),`coinoy-spt-${year}.csv`,'text/csv');track('tax.csv');
        }}><Download size={16} aria-hidden="true"/>{t('Unduh daftar harta dan utang (CSV)')}</button>
      </div>
      <p className="tax-note">{t('Data per {date}.',{date:day(report.final?report.asOf:today)})}</p>
    </Panel>
  </div>;
}
