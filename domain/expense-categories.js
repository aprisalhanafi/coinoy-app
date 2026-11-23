export const expenseCategoryGroups = [
  {label:'Kebutuhan', bucket:'needs', options:[
    {value:'food',label:'Makan sehari-hari',description:'Bahan makanan, bekal, makan kerja'},
    {value:'household',label:'Belanja rumah',description:'Sabun, tisu, perlengkapan rumah'},
    {value:'housing',label:'Tempat tinggal',description:'Sewa rumah, kos, iuran lingkungan'},
    {value:'utilities',label:'Listrik, air & gas',description:'Token listrik, PDAM, LPG'},
    {value:'transport',label:'Transportasi',description:'Bensin, ongkos, tol, parkir'},
    {value:'internet',label:'Pulsa & internet',description:'Paket data, Wi-Fi, telepon'},
    {value:'health',label:'Kesehatan',description:'Obat, dokter, pemeriksaan'},
    {value:'insurance',label:'Asuransi',description:'Premi, iuran BPJS'},
    {value:'education',label:'Pendidikan',description:'Sekolah, kuliah, kursus, buku'},
    {value:'family',label:'Keluarga',description:'Biaya anak, bantuan orang tua'},
    {value:'pets',label:'Hewan peliharaan',description:'Pakan, dokter hewan'},
    {value:'needs',label:'Kebutuhan lain',description:'Biaya wajib yang belum masuk kategori'},
  ]},
  {label:'Gaya hidup', bucket:'lifestyle', options:[
    {value:'eating-out',label:'Makan di luar',description:'Restoran, kafe, pesan antar'},
    {value:'shopping',label:'Belanja pribadi',description:'Pakaian, aksesori, perawatan diri'},
    {value:'entertainment',label:'Hiburan & hobi',description:'Bioskop, olahraga, kegiatan hobi'},
    {value:'subscriptions',label:'Langganan',description:'Streaming, aplikasi, keanggotaan'},
    {value:'travel',label:'Liburan',description:'Tiket, hotel, perjalanan'},
    {value:'gifts',label:'Hadiah & donasi',description:'Kado, sumbangan, sedekah'},
    {value:'lifestyle',label:'Pengeluaran lain',description:'Pengeluaran fleksibel lainnya'},
  ]},
  {label:'Kewajiban', bucket:'debt', options:[
    {value:'debt',label:'Cicilan & utang',description:'KPR, cicilan kendaraan, paylater'},
  ]},
];

export const expenseCategoryById = Object.fromEntries(expenseCategoryGroups.flatMap(({bucket,options})=>
  options.map(option=>[option.value,{...option,bucket}])));

const categoryByCsvLabel = new Map([
  ['kebutuhan','needs'],['pengeluaran fleksibel','lifestyle'],['cicilan','debt'],
  ...Object.values(expenseCategoryById).flatMap(({value,label})=>[[value,value],[label.toLowerCase(),value]]),
]);

export function expenseCategoryFromCsv(text) {
  return categoryByCsvLabel.get(text.trim().toLowerCase());
}
