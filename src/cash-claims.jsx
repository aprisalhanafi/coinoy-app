import {useState} from 'react';
import {claimReceived,claimRemaining} from '../domain/cash-claims.js';
import {useCopy} from './i18n.jsx';
import {CheckField,DateField,Details,Extras,Num,Panel,TextField} from './ui.jsx';

function Claim({claim,today,balanceDate,day,onAction,busy}) {
  const {t,money}=useCopy();
  const [mode,setMode]=useState(null);
  const [date,setDate]=useState(today);
  const [amount,setAmount]=useState(null);
  const [included,setIncluded]=useState(false);
  const [expected,setExpected]=useState(claim.expectedDate);
  const [approved,setApproved]=useState(claim.approved);
  const [correction,setCorrection]=useState(null);
  const received=claimReceived(claim), remaining=claimRemaining(claim);
  const active=remaining>0&&!claim.closed;
  const overdue=active&&claim.expectedDate&&claim.expectedDate<today;
  const status=remaining===0?'Sudah cair':claim.closed?'Klaim ditutup':received?'Cair sebagian':claim.approved?'Disetujui':'Menunggu pencairan';

  function begin(next) {
    setDate(today);setAmount(null);setIncluded(false);
    setExpected(claim.expectedDate);setApproved(claim.approved);setMode(next);
  }
  async function submit(event) {
    event.preventDefault();
    const result=await onAction({type:'claim-'+mode,id:claim.id,date,amount,approved,
      expectedDate:expected,includedInBalance:date===balanceDate&&included});
    if(result)setMode(null);
  }

  return <article className="cash-commitment">
    <div className="cash-commitment-head">
      <div><h3>{claim.label}</h3><p>{t(status)} · {day(claim.date)}</p></div><strong>{money(claim.amount)}</strong>
    </div>
    {received>0&&<p>{t('Sudah cair {paid}.',{paid:money(received)})}</p>}
    {active&&<p>{t('Menunggu {amount}.',{amount:money(remaining)})} {claim.expectedDate&&
      t(overdue?'Lewat perkiraan {date}.':'Perkiraan {date}.',{date:day(claim.expectedDate)})}</p>}
    {active&&!mode&&<div className="cash-actions">
      <button type="button" className="quiet" onClick={()=>begin('receive')}>{t('Catat pencairan')}</button>
      <button type="button" className="quiet" onClick={()=>begin('review')}>{t('Perbarui status')}</button>
      <button type="button" className="quiet" onClick={()=>begin('close')}>{t('Tutup klaim')}</button>
    </div>}
    {overdue&&<Details title="Draf tindak lanjut">
      <p>{t('Halo, izin cek status penggantian biaya {label}. Sisa yang belum cair {amount}. Apakah sudah ada perkiraan tanggal pencairan?',
        {label:claim.label,amount:money(remaining)})}</p>
    </Details>}
    {active&&mode&&<form className="cash-form" onSubmit={submit}>
      {mode==='receive'&&<>
        <Num label="Jumlah yang cair" value={amount} onChange={setAmount} example={remaining}/>
        <DateField label="Tanggal uang masuk" value={date} onChange={setDate} min={claim.date} max={today}/>
        {date===balanceDate&&<CheckField label="Sudah termasuk di saldo" checked={included} onChange={setIncluded}/>}
      </>}
      {mode==='review'&&<>
        <DateField label="Perkiraan pencairan" value={expected} onChange={setExpected} min={claim.date} required={false}/>
        <CheckField label="Klaim sudah disetujui" checked={approved} onChange={setApproved}/>
      </>}
      {mode==='close'&&<p>{t('Tutup klaim ini? Pengeluaran dan pencairan yang sudah dicatat tetap ada.')}</p>}
      <div className="cash-actions">
        <button type="submit" className="btn primary" disabled={busy||(mode==='receive'&&!amount)}>{t('Konfirmasi')}</button>
        <button type="button" className="quiet" onClick={()=>setMode(null)}>{t('Kembali')}</button>
      </div>
    </form>}
    {claim.receipts.length>0&&<Details title="Riwayat pencairan">
      {claim.receipts.map(row=><div className="cash-payment" key={row.id}>
        <p>{day(row.date)} · {money(row.amount)} {row.voided&&'· '+t('Dikoreksi')}</p>
        {!row.voided&&(correction===row.id?<div className="cash-actions">
          <button type="button" className="btn secondary" disabled={busy} onClick={async()=>{
            if(await onAction({type:'claim-correct-receipt',id:claim.id,receiptId:row.id}))setCorrection(null);
          }}>{t('Konfirmasi koreksi')}</button>
          <button type="button" className="quiet" onClick={()=>setCorrection(null)}>{t('Kembali')}</button>
        </div>:<button type="button" className="quiet" onClick={()=>setCorrection(row.id)}>{t('Koreksi pencairan')}</button>)}
      </div>)}
    </Details>}
  </article>;
}

export function CashClaims({claims,today,balanceDate,day,onAction,busy}) {
  const {t}=useCopy();
  const initial={label:'',amount:null,date:today,expectedDate:null,includedInBalance:false};
  const [draft,setDraft]=useState(initial);
  const set=fields=>setDraft(old=>({...old,...fields}));
  async function add(event) {
    event.preventDefault();
    if(await onAction({...draft,type:'claim-add',includedInBalance:draft.date===balanceDate&&draft.includedInBalance}))setDraft(initial);
  }
  return <Panel title="Penggantian biaya" anchor="cash-claims" description="Catat uang yang ditalangi dan cek kapan pencairannya masuk.">
    <Details title="Catat pengeluaran yang ditalangi">
      <form className="cash-form" onSubmit={add}>
        <div className="form-grid">
          <TextField label="Uang untuk apa?" value={draft.label} onChange={label=>set({label})} maxLength={80} placeholder="Contoh: tiket dinas kantor"/>
          <Num label="Berapa yang kamu bayar dulu?" value={draft.amount} onChange={amount=>set({amount})} example={650000}/>
          <DateField label="Tanggal dibayar" value={draft.date} max={today} onChange={date=>set({date,includedInBalance:false})}/>
        </div>
        <Extras includes={['Perkiraan uang kembali',...(draft.date===balanceDate?['Sudah termasuk di saldo']:[])]}>
          <DateField label="Perkiraan uang kembali" value={draft.expectedDate} min={draft.date} required={false} onChange={expectedDate=>set({expectedDate})}/>
          {draft.date===balanceDate&&<CheckField label="Sudah termasuk di saldo" checked={draft.includedInBalance}
            onChange={includedInBalance=>set({includedInBalance})}/>}
        </Extras>
        <button type="submit" className="btn primary" disabled={busy||!draft.label.trim()||!draft.amount}>{t('Simpan penggantian biaya')}</button>
      </form>
    </Details>
    {claims.length>0&&<div className="cash-decisions cash-claim-list">
      {claims.toReversed().map(claim=><Claim key={claim.id} {...{claim,today,balanceDate,day,onAction,busy}}/>)}
    </div>}
  </Panel>;
}
