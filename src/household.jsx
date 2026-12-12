import { useMemo } from 'react';
import { ArrowRight, Check, ChevronRight, Combine, EyeOff, Layers, Lock, Merge, PiggyBank, Plus, Trash2, User, Users } from 'lucide-react';
import { MAX_SHARED_ITEMS, ownerShareOf, partnerBudgetTotal, sharedPot, summarize, mergeIntoHousehold, setHouseholdMode, ROLES } from '../domain/finance.js';
import { Notice, Num, Panel, TextField } from './ui.jsx';
import { IncomeField } from './plan-inputs.jsx';
import { useCopy } from './i18n.jsx';

// One visual language for every page: blue is the first person, violet the second, green what is shared.
export const modeCopy={
  solo:{title:'Pribadi',tagline:'Satu pemasukan, satu anggaran.',Icon:User},
  shared:{title:'Berbagi',tagline:'Anggaran tetap masing-masing, ditambah kantong bersama untuk biaya dan tujuan berdua.',Icon:Layers},
  combined:{title:'Gabungan',tagline:'Dua pemasukan masuk ke satu anggaran bersama.',Icon:Combine},
};

const initialsOf=name=>(name||'?').trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase();

export function Avatar({name,tone,size='md'}) {
  return <span className="hh-avatar" data-tone={tone} data-size={size} aria-hidden="true">{tone==='joint'?<Users size={size==='sm'?12:15}/>:initialsOf(name)}</span>;
}

function names(state) {
  return {owner:state.members.owner.name||'Profil 1',partner:state.members.partner.name||'Profil 2'};
}

export function HouseholdBadge({state}) {
  const {t}=useCopy();
  const mode=state.joint.mode;
  const who=names(state);
  return <a className="household-badge" href="#rencana/bersama" data-mode={mode} data-guide="household">
    <span className="hh-stack">
      <Avatar name={who.owner} tone="owner" size="sm"/>
      {mode!=='solo'&&<Avatar name={who.partner} tone="partner" size="sm"/>}
    </span>
    <span>{t(modeCopy[mode].title)}</span>
    <ChevronRight size={14} aria-hidden="true"/>
  </a>;
}

// Replaces the old scope tabs everywhere a page can switch between people.
export function LensTabs({state,scope,setScope,viewer,showMember}) {
  const {t,money}=useCopy();
  const mode=state.joint.mode;
  const who=names(state);
  const pot=useMemo(()=>mode==='shared'?sharedPot(state):null,[state,mode]);
  if(mode==='combined') return <div className="lens lens-combined">
    <span className="hh-stack"><Avatar name={who.owner} tone="owner"/><Avatar name={who.partner} tone="partner"/></span>
    <div className="lens-copy"><strong>{t('Anggaran gabungan')}</strong>
      <small>{t('{a} dan {b} · dua pemasukan, satu anggaran',{a:who.owner,b:who.partner})}</small></div>
    <a className="action-link lens-edit" href="#rencana/bersama">{t('Ubah')} <ArrowRight size={16} aria-hidden="true"/></a>
  </div>;
  const other=viewer==='owner'?'partner':'owner';
  const order=mode==='shared'?[viewer,'joint',other]:showMember?[viewer,other]:[];
  if(!order.length)return null;
  const label=role=>role==='joint'?t('Bersama'):who[role];
  const note=mode!=='shared'?null:scope==='joint'
    ?t('Kantong bersama: iuran {a} {x} + {b} {y} per bulan. Detail anggaran pribadi tetap di tab masing-masing.',
      {a:who.owner,x:money(pot.contributions.owner),b:who.partner,y:money(pot.contributions.partner)})
    :t('Anggaran pribadi {name}. Sudah termasuk iuran bersama {amount} per bulan.',{name:who[scope],amount:money(pot.contributions[scope])});
  return <div className="lens">
    <div className="lens-tabs" role="group" aria-label={t('Lihat anggaran')}>
      {order.map(role=>{
        const locked=role!=='joint'&&role!==viewer&&state.members[role].hidden;
        return <button key={role} type="button" aria-pressed={scope===role} data-tone={role} disabled={locked}
          title={locked?t('{name} merahasiakan detail anggarannya',{name:who[role]}):undefined} onClick={()=>setScope(role)}>
          <Avatar name={who[role]} tone={role} size="sm"/>
          <span>{label(role)}</span>
          {role===viewer&&<small>{t('kamu')}</small>}
          {locked&&<Lock size={13} aria-label={t('privat')}/>}
        </button>;
      })}
    </div>
    {note&&<p className="lens-note"><span className="lens-dot" data-tone={scope}/>{note}</p>}
  </div>;
}

function FlowDiagram({mode,who}) {
  const {t}=useCopy();
  if(mode==='solo') return <div className="hh-flow" aria-hidden="true">
    <span className="hh-node" data-tone="owner">{who.owner}</span><ArrowRight size={14}/><span className="hh-pot" data-tone="owner">{t('Anggaran')}</span>
  </div>;
  if(mode==='combined') return <div className="hh-flow" aria-hidden="true">
    <span className="hh-col"><span className="hh-node" data-tone="owner">{who.owner}</span><span className="hh-node" data-tone="partner">{who.partner}</span></span>
    <ArrowRight size={14}/><span className="hh-pot" data-tone="joint">{t('Satu anggaran')}</span>
  </div>;
  return <div className="hh-flow hh-flow-shared" aria-hidden="true">
    <span className="hh-col"><span className="hh-node" data-tone="owner">{who.owner}</span><span className="hh-node" data-tone="partner">{who.partner}</span></span>
    <ArrowRight size={14}/>
    <span className="hh-col"><span className="hh-pot" data-tone="owner">{t('Pribadi')}</span><span className="hh-pot" data-tone="joint">{t('Bersama')}</span><span className="hh-pot" data-tone="partner">{t('Pribadi')}</span></span>
  </div>;
}

function ModePicker({state,onChange}) {
  const {t}=useCopy();
  const who=names(state);
  const privateSomeone=state.members.owner.private||state.members.partner.private;
  return <div className="hh-modes" role="radiogroup" aria-label={t('Cara mengatur uang')}>
    {Object.entries(modeCopy).map(([mode,{title,tagline,Icon}])=><button key={mode} type="button" role="radio"
      aria-checked={state.joint.mode===mode} className="hh-mode" disabled={mode==='combined'&&privateSomeone&&state.joint.mode!=='combined'}
      onClick={()=>onChange(mode)}>
      <span className="hh-mode-head"><span className="hh-mode-icon"><Icon size={19} aria-hidden="true"/></span>
        <strong>{t(title)}</strong><span className="hh-check" aria-hidden="true"><Check size={14} strokeWidth={3}/></span></span>
      <span className="hh-mode-copy">{t(tagline)}</span>
      {mode==='combined'&&privateSomeone&&state.joint.mode!=='combined'&&<span className="hh-mode-lock"><Lock size={13} aria-hidden="true"/>
        {t('Perlu detail kedua orang terbuka')}</span>}
      <FlowDiagram mode={mode} who={who}/>
    </button>)}
  </div>;
}

function People({state,edit,viewer}) {
  const {t}=useCopy();
  const who=names(state);
  const other=viewer==='owner'?'partner':'owner';
  const combined=state.joint.mode==='combined';
  return <div className="hh-people">
    {ROLES.map(role=>{
      const member=state.members[role];
      if(member.hidden)return <div key={role} className="hh-person hh-person-locked" data-tone={role}>
        <Avatar name={member.name} tone={role}/>
        <div className="hh-locked-copy"><strong>{member.name}</strong>
          <span><Lock size={14} aria-hidden="true"/>{t('{name} merahasiakan detail anggarannya. Kamu tetap melihat iurannya di kantong bersama.',{name:member.name})}</span></div>
      </div>;
      return <div key={role} className="hh-person" data-tone={role}>
        <Avatar name={member.name} tone={role}/>
        <div className="hh-person-body">
          <div className="form-grid">
            <TextField label="Nama" value={member.name} onChange={value=>edit(['members',role,'name'],value)}/>
            <IncomeField person={member} onChange={n=>edit(['members',role,'income'],n)}/>
          </div>
          {role===viewer&&<label className="hh-privacy">
            <input type="checkbox" checked={member.private} disabled={combined}
              onChange={event=>edit(['members',role,'private'],event.target.checked)}/>
            <span className="hh-switch" aria-hidden="true"/>
            <span className="hh-privacy-copy"><strong><EyeOff size={15} aria-hidden="true"/>{t('Rahasiakan detail anggaranku dari {name}',{name:who[other]})}</strong>
              <small>{t(combined?'Tidak tersedia di mode Gabungan karena semua pos ada di satu daftar.':
                'Pemasukan, pos pengeluaran, tujuan pribadi, dan catatanmu tidak dikirim ke perangkat {name}. Iuran bersama tetap terlihat.',{name:who[other]})}</small></span>
          </label>}
          {role!==viewer&&member.private===false&&!combined&&<p className="hh-privacy-note">{t('Hanya {name} yang bisa merahasiakan detail miliknya.',{name:member.name})}</p>}
        </div>
      </div>;
    })}
  </div>;
}

const costIdeas=['Makan bareng','Liburan','Hadiah','Langganan bersama','Transport bareng'];
const splitLabels={income:'Sesuai pemasukan',equal:'Sama rata',custom:'Atur sendiri'};

export function SharedPotEditor({state,edit,setScope}) {
  const {t,money,percent}=useCopy();
  const who=names(state);
  const pot=sharedPot(state);
  const items=state.joint.items;
  const share=ownerShareOf(state);
  const left=Object.fromEntries(ROLES.map(role=>[role,state.members[role].hidden?null:summarize(state,role).available]));
  const anyPrivate=state.members.owner.private||state.members.partner.private;
  function setItems(next){edit(['joint','items'],next);}
  function add(name='') {
    if(items.length>=MAX_SHARED_ITEMS)return;
    setItems([...items,{id:crypto.randomUUID().replaceAll('-',''),name,amount:0}]);
  }
  return <div className="hh-pot-editor">
    <section aria-labelledby="hh-costs">
      <h3 id="hh-costs">{t('Biaya bersama per bulan')}</h3>
      <p className="muted small">{t('Biaya yang ditanggung berdua. Biaya pribadi tetap di anggaran masing-masing.')}</p>
      {items.map(item=><div className="hh-item" key={item.id}>
        <TextField label="Nama biaya" value={item.name} placeholder="Contoh Makan bareng" onChange={name=>setItems(items.map(row=>row.id===item.id?{...row,name}:row))}/>
        <Num label="Per bulan" value={item.amount||null} example="500.000" onChange={amount=>setItems(items.map(row=>row.id===item.id?{...row,amount:amount??0}:row))}/>
        <button type="button" className="icon-btn hh-remove" aria-label={t('Hapus {name}',{name:item.name||t('biaya')})} onClick={()=>setItems(items.filter(row=>row.id!==item.id))}>
          <Trash2 size={16} aria-hidden="true"/></button>
      </div>)}
      <div className="hh-ideas">
        {costIdeas.filter(idea=>!items.some(item=>item.name===idea)).slice(0,4).map(idea=><button key={idea} type="button" className="hh-idea" onClick={()=>add(idea)} disabled={items.length>=MAX_SHARED_ITEMS}>
          <Plus size={14} aria-hidden="true"/>{t(idea)}</button>)}
        <button type="button" className="hh-idea" onClick={()=>add()} disabled={items.length>=MAX_SHARED_ITEMS}><Plus size={14} aria-hidden="true"/>{t('Biaya lain')}</button>
      </div>
    </section>
    <section aria-labelledby="hh-saving">
      <h3 id="hh-saving">{t('Tabungan bersama per bulan')}</h3>
      <Num label="Setoran tujuan bersama" value={state.plans.joint.savingTarget} example="2.000.000"
        hint={pot.suggested>0?t('Kosongkan untuk memakai {amount}, dihitung dari target dan tenggat tujuan bersama.',{amount:money(pot.suggested)}):'Untuk tujuan berdua, misalnya liburan, rumah, atau acara besar.'}
        onChange={n=>edit(['plans','joint','savingTarget'],n)}/>
      <a className="action-link hh-link" href="#rencana/tujuan" onClick={()=>setScope?.('joint')}><PiggyBank size={16} aria-hidden="true"/>{t('Atur tujuan bersama')} <ChevronRight size={15} aria-hidden="true"/></a>
    </section>
    <section aria-labelledby="hh-split">
      <h3 id="hh-split">{t('Cara membagi iuran')}</h3>
      <div className="segments hh-split" role="group" aria-label={t('Cara membagi iuran')}>
        {Object.entries(splitLabels).map(([value,label])=><button key={value} type="button" aria-pressed={state.joint.split===value}
          onClick={()=>edit(['joint','split'],value)}>{t(label)}</button>)}
      </div>
      {state.joint.split==='custom'&&<Num label={t('Bagian {name}',{name:who.owner})} unit="%" integer={false} value={state.joint.ownerShare}
        onChange={n=>edit(['joint','ownerShare'],n??50)}/>}
      {state.joint.split==='income'&&<p className="muted small">{t(anyPrivate?'Yang pemasukannya lebih besar membayar bagian lebih besar. Persentase ini tetap memperlihatkan perbandingan pemasukan kalian; pilih Sama rata atau Atur sendiri kalau ingin menyembunyikannya.':
        'Yang pemasukannya lebih besar membayar bagian lebih besar.')}</p>}
    </section>
    <section className="hh-summary" aria-label={t('Iuran tiap orang')}>
      <div className="hh-summary-head"><span>{t('Iuran bersama')}</span><strong>{money(pot.pot)}<small>{t('/bulan')}</small></strong></div>
      <div className="hh-bar" aria-hidden="true">
        <span data-tone="owner" style={{flexGrow:Math.max(pot.contributions.owner,0.0001)}}/>
        <span data-tone="partner" style={{flexGrow:Math.max(pot.contributions.partner,0.0001)}}/>
      </div>
      {ROLES.map(role=><div className="hh-summary-row" key={role}>
        <Avatar name={who[role]} tone={role} size="sm"/>
        <span><strong>{who[role]}</strong><small>{percent((role==='owner'?share:100-share)/100)}</small></span>
        <span className="hh-amounts"><strong>{money(pot.contributions[role])}</strong>
          <small className={left[role]<0?'negative':undefined}>{left[role]===null?<><Lock size={11} aria-hidden="true"/> {t('sisa pribadi dirahasiakan')}</>:
            t('sisa pribadi {amount}',{amount:money(left[role])})}</small></span>
      </div>)}
      <p className="muted small">{t('Biaya bersama {costs} + tabungan bersama {saving}.',{costs:money(pot.costs),saving:money(pot.saving)})}</p>
    </section>
  </div>;
}

export function CombinedBudgetNotice({state,replace}) {
  const {t,money}=useCopy();
  const leftover=partnerBudgetTotal(state);
  if(state.joint.mode!=='combined'||!leftover)return null;
  return <Notice>
    {t('Anggaran {name} masih tercatat terpisah ({amount}). Angkanya sudah ikut dihitung. Gabungkan agar semua pos bisa diubah di satu daftar.',
      {name:state.members.partner.name,amount:money(leftover)})}{' '}
    <button type="button" className="quiet" onClick={()=>replace(mergeIntoHousehold(state))}><Merge size={15} aria-hidden="true"/>{t('Gabungkan pos')}</button>
  </Notice>;
}

export function HouseholdSetup({state,edit,replace,setScope,viewer}) {
  const {t,money}=useCopy();
  const mode=state.joint.mode;
  function choose(next) {
    if(next===mode)return;
    replace(setHouseholdMode(state,next));
    setScope(next==='combined'?'joint':viewer);
  }
  const incomes=ROLES.map(role=>state.members[role].income??0);
  const total=incomes[0]+incomes[1];
  return <div className="stack hh-setup">
    <Panel title="Cara mengatur uang" description="Bisa diubah kapan saja. Data tiap orang tetap tersimpan saat berganti cara.">
      <ModePicker state={state} onChange={choose}/>
    </Panel>
    {mode!=='solo'&&<Panel title="Siapa saja" description="Nama tampil di tab dan penanda di seluruh Coinoy.">
      <People state={state} edit={edit} viewer={viewer}/>
    </Panel>}
    {mode==='shared'&&<Panel title="Kantong bersama" description="Iuran bulanan dari kalian berdua untuk biaya dan tujuan bersama.">
      <SharedPotEditor {...{state,edit,setScope}}/>
    </Panel>}
    {mode==='combined'&&<Panel title="Anggaran gabungan" description="Semua pengeluaran dicatat di satu daftar. Tujuan juga dikejar bersama.">
      <CombinedBudgetNotice state={state} replace={replace}/>
      {total>0&&<div className="hh-summary">
        <div className="hh-summary-head"><span>{t('Pemasukan gabungan')}</span><strong>{money(total)}<small>{t('/bulan')}</small></strong></div>
        <div className="hh-bar" aria-hidden="true">{ROLES.map((role,index)=><span key={role} data-tone={role} style={{flexGrow:Math.max(incomes[index],0.0001)}}/>)}</div>
      </div>}
      <a className="btn primary fit-action" href="#rencana/anggaran">{t('Isi pengeluaran gabungan')} <ArrowRight size={16} aria-hidden="true"/></a>
    </Panel>}
  </div>;
}
