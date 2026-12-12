import {useMemo,useState} from 'react';
import {History} from 'lucide-react';
import {budgetFromActual} from '../domain/personal-ledger.js';
import {useFinance} from './daily/use-finance.js';
import {useCopy} from './i18n.jsx';
import {RequestNotice,Skeleton} from './ui.jsx';
import {track} from './usage.js';
import './budget-from-actual.css';

const planned=new Set(['housing','health','phone','smoke','date','cafe','workMeals','fuel','weekendMeals','parking','service',
  'utilities','bills','debtPayment','unlisted']);

function Proposal({request,space,lines,person,scope,edit,close}) {
  const {t,money,month}=useCopy();
  const remote=useFinance(request,'/api/personal-ledger',space);
  const ledger=remote.data?.state.ledger, today=remote.data?.today;
  const proposal=useMemo(()=>ledger&&today?budgetFromActual(ledger,lines,today):null,[ledger,today,lines]);
  if(remote.error&&!remote.data)return <RequestNotice error={remote.error}>
    <button type="button" className="quiet" onClick={()=>void remote.load()}>{t('Coba lagi')}</button></RequestNotice>;
  if(!remote.data)return <Skeleton label="Menghitung dari transaksi" layout="compact"/>;
  if(!proposal)return <div className="budget-actual-body">
    <p>{t('Belum ada bulan lengkap dengan transaksi. Catat pengeluaran sebulan dulu, lalu coba lagi.')}</p>
    <button type="button" className="quiet" onClick={close}>{t('Tutup')}</button>
  </div>;
  // Lines with no spending keep what is planned: no transactions is not proof the cost is gone (rent paid elsewhere).
  const changes=proposal.lines.filter(row=>row.suggested>0&&row.suggested!==row.current);
  const range=proposal.months.length>1?month(proposal.months[0])+' – '+month(proposal.months.at(-1)):month(proposal.months[0]);
  function apply() {
    const profile=['members',scope];
    if(person.noExpenses)edit([...profile,'noExpenses'],false);
    const extras=person.extraExpenses??[];
    for(const row of changes)if(planned.has(row.id))edit([...profile,'budget',row.id],row.suggested);
    if(changes.some(row=>!planned.has(row.id))) {
      edit([...profile,'extraExpenses'],extras.map(item=>{
        const change=changes.find(row=>row.id===item.id);
        return change?{...item,amount:change.suggested}:item;
      }));
    }
    track('budget.from-actual');
    close();
  }
  return <div className="budget-actual-body">
    <p>{proposal.months.length>1?t('Rata-rata {count} bulan terakhir yang punya transaksi ({range}). Pos tanpa transaksi tidak diubah.',
      {count:proposal.months.length,range}):t('Dari {range}, satu-satunya bulan lengkap yang punya transaksi. Pos tanpa transaksi tidak diubah.',{range})}</p>
    {changes.length?<ul className="budget-actual-list">{changes.map(row=><li key={row.id}>
      <span>{row.custom?row.label:t(row.label)}</span>
      <span className="budget-actual-amounts"><s>{money(row.current)}</s> <strong>{money(row.suggested)}</strong></span>
    </li>)}</ul>:<p>{t('Anggaranmu sudah sama dengan pengeluaran nyata.')}</p>}
    {proposal.unassigned>0&&<p className="budget-actual-note">{t('{amount} per bulan dari kategori yang belum terhubung ke pos anggaran ikut masuk ke {line}.',
      {amount:money(proposal.unassigned),line:t(lines.find(line=>line.id==='unlisted')?.label??'Pengeluaran lain')})}</p>}
    <div className="budget-actual-actions">
      {changes.length>0&&<button type="button" className="btn primary" onClick={apply}>{t('Pakai angka ini')}</button>}
      <button type="button" className="quiet" onClick={close}>{t('Batal')}</button>
    </div>
    {changes.length>0&&<p className="budget-actual-note">{t('Angkanya masuk ke isian di bawah. Simpan untuk memakainya.')}</p>}
  </div>;
}

// "Isi dari pengeluaran nyata": proposes each budget line from the person's own transactions. The ledger is read only
// when asked, and nothing is saved until the plan itself is saved.
export function BudgetFromActual(props) {
  const {t}=useCopy();
  const [open,setOpen]=useState(false);
  return <section className="budget-actual" aria-label={t('Isi dari pengeluaran nyata')}>
    {open?<Proposal {...props} close={()=>setOpen(false)}/>:<button type="button" className="action-link"
      onClick={()=>{setOpen(true);track('budget.from-actual-open');}}>
      <History size={16} aria-hidden="true"/>{t('Isi dari pengeluaran nyata')}</button>}
  </section>;
}
