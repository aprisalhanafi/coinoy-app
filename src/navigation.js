import {workspaceRoute} from './journeys.js';

const privateSections=[
  ['ringkasan','Beranda'],['harian','Transaksi'],['rencana','Anggaran'],['keputusan','Simulasi'],['data','Lainnya'],
];
const standardSections=[
  ['ringkasan','Beranda'],['catatan','Catatan'],['rencana','Anggaran'],['keputusan','Kalender kas'],['simulasi','Simulasi'],
];

const privateCategories=[
  ['harian','Transaksi','transactions'],
  ['harian/rekening','Rekening','accounts'],
  ['rencana','Anggaran','budget'],
  ['rencana/target','Tujuan tabungan','goals'],
  ['keputusan/kalender','Kalender kas','cash'],
  ['keputusan','Simulasi','simulation'],
  ['rencana/bersama','Ruang bersama','split'],
  ['data/portofolio','Portofolio','portfolio'],
  ['data/usaha','Usaha','business'],
  ['data/arsip','Dokumen dan laporan','documents'],
];
const standardCategories=[
  ['catatan','Catatan','transactions'],['rencana','Anggaran','budget'],
  ['rencana/target','Tujuan tabungan','goals'],['keputusan','Kalender kas','cash'],
  ['simulasi','Simulasi','simulation'],['akses','Pengaturan','settings'],
];

export function mainSections(privateStage) {
  return privateStage?privateSections:standardSections;
}

export function featureCategories(privateStage) {
  return privateStage?privateCategories:standardCategories;
}

export function activeSection(route,privateStage,address='') {
  if(route==='bantu')return '';
  // The toolbar bell owns the Notifications page, so no main section is marked while it is open.
  if(privateStage&&route==='data'&&workspaceRoute(address).section==='notifikasi')return '';
  if(privateStage&&route==='harian'&&workspaceRoute(address).section==='patungan')return 'data';
  if(privateStage)return {catatan:'harian',simulasi:'keputusan',akses:'data','ruang-uji':'data'}[route]??route;
  return route;
}

export function workspaceTrail(address,route,privateStage) {
  const {root,section,detail,params}=workspaceRoute(address);
  const area=activeSection(route,privateStage,address);
  const label=mainSections(privateStage).find(([id])=>id===area)?.[1];
  if(route==='bantu')return [{label:'Beranda',href:'ringkasan'}];
  if(area===''&&section==='notifikasi')return [{label:'Beranda',href:'ringkasan'}];
  if(!label)return [{label:route==='akses'?'Pengaturan':'Beranda'}];
  const levels=[{label,href:area}];
  const drive=root==='data'&&section==='dokumen'&&(detail||params.has('doc'));
  const month=params.get('bulan');
  if(root==='harian'&&section==='bulanan'&&detail) {
    const suffix=/^20\d\d-(0[1-9]|1[0-2])$/.test(month??'')?'?bulan='+month:'';
    levels.push({label:'Tutup bulan',href:'harian/bulanan'+suffix});
  } else if(root==='harian'&&section==='laporan'&&detail) {
    levels.push({label:'Ringkasan transaksi',href:'harian/laporan'});
  } else if(root==='keputusan'&&section==='kalender'&&detail) {
    levels.push({label:'Kalender kas',href:'keputusan/kalender'});
  } else if(root==='keputusan'&&section==='cicilan'&&detail) {
    levels.push({label:'Hitung cicilan',href:'keputusan/cicilan'});
  } else if(root==='keputusan'&&section==='anggaran'&&detail==='gabungan') {
    levels.push({label:'Dampak ke anggaran',href:'keputusan/anggaran'});
  } else if(root==='keputusan'&&section==='penawaran'&&(detail||params.has('doc'))) {
    levels.push({label:'Penawaran',href:'keputusan/penawaran'});
  } else if(root==='keputusan'&&section==='proyeksi'&&detail==='skenario') {
    levels.push({label:'Skenario',href:'keputusan/proyeksi'});
  } else if(privateStage&&root==='data'&&section==='akses'&&detail==='impor'&&params.get('dari')!=='pengaturan') {
    levels.push({label:'Dokumen dan laporan',href:'data/arsip'});
  } else if(root==='data'&&section==='akses'&&detail) {
    levels.push({label:'Pengaturan',href:'data/akses'});
  } else if(root==='data'&&['integrasi','koneksi'].includes(section)&&['bank','bca','jago','mandiri','seabank'].includes(detail)) {
    levels.push({label:'Integrasi',href:'data/integrasi'});
    if(detail!=='bank')levels.push({label:'Notifikasi bank',href:'data/integrasi/bank'});
  }
  if((root==='rencana'&&section==='tujuan')||(privateStage&&root==='keputusan'&&section==='proyeksi'&&detail==='tujuan')) {
    levels.push({label:'Tujuan tabungan',href:'rencana/target'});
  }
  if(privateStage&&root==='data'&&['dokumen','laporan'].includes(section)) {
    levels.push({label:'Dokumen dan laporan',href:'data/arsip'});
    if(drive)levels.push({label:'Dokumen',href:'data/dokumen'});
  }
  if(area===(root||'ringkasan')&&!detail&&(!section||root==='harian'&&section==='mutasi'))levels[0]={label};
  return levels;
}

const features=[
  ['harian/mutasi/catat','Catat transaksi','harian','catat uang;catat pengeluaran;uang masuk;pemasukan;belanja;expense;income;transfer;log purchase', 'private'],
  ['rencana/anggaran','Ubah anggaran','rencana','atur anggaran;budget;pengeluaran rutin;gaji berubah;ganti gaji;pemasukan bersih;date;kafe;monthly budget'],
  ['bantu','Asisten Coinoy','ringkasan','chat;cerita;asisten;ai;help;bantu isi;input otomatis;setup'],
  ['keputusan/tunai-cicil','Tunai atau cicil?','keputusan','cash atau kredit;bayar tunai;cicilan;kredit;beli hp;beli mobil;beli motor;paylater;cicilan 0%;dp;cash or credit;installments;buy now','private'],
  ['keputusan/kalender/beli','Cek sebelum belanja','keputusan','mampu beli;kalau beli;cek saldo tanggal;sekali bayar;boleh beli;afford;purchase;belanja;duit cukup','private'],
  ['harian/laporan/gajian','Tinjau gajian','harian','gaji;gajian;payday;salary;setoran gaji;cek gaji','private'],
  ['harian/mutasi/gaji','Catat gaji','harian','gaji masuk;masukkan gaji;record salary;received pay','private'],
  ['harian','Riwayat transaksi','harian','mutasi;riwayat;transaksi;history;transaction;lihat pengeluaran','private'],
  ['harian/rekening','Rekening dan dompet','harian','rekening;bank;saldo awal;tambah rekening;wallet;account;dompet','private'],
  ['harian/bulanan','Tutup bulan','harian','realisasi;saldo akhir;total bulan ini;catatan bulanan;month end;monthly records','private'],
  ['harian/laporan','Ringkasan transaksi','harian','pengeluaran bulan ini;laporan transaksi;gaji;monthly activity;spending by category','private'],
  ['harian/laporan','Anggaran vs kenyataan','harian','anggaran aktual;realisasi;sisa pos;sisa belanja;budget vs actual','private'],
  ['harian/grafik','Grafik keuangan','harian','grafik;chart;visualisasi;insight;tren kategori;perbandingan bulan;naik turun pengeluaran;charts','private'],
  ['harian/mutasi/impor','Impor transaksi CSV','harian','impor bank;csv transaksi;unggah mutasi;rek koran;rekening koran;import transactions','private'],
  ['harian/mutasi/tinjau','Kotak masuk transaksi','harian','kotak masuk;tinjau transaksi;cek transaksi otomatis;notifikasi bank;inbox;review transactions','private'],
  ['harian/mutasi/talangan','Talangan dan uang kembali','harian','talangan;titip;uang kembali;refund transaksi;reimbursement','private'],
  ['rencana/target','Tujuan tabungan','rencana','target;dana darurat;nikah;tabungan;investment;investasi;goals;savings'],
  ['rencana/tujuan','Atur tujuan','rencana','ubah target;tambah tujuan;ubah setoran;edit goal'],
  ['rencana/bersama','Cara mengatur uang','rencana','rencana bersama;gabung gaji;berbagi;gabungan;kantong bersama','standard'],
  ['rencana/bersama','Ruang bersama','rencana','cara mengatur uang;rencana bersama;gabung gaji;anggota;undangan;izin berbagi;kolaborasi;berbagi;gabungan;kantong bersama;iuran;patungan;bagi bayar;split bill;split budget;joint budget;shared pot;combined','private'],
  ['rencana/lanjutan','Asumsi rencana','rencana','imbal hasil;inflasi;bunga;pengaturan pembiayaan;returns;assumptions'],
  ['keputusan/anggaran','Dampak ke anggaran','keputusan','simulasi anggaran;what if;biaya bulanan;setoran turun;gaji turun;tambah biaya;budget simulator;ai;asisten;tanya','private'],
  ['keputusan/kalender','Kalender kas','keputusan','jadwal tagihan;saldo terendah;arus kas;gajian;tagihan;cash calendar;cash flow','private'],
  ['keputusan/kalender/jadwal','Saldo dan jadwal','keputusan','tambah tagihan;input tanggal gaji;gaji bulan depan;saldo kas;edit calendar;update schedule','private'],
  ['keputusan/kalender/keputusan','Keputusan tersimpan','keputusan','jadwal pembelian;keputusan lama;komitmen;save;commitment','private'],
  ['keputusan/kalender/klaim','Uang kembali dan penggantian biaya','keputusan','klaim;pencairan;penggantian biaya;talang;refund;reimburse','private'],
  ['keputusan/cicilan/kpr','Simulasi KPR','keputusan','kpr;pembelian rumah;dp rumah;cek kpr;bunga rumah;mortgage;house','private'],
  ['keputusan/cicilan/kendaraan','Cicilan kendaraan','keputusan','mobil;mobil listrik;motor;cicilan;leasing;dp mobil;vehicle;car','private'],
  ['keputusan/penawaran','Bandingkan penawaran','keputusan','bunga,kredit;penawaran bank;quote;offer;compare financing','private'],
  ['keputusan/penawaran/uji','Bandingkan pilihan pembelian','keputusan','uji pembelian;uang muka;bandingkan dp;purchase scenarios;compare down payment','private'],
  ['keputusan/pelunasan','Lunasi lebih cepat','keputusan','bayar utang;utang;pelunasan;cicilan ekstra;payoff;debt','private'],
  ['keputusan/proyeksi/tujuan','Perkiraan tujuan','keputusan','kapan target;proyeksi;investasi;hasil tabungan;goal projection;forecast','private'],
  ['keputusan/proyeksi','Bandingkan skenario','keputusan','pensiun;masa depan;retirement;proyeksi jangka panjang;scenario','private'],
  ['data/arsip','Dokumen dan laporan','data','arsip;semua dokumen;file;archive','private'],
  ['data/dokumen','Dokumen keuangan','data','struk;kwitansi;nota;baca pdf;unggah file;ocr;receipt;documents','private'],
  ['data/laporan','Laporan keuangan','data','laporan;unduh laporan;export laporan;csv;xlsx;reports','private'],
  ['data/portofolio','Portofolio','data','aset;saham;investasi;perubahan nilai;assets;portfolio','private'],
  ['data/usaha','Pembukuan usaha','data','invoice;piutang;bisnis;sewa;bisnis sampingan;business;bookkeeping','private'],
  ['data/koneksi','Kurs dan izin data','data','kurs;mata uang;usd;bank indonesia;api;exchange rates;connections','private'],
  ['data/integrasi','Integrasi','data','hubungkan bank;sinkron;integration;integrations','private'],
  ['data/notifikasi','Transaksi dari notifikasi bank','data','notifikasi;tinjau transaksi;perlu ditinjau;inbox;notifications;review;pending bca','private'],
  ['data/integrasi/bank','Notifikasi bank','data','notifikasi bank;sambungkan bank;email bank;e-wallet;dompet digital;bank notifications','private'],
  ['data/integrasi/mandiri','Notifikasi Mandiri','data',"mandiri;bank mandiri;livin;livin by mandiri;email mandiri;mandiri notifications",'private'],
  ['data/integrasi/seabank','Notifikasi SeaBank','data','seabank;sea bank;email seabank;seabank notifications','private'],
  ['data/integrasi/jago','Notifikasi Jago','data','jago;bank jago;email jago;sinkron transaksi;kartu debit jago;jago notifications','private'],
  ['data/integrasi/bca','Notifikasi BCA','data','bca;mybca;sinkron transaksi;push android;email bank;auto import;bank notifications','private'],
  ['data/akses/impor','Impor atau ekspor rencana','data','impor excel;ekspor excel;csv;spreadsheet;backup;excel;google sheets','owner'],
  ['data/akses/profil','Edit profil','data','nama tampilan;foto;foto profil;avatar;display name;profile picture','private'],
  ['data/akses/email','Pengingat HP dan email','data','notifikasi;notifikasi hp;push;pengingat;peringatan;email ringkasan;laporan bulanan;notification;notifications;push notification;reminder;alerts;email summary','private'],
  ['data/akses/preferensi','Bahasa dan halaman awal','data','bahasa;language;preferensi;landing page;preferences','private'],
  ['data/akses/perangkat','Keamanan dan perangkat','data','login;perangkat aktif;cabut akses;devices;security','private'],
  ['data/akses/cadangan','Cadangan data','data','unduh json;backup;salinan rencana;cadangan','private'],
  ['data/akses','Pengaturan','data','logout;keluar;akun;profil;settings','private'],
  ['keputusan','Simulasi','keputusan','kalkulator;simulations;calculators','private'],
  ['ruang-uji/mulai','Coba data contoh','data','demo;sandbox;ruang uji;latihan;contoh;test account','staging'],
  ['catatan','Catatan bulanan','catatan','realisasi;catatan;saldo;monthly records','standard'],
  ['simulasi','Simulasi','simulasi','kpr;mobil;cicilan;pelunasan;budget;simulasi;financing','standard'],
  ['keputusan','Kalender kas','keputusan','tagihan;saldo;cash calendar;gaji','standard'],
  ['akses','Pengaturan','akses','impor excel;bahasa;pengaturan;akun;data;settings','standard'],
].map(([href,label,area,aliases,access])=>({href,label,area,aliases:aliases.split(';'),access}));

const ignore=new Set(['cara','mau','gue','saya','aku','bagaimana','ingin','untuk','the','how','to','my','please']);
const normalize=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// Whether a page exists for this kind of workspace, so help never points at a hidden page.
export function featureAvailable(href,{privateStage=false,staging=false,role}={}) {
  if(href==='ringkasan')return true;
  return features.some(item=>item.href===href&&(item.access==='owner'?privateStage&&role==='owner':item.access==='private'?privateStage:
    item.access==='standard'?!privateStage:item.access==='staging'?staging:true));
}

export function findFeatures(query,{privateStage=false,staging=false,role,translate=text=>text}={}) {
  const available=features.filter(({access})=>{
    if(access==='owner')return privateStage&&role==='owner';
    if(access==='private')return privateStage;
    if(access==='standard')return !privateStage;
    if(access==='staging')return staging;
    return true;
  });
  const input=normalize(query);
  if(!input)return available.slice(0,5);
  const words=input.split(' ').filter(word=>!ignore.has(word));
  if(!words.length)return [];
  const phrase=words.join(' ');
  return available.map(item=>{
    const title=normalize(translate(item.label));
    const terms=[title,normalize(item.label),...item.aliases.map(normalize)];
    if(!words.every(word=>terms.some(term=>term.split(' ').some(part=>part.startsWith(word)))))return null;
    const score=title===phrase?100:terms.includes(phrase)?85:title.startsWith(phrase)?70:
      terms.some(term=>term.startsWith(phrase))?55:words.filter(word=>title.includes(word)).length*8;
    return {item,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,8).map(({item})=>item);
}
