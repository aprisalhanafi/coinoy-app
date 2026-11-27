import {useState} from 'react';
import {Combine, UserRound, UsersRound} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {MoneyRows, Num} from '../ui.jsx';

const modes=[
  {value:'solo',label:'Pribadi',description:'Pemasukan dan pengeluaran dikelola di akunmu.',Icon:UserRound},
  {value:'shared',label:'Berbagi',description:'Anggaran masing-masing, tujuan dan tagihan tertentu dikelola bersama.',Icon:UsersRound},
  {value:'combined',label:'Gabungan',description:'Dua pemasukan untuk satu anggaran bulanan. Keduanya menyetujui akses.',Icon:Combine},
];

export const modeLabel=value=>modes.find(mode=>mode.value===value)?.label??'Berbagi';

export function MoneyModePicker({mode,onChange}) {
  const {t}=useCopy();
  return <section className="money-mode-options" aria-label={t('Cara mengatur uang')}>
    {modes.map(({value,label,description,Icon})=>{
      const content=<><Icon size={19} aria-hidden="true"/><strong>{t(label)}</strong><small>{t(description)}</small></>;
      return value==='solo'&&!onChange?<a key={value} href="#rencana/anggaran">{content}</a>:onChange?
        <button key={value} type="button" aria-pressed={value===mode} onClick={()=>onChange(value)}>{content}</button>:
        <div key={value} data-current={value===mode}>{content}</div>;
    })}
  </section>;
}

export function HouseholdBudget({room,send,busy}) {
  const {t,money}=useCopy();
  const [confirm,setConfirm]=useState(false);
  const [amount,setAmount]=useState(room.household?.monthlyBudget??null);
  const joint=room.household;
  if(!joint)return <section className="household-monthly">
    <h3>{t(room.requestedMode==='combined'?'Persetujuan Gabungan':'Satu anggaran bulanan')}</h3>
    <p>{t(room.approvedCombined?'Menunggu anggota lain menyetujui Gabungan.':'Gabungan menggunakan pemasukan bersih kedua akun. Rincian pribadi lain mengikuti Izin berbagi.')}</p>
    <div className="preview-actions">
      {!room.approvedCombined&&<button type="button" className="btn secondary" disabled={busy}
        onClick={()=>void send({type:'approve-combined'})}>{t('Setujui berbagi pemasukan untuk Gabungan')}</button>}
      {room.requestedMode==='combined'&&<button type="button" className="quiet" disabled={busy} onClick={()=>void send({type:'use-shared'})}>{t('Pakai Berbagi')}</button>}
    </div>
  </section>;
  const mine=joint.incomes[room.role==='owner'?0:1];
  const other=joint.incomes[room.role==='owner'?1:0];
  const format=value=>Number.isFinite(value)?money(value):t('Belum diisi');
  return <section className="household-monthly">
    <h3>{t('Anggaran bulanan gabungan')}</h3>
    <MoneyRows items={[
      {label:'Pemasukan saya',value:format(mine)}, {label:'Pemasukan anggota lain',value:format(other)},
      {label:'Pemasukan gabungan',value:format(joint.income)},
      {label:'Sisa setelah anggaran gabungan',value:format(joint.income!==null&&joint.monthlyBudget!==null?joint.income-joint.monthlyBudget:null)},
    ]}/>
    <form className="household-budget-form" onSubmit={event=>{
      event.preventDefault();
      if(Number.isInteger(amount)&&amount!==joint.monthlyBudget&&!busy)void send({type:'combined-budget',amount});
    }}>
      <Num label="Total anggaran bersama per bulan" value={amount} onChange={setAmount} example={5000000}/>
      <button type="submit" className="btn secondary" disabled={busy||!Number.isInteger(amount)||amount===joint.monthlyBudget}>{t('Simpan anggaran bersama')}</button>
    </form>
    <p className="muted small">{t('Kedua anggota bisa mengubah anggaran. Anggaran pribadi dan rekening tetap dikelola dari akun masing-masing.')}</p>
    <div className="preview-actions">
      <button type="button" className="quiet" disabled={busy} onClick={()=>{if(confirm)void send({type:'use-shared'});else setConfirm(true);}}>
        {t(confirm?'Konfirmasi pindah ke Berbagi':'Pakai Berbagi')}</button>
      {confirm&&<button type="button" className="quiet" onClick={()=>setConfirm(false)}>{t('Batal')}</button>}
    </div>
  </section>;
}
