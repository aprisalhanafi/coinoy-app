export const routeNames = {
  ringkasan: 'Ringkasan', rencana: 'Rencana', keputusan: 'Keputusan', harian: 'Harian', data: 'Data',
  catatan: 'Catatan', simulasi: 'Simulasi', akses: 'Akses', bantu: 'Bantu isi', 'ruang-uji': 'Ruang Uji',
};

export const planViews = {
  anggaran: ['Anggaran bulanan', 'Atur pemasukan bersih dan batas pengeluaran.'],
  tujuan: ['Atur tujuan', 'Atur target, setoran, dan saldo awal tiap tujuan.'],
  bersama: ['Cara mengatur uang', 'Pilih Pribadi, Berbagi dengan kantong bersama, atau Gabungan untuk berdua.'],
  lanjutan: ['Asumsi rencana', 'Atur perkiraan imbal hasil, inflasi, dan biaya pembiayaan.'],
};

export const cashViews = {
  outlook: ['Kalender kas', 'Lihat saldo per tanggal, gaji berikutnya, dan tagihan yang akan datang.'],
  jadwal: ['Saldo dan jadwal', 'Perbarui saldo yang bisa dipakai, lalu masukkan gaji dan tagihan.'],
  beli: ['Cek sebelum belanja', 'Pilih nominal dan tanggal untuk melihat saldo terendah jika kamu jadi beli.'],
  keputusan: ['Keputusan tersimpan', 'Tinjau, tunda, atau tandai pengeluaran yang sudah dibayar.'],
  klaim: ['Refund dan reimburse', 'Lacak uang yang sudah ditalangi dan kapan penggantiannya masuk.'],
};

export function workspaceRoute(address) {
  const [path, query] = address.replace(/^#/, '').split('?');
  const [root = '', section = '', detail = ''] = path.split('/');
  const params = new URLSearchParams(query);
  let route = Object.hasOwn(routeNames, root) ? root : 'ringkasan';
  if (root === 'harian' && section === 'bulanan') route = 'catatan';
  if (root === 'keputusan' && section === 'cicilan') route = 'simulasi';
  if (root === 'keputusan' && section === 'anggaran' && detail === 'gabungan') route = 'simulasi';
  if (root === 'data' && section === 'akses') route = 'akses';
  return { route, root, section, detail, params };
}

export function workspaceTarget(path, anchor, { privateStage, month, mode } = {}) {
  if(path==='ringkasan'&&anchor==='decision-test')return privateStage?'keputusan/anggaran':'simulasi/anggaran';
  if (path === 'rencana') {
    if (anchor === 'plan-goals') return 'rencana/tujuan';
    if (anchor === 'plan-income' || anchor === 'plan-budget') return 'rencana/anggaran';
  }
  if (path === 'keputusan') {
    if (anchor === 'cash-settings') return 'keputusan/kalender/jadwal';
    if (anchor === 'cash-purchase') return 'keputusan/kalender/beli';
    if (anchor === 'cash-claims') return 'keputusan/kalender/klaim';
    return 'keputusan/kalender';
  }
  if (path === 'catatan') {
    const page = privateStage ? 'harian/bulanan' : 'catatan';
    const view = anchor === 'ledger-balances' ? '/saldo' : anchor === 'ledger-actual' ? '/realisasi' : '';
    return page + view + (month ? '?bulan=' + encodeURIComponent(month) : '');
  }
  if (path === 'simulasi' && privateStage) {
    return 'keputusan/cicilan' + (mode === 'home' ? '/kpr' : mode === 'ev' ? '/kendaraan' : '');
  }
  return path;
}
