import {useEffect,useState} from 'react';
import { Check, Users } from 'lucide-react';
import {billHighlights,budgetView,contributions,goalView,splitSuggestion,suggestedAllocations} from '../../domain/preview/planning.js';
import {dayAfter} from '../../domain/cash-calendar.js';
import {useCopy} from '../i18n.jsx';
import {CheckField,DateField,Details,Num,Panel,TextField} from '../ui.jsx';
import {BigFigures,Choice,LedgerCategory,NamedForm,OutputRows,PreviewButton} from './shared.jsx';

function BudgetForm({plan,mutate,busy}) {
  const [draft,setDraft]=useState(plan);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={()=>mutate({type:'budget',cycle:draft.cycle,income:draft.income,fixed:draft.fixed})}>
    <div className="preview-fields">
      <Num label="Pemasukan setelah potongan bulanan" value={draft.income} onChange={value=>set('income',value)} example={9800000}/>
      <Num label="Pengeluaran rutin di luar amplop" value={draft.fixed} onChange={value=>set('fixed',value)} example={4000000}/>
      <Num label="Tanggal mulai siklus (1–28)" unit="" value={draft.cycle} onChange={value=>set('cycle',value)} example={25}/>
    </div>
    <PreviewButton busy={busy} disabled={draft.income==null||draft.fixed==null||!(draft.cycle>=1&&draft.cycle<=28)}>Simpan anggaran</PreviewButton>
  </NamedForm>;
}

function EnvelopeForm({ledger,existing,mutate,busy,onDone}) {
  const [category,setCategory]=useState(existing?.category??'');
  const [amount,setAmount]=useState(existing?.amount??null);
  const [rollover,setRollover]=useState(existing?.rollover??false);
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'envelope',category,amount,rollover})){
    if(onDone)onDone();else{setCategory('');setAmount(null);setRollover(false);}
  }}}>
    <div className="preview-fields">
      {existing?<Num label="Batas amplop" value={amount} onChange={setAmount} example={600000}/>
        :<><LedgerCategory {...{ledger}} value={category} onChange={setCategory}/>
          <Num label="Batas amplop" value={amount} onChange={setAmount} example={600000}/></>}
    </div>
    <CheckField label="Bawa sisa siklus sebelumnya" checked={rollover} onChange={setRollover}/>
    <PreviewButton busy={busy} disabled={!category||amount==null}>Simpan amplop</PreviewButton>
  </NamedForm>;
}

function BillForm({bill,today,mutate,busy,onDone}) {
  const blank={label:'',date:dayAfter(today,7),amount:null,recurring:true,trial:false};
  const [draft,setDraft]=useState(bill??blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'bill',...draft})){if(onDone)onDone();else setDraft(blank);}}}>
    <div className="preview-fields">
      <TextField label="Nama tagihan" placeholder="Internet rumah" value={draft.label} onChange={value=>set('label',value)}/>
      <Num label="Jumlah tagihan" value={draft.amount} onChange={value=>set('amount',value)} example={299000}/>
      <DateField label="Jatuh tempo" value={draft.date} onChange={value=>set('date',value)}/>
    </div>
    <CheckField label="Berulang setiap bulan" checked={draft.recurring} onChange={value=>set('recurring',value)}/>
    <CheckField label="Trial akan ditagih" checked={draft.trial} onChange={value=>set('trial',value)}/>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!(draft.amount>0)}>Simpan tagihan</PreviewButton>
  </NamedForm>;
}

export function Budget({state,today,mutate,busy}) {
  const {t,money,signed}=useCopy();
  const budget=budgetView(state,today);
  const bills=billHighlights(state.bills,today);
  const [editing,setEditing]=useState(null);
  const [editingBill,setBill]=useState(null);
  return <>
    <BigFigures items={[{label:'Sisa untuk dialokasikan',value:money(budget.available)},{label:'Anggaran siklus',value:money(budget.committed)},
      {label:'Pengeluaran tercatat',value:money(budget.actual.expense)}]}/>
    <div className="preview-split">
      <Panel title="Amplop per kategori" description={t('{from} sampai {to}',budget.period)}>
        <ul className="preview-meter-list">{budget.lines.map(line=>{
          const label=state.ledger.categories.find(row=>row.id===line.category)?.name;
          const limit=line.amount+line.rolloverAmount;
          return <li key={line.id}>
            <div><strong>{t(label)}</strong><span>{money(line.spent)} / {money(limit)}</span></div>
            <progress max={Math.max(1,limit)} value={Math.min(line.spent,limit)} aria-label={t('Pemakaian {name}',{name:t(label)})}/>
            <div><small className={line.left<0?'negative':'muted'}>{t('Sisa {amount}',{amount:money(line.left)})}
              {line.rolloverAmount>0&&' · '+t('Bawaan {amount}',{amount:money(line.rolloverAmount)})}</small>
              <button type="button" className="quiet" onClick={()=>setEditing(line.id)}>{t('Ubah')}</button></div>
            {editing===line.id&&<EnvelopeForm ledger={state.ledger} existing={line} {...{mutate,busy}} onDone={()=>setEditing(null)}/>}
          </li>;
        })}</ul>
        <Details title="Tambah amplop"><EnvelopeForm ledger={state.ledger} {...{mutate,busy}}/></Details>
        <Details title="Pengaturan anggaran"><BudgetForm key={state.plan.income+'-'+state.plan.fixed+'-'+state.plan.cycle} plan={state.plan} {...{mutate,busy}}/></Details>
      </Panel>
      <Panel title="Tagihan dan langganan" description="Pantau kenaikan biaya, trial, dan jatuh tempo berikutnya.">
        <ul className="preview-rows">{bills.map(bill=><li key={bill.id}>
          <div><strong>{bill.label}</strong><small>{bill.due}{bill.trial?' · '+t('Trial') : ''}{bill.overdue?' · '+t('Lewat jatuh tempo'):''}</small>
            {bill.change!==0&&<small className={bill.change>0?'negative':'muted'}>{t('Perubahan {amount}',{amount:signed(bill.change)})}</small>}</div>
          <strong className="preview-value">{money(bill.amount)}</strong>
          <div className="preview-actions">
            <button type="button" className="quiet" onClick={()=>setBill(bill.id)}>{t('Ubah')}</button>
            <button type="button" className="quiet" disabled={busy} onClick={()=>void mutate({type:'bill-paid',id:bill.id})}>{t('Tandai lunas')}</button>
          </div>
        </li>)}</ul>
        {editingBill&&<Details open key={editingBill} title="Ubah tagihan">
          <BillForm bill={state.bills.find(row=>row.id===editingBill)} {...{today,mutate,busy}} onDone={()=>setBill(null)}/>
        </Details>}
        <Details title="Tambah tagihan"><BillForm {...{today,mutate,busy}}/></Details>
      </Panel>
    </div>
  </>;
}

function GoalForm({existing,mutate,busy,onDone}) {
  const blank={label:'',target:null,balance:0,contribution:0,deadline:null};
  const [draft,setDraft]=useState(existing??blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'goal',...draft})){if(onDone)onDone();else setDraft(blank);}}}>
    <div className="preview-fields">
      <TextField label="Nama tujuan" placeholder="Dana darurat" value={draft.label} onChange={value=>set('label',value)}/>
      <Num label="Jumlah target" value={draft.target} onChange={value=>set('target',value)} example={20000000}/>
      <Num label="Tabungan awal tujuan" value={draft.balance} onChange={value=>set('balance',value)} example={8500000}/>
      <Num label="Setoran per gajian" value={draft.contribution} onChange={value=>set('contribution',value)} example={1000000}/>
      <DateField label="Tanggal target" value={draft.deadline} onChange={value=>set('deadline',value)} required={false}/>
    </div>
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!(draft.target>0)||draft.balance==null||draft.contribution==null}>Simpan tujuan</PreviewButton>
  </NamedForm>;
}

function Payday({goals,budget,mutate,busy}) {
  const {t,money}=useCopy();
  const options=suggestedAllocations(goals,budget.available);
  const [draft,setDraft]=useState(null);
  const shown=draft??options;
  const assigned=shown.reduce((sum,part)=>sum+(part.amount??0),0);
  const published=budget.window;
  return <Panel title="Atur gaji ini" description="Tinjau pembagian dan tandai setoran setelah benar-benar tercatat.">
    <OutputRows items={[[ 'Sisa untuk dialokasikan',money(Math.max(0,budget.available))]]}/>
    {published?<ul className="preview-rows">{published.allocations.map(part=><li key={part.goal}>
      <div><strong>{goals.find(row=>row.id===part.goal)?.label}</strong><small>{money(part.amount)}</small></div>
      {part.paid?<span className="preview-mark"><Check size={16} aria-hidden="true"/> {t('Sudah disetor')}</span>:
        <button type="button" className="quiet" disabled={busy} onClick={()=>void mutate({type:'payday-post',id:published.id,goal:part.goal})}>{t('Catat setoran')}</button>}
    </li>)}</ul>:<NamedForm onSubmit={()=>mutate({type:'payday',allocations:shown.filter(part=>part.amount>0)})}>
      {goals.map(goal=><Num key={goal.id} label={goal.label} value={shown.find(row=>row.goal===goal.id)?.amount??0} onChange={amount=>{
        setDraft(old=>[...(old??options).filter(row=>row.goal!==goal.id),{goal:goal.id,amount}]);
      }} example={goal.contribution}/>)}
      <p className={assigned>budget.available?'negative':'muted'}>{t('Sisa setelah setoran {amount}',{amount:money(budget.available-assigned)})}</p>
      <PreviewButton busy={busy} disabled={assigned<=0||assigned>budget.available}>Simpan pembagian gaji</PreviewButton>
    </NamedForm>}
  </Panel>;
}

export function Goals({state,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [edit,setEdit]=useState(null);
  const budget=budgetView(state,today);
  return <div className="preview-split">
    <Panel title="Target tabungan" description="Estimasi ini memakai setoran yang kamu isi dan asumsi imbal hasil 0%.">
      <div className="preview-stack">
        {state.goals.map(goal=>{
          const result=goalView(goal,state.paydays,today);
          return <article className="preview-goal" key={goal.id}>
            <div className="preview-row-title"><div><h3>{goal.label}</h3><p>{money(result.balance)} / {money(goal.target)}</p></div>
              <button type="button" className="quiet" onClick={()=>setEdit(goal.id)}>{t('Ubah')}</button></div>
            <progress aria-label={goal.label} value={Math.min(result.balance,goal.target)} max={goal.target}/>
            <OutputRows items={[
              ['Perkiraan tercapai',result.estimate===null?'—':t('{n} bulan',{n:result.estimate})],
              ['Kekurangan pada tenggat',result.gap===null?'—':money(result.gap)],
              ['Setoran agar sesuai tenggat',result.suggested===null?'—':money(result.suggested)],
            ]}/>
            {edit===goal.id&&<GoalForm existing={goal} {...{mutate,busy}} onDone={()=>setEdit(null)}/>}
          </article>;
        })}
        <Details title="Tambah tujuan"><GoalForm {...{mutate,busy}}/></Details>
      </div>
    </Panel>
    <Payday goals={state.goals} {...{budget,mutate,busy}}/>
  </div>;
}

function ShareForm({today,existing,mutate,busy,onDone}) {
  const {t,money}=useCopy();
  const blank={label:'',target:null,date:dayAfter(today,7),mode:'equal',owner:50,partner:0};
  const [draft,setDraft]=useState(existing?{...existing,mode:'manual',owner:existing.parts.owner,partner:existing.parts.partner}:blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const mode= [{value:'equal',label:'Bagi rata'},{value:'percent',label:'Persentase'},{value:'manual',label:'Jumlah masing-masing'}];
  const valid=draft.target>0&&(draft.mode==='equal'||draft.owner!=null&&draft.owner>=0&&
    (draft.mode==='percent'?draft.owner<=100:draft.partner!=null&&draft.partner>=0));
  const parts=valid && (draft.mode==='manual'?draft:splitSuggestion(draft.target,draft.mode,draft.owner));
  return <NamedForm onSubmit={async()=>{if(await mutate({type:'shared-plan',...draft})){if(onDone)onDone();else setDraft(blank);}}}>
    <div className="preview-fields">
      <TextField label="Nama patungan" value={draft.label} onChange={value=>set('label',value)} placeholder="Dana acara"/>
      <Num label="Target patungan" value={draft.target} onChange={value=>set('target',value)} example={3000000}/>
      <DateField label="Batas setoran" value={draft.date} onChange={value=>set('date',value)}/>
      <Choice label="Cara bagi" value={draft.mode} items={mode} onChange={value=>setDraft(old=>({...old,mode:value,owner:value==='percent'?50:0,partner:0}))}/>
      {draft.mode!=='equal'&&<Num label="Bagian saya" unit={draft.mode==='percent'?'%':'Rp'} integer={draft.mode!=='percent'}
        value={draft.owner} onChange={value=>set('owner',value)}/>}
      {draft.mode==='manual'&&<Num label="Bagian anggota lain" value={draft.partner} onChange={value=>set('partner',value)}/>}
    </div>
    {parts&&<p className="muted">{t('Saya {mine} · Anggota lain {theirs}',{mine:money(parts.owner),theirs:money(parts.partner)})}</p>}
    <PreviewButton busy={busy} disabled={!valid||!draft.label.trim()}>Simpan usulan</PreviewButton>
  </NamedForm>;
}

export function SharedPlans({state,today,mutate,busy}) {
  const {t,money}=useCopy();
  const [role,setRole]=useState('owner');
  const [edit,setEdit]=useState(null);
  return <Panel title="Patungan dengan persetujuan" description="Coba kedua peran dengan akun contoh. Rencana bersama hanya menampilkan bagian yang dibagikan.">
    <div className="preview-role">
      <Users size={20} aria-hidden="true"/>
      <Choice label="Peran yang diuji" value={role} onChange={setRole} items={[{value:'owner',label:'Saya'},{value:'partner',label:'Anggota uji'}]}/>
    </div>
    <div className="preview-stack">
      {state.shared.map(plan=>{
        const result=contributions(plan);
        return <article className="preview-goal" key={plan.id}>
          <div className="preview-row-title"><div><h3>{plan.label}</h3><p>{t('Usulan versi {n}',{n:plan.version})} · {plan.date}</p></div>
            {!plan.paid.owner&&!plan.paid.partner&&<button type="button" className="quiet" onClick={()=>setEdit(plan.id)}>{t('Ubah usulan')}</button>}
          </div>
          <BigFigures items={[{label:'Kekurangan patungan',value:money(result.gap)},
            {label:'Disetujui',value:money(result.confirmed)},{label:'Sudah disetor',value:money(result.paid)}]}/>
          <OutputRows items={[
            ['Bagian saya',money(plan.parts.owner),plan.approved.owner?'Disetujui':'Menunggu persetujuan'],
            ['Bagian anggota lain',money(plan.parts.partner),plan.approved.partner?'Disetujui':'Menunggu persetujuan'],
          ]}/>
          {!plan.approved[role]?<button type="button" className="btn primary" disabled={busy}
            onClick={()=>void mutate({type:'shared-approve',id:plan.id,version:plan.version,role})}>{t('Setujui bagian ini')}</button>
            :!plan.paid[role]&&plan.parts[role]>0&&<button type="button" className="btn secondary" disabled={busy}
              onClick={()=>void mutate({type:'shared-post',id:plan.id,version:plan.version,role})}>{t('Catat setoran uji')}</button>}
          {edit===plan.id&&<ShareForm existing={plan} {...{today,mutate,busy}} onDone={()=>setEdit(null)}/>}
        </article>;
      })}
      <Details title="Buat patungan"><ShareForm {...{today,mutate,busy}}/></Details>
    </div>
  </Panel>;
}
