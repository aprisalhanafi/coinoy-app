import {useState} from 'react';
import {Download} from 'lucide-react';
import {holdingNumbers} from '../../domain/preview/assets.js';
import {activity,amountForCategory,balances,sumActivity} from '../../domain/preview/ledger.js';
import {csvText,currencies,monthAfter,workMonth} from '../../domain/preview/values.js';
import {useCopy} from '../i18n.jsx';
import {ChoicePills,DateField,Details,Extras,Notice,Num,Panel,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,OutputRows,PreviewButton,download} from './shared.jsx';

function Trades({holding,today,mutate,busy}) {
  const blank={trade:'buy',date:today,units:null,price:null,fee:0,cash:null};
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const valid=draft.trade==='dividend'?draft.cash>0:draft.units>0&&draft.price>0&&draft.fee!=null;
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'trade',id:holding.id,...draft}))setDraft(blank);}}>
    <ChoicePills label="Aktivitas" value={draft.trade} onChange={value=>set('trade',value)} items={[
      {value:'buy',label:'Beli'},{value:'sell',label:'Jual'},{value:'dividend',label:'Dividen'},
    ]}/>
    <div className="preview-fields">
      <DateField label="Tanggal" value={draft.date} onChange={value=>set('date',value)} max={today}/>
      {draft.trade==='dividend'?<Num label="Dividen atau kupon yang diterima" value={draft.cash} onChange={value=>set('cash',value)} example={80000}/>:<>
        <Num label="Berapa unit/lembar" value={draft.units} onChange={value=>set('units',value)} integer={false} unit="" example={500}/>
        <Num label="Harga per unit" value={draft.price} onChange={value=>set('price',value)} integer={false} example={1300}/>
      </>}
    </div>
    {draft.trade!=='dividend'&&<Extras includes={['Biaya transaksi']}>
      <Num label="Biaya transaksi" value={draft.fee} onChange={value=>set('fee',value)} example={5000}/>
    </Extras>}
    <PreviewButton busy={busy} disabled={!valid}>Simpan aktivitas investasi</PreviewButton>
  </NamedForm>;
}

function Valuation({holding,today,mutate,busy}) {
  const [price,setPrice]=useState(holding.mark?.price??null);
  const [source,setSource]=useState(holding.mark?.source??'');
  const [date,setDate]=useState(holding.mark?.date??today);
  return <NamedForm onSubmit={()=>mutate({type:'price',id:holding.id,price,source,date})}>
    <div className="preview-fields">
      <Num label="Harga per unit" value={price} onChange={setPrice} integer={false} example={1320}/>
      <TextField label="Sumber harga" value={source} onChange={setSource} maxLength={100}/>
      <DateField label="Tanggal valuasi" value={date} onChange={setDate} max={today}/>
    </div>
    <PreviewButton busy={busy} disabled={!(price>0)||!source.trim()}>Simpan valuasi</PreviewButton>
  </NamedForm>;
}

function AssetForm({today,mutate,busy}) {
  const blank={label:'',kind:'Aset lain',value:null,date:today};
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'asset',...draft}))setDraft(blank);}}>
    <div className="preview-fields">
      <TextField label="Nama aset atau utang" value={draft.label} onChange={value=>set('label',value)}/>
      <Choice label="Jenis aset" value={draft.kind} onChange={value=>set('kind',value)} items={['Rumah','Kendaraan','Aset lain','Utang']}/>
      <Num label="Nilai saat ini" value={draft.value} onChange={value=>set('value',value)} example={13000000}/>
      <DateField label="Tanggal valuasi" value={draft.date} onChange={value=>set('date',value)} max={today}/>
    </div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||draft.value==null}>Simpan aset</PreviewButton>
  </NamedForm>;
}

export function Wealth({state,today,mutate,busy,personal=false}) {
  const {t,money,signed,decimal,percent}=useCopy();
  const [name,setName]=useState(''),[kind,setKind]=useState('Reksa dana');
  const holdings=state.holdings.map(holding=>({holding,numbers:holdingNumbers(holding,today)}));
  const investments=holdings.reduce((sum,row)=>sum+(row.numbers.value??0),0);
  const accounts=balances(state.ledger).reduce((sum,row)=>sum+row.rupiah,0);
  const manual=state.assets.reduce((sum,row)=>sum+row.value*(row.kind==='Utang'?-1:1),0);
  const knownAccounts=state.ledger.accounts.length>0;
  const knownPortfolio=holdings.some(row=>row.numbers.value!==null);
  const knownAssets=state.assets.length>0;
  return <>
    <BigFigures items={[{label:'Kekayaan bersih tercatat',value:money(!personal||knownAccounts||knownPortfolio||knownAssets?accounts+manual+investments:null),
      detail:holdings.some(row=>row.numbers.value===null)?'Ada investasi yang belum memiliki harga.':undefined},
      {label:'Investasi yang sudah dinilai',value:money(!personal||knownPortfolio?investments:null)},
      {label:'Aset dan utang manual',value:money(!personal||knownAssets?manual:null)}]}/>
    <div className="preview-split">
      <Panel title="Portofolio investasi" description="Lihat posisi, lot, laba rugi, dan harga yang terakhir dicatat.">
        {holdings.map(({holding,numbers})=><Details key={holding.id} title={holding.name}
          description={t(holding.kind)+' · '+money(numbers.value)} open={holding.id==='fund-example'}>
          <OutputRows items={[
            ['Jumlah unit',decimal(numbers.units)],
            ['Modal unit tersisa',money(numbers.basis)],
            ['Untung atau rugi dari aset yang sudah dijual',signed(numbers.realized)],
            ['Untung atau rugi dari aset yang belum dijual',signed(numbers.unrealized)],
            ['Dividen atau kupon',money(numbers.dividends)],
            ['Imbal hasil berbobot uang (tahunan)',percent(numbers.rate),'Butuh harga pada tanggal hari ini.'],
          ]}/>
          {holding.mark&&<p className="muted small">{t('Sumber harga')} · {holding.mark.source} · {holding.mark.date}</p>}
          <Details title="Lot yang masih dimiliki">
            <ul className="preview-rows">{numbers.lots.map((lot,index)=><li key={lot.date+index}>
              <span>{lot.date}</span><strong>{decimal(lot.units)} {t('unit')}</strong><span>{money(lot.costPerUnit)} / {t('unit')}</span>
            </li>)}</ul>
          </Details>
          <Details title="Catat beli, jual, atau dividen"><Trades {...{holding,today,mutate,busy}}/></Details>
          <Details title="Perbarui harga"><Valuation {...{holding,today,mutate,busy}}/></Details>
        </Details>)}
        <Details title="Tambah investasi" open={personal&&!holdings.length}><NamedForm onSubmit={async()=>{if(await mutate({type:'holding',name,kind}))setName('');}}>
          <div className="preview-fields">
            <TextField label="Nama instrumen" value={name} onChange={setName}/>
            <Choice label="Jenis investasi" value={kind} onChange={setKind} items={['Saham','Reksa dana','Obligasi','Emas','Lainnya']}/>
          </div>
          <PreviewButton busy={busy} disabled={!name.trim()}>Simpan investasi</PreviewButton>
        </NamedForm></Details>
      </Panel>
      <Panel title="Aset lain dan utang" description="Tambahkan valuasi rumah, kendaraan, dan kewajiban di luar rekening.">
        <ul className="preview-rows">{state.assets.map(row=><li key={row.id}>
          <div><strong>{row.label}</strong><small>{t(row.kind)} · {row.date}</small></div>
          <strong>{money(row.kind==='Utang'?-row.value:row.value)}</strong>
        </li>)}</ul>
        <Details title="Tambah aset atau utang"><AssetForm {...{today,mutate,busy}}/></Details>
      </Panel>
    </div>
  </>;
}

function WorkbookReport({sheets}) {
  const {t}=useCopy();
  const [file,setFile]=useState(null),[notice,setNotice]=useState(null),[running,setRunning]=useState(false);
  return <Details title="Tambahkan hasil ke workbook Excel" description="Coinoy membuat salinan dengan tab laporan tambahan dan mempertahankan lembar serta rumus yang sudah ada.">
    <label className="field"><span>{t('Pilih workbook .xlsx')}</span>
      <input type="file" accept=".xlsx" disabled={running} onChange={event=>{setFile(event.target.files?.[0]??null);setNotice(null);}}/>
    </label>
    <button className="btn secondary" type="button" disabled={!file||running} onClick={async()=>{
      setRunning(true);setNotice(null);
      try {
        if(!file.name.toLowerCase().endsWith('.xlsx')||!file.size||file.size>5_000_000)throw new Error('Pilih file .xlsx maksimal 5 MB.');
        const {addWorkbookReport}=await import('./workbook.js');
        const {bytes,added}=addWorkbookReport(new Uint8Array(await file.arrayBuffer()),sheets);
        download(file.name.slice(0,-5).slice(0,95)+'-coinoy.xlsx',bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        setNotice({text:'Salinan tersedia dengan tab {tabs}.',tabs:added.join(', ')});
      } catch(error) {setNotice({tone:'error',text:error.message});}
      finally {setRunning(false);}
    }}>{t(running?'Membuat salinan…':'Unduh salinan dengan laporan')}</button>
    {notice&&<Notice live tone={notice.tone}>{t(notice.text,{tabs:notice.tabs})}</Notice>}
  </Details>;
}

export function Reports({state,today,personal=false,mutate,busy}) {
  const {t,money,signed}=useCopy();
  const period=workMonth(today,state.plan.cycle);
  const [from,setFrom]=useState(period.from),[to,setTo]=useState(today),[category,setCategory]=useState(''),[account,setAccount]=useState('');
  const [view,setView]=useState(''),[name,setName]=useState('');
  const entries=activity(state.ledger,{from:from??'',to:to??today,category,account});
  const total=sumActivity(entries,category);
  const previous=sumActivity(activity(state.ledger,{from:from&&monthAfter(from,-1),to:to&&monthAfter(to,-1),category,account}),category);
  const categoryRows=Object.entries(total.byCategory).sort((a,b)=>b[1]-a[1]).map(([key,amount])=>[
    t(state.ledger.categories.find(row=>row.id===key)?.name),amount,
  ]);
  const summary=[
    [t('Periode'),from,to],[t('Pemasukan'),total.income],[t('Pengeluaran'),total.expense],[t('Selisih masuk dan keluar'),total.net],
    [t('Perubahan dibanding periode lalu'),total.net-previous.net],
  ];
  const accountNames=new Map(state.ledger.accounts.map(row=>[row.id,row.name]));
  const table=[[t('Tanggal'),t('Keterangan'),t('Jenis transaksi'),t('Jumlah IDR'),
    ...(personal?[t('Rekening'),t('Mata uang'),t('Jumlah asli'),t('Kurs IDR per satu unit'),t('Status')]:[])],
    ...entries.map(row=>[row.date,row.label,row.kind,amountForCategory(row,category),...(personal?[
      accountNames.get(row.account),row.currency,row.amount/currencies[row.currency],row.rate,row.pending?t('Belum selesai'):t('Tercatat'),
    ]:[])])];
  const sheets=personal?[['Coinoy Ringkasan',summary],['Coinoy Mutasi',table],['Coinoy Kategori',categoryRows]]
    :[['Summary',summary],['Activity',table],['Categories',categoryRows]];
  const fileName=personal?'coinoy-laporan':'coinoy-laporan-uji';
  async function exportExcel() {
    const {exportWorkbook}=await import('./workbook.js');
    download(fileName+'.xlsx',exportWorkbook(sheets),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  return <>
    <Panel title="Laporan arus kas" description="Saring berdasarkan periode dan buka transaksi yang membentuk total."
      action={<div className="preview-actions">
        <button type="button" className="btn secondary" onClick={()=>download(fileName+'.csv',csvText(table))}>
          <Download size={16} aria-hidden="true"/>{t('CSV')}</button>
        <button type="button" className="btn secondary" onClick={()=>void exportExcel()}>{t('Excel')}</button>
      </div>}>
      {personal&&state.reportViews.length>0&&<Choice label="Tampilan laporan tersimpan" value={view} onChange={id=>{
        setView(id);
        const saved=state.reportViews.find(row=>row.id===id);
        if(saved){setFrom(saved.from);setTo(saved.to);setCategory(saved.category);setAccount(saved.account);}
      }} items={[{value:'',label:'Filter saat ini'},...state.reportViews.map(row=>({value:row.id,label:row.label}))]}/>}
      <div className="preview-fields">
        <DateField label="Dari tanggal" value={from} onChange={setFrom} max={to} required={false}/>
        <DateField label="Sampai tanggal" value={to} onChange={setTo} min={from} required={false}/>
        <Choice label="Filter kategori" value={category} onChange={setCategory}
          items={[{value:'',label:'Semua kategori'},...state.ledger.categories.map(row=>({value:row.id,label:row.name}))]}/>
        <Choice label="Filter rekening" value={account} onChange={setAccount}
          items={[{value:'',label:'Semua rekening'},...state.ledger.accounts.map(row=>({value:row.id,label:row.name}))]}/>
      </div>
      {personal&&<Details title="Simpan filter laporan"><NamedForm onSubmit={async()=>{
        if(await mutate({type:'report-view',id:view||undefined,label:name,from,to,category,account})){setName('');setView('');}
      }}>
        <TextField label="Nama tampilan" value={name} onChange={setName} maxLength={80} placeholder="Rekap pengeluaran bulanan"/>
        <div className="preview-actions">
          <PreviewButton {...{busy}} disabled={!name.trim()}>Simpan tampilan</PreviewButton>
          {view&&<button type="button" className="quiet" disabled={busy} onClick={async()=>{
            if(await mutate({type:'report-remove',id:view})){setView('');setName('');}
          }}>{t('Hapus filter tersimpan')}</button>}
        </div>
      </NamedForm></Details>}
      <BigFigures items={[{label:'Selisih masuk dan keluar',value:signed(total.net)},{label:'Pemasukan',value:money(total.income)},
        {label:'Pengeluaran',value:money(total.expense)},{label:'Perubahan dibanding periode lalu',value:signed(total.net-previous.net)}]}/>
      <div className="preview-split">
        <div className="preview-stack">
          <h3>{t('Pengeluaran per kategori')}</h3>
          <ul className="preview-meter-list">{categoryRows.map(([name,amount],index)=><li key={name+index}>
            <div><span>{name}</span><strong>{money(amount)}</strong></div>
            <progress max={Math.max(1,total.expense)} value={amount} aria-label={name}/>
          </li>)}</ul>
        </div>
        <Details title="Rincian transaksi">
          <ul className="preview-rows">{entries.slice(0,60).map(row=><li key={row.id}>
            <div><strong>{row.label}</strong><small>{row.date}</small></div><strong>{money(amountForCategory(row,category))}</strong>
          </li>)}</ul>
        </Details>
      </div>
    </Panel>
    {personal&&<WorkbookReport {...{sheets}}/>}
  </>;
}
