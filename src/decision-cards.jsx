import { ArrowDownRight, ArrowRight, Check, ChevronDown, Circle, Sparkles } from 'lucide-react';
import { testCommitment } from '../domain/decisions.js';
import { Num, Skeleton } from './ui.jsx';
import { useCopy } from './i18n.jsx';

const actionCopy={
  'add-income':['Mulai dari pemasukan','Masukkan uang yang biasanya diterima dalam sebulan untuk menghitung ruang keputusan.','Isi pemasukan'],
  'add-expenses':['Lengkapi anggaran bulanan','Masukkan pengeluaran rutin dan cicilan. Setelah itu, ruang untuk setoran atau biaya baru bisa dihitung.','Isi pengeluaran'],
  'close-deficit':['Tutup defisit anggaran','Pengeluaran yang diisi melampaui pemasukan sebesar {amount} per bulan. Pos fleksibel tercatat {flexible}.','Tinjau pengeluaran'],
  'debt-limit':['Tinjau cicilan berjalan','Porsi cicilan mencapai {ratio}. Selisih terhadap batas yang ditetapkan di rencana setara {amount} per bulan.','Lihat cicilan'],
  'actual-gap':['Tinjau selisih uang keluar','Pada {month}, pengeluaran dan setoran melampaui pemasukan sebesar {amount}. Cek pos aktual sebelum menambah komitmen.','Buka realisasi'],
  'saving-shortfall':['Cek setoran yang tertinggal','Setoran pada {month} kurang {amount} dari target yang dicatat. Cek realisasi sebelum menaikkan komitmen.','Buka realisasi'],
  'goal-deadline':['Sesuaikan target tabungan','Dengan rencana saat ini, {name} diproyeksikan kurang {amount} pada tenggat bulan ke-{months}.','Ubah target atau waktu'],
  'record-emergency':['Catat saldo dana darurat','Targetnya {amount}. Isi saldo saat ini untuk melihat berapa bulan biaya wajib yang sudah tertutup.','Catat saldo'],
  'build-emergency':['Perkuat dana darurat','Saldo tercatat mencakup {coverage} bulan biaya wajib. Kurang {amount} untuk mencapai target rencana.','Tinjau target darurat'],
  'home-pressure':['Uji ulang rencana KPR','Pada simulasi KPR yang tersimpan, dibutuhkan ruang tambahan {amount} per bulan agar setoran tetap terjaga.','Buka simulasi KPR'],
  'vehicle-pressure':['Uji ulang cicilan kendaraan','Pada simulasi kendaraan yang tersimpan, dibutuhkan ruang tambahan {amount} per bulan agar setoran tetap terjaga.','Buka simulasi kendaraan'],
  'record-month':['Bandingkan dengan realisasi','Catat uang masuk, pengeluaran, dan setoran bulan terakhir agar keputusan memakai angka yang aktual.','Catat realisasi'],
  'pick-goal':['Beri tujuan pada setoran','Pilih tujuan yang ingin diprioritaskan. Setoran rutin akan dihitung mengikuti rencana itu.','Atur tujuan'],
  'test-commitment':['Uji biaya berikutnya','Sisa setelah setoran adalah {amount} per bulan. Coba masukkan biaya baru untuk melihat dampaknya.','Coba skenario'],
};

export function SignalAction({signal,openTarget,lead=false}) {
  const {t,money,decimal,percent,month}=useCopy();
  const [title,detail,action]=actionCopy[signal.id];
  const values={amount:money(signal.amount),flexible:money(signal.flexible),name:t(signal.name),months:signal.months,
    ratio:percent(signal.ratio),coverage:decimal(Math.round(signal.coverage*10)/10),month:month(signal.month)};
  return <div className={lead?'signal-lead':'signal-row'} data-tone={signal.severity}>
    <div><h3>{t(title)}</h3><p>{t(detail,values)}</p></div>
    <button type="button" className={lead?'btn primary':'quiet signal-action'} onClick={()=>openTarget(signal.where,signal.section,signal)}>
      {t(action)} <ArrowRight size={16} aria-hidden="true"/>
    </button>
  </div>;
}

export function ContextSignal({route,signals,assistant,openTarget}) {
  const {t}=useCopy();
  const focus=signals.find(signal=>signal.id===assistant.focus);
  const relevant=focus?.where===route?focus:signals.find(signal=>signal.where===route)
    ??(route==='simulasi'?signals.find(signal=>signal.severity==='urgent'):null);
  const signal=relevant;
  if(!signal) return null;
  const note=focus?.id===signal.id?assistant.note:null;
  return <aside className="assistant-inline" aria-label={t(note?'Asisten AI':'Langkah utama')}>
    {note?<Sparkles size={17} aria-hidden="true"/>:<ArrowDownRight size={17} aria-hidden="true"/>}
    <p><strong>{t(actionCopy[signal.id][0])}</strong>{note&&<span>{t('Asisten AI')} · {note}</span>}</p>
    <button type="button" className="quiet" onClick={()=>openTarget(signal.where,signal.section,signal)}>
      {t(actionCopy[signal.id][2])}<ArrowRight size={15} aria-hidden="true"/>
    </button>
  </aside>;
}

export function AssistantNote({assistant,toggle}) {
  const {t}=useCopy();
  return <div className="assistant-note" aria-live="polite">
    <div className="assistant-top"><span><Sparkles size={15} aria-hidden="true"/>{t('Asisten AI')}</span>
      {assistant.available&&<button className="quiet assistant-toggle" type="button" onClick={toggle}>
        {t(assistant.enabled?'Jeda AI':'Aktifkan AI')}
      </button>}
    </div>
    {assistant.status==='loading'?<Skeleton label="Asisten sedang membaca rencana"/>
      :assistant.status==='ready'&&assistant.note?<p>{assistant.note}</p>
        :<p>{t(assistant.status==='ready'?'Asisten memilih prioritas dari kondisi rencana saat ini.'
          :assistant.status==='draft'?'Simpan draf agar asisten membaca rencana terbaru.'
          :assistant.enabled?(assistant.status==='limited'||assistant.status==='unavailable'||assistant.status==='waiting'?'Prioritas terhitung tersedia saat asisten sedang tidak aktif.':'Asisten muncul otomatis setelah pemasukan dan anggaran lengkap.')
            :'Komentar AI dijeda. Prioritas terhitung tetap tampil.')}</p>}
  </div>;
}

const modes=[['recurring','Biaya bulanan'],['one-off','Sekali bayar'],['income','Pemasukan turun']];

export function DecisionTest({s,projection,openTarget,decisionDraft,updateDecision,dedicated=false}) {
  const {t,money}=useCopy();
  const {mode='recurring',amounts={},floor=null}=decisionDraft??{};
  const savingFloor=floor??s.contribution;
  const outcome=testCommitment(s,projection,mode,amounts[mode],savingFloor);
  const shortfall=outcome?.flexibility<0;
  const horizon=month=>month===null?t('Di luar proyeksi'):t('Bulan ke-{month}',{month});
  const cannotTest=!s.configured;
  return <section id="decision-test" tabIndex={-1} className="decision-test" aria-labelledby="decision-test-title" data-guide="scenario">
    {dedicated?<h2 id="decision-test-title" className="visually-hidden">{t('Hasil simulasi anggaran')}</h2>:<header className="brief-section-header">
      <div><h2 id="decision-test-title">{t('Uji keputusan')}</h2><p>{t('Lihat dampaknya ke uang bulanan dan target sebelum berkomitmen.')}</p></div>
      <button type="button" className="quiet" onClick={()=>openTarget('simulasi')}>{t('Uji cicilan')} <ArrowRight size={16} aria-hidden="true"/></button>
    </header>}
    {cannotTest?<div className="decision-empty"><p>{t('Isi pemasukan dan anggaran untuk menguji biaya baru.')}</p>
      <button type="button" className="btn secondary" onClick={()=>openTarget('rencana',s.income===null?'plan-income':'plan-budget')}>
        {t('Lengkapi rencana')}<ArrowRight size={16} aria-hidden="true"/>
      </button></div>:<div className="decision-test-grid">
      <div className="decision-inputs">
        <div className="decision-modes" role="group" aria-label={t('Jenis keputusan')}>
          {modes.map(([id,label])=><button type="button" aria-pressed={mode===id} key={id} onClick={()=>updateDecision(()=>({mode:id}))}>{t(label)}</button>)}
        </div>
        <Num key={mode} label={mode==='income'?'Pengurangan pemasukan per bulan':mode==='one-off'?'Biaya di bulan ini':'Tambahan biaya per bulan'} example="350.000"
          value={amounts[mode]} onChange={amount=>updateDecision(current=>({amounts:{...current.amounts,[mode]:amount}}))}/>
        <details className="decision-floor">
          <summary><span>{t('Setoran yang dijaga')}</span><strong>{money(savingFloor)}</strong><ChevronDown size={16} aria-hidden="true"/></summary>
          <Num label="Setoran yang dijaga" value={floor} example={s.contribution}
            hint="Jika kosong, digunakan setoran bulanan dari rencana" onChange={floor=>updateDecision(()=>({floor}))}/>
        </details>
        {mode==='income'&&<small>{t('Biaya rutin diasumsikan sama dengan rencana saat ini.')}</small>}
      </div>
      <div className="decision-result" role="status" data-verdict={outcome?.invalid?'cash-deficit':outcome?.verdict}>
        {!outcome?<p>{t('Isi nominal untuk melihat pilihan yang masuk akal.')}</p>
          :outcome.invalid?<strong className="decision-verdict">{t('Penurunan melebihi pemasukan bulanan yang dicatat.')}</strong>
          :<>
            <strong className="decision-verdict">{t(outcome.verdict==='cash-deficit'?'Arus kas jadi defisit':shortfall?'Setoran perlu disesuaikan':'Muat dengan target setoran')}</strong>
            <dl className="decision-metric">
              <dt>{t(shortfall?'Selisih yang perlu ditutup':'Sisa setelah setoran')}</dt>
              <dd>{money(shortfall?outcome.gap:outcome.flexibility)}</dd>
            </dl>
            <dl className="decision-breakdown">
              <div><dt>{t(mode==='one-off'?'Ruang di bulan ini':'Ruang setelah perubahan')}</dt><dd>{money(outcome.after)}</dd></div>
              <div><dt>{t('Setoran yang ingin dijaga')}</dt><dd>{money(outcome.savingFloor)}</dd></div>
              {outcome.goal&&outcome.baseMonth!==outcome.scenarioMonth&&<div>
                <dt>{t(s.goalNames[outcome.goal])}</dt><dd>{horizon(outcome.baseMonth)} → {horizon(outcome.scenarioMonth)}</dd>
              </div>}
            </dl>
          </>}
      </div>
    </div>}
  </section>;
}

const checklistCopy={income:'Pemasukan bersih',budget:'Anggaran bulanan',goals:'Tujuan keuangan',balances:'Saldo awal atau saldo aktual'};

export function CompletionRail({items,openTarget}) {
  const {t,percent}=useCopy();
  const complete=items.filter(item=>item.done).length;
  return <section className="completion-rail" aria-labelledby="completion-title" data-guide="completion">
    <div><h2 id="completion-title">{t('Kelengkapan rencana')}</h2><strong>{percent(complete/items.length)}</strong></div>
    <progress value={complete} max={items.length} aria-label={t('Kelengkapan rencana')}/>
    <ul>{items.map(item=><li key={item.id} className={item.done?'completed':undefined}>
      <button type="button" className="quiet" onClick={()=>openTarget(item.where,item.section,item)}>
        {item.done?<Check size={16} aria-hidden="true"/>:<Circle size={15} aria-hidden="true"/>}<span>{t(checklistCopy[item.id])}</span>
        <small className="visually-hidden">{t(item.done?'Lengkap':'Belum lengkap')}</small>
        {!item.done&&<ArrowRight size={15} aria-hidden="true"/>}
      </button>
    </li>)}</ul>
  </section>;
}
