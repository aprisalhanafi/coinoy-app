import { ArrowUpRight, BusFront, Coffee, CreditCard, Ellipsis, Gamepad2, Gift, GraduationCap, HeartPulse, House, PawPrint, Plane, Plus, Repeat2, ShieldCheck, ShoppingBag, ShoppingBasket, Tag, Trash2, Users, Utensils, Wifi, Zap } from 'lucide-react';
import { BASIC_EXPENSES, EXPENSES, MAX_EXTRA_EXPENSES, customExpenseName, insightsFor } from '../domain/finance.js';
import { expenseCategoryGroups } from '../domain/expense-categories.js';
import { Details, MoneyRows, Notice, Num, Panel, TextField } from './ui.jsx';
import { useCopy } from './i18n.jsx';
import { OJK_EMERGENCY } from './sources.js';
import { OptionPicker } from './option-picker.jsx';
import { GoalDuration, GoalNameField } from './goal-fields.jsx';

const examples = {housing:'1.500.000',workMeals:'1.200.000',fuel:'400.000',bills:'300.000',debtPayment:'500.000',date:'350.000',buffer:'250.000'};
const categoryIcons = {
  food:Utensils,household:ShoppingBasket,housing:House,utilities:Zap,transport:BusFront,internet:Wifi,health:HeartPulse,
  insurance:ShieldCheck,education:GraduationCap,family:Users,pets:PawPrint,needs:Tag,'eating-out':Coffee,shopping:ShoppingBag,
  entertainment:Gamepad2,subscriptions:Repeat2,travel:Plane,gifts:Gift,lifestyle:Ellipsis,debt:CreditCard,
};
const categoryOptions = expenseCategoryGroups.map(({label,options})=>({label,options:options.map(option=>{
  const Icon=categoryIcons[option.value];
  return {...option,icon:<Icon size={17} aria-hidden="true"/>};
})}));

export function IncomeField({person,onChange}) {
  return <Num label="Pemasukan setelah potongan per bulan" value={person.income} onChange={onChange} example="5.000.000"
    hint="Gunakan uang yang diterima setelah potongan. Jika berubah tiap bulan, pakai perkiraan konservatif."/>;
}

export function BudgetInputs({person,edit,scope}) {
  const {t}=useCopy();
  const profile=['members',scope];
  const extras=person.extraExpenses;
  const basic = BASIC_EXPENSES.map(key=>EXPENSES.find(([id])=>id===key));
  const optional=EXPENSES.filter(([key])=>!BASIC_EXPENSES.includes(key));
  // A name the person typed is shown as written; only the built-in names are translated.
  const expense = ([key,label]) => <Num key={key} label={person.expenseNames[key]??label} rawLabel={customExpenseName(key,person.expenseNames[key])} value={person.budget[key]||null}
    example={examples[key]} onChange={amount=>{
      if(amount>0&&person.noExpenses) edit([...profile,'noExpenses'],false);
      edit([...profile,'budget',key],amount??0);
    }}/>;
  function changeExtra(id,key,value) {
    if(key==='amount'&&value>0&&person.noExpenses) edit([...profile,'noExpenses'],false);
    edit([...profile,'extraExpenses'],extras.map(item=>item.id===id?{...item,[key]:value}:item));
  }
  function addExtra() {
    if(extras.length>=MAX_EXTRA_EXPENSES) return;
    edit([...profile,'extraExpenses'],[...extras,{id:crypto.randomUUID().replaceAll('-',''),name:'Pos tambahan',group:'needs',amount:0}]);
  }
  const recorded=Object.values(person.budget).some(Boolean) || extras.some(item=>item.amount>0) || person.siblingRate>0;
  return <>
    <div className="form-grid">{basic.map(expense)}</div>
    <Details title="Pos lain dan transfer rutin" description="Kesehatan, cadangan, transportasi, atau pengeluaran lain" open={optional.some(([key])=>person.budget[key]>0)||person.siblingRate>0}>
      <div className="form-grid">
        {optional.map(expense)}
        <Num label={person.supportName||'Transfer rutin dari pemasukan'} unit="%" integer={false} value={person.siblingRate||null} example="10"
          hint="Isi jika ada transfer rutin yang dihitung dari persentase pemasukan"
          onChange={n=>{if(n>0&&person.noExpenses) edit([...profile,'noExpenses'],false);edit([...profile,'siblingRate'],n??0);}}/>
        {person.siblingRate>0&&<TextField label="Nama transfer" value={person.supportName} placeholder="Contoh Bantuan keluarga"
          onChange={value=>edit([...profile,'supportName'],value)}/>}
      </div>
    </Details>
    {extras.map(item=><fieldset className="custom-expense" key={item.id}>
      <legend>{item.name.trim()||'Pos tambahan'}</legend>
      <div className="form-grid">
        <TextField label="Nama pos" value={item.name} placeholder="Contoh Biaya pendidikan" onChange={value=>changeExtra(item.id,'name',value)}/>
        <Num label="Jumlah per bulan" value={item.amount||null} example="250.000" onChange={value=>changeExtra(item.id,'amount',value??0)}/>
        <div className="expense-category-row">
          <OptionPicker label="Kategori" title="Pilih kategori" value={item.group} searchPlaceholder="Cari kategori"
            groups={categoryOptions} revealSelection={item.group!=='needs'} onChange={value=>changeExtra(item.id,'group',value)}/>
          <button type="button" className="quiet remove-expense" aria-label={t('Hapus pos {name}',{name:item.name})} title={t("Hapus pos")}
            onClick={()=>edit([...profile,'extraExpenses'],extras.filter(other=>other.id!==item.id))}>
            <Trash2 size={17} aria-hidden="true"/><span>{t("Hapus pos")}</span>
          </button>
        </div>
      </div>
    </fieldset>)}
    <button type="button" className="btn secondary fit-action" disabled={extras.length>=MAX_EXTRA_EXPENSES} onClick={addExtra}><Plus size={17} aria-hidden="true"/>{" "+t("Tambah pos")}</button>
    {!recorded&&<label className="toggle"><input type="checkbox" checked={person.noExpenses} onChange={event=>edit([...profile,'noExpenses'],event.target.checked)}/>
      <span>{t("Saya memang tidak punya pengeluaran bulanan")}</span></label>}
  </>;
}

export function GoalInputs({s,plan,scope,edit,person}) {
  const {t,money:rp}=useCopy();
  const path=['plans',scope];
  const update=(key,n)=>edit([...path,key],n);
  return <div className="stack">
    <div className="form-grid">
      <Num label="Setoran yang dipilih" value={plan.savingTarget} example={s.suggestedContribution||500000}
        hint="Isi jumlah yang ingin disisihkan per bulan. Jika kosong, perkiraan memakai ruang yang tersedia."
        onChange={n=>update('savingTarget',n)}/>
    </div>
    {s.configured&&plan.savingTarget!==null&&plan.savingTarget>Math.max(s.available,0)&&<Notice tone="error">
      {t('Setoran pilihan melebihi ruang bulan ini. Perkiraan dibatasi pada uang yang tersedia.')}
    </Notice>}
    <Details title="Dana darurat" open>
      <div className="form-grid">
        {person&&<Num label="Kebutuhan pokok per bulan" value={person.essential} example={s.essential>0?s.essential:2500000}
          hint="Jika kosong, dihitung dari kebutuhan dan cicilan yang sudah dicatat" onChange={n=>edit(['members',scope,'essential'],n)}/>}
        <Num label="Jumlah dana darurat" value={plan.emergencyTarget} example={12000000}
          hint="Kosongkan untuk menghitung target dalam kelipatan kebutuhan pokok." onChange={n=>update('emergencyTarget',n>0?n:null)}/>
        {!plan.emergencyTarget&&<Num label="Target dana darurat" unit="bulan" value={plan.emergencyInvest} example="3" onChange={n=>{
          const months=n??3;
          edit(path,{...plan,emergencyInvest:months,emergencyFirst:Math.min(plan.emergencyFirst,months),emergencyFull:Math.max(plan.emergencyFull,months)});
        }}/>}
      </div>
      {s.targets.emergency>0&&<MoneyRows items={[{label:plan.emergencyTarget?'Target dana darurat':'Target berdasarkan biaya bulanan',value:rp(s.targets.emergency)}]}/>}
    </Details>
    <Details title="Target tabungan" description={plan.goalName||'Misalnya pendidikan, liburan, atau modal usaha'} open={plan.weddingPrice>0||Boolean(plan.goalName)}>
      <GoalNameField value={plan.goalName} onChange={n=>update('goalName',n)}/>
      <div className="form-grid">
        <Num label="Jumlah target" value={plan.weddingPrice} example="12.000.000" onChange={n=>update('weddingPrice',n)}/>
      </div>
      <GoalDuration label="Waktu menuju target" value={plan.weddingMonths} onChange={(months,{invalid}={})=>{
        if(!invalid)update('weddingMonths',months);
      }}/>
      <p className="muted small">{t("Perkiraan menganggap dana digunakan saat target tercapai.")}</p>
    </Details>
    <Details title="Investasi" description="Atur bagian setoran setelah dana darurat dasar terkumpul" open={plan.investBefore>0||plan.investAfter>0}>
      <div className="form-grid">
        {plan.weddingPrice>0&&<Num label="Bagian selama mengejar target tabungan" unit="%" integer={false} value={plan.investBefore||null}
          example="10" onChange={n=>update('investBefore',n??0)}/>}
        <Num label={plan.weddingPrice>0?'Bagian setelah target tabungan':'Bagian setoran untuk investasi'} unit="%" integer={false}
          value={plan.investAfter||null} example="15" onChange={n=>update('investAfter',n??0)}/>
      </div>
    </Details>
    <Details title="Kendaraan" description={plan.vehicleName||'Target uang muka (DP) kendaraan'} open={plan.evPrice>0}>
      <div className="form-grid">
        <TextField label="Nama atau jenis kendaraan" value={plan.vehicleName} placeholder="Contoh Motor" onChange={n=>update('vehicleName',n)}/>
        <Num label="Harga kendaraan" value={plan.evPrice} example="25.000.000" onChange={n=>update('evPrice',n)}/>
        <Num label="Bagian uang muka (DP) kendaraan" unit="%" integer={false} value={plan.evDown} example="25"
          hint="Isi 100% jika menabung untuk pembelian tunai" onChange={n=>update('evDown',n)}/>
      </div>
    </Details>
    <Details title="Rumah" description="Target uang muka (DP) rumah" open={plan.homePrice>0}>
      <div className="form-grid">
        <Num label="Harga rumah" value={plan.homePrice} example="500.000.000" onChange={n=>update('homePrice',n)}/>
        <Num label="Bagian uang muka (DP) rumah" unit="%" integer={false} value={plan.homeDown} example="20" onChange={n=>update('homeDown',n)}/>
      </div>
    </Details>
  </div>;
}

export function NextStep({s,projection,action}) {
  const {t,money:rp}=useCopy();
  const advice=insightsFor(s,projection)[0];
  return <Panel title="Saran berikutnya" className={'next-step insight-'+advice.tone} action={action}>
    <div><h3>{formatInsightTitle(advice.title,t)}</h3>
      {Number.isFinite(advice.amount)&&<strong className="advice-amount">{rp(advice.amount)}</strong>}
      <p className="muted small">{t(advice.text,advice.values)}</p>
    </div>
    {advice.title==='Target dana darurat'&&<a className="action-link text-link fit-action" href={OJK_EMERGENCY} target="_blank" rel="noreferrer">{t("Panduan OJK")+" "}<ArrowUpRight size={15} aria-hidden="true"/>
    </a>}
  </Panel>;
}

export function formatInsightTitle(title,t) {
  const prefix='Setoran belum cukup untuk ';
  return title.startsWith(prefix)?t('Setoran belum cukup untuk {goal}',{goal:t(title.slice(prefix.length))}):t(title);
}
