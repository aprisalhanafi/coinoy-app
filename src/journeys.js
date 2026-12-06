export const routeNames = {
  ringkasan: 'Ringkasan', rencana: 'Rencana', keputusan: 'Keputusan', harian: 'Harian', data: 'Data',
  catatan: 'Catatan', simulasi: 'Simulasi', akses: 'Akses', bantu: 'Asisten Coinoy', 'ruang-uji': 'Ruang Uji',
};

export const planViews = {
  anggaran: ['Anggaran bulanan', 'Uang masuk berapa, keluar berapa, sisanya berapa? Isi di sini, Coinoy yang menghitung.'],
  tujuan: ['Tujuan tabungan', 'Mau nabung buat apa, berapa, dan kapan? Coinoy menghitung kapan tercapai.'],
  bersama: ['Cara mengatur uang', 'Pilih Pribadi, Berbagi dengan kantong bersama, atau Gabungan untuk berdua.'],
  lanjutan: ['Asumsi rencana', 'Opsional. Atur perkiraan bunga, inflasi, dan biaya pinjaman.'],
};

export const cashViews = {
  outlook: ['Kalender kas', 'Cukup sampai gajian? Lihat saldo tiap tanggal, gaji berikutnya, dan tagihan yang datang.'],
  jadwal: ['Saldo dan jadwal', 'Isi uang yang kamu pegang sekarang, lalu gaji dan tagihan rutin.'],
  beli: ['Cek sebelum belanja', 'Aman nggak kalau aku beli ini? Isi harga dan tanggalnya.'],
  keputusan: ['Belanja yang direncanakan', 'Tunda, ubah, atau tandai sudah dibayar.'],
  klaim: ['Uang kembali dan penggantian biaya', 'Uang yang kamu bayar dulu untuk orang lain atau kantor. Lacak kapan uangnya kembali.'],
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
