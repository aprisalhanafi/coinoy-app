import {useCallback,useState} from 'react';
import { Copy, Link2, ShieldCheck, UsersRound } from 'lucide-react';
import {dayAfter} from '../../domain/cash-calendar.js';
import {paymentTotal,sharedBillProgress,sharedProgress,sharedRoles} from '../../domain/shared-contributions.js';
import {useCopy} from '../i18n.jsx';
import {ChoicePills,DateField,Details,Extras,Heading,Notice,Num,Panel,RequestNotice,Skeleton,TextField} from '../ui.jsx';
import {BigFigures,Choice,NamedForm,OutputRows,PreviewButton} from '../preview/shared.jsx';
import {useFinance,useVisibleFinanceRefresh} from './use-finance.js';
import {SharedOverview,SharingSettings} from './sharing.jsx';
import {HouseholdBudget, MoneyModePicker, modeLabel} from './money-mode.jsx';
import '../preview/workspace.css';
import './workspace.css';
import './collaboration.css';

const sharedPath='/api/shared-finances';
const modes=[{value:'equal',label:'Rata'},{value:'percent',label:'Persen'},{value:'manual',label:'Atur sendiri'}];
const mine=(room,role)=>role===room.role?'Bagian saya':'Bagian anggota lain';
const roomViews=[{value:'work',label:'Rencana bersama'},{value:'combined',label:'Ringkasan gabungan'},
  {value:'permissions',label:'Izin berbagi'}];

function SharedBillForm({room,today,send,busy,existing,onDone}) {
  const {t}=useCopy();
  const blank={label:'',amount:null,date:today,payer:room.role,mode:'equal',owner:null,partner:null};
  const [draft,setDraft]=useState(existing?{
    label:existing.label,amount:existing.amount,date:existing.date,payer:existing.payer,
    mode:'manual',owner:existing.parts.owner,partner:existing.parts.partner,
  }:blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const valid=draft.amount>0&&draft.label.trim()&&(draft.mode==='equal'||
    draft.mode==='percent'&&draft.owner!=null&&draft.owner>=0&&draft.owner<=100||
    draft.mode==='manual'&&draft.owner!=null&&draft.partner!=null&&draft.owner>=0&&draft.partner>=0&&draft.owner+draft.partner===draft.amount);
  const people=sharedRoles.map(role=>({value:role,label:role===room.role?'Saya':'Anggota lain'}));
  return <NamedForm onSubmit={async()=>{
    if(valid&&await send({...draft,type:'bill',id:existing?.id})){
      setDraft(blank);
      onDone?.();
    }
  }}>
    <div className="preview-fields">
      <TextField label="Untuk apa?" value={draft.label} maxLength={80} onChange={value=>set('label',value)} placeholder="Contoh: makan malam"/>
      <Num label="Totalnya berapa?" value={draft.amount} onChange={value=>set('amount',value)} example={450000}/>
      <DateField label="Tanggal dibayar" value={draft.date} max={today} onChange={value=>set('date',value)}/>
    </div>
    <ChoicePills label="Siapa yang bayar?" items={people} value={draft.payer} onChange={value=>set('payer',value)}/>
    <ChoicePills label="Dibagi bagaimana?" items={modes} value={draft.mode} onChange={mode=>setDraft(old=>({...old,mode,owner:null,partner:null}))}/>
    {draft.mode!=='equal'&&<div className="preview-fields">
      <Num label={mine(room,'owner')} value={draft.owner} onChange={value=>set('owner',value)}
        unit={draft.mode==='percent'?'%':'Rp'} integer={draft.mode!=='percent'} hint={draft.mode==='percent'?'Isi 100 kalau ditanggung satu orang.':undefined}/>
      {draft.mode==='manual'&&<Num label={mine(room,'partner')} value={draft.partner} onChange={value=>set('partner',value)}/>}
    </div>}
    {draft.mode==='manual'&&draft.owner!=null&&draft.partner!=null&&draft.amount>0&&draft.owner+draft.partner!==draft.amount&&
      <Notice>{t('Total bagian harus sama dengan pengeluaran.')}</Notice>}
    <PreviewButton busy={busy} disabled={!valid}>{existing?'Simpan perubahan pengeluaran':'Simpan pengeluaran bersama'}</PreviewButton>
  </NamedForm>;
}

function SharedBill({bill,room,today,send,busy}) {
  const {t,money}=useCopy();
  const [mode,setMode]=useState(null);
  const [amount,setAmount]=useState(null);
  const [date,setDate]=useState(today);
  const [correction,setCorrection]=useState(null);
  const {repaid,remaining,owes}=sharedBillProgress(bill);
  return <article className="daily-proposal">
    <div className="preview-row-title"><div><h3>{bill.label}</h3>
      <p>{bill.date} · {t(bill.payer===room.role?'Dibayar oleh saya':'Dibayar oleh anggota lain')}</p></div><strong>{money(bill.amount)}</strong></div>
    <OutputRows items={[
      ['Bagian saya',money(bill.parts[room.role])],
      ['Bagian anggota lain',money(bill.parts[room.role==='owner'?'partner':'owner'])],
      ['Sudah diganti',money(repaid)],
      [owes===room.role?'Sisa yang saya bayar':'Sisa yang anggota lain bayar',money(remaining)],
    ]}/>
    {room.active&&<div className="preview-actions">
      {bill.by===room.role&&!repaid&&<button type="button" className="quiet" onClick={()=>setMode(mode==='edit'?null:'edit')}>
        {t(mode==='edit'?'Batal':'Ubah rincian dan pembayar')}</button>}
      {room.hasPartner&&remaining>0&&<button type="button" className="btn secondary" onClick={()=>{
        setAmount(null);setDate(today);setMode(mode==='repay'?null:'repay');
      }}>{t(mode==='repay'?'Batal':'Catat uang yang sudah diganti')}</button>}
    </div>}
    {mode==='edit'&&<SharedBillForm {...{room,today,send,busy}} existing={bill} onDone={()=>setMode(null)}/>}
    {mode==='repay'&&<NamedForm onSubmit={async()=>{
      if(await send({type:'bill-repay',id:bill.id,amount,date}))setMode(null);
    }}>
      <Num label="Jumlah yang sudah diganti" value={amount} onChange={setAmount} example={remaining}/>
      <DateField label="Tanggal penggantian" value={date} min={bill.date} max={today} onChange={setDate}/>
      <PreviewButton busy={busy} disabled={!(amount>0&&amount<=remaining)}>Simpan penggantian</PreviewButton>
    </NamedForm>}
    {bill.repayments.length>0&&<Details title="Riwayat penggantian">
      <ul className="preview-rows">{bill.repayments.toReversed().map(row=><li key={row.id}>
        <span>{row.date} · {money(row.amount)}{row.voided?' · '+t('Dikoreksi'):''}</span>
        {room.active&&row.by===room.role&&!row.voided&&<button type="button" className="quiet" disabled={busy} onClick={async()=>{
          if(correction!==row.id){setCorrection(row.id);return;}
          if(await send({type:'bill-correct-repay',id:bill.id,repayment:row.id}))setCorrection(null);
        }}>{t(correction===row.id?'Konfirmasi koreksi':'Koreksi penggantian')}</button>}
      </li>)}</ul>
    </Details>}
  </article>;
}

function ProposalForm({today,existing,send,busy,onDone}) {
  const {t}=useCopy();
  const blank={label:'',target:null,date:dayAfter(today,7),mode:'equal',owner:null,partner:null};
  const [draft,setDraft]=useState(existing?{
    label:existing.label,target:existing.target,date:existing.date,mode:'manual',owner:existing.parts.owner,partner:existing.parts.partner,
  }:blank);
  const set=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const aboveTarget=draft.mode==='manual'&&draft.target>0&&draft.owner+draft.partner>draft.target;
  const valid=draft.target>0&&!aboveTarget&&(draft.mode==='equal'||(draft.owner!==null&&draft.owner>=0&&
    (draft.mode==='percent'?draft.owner<=100:draft.partner!==null&&draft.partner>=0)));
  return <NamedForm onSubmit={async()=>{
    if(await send({...draft,type:'propose',id:existing?.id,version:existing?.version})){
      setDraft(blank);onDone?.();
    }
  }}>
    <div className="preview-fields">
      <TextField label="Patungan untuk apa?" value={draft.label} onChange={value=>set('label',value)} maxLength={80} placeholder="Contoh: dana acara"/>
      <Num label="Butuh berapa?" value={draft.target} onChange={value=>set('target',value)} example={3000000}/>
      <DateField label="Terkumpul paling lambat" value={draft.date} onChange={value=>set('date',value)} min={today}/>
    </div>
    <ChoicePills label="Dibagi bagaimana?" items={modes} value={draft.mode} onChange={mode=>setDraft(old=>({...old,mode,owner:null,partner:null}))}/>
    {draft.mode!=='equal'&&<div className="preview-fields">
      <Num label="Bagian pemilik ruang" value={draft.owner} onChange={value=>set('owner',value)}
        unit={draft.mode==='percent'?'%':'Rp'} integer={draft.mode!=='percent'}/>
      {draft.mode==='manual'&&<Num label="Bagian anggota ruang" value={draft.partner} onChange={value=>set('partner',value)}/>}
    </div>}
    {aboveTarget&&<Notice tone="error">{t('Total bagian melebihi target patungan.')}</Notice>}
    <PreviewButton busy={busy} disabled={!draft.label.trim()||!valid}>Simpan usulan</PreviewButton>
  </NamedForm>;
}

function ContributionForm({id,version,remaining,today,send,busy}) {
  const {t,money}=useCopy();
  const [amount,setAmount]=useState(null);
  const [date,setDate]=useState(today);
  const [note,setNote]=useState('');
  return <NamedForm onSubmit={async()=>{
    if(await send({type:'record',id,version,amount,date,note})){setAmount(null);setDate(today);setNote('');}
  }}>
    <p className="muted">{t('Sisa bagian {amount}',{amount:money(remaining)})}</p>
    <div className="preview-fields">
      <Num label="Sudah setor berapa?" value={amount} onChange={setAmount} example={remaining}/>
      <DateField label="Tanggal setor" value={date} onChange={setDate} max={today}/>
    </div>
    <Extras includes={['Catatan untuk anggota lain']}>
      <TextField label="Catatan untuk anggota lain" value={note} onChange={setNote} maxLength={120}/>
    </Extras>
    <PreviewButton busy={busy} disabled={!(amount>0&&amount<=remaining)}>Simpan setoran</PreviewButton>
  </NamedForm>;
}

function Proposal({proposal,room,today,send,busy}) {
  const {t,money}=useCopy();
  const [editing,setEditing]=useState(false);
  const [correct,setCorrect]=useState(null);
  const {id,version}=proposal;
  const mine=room.role;
  const progress=sharedProgress(proposal);
  const remaining=proposal.parts[mine]-paymentTotal(proposal,mine);
  const paymentHistory=sharedRoles.flatMap(role=>proposal.payments[role].map(row=>({...row,role})))
    .sort((a,b)=>b.date.localeCompare(a.date));
  const roleLabel=role=>t(role===mine?'Bagian saya':'Bagian anggota lain');
  return <article className="daily-proposal">
    <div className="preview-row-title"><div><h3>{proposal.label}</h3>
      <p>{t('Usulan versi {n}',{n:version})} · {t('Jatuh tempo')} {proposal.date}</p></div>
      {room.active&&paymentHistory.length===0&&<button type="button" className="quiet" onClick={()=>setEditing(!editing)}>
        {t(editing?'Batal':'Ubah usulan')}</button>}
    </div>
    <BigFigures items={[
      {label:'Kekurangan persetujuan',value:money(progress.agreementGap)},
      {label:'Disetujui',value:money(progress.agreed)},
      {label:'Sudah disetor',value:money(progress.paid)},
      {label:'Sisa target',value:money(progress.remaining)},
    ]}/>
    <ul className="preview-rows">
      {sharedRoles.map(role=><li key={role}><div><strong>{roleLabel(role)}</strong>
        <small>{t(proposal.approvals[role]?'Disetujui':'Menunggu persetujuan')}</small>
      </div><div className="preview-value"><strong>{money(proposal.parts[role])}</strong>
        <small>{t('Disetor {amount}',{amount:money(paymentTotal(proposal,role))})}</small></div></li>)}
    </ul>
    {editing&&<ProposalForm key={version} existing={proposal} {...{today,send,busy}} onDone={()=>setEditing(false)}/>}
    {room.active&&!proposal.approvals[mine]&&<button className="btn primary" type="button" disabled={busy}
      onClick={()=>void send({type:'approve',id,version})}>{t('Setujui bagian saya')}</button>}
    {room.active&&room.hasPartner&&proposal.approvals[mine]&&remaining>0&&<Details title="Catat setoran">
      <ContributionForm {...{id,version,remaining,today,send,busy}}/>
    </Details>}
    {paymentHistory.length>0&&<Details title="Riwayat setoran">
      <ul className="preview-rows">{paymentHistory.map(row=><li key={row.id}>
        <div><strong>{roleLabel(row.role)}</strong><small>{row.date}{row.voided?' · '+t('Dikoreksi'):''}</small>
          {row.note&&<small>{row.note}</small>}</div><strong className="preview-value">{money(row.amount)}</strong>
        {room.active&&row.role===mine&&!row.voided&&<button className="quiet" type="button" disabled={busy} onClick={async()=>{
          if(correct!==row.id){setCorrect(row.id);return;}
          if(await send({type:'correct',id,version,payment:row.id}))setCorrect(null);
        }}>{t(correct===row.id?'Konfirmasi koreksi':'Koreksi setoran')}</button>}
      </li>)}</ul>
    </Details>}
    {proposal.history.length>0&&<Details title="Riwayat revisi">
      <ul className="preview-rows">{proposal.history.toReversed().map(item=><li key={item.version}>
        <div><strong>{t('Usulan versi {n}',{n:item.version})} · {item.label}</strong><small>{item.created}</small></div>
        <div><small>{roleLabel('owner')} {money(item.parts.owner)}</small><small>{roleLabel('partner')} {money(item.parts.partner)}</small></div>
      </li>)}</ul>
    </Details>}
  </article>;
}

function Room({room,today,token,busy,save,setToken}) {
  const {t,locale}=useCopy();
  const [archive,setArchive]=useState(false);
  const [copyStatus,setCopy]=useState('');
  const [inviteEmail,setEmail]=useState('');
  const [entryMode,setEntryMode]=useState(null);
  const toggleEntry=(mode,open)=>setEntryMode(old=>open?mode:old===mode?null:old);
  const [view,setView]=useState('work');
  const send=(action,revision=room.revision)=>save({room:room.id,revision,requestId:crypto.randomUUID(),action});
  const inviteLink=token?location.origin+'/#rencana/bersama?undangan='+token:'';
  const connected=room.active&&room.hasPartner;
  const expiry=room.inviteExpires&&new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})
    .format(new Date(room.inviteExpires*1000));
  return <Panel title={room.label} className="collaboration-room" description={!room.active?'Ruang diarsipkan':room.hasPartner?modeLabel(room.mode):'Menunggu anggota kedua'}
    action={<span className="daily-status"><UsersRound size={16} aria-hidden="true"/>{t(room.role==='owner'?'Pemilik ruang':'Anggota ruang')}</span>}>
    {room.active&&room.role==='owner'&&!room.hasPartner&&<div className="preview-review">
      <div><h3>{t('Undang anggota lain')}</h3><p className="muted small">{t('Tautan berlaku 24 jam. Anggota masuk dengan email yang kamu undang.')}</p></div>
      <TextField label="Email anggota" value={inviteEmail} onChange={setEmail} type="email" maxLength={254}/>
      <div className="preview-actions">
        <button type="button" className="btn secondary" disabled={busy||!inviteEmail.trim()} onClick={async()=>{
          const response=await send({type:'invite',email:inviteEmail});
          setCopy('');
          if(response?.inviteToken)setToken(response.inviteToken);
        }}><Link2 size={16} aria-hidden="true"/>{t(expiry?'Kirim undangan baru':'Kirim undangan')}</button>
        {expiry&&<button type="button" className="quiet" disabled={busy} onClick={async()=>{
          if(await send({type:'cancel-invite'})){setToken(null);setCopy('');}
        }}>{t('Batalkan undangan')}</button>}
      </div>
      {expiry&&<small role="status">{t('Undangan menunggu jawaban.')} {t('Berlaku sampai {date}',{date:expiry+' WIB'})}</small>}
      {inviteLink&&expiry&&<div className="preview-form">
        <label className="field"><span>{t('Tautan patungan')}</span>
          <span className="input-wrap"><input value={inviteLink} readOnly onFocus={event=>event.target.select()}/></span></label>
        <button type="button" className="btn secondary" onClick={async()=>{
          try {await navigator.clipboard.writeText(inviteLink);setCopy('Tautan disalin.');}
          catch {setCopy('Salin tautan dari kolom di atas.');}
        }}><Copy size={16} aria-hidden="true"/>{t('Salin tautan')}</button>
        {copyStatus&&<small role="status">{t(copyStatus)}</small>}
      </div>}
    </div>}
    {connected&&<ChoicePills label="Bagian ruang bersama" hideLabel value={view} onChange={setView} items={roomViews}/>}
    {connected&&view==='combined'&&<SharedOverview room={room}/>}
    {connected&&view==='permissions'&&<SharingSettings {...{room,send,busy}}/>}
    {(!connected||view==='work')&&<div className="preview-stack">
      {connected&&<HouseholdBudget key={room.revision} {...{room,send,busy}}/>}
      {room.active&&<div className="preview-split">
        <Details title="Rencanakan dana bersama" description="Tentukan target, pembagian, dan tenggat setoran."
          expanded={entryMode==='goal'} onExpanded={open=>toggleEntry('goal',open)}>
          <ProposalForm {...{today,send,busy}} onDone={()=>setEntryMode(null)}/>
        </Details>
        <Details title="Bagi pengeluaran yang sudah dibayar" description="Catat siapa yang membayar dan berapa yang perlu diganti."
          expanded={entryMode==='bill'} onExpanded={open=>toggleEntry('bill',open)}>
          <SharedBillForm {...{room,today,send,busy}} onDone={()=>setEntryMode(null)}/>
        </Details>
      </div>}
      {(room.proposals.length>0||room.bills.length>0)&&<div className="preview-split">
        {room.proposals.length>0&&<section className="preview-stack">
          <h3>{t('Target dana bersama')}</h3>
          {room.proposals.toReversed().map(proposal=><Proposal key={proposal.id} {...{proposal,room,today,send,busy}}/>)}
        </section>}
        {room.bills.length>0&&<section className="preview-stack">
          <h3>{t('Pengeluaran bersama')}</h3>
          {room.bills.toReversed().map(bill=><SharedBill key={bill.id} {...{bill,room,today,send,busy}}/>)}
        </section>}
      </div>}
      {room.active&&<Details title="Kelola akses patungan">
        <p className="muted">{t('Arsip menutup akses anggota dan menyimpan riwayat untuk pemilik.')}</p>
        <div className="preview-actions">
          <button className="btn secondary" type="button" disabled={busy} onClick={async()=>{
            if(!archive){setArchive(true);return;}
            if(await send({type:'archive',confirmed:true})){setArchive(false);setToken(null);}
          }}>{t(archive?'Konfirmasi arsip':room.role==='owner'?'Arsipkan ruang':'Keluar dari ruang')}</button>
          {archive&&<button type="button" className="quiet" onClick={()=>setArchive(false)}>{t('Batal')}</button>}
        </div>
      </Details>}
    </div>}
  </Panel>;
}

function applyRoom(previous,response) {
  if(response.responded)previous={...previous,invitations:(previous.invitations??[]).filter(invitation=>invitation.id!==response.responded)};
  if(response.left)return {...previous,rooms:previous.rooms.filter(room=>room.id!==response.left)};
  if(!response.room)return previous;
  return {...previous,rooms:[response.room,...previous.rooms.filter(room=>room.id!==response.room.id)]};
}

export function SharedSpace({session,request,invite,onInviteUsed}) {
  const {t}=useCopy();
  const remote=useFinance(request,sharedPath,session.space);
  const [label,setLabel]=useState('');
  const [email,setEmail]=useState('');
  const [link,setLink]=useState(null);
  const [selected,setSelected]=useState(null);
  const [chosenMode,setChosenMode]=useState(null);
  const save=command=>remote.send(command,applyRoom);
  useVisibleFinanceRefresh(remote.refresh,Boolean(remote.data&&!remote.error&&!remote.blocked));
  const rooms=remote.data?.rooms??[];
  const owned=rooms.some(room=>room.role==='owner'&&room.active);
  const room=rooms.find(room=>room.id===selected)??rooms.find(room=>room.active)??rooms[0];
  const availableMode=room?.active?(room.hasPartner?room.mode:room.requestedMode):null;
  const chosen=availableMode??chosenMode??'solo';
  const accept=async (action)=>{
    const result=await save({action});
    if(result?.room){setSelected(result.room.id);setChosenMode(null);if(invite)onInviteUsed();void remote.refresh();}
  };
  return <>
    {remote.error&&<RequestNotice error={remote.error}>
      {remote.retry?<button type="button" className="quiet" onClick={()=>void remote.retry()}>{t('Coba simpan lagi')}</button>:
        <button className="quiet" type="button" onClick={()=>void remote.load()}>{t('Muat ulang')}</button>}</RequestNotice>}
    {!remote.data&&!remote.error&&<Skeleton label="Memuat ruang bersama"/>}
    {remote.data&&<>
      {!invite&&<MoneyModePicker mode={chosen} onChange={room?.active?undefined:setChosenMode}/>}
      {!invite&&(remote.data.invitations??[]).map(item=><Panel key={item.id} title="Undangan masuk" description={modeLabel(item.mode)}>
        <p><strong>{item.label}</strong></p>
        <p className="muted small">{t('Kamu memilih izin berbagi setelah bergabung.')}</p>
        <div className="preview-actions">
          <button type="button" className="btn primary" disabled={remote.blocked} onClick={()=>void accept({type:'respond-invite',id:item.id})}>{t('Terima undangan')}</button>
          <button type="button" className="quiet" disabled={remote.blocked} onClick={()=>void accept({type:'respond-invite',id:item.id,decline:true})}>{t('Tolak undangan')}</button>
        </div>
      </Panel>)}
      {invite&&<Panel title="Undangan patungan" description="Buka ruang bersama dengan akun yang sedang masuk.">
        <p>{t('Kedua akun melihat tujuan dan pengeluaran ruang bersama. Akses ke ringkasan pribadi ditentukan oleh masing-masing akun setelah bergabung.')}</p>
        <p className="muted small">{t('Masuk dengan email yang menerima undangan. Jika tautan kedaluwarsa, minta pemilik membuat tautan baru.')}</p>
        <button type="button" className="btn primary" disabled={remote.blocked} onClick={async()=>{
          await accept({type:'join',token:invite});
        }}>{t('Terima undangan')}</button>
        <button type="button" className="quiet" onClick={onInviteUsed}>{t('Batal')}</button>
      </Panel>}
      {rooms.length>1&&<Choice label="Ruang patungan" value={room.id} onChange={setSelected}
        items={rooms.map(item=>({value:item.id,label:item.label,description:item.active?'Aktif':'Ruang diarsipkan'}))}/>}
      {room&&<Room key={room.id} {...{room,save}} today={remote.data.today} busy={remote.blocked}
        token={link?.room===room.id?link.token:null} setToken={token=>setLink(token?{room:room.id,token}:null)}/>}
      {!owned&&!invite&&chosen!=='solo'&&(!room||!room.active)&&<Panel title="Undang orang ke ruang bersama"
        description="Masukkan email lengkap yang dipakai anggota untuk masuk ke Coinoy. Undangan muncul di akunnya.">
        <NamedForm onSubmit={async()=>{
          const result=await save({action:{type:'create',mode:chosen,label:label.trim()||t('Ruang bersama'),email:email.trim()}});
          if(result?.room){setLabel('');setEmail('');setSelected(result.room.id);
            if(result.inviteToken)setLink({room:result.room.id,token:result.inviteToken});}
        }}>
          <TextField label="Email anggota" value={email} onChange={setEmail} type="email" maxLength={254} autoComplete="off"/>
          <Extras includes={['Nama ruang']}><TextField label="Nama ruang" value={label} onChange={setLabel} maxLength={80} placeholder="Ruang bersama"/></Extras>
          <PreviewButton busy={remote.blocked} disabled={!email.trim()}>Kirim undangan</PreviewButton>
        </NamedForm>
      </Panel>}
      <button className="quiet daily-refresh" type="button" onClick={()=>void remote.load()} disabled={remote.busy}>{t('Muat ulang ruang bersama')}</button>
    </>}
  </>;
}

export function SharedInviteNotice({session,request}) {
  const {t}=useCopy();
  const {data,refresh}=useFinance(request,sharedPath+'?view=invitations',session.space);
  useVisibleFinanceRefresh(refresh,Boolean(data));
  return data?.invitations?.length>0?<a className="btn secondary" href="#rencana/bersama">
    <UsersRound size={16} aria-hidden="true"/>{t('Lihat undangan ruang bersama')}</a>:null;
}

export function Collaboration({session,request,navigate,params}) {
  const {t}=useCopy();
  const token=params.get('undangan');
  const invite=/^[A-Za-z0-9_-]{43}$/.test(token??'')?token:null;
  const requestWithAccount=useCallback((path,space,options)=>request(path,space,{...options,profileEpoch:session.profileEpoch}),
    [request,session.profileEpoch]);
  return <div className="preview-workspace daily-workspace collaboration-workspace">
    <Heading title="Cara mengatur uang" description="Anggaran tiap orang diurus dari akun sendiri. Gunakan ruang bersama untuk tujuan, tagihan, dan angka yang kalian pilih."
      actions={!invite&&<a className="btn secondary" href="#rencana/anggaran">
        <ShieldCheck size={16} aria-hidden="true"/>{t('Buka anggaran pribadi')}
      </a>}/>
    <SharedSpace session={session} request={requestWithAccount} invite={invite}
      onInviteUsed={()=>navigate('rencana/bersama',{replace:true})}/>
  </div>;
}
