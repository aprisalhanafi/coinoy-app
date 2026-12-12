import {useState} from 'react';
import {comparePayoff} from '../../domain/private-workspace.js';
import {useCopy} from '../i18n.jsx';
import {Details,Extras,Notice,Num,Panel,TextField} from '../ui.jsx';
import {Choice,NamedForm,OutputRows,PreviewButton} from '../preview/shared.jsx';

const blank={label:'',balance:null,annual:null,payment:null,extra:0,upfront:0,fee:0};

function PayoffResult({title,path,fee=0}) {
  const {t,money}=useCopy();
  return <section className="advanced-result">
    <h3>{t(title)}</h3>
    {path.status==='paid'?<OutputRows items={[
      ['Lunas setelah',t('{n} bulan',{n:path.months})],
      ['Bunga selama pelunasan',money(path.interest)],
      ...(fee?[['Biaya pelunasan tambahan',money(fee)]]:[]),
      [fee?'Total termasuk biaya pelunasan':'Total yang dibayarkan',money(path.paid+fee)],
    ]}/>:<p className="muted small">{t(path.status==='limit'?'Belum lunas dalam 60 tahun.':'Cicilan tidak cukup untuk mengurangi pokok.')}</p>}
  </section>;
}

export function Payoff({state,mutate,busy,plan}) {
  const {t,money,signed}=useCopy();
  const [selected,setSelected]=useState('');
  const [draft,setDraft]=useState(blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const valid=draft.balance>0&&draft.annual!=null&&draft.annual<=80&&draft.payment>0&&
    draft.extra!=null&&draft.upfront!=null&&draft.upfront<=draft.balance&&draft.fee!=null;
  const result=valid?comparePayoff(draft):null;
  return <div className="preview-split">
    <Panel title="Bandingkan pelunasan" description="Uji tambahan cicilan atau pelunasan sebagian dari saldo hutang yang kamu catat.">
      {state.payoffs.length>0&&<Choice label="Simulasi pelunasan tersimpan" value={selected} onChange={id=>{
        setSelected(id);
        setDraft(state.payoffs.find(item=>item.id===id)??blank);
      }} items={[{value:'',label:'Simulasi baru'},...state.payoffs.map(row=>({value:row.id,label:row.label}))]}/>}
      <NamedForm onSubmit={async()=>{
        if(valid&&await mutate({...draft,type:'payoff'}))setSelected('');
      }}>
        <TextField label="Nama simulasi" value={draft.label} onChange={value=>set('label',value)} maxLength={80} placeholder="Cicilan kendaraan"/>
        <div className="preview-fields">
          <Num label="Sisa utang (tanpa bunga)" value={draft.balance} onChange={value=>set('balance',value)} example={45000000}/>
          <Num label="Bunga per tahun" value={draft.annual} onChange={value=>set('annual',value)} unit="%" integer={false} example={10}/>
          <Num label="Cicilan per bulan sekarang" value={draft.payment} onChange={value=>set('payment',value)} example={2000000}/>
          <Num label="Mau tambah bayar per bulan" value={draft.extra} onChange={value=>set('extra',value)} example={500000}/>
        </div>
        <Extras includes={['Bayar sekaligus di awal','Denda pelunasan']} open={draft.upfront>0||draft.fee>0}>
          <div className="preview-fields">
            <Num label="Bayar sekaligus di awal" value={draft.upfront} onChange={value=>set('upfront',value)} example={0}/>
            <Num label="Denda atau biaya pelunasan" value={draft.fee} onChange={value=>set('fee',value)} example={0}/>
          </div>
        </Extras>
        {draft.upfront>draft.balance&&<Notice tone="error">{t('Bayar pokok di awal tidak boleh melebihi sisa pokok.')}</Notice>}
        <PreviewButton busy={busy} disabled={!valid||!draft.label.trim()}>Simpan simulasi pelunasan</PreviewButton>
      </NamedForm>
    </Panel>
    <Panel title="Dampak ke biaya dan kas" description="Bunga dihitung dari sisa pokok dengan bunga tahunan dibagi 12. Cek aturan pelunasan dan biaya dari pemberi pinjaman.">
      {result?<div className="preview-stack">
        <PayoffResult title="Ikuti cicilan rutin" path={result.base}/>
        <PayoffResult title="Tambah pembayaran" path={result.accelerated} fee={draft.fee}/>
        <OutputRows items={[
          ['Penghematan bunga setelah biaya',signed(result.netSaving)],
          ['Kas tambahan di awal termasuk biaya',money(draft.upfront+draft.fee)],
          ...(plan?.configured?[['Sisa setelah tabungan dan tambahan cicilan',signed(plan.spare-draft.extra)]]:[]),
        ]}/>
        <Details title="Rincian sisa pokok setiap tahun">
          <ul className="preview-rows">{result.accelerated.rows.filter((row,index,all)=>row.month%12===0||index===all.length-1)
            .map(row=><li key={row.month}><span>{t('Bulan {n}',{n:row.month})}</span><strong>{money(row.remaining)}</strong></li>)}</ul>
        </Details>
      </div>:<p className="muted">{t('Isi sisa pokok, bunga, dan cicilan untuk melihat perbandingan.')}</p>}
    </Panel>
  </div>;
}
