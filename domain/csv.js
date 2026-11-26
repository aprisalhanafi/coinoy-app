import { BASIC_EXPENSES, EXPENSES, GOAL_NAMES, LEGACY_EXPENSE_NAMES, MAX_EXTRA_EXPENSES, PLAN_GROUPS, ROLES, blankActual, blankPosition, newState, validateState } from './finance.js';
import { expenseCategoryById, expenseCategoryFromCsv } from './expense-categories.js';

const HEADER = ['bagian','profil','bulan','pos','nilai'];
const PROFILES = { owner:'pemilik', partner:'anggota', joint:'bersama' };
const BUDGET_LABELS = Object.fromEntries(EXPENSES.map(([key,label])=>[key,label]));
const LABELS = {
  profil: { name:'Nama profil', income:'Pemasukan setelah potongan bulanan', siblingRate:'Transfer rutin (%)',
    supportName:'Nama transfer rutin',essential:'Biaya wajib bulanan',noExpenses:'Tanpa pengeluaran bulanan' },
  budget: BUDGET_LABELS, label_pos:BUDGET_LABELS,
  target: { ...Object.fromEntries(PLAN_GROUPS.flatMap(([,fields])=>fields.map(([key,label,unit])=>[key,label+(unit==='%'?' (%)':'')]))),
    goalName:'Nama target tabungan',vehicleName:'Nama kendaraan' },
  saldo_awal: GOAL_NAMES,
  realisasi: { income:'Uang masuk', spent:'Pengeluaran aktual', saved:'Setoran bersih', planned:'Target setoran', note:'Catatan' },
  saldo_akhir: { ...GOAL_NAMES, other:'Nilai aset lain', debt:'Sisa pokok utang' },
  bersama: { enabled:'Aktifkan rencana bersama', extra:'Biaya bersama tambahan bulanan', ownerShare:'Porsi pemilik (%)' },
};
const oldGoals = {wedding:'Dana nikah',ev:'Dana awal mobil listrik',cash:'Kas tujuan lain'};
const legacy = {
  profil:{income:'Gaji bersih bulanan',siblingRate:'Transfer ke adik (%)'},budget:LEGACY_EXPENSE_NAMES,
  saldo_awal:oldGoals,saldo_akhir:oldGoals,
  target:{investBefore:'Investasi sebelum nikah (%)',investAfter:'Investasi setelah nikah (%)',evShare:'Porsi EV dari tabungan DP (%)',
    weddingPrice:'Target nikah hari ini',weddingMonths:'Sisa waktu target nikah',afterWedding:'Tambahan biaya hidup setelah nikah / bulan',
    weddingInflation:'Kenaikan biaya nikah / tahun (%)',evInflation:'Perubahan harga EV / tahun (%)',evPrice:'Harga mobil listrik',
    evDown:'DP mobil (%)',evFees:'Biaya awal EV selain DP',evYears:'Tenor mobil',evRunning:'Operasional mobil / bulan',
    evSavings:'Transport lama yang hilang / bulan'},
};
const byLabel = Object.fromEntries(Object.entries(LABELS).map(([group,dict])=>[group,
  new Map([...Object.entries(legacy[group]??{}),...Object.entries(dict)].flatMap(([key,label])=>[[label.toLowerCase(),key],[key.toLowerCase(),key]]))]));
const byProfile = new Map([['pasangan','partner'],...Object.entries(PROFILES).flatMap(([key,label])=>[[label,key],[key,key]])]);
const extraFields = {nama:'name',kelompok:'group',nominal:'amount'};
const monthPattern = /^20\d\d-(0[1-9]|1[0-2])$/;
const unsafeText = /^(?:\s*[=+\-@]|[\t\r\n])/u;

function quote(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && unsafeText.test(text)) text = "'"+text;
  return /[",;\r\n]/.test(text) ? '"'+text.replaceAll('"','""')+'"' : text;
}

function csv(rows) {
  return '\uFEFF'+[HEADER,...rows].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}

export function csvTemplate() {
  const keys = [
    ['profil','income'],...BASIC_EXPENSES.map(key=>['budget',key]),['budget','buffer'],
    ['target','goalName'],['target','weddingPrice'],['target','weddingMonths'],
  ];
  return csv(keys.map(([section,key])=>[section,'pemilik','',LABELS[section][key],null]));
}

function planRows(state) {
  const rows=[];
  function add(section,role,period,record) {
    for (const [key,label] of Object.entries(LABELS[section])) {
      rows.push([section,PROFILES[role],period,label,record[key]]);
    }
  }
  for (const role of ROLES) {
    const member=state.members[role];
    add('profil',role,'',member);
    add('budget',role,'',member.budget);
    for (const [key,label] of Object.entries(member.expenseNames??{})) rows.push(['label_pos',PROFILES[role],'',key,label]);
    for (const item of member.extraExpenses??[]) {
      for (const [label,key] of Object.entries(extraFields)) rows.push(['pos_tambahan',PROFILES[role],'',item.id+'.'+label,key==='group'?expenseCategoryById[item.group].label:item[key]]);
    }
    add('saldo_awal',role,'',member.opening);
    add('target',role,'',state.plans[role]);
    for (const [period,record] of Object.entries(state.actual[role]).sort()) add('realisasi',role,period,record);
    for (const [period,record] of Object.entries(state.positions[role]).sort()) add('saldo_akhir',role,period,record);
  }
  add('target','joint','',state.plans.joint);
  add('bersama','joint','',state.joint);
  return rows;
}

export function exportCsv(state) {
  return csv(planRows(state));
}

const planUnits=Object.fromEntries(PLAN_GROUPS.flatMap(([,fields])=>fields.map(([,label,unit])=>[label,unit])));
const rowId=row=>JSON.stringify(row.slice(0,4));
const emptyCell=value=>value==null||value==='';

export function planImportChanges(before,after) {
  const prior=new Map(planRows(before).map(row=>[rowId(row),row]));
  const next=new Map(planRows(after).map(row=>[rowId(row),row]));
  const changes=[];
  for(const id of new Set([...next.keys(),...prior.keys()])) {
    const old=prior.get(id),newRow=next.get(id);
    const previous=old?.[4]??null,value=newRow?.[4]??null;
    if(Object.is(previous,value)||(emptyCell(previous)&&emptyCell(value)))continue;
    const [section,profile,month,key]=newRow??old;
    const member=after.members[byProfile.get(profile)]??before.members[byProfile.get(profile)];
    const extra=section==='pos_tambahan'?key.match(/^([a-f\d]{32})\.(.+)$/):null;
    const label=extra?(member?.extraExpenses.find(item=>item.id===extra[1])?.name??key)
      +' · '+({nama:'Nama',kelompok:'Kategori',nominal:'Jumlah'})[extra[2]]:
      section==='label_pos'?(BUDGET_LABELS[key]??key):key;
    const unit=typeof previous==='number'||typeof value==='number'?
      key.endsWith(' (%)')?'%':planUnits[key]??'Rp':null;
    changes.push({id,section,profile,month,label,unit,previous,value,
      action:emptyCell(previous)?'add':emptyCell(value)?'clear':'replace'});
  }
  return changes;
}

export function records(text, separator) {
  const parsed=[];
  let row=[], field='', quoted=false, closed=false;
  const finishField=()=>{row.push(field);field='';closed=false;};
  const finishRow=()=>{finishField();parsed.push(row);row=[];};
  for (let i=0;i<text.length;i++) {
    const ch=text[i];
    if (quoted) {
      if (ch==='"') {
        if (text[i+1]==='"') {field+='"';i++;}
        else {quoted=false;closed=true;}
      } else field+=ch;
    } else if (ch===separator) finishField();
    else if (ch==='\n'||ch==='\r') {
      finishRow();
      if (ch==='\r'&&text[i+1]==='\n') i++;
    } else if (closed) {
      if (ch!==' '&&ch!=='\t') throw new Error('Format kutip di CSV tidak valid.');
    } else if (ch==='"') {
      if (field) throw new Error('Format kutip di CSV tidak valid.');
      quoted=true;
    } else field+=ch;
  }
  if (quoted) throw new Error('Ada kolom CSV dengan tanda kutip yang belum ditutup.');
  if (field||row.length||closed) finishRow();
  return parsed;
}

function parseAmount(value, fractional) {
  let text=value.trim().replace(/^rp\s*/i,'');
  if (fractional) text=text.replace(/\s*%$/,'');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text) && (!fractional || text.includes(','))) {
    text=text.replaceAll('.','').replace(',','.');
  } else if (/^-?\d+,\d+$/.test(text) && fractional) text=text.replace(',','.');
  if (!/^-?\d+(\.\d+)?$/.test(text) || !Number.isFinite(Number(text))) throw new Error('Nilainya perlu berupa angka.');
  return Number(text);
}

function targetRecord(state,section,role,period) {
  switch (section) {
    case 'profil': return state.members[role];
    case 'budget': return state.members[role].budget;
    case 'label_pos': return state.members[role].expenseNames;
    case 'saldo_awal': return state.members[role].opening;
    case 'bersama': return state.joint;
    case 'target': return state.plans[role];
    case 'realisasi': return state.actual[role][period]??=blankActual();
    case 'saldo_akhir': return state.positions[role][period]??=blankPosition();
  }
}

function parseCell(section,key,value) {
  if (section==='label_pos' || (section==='profil'&&['name','supportName'].includes(key)) || (section==='target'&&['goalName','vehicleName'].includes(key))
    || (section==='realisasi'&&key==='note')) return parseText(value);
  if ((section==='bersama'&&key==='enabled') || (section==='profil'&&key==='noExpenses')) {
    const lower=value.trim().toLowerCase();
    if (['ya','1','true'].includes(lower)) return true;
    if (['tidak','0','false'].includes(lower)) return false;
    throw new Error('Isi ya atau tidak untuk pilihan ini.');
  }
  const fractional=LABELS[section][key].endsWith('(%)');
  return parseAmount(value,fractional);
}

function parseText(value) {
  return value.startsWith("'")&&unsafeText.test(value.slice(1))?value.slice(1):value;
}

function importExtra(state,role,label,value) {
  const match=label.match(/^([a-f\d]{32})\.(nama|kelompok|nominal)$/);
  if (!match) throw new Error('Pos tambahan tidak dikenali. Gunakan format dari ekspor CSV.');
  const [,id,field]=match;
  const list=state.members[role].extraExpenses;
  let item=list.find(record=>record.id===id);
  if (!item) {
    if (list.length>=MAX_EXTRA_EXPENSES) throw new Error('Maksimal 24 pos tambahan per profil.');
    item={id,name:'',group:'needs',amount:0};
    list.push(item);
  }
  if (field==='nama') item.name=parseText(value);
  else if (field==='nominal') item.amount=parseAmount(value,false);
  else {
    item.group=expenseCategoryFromCsv(value);
    if (!item.group) throw new Error('Kategori tidak dikenali. Gunakan nama kategori yang ada di Ruang Dana.');
  }
}

export function importCsv(text, current = newState()) {
  if (typeof text!=='string'||!text||text.length>3_000_000) throw new Error('Pilih CSV Ruang Dana berukuran maksimal 3 MB.');
  const source=text.replace(/^\uFEFF/,'');
  const first=source.split(/\r?\n/,1)[0];
  const rows=records(source,first.includes(';')&&!first.includes(',')?';':',');
  const header=rows.shift()?.map(value=>value.trim().toLowerCase());
  if (header?.join(',')!==HEADER.join(',')) throw new Error('Header CSV perlu bagian, profil, bulan, pos, nilai. Unduh template dari Ruang Dana.');
  if (rows.length>12000) throw new Error('CSV terlalu banyak baris untuk diimpor sekaligus.');
  const next=validateState(current), seen=new Set();
  let count=0;
  for (const [index,row] of rows.entries()) {
    if (!row.some(value=>value.trim())) continue;
    try {
      if (row.length!==HEADER.length) throw new Error('Setiap baris perlu lima kolom.');
      const [section,who,period,label]=row.slice(0,4).map(value=>value.trim().toLowerCase());
      const value=row[4];
      if (!value.trim()) continue;
      const role=byProfile.get(who);
      const key=section==='pos_tambahan'?label:Object.hasOwn(byLabel,section)?byLabel[section].get(label):undefined;
      if (!role||!key) throw new Error('Bagian, profil, atau pos tidak dikenali.');
      if ((section==='bersama'&&role!=='joint') || (role==='joint'&&!['bersama','target'].includes(section))) {
        throw new Error('Profil tidak cocok dengan bagian ini.');
      }
      const ledger=['realisasi','saldo_akhir'].includes(section);
      if (ledger?!monthPattern.test(period):Boolean(period)) {
        throw new Error(ledger?'Isi bulan dengan format YYYY-MM. Nomor bulan harus 01–12.':'Kosongkan bulan untuk bagian rencana.');
      }
      const id=[section,role,period,key].join('/');
      if (seen.has(id)) throw new Error('Pos ini muncul dua kali untuk profil dan bulan yang sama.');
      seen.add(id);
      if (section==='pos_tambahan') importExtra(next,role,key,value);
      else {
        const record=targetRecord(next,section,role,period);
        record[key]=parseCell(section,key,value);
        if (section==='target'&&label==='target nikah hari ini'&&!record.goalName) record.goalName='Dana nikah';
        if (section==='target'&&label==='harga mobil listrik'&&!record.vehicleName) record.vehicleName='Mobil listrik';
        if (section==='profil'&&label==='transfer ke adik (%)'&&!record.supportName) record.supportName='Transfer ke adik';
        if (section==='budget'&&label===LEGACY_EXPENSE_NAMES[key]?.toLowerCase()) next.members[role].expenseNames[key]??=LEGACY_EXPENSE_NAMES[key];
      }
      count++;
    } catch(error) { throw new Error(`Baris ${index+2}. ${error.message}`); }
  }
  if (!count) throw new Error('Belum ada nilai untuk dimasukkan. Isi kolom nilai di CSV.');
  next.onboarded=true;
  return { state:validateState(next), count };
}
