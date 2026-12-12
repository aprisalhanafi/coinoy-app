// "What do you want to do?" in everyday words, mapped to the page and the few things to fill in.
// The AI only picks intent ids from this list; the steps shown are always these fixed, checked texts.

export const HELP_INTENTS = [
  { id: 'leftover', title: 'Hitung sisa uang tiap bulan', href: 'ringkasan', anchor: 'money-monthly', action: 'Buka Beranda',
    steps: ['Di Beranda, isi uang masuk per bulan (gaji atau uang saku).', 'Isi kira-kira pengeluaran per bulan.', 'Coinoy langsung menunjukkan sisanya dan berapa yang bisa ditabung.'],
    words: ['sisa', 'sisanya', 'bisa nabung', 'nabung berapa', 'cukup nggak gaji', 'gaji cukup', 'pengeluaran sebulan', 'uang saku', 'sebulan habis', 'mulai'] },
  { id: 'rule', title: 'Cek pembagian ideal, misalnya 50/30/20', href: 'ringkasan', anchor: 'money-split', action: 'Buka Beranda',
    steps: ['Isi uang masuk dan pengeluaran di Beranda.', 'Di kartu "Idealnya dibagi berapa?", pilih Rekomendasi, 50/30/20, atau Atur sendiri.', 'Coinoy menunjukkan bagian yang kelebihan dan berapa yang sebaiknya ditabung.'],
    words: ['50/30/20', '50 30 20', '503020', 'patokan', 'aturan', 'rumus', 'idealnya', 'persen', 'proporsi', 'pembagian gaji', 'bagi gaji'] },
  { id: 'dream', title: 'Cek bisa beli atau capai sesuatu', href: 'ringkasan', anchor: 'money-dream', action: 'Buka Beranda',
    steps: ['Pilih tujuan di kartu "Bisa nggak aku…?" di Beranda. Di Lainnya ada contoh yang bisa langsung dipilih.', 'Isi jumlahnya dan pilih durasi. Gunakan Atur sendiri jika targetnya dalam jumlah bulan atau tahun lain.', 'Untuk kendaraan, isi angsuran bulanan dari penawaran supaya sisa uang setelah beli terlihat.'],
    words: ['nikah', 'menikah', 'rumah', 'mobil', 'motor', 'kendaraan', 'liburan', 'laptop', 'hp baru', 'bisa nggak', 'bisa gak', 'mampu', 'kebeli', 'kapan bisa', 'butuh gaji', 'gaji berapa', 'dp'] },
  { id: 'goal', title: 'Buat tujuan tabungan', href: 'rencana/tujuan', action: 'Buka tujuan tabungan',
    steps: ['Pilih tujuan, misalnya dana darurat atau nikah.', 'Isi target dan kapan mau tercapai.', 'Isi berapa yang mau disisihkan tiap bulan. Coinoy menghitung kapan tercapai.'],
    words: ['tujuan', 'target', 'tabungan', 'dana darurat', 'darurat', 'investasi', 'pensiun'] },
  { id: 'budget', title: 'Rinci anggaran bulanan', href: 'rencana/anggaran', action: 'Buka anggaran',
    steps: ['Isi uang masuk per bulan.', 'Isi pengeluaran rutin per pos: tempat tinggal, makan, transport, tagihan.', 'Pos yang tidak ada biarkan kosong.'],
    words: ['anggaran', 'budget', 'budgeting', 'pos', 'rinci', 'kos', 'sewa', 'kirim ortu', 'orang tua', 'transfer ortu', 'atur uang', 'atur gaji'] },
  { id: 'expense', title: 'Catat pengeluaran', href: 'harian/mutasi/catat', action: 'Catat transaksi',
    steps: ['Pilih "Keluar".', 'Isi jumlah dan untuk apa.', 'Simpan. Kategori dan rekening terisi otomatis.'],
    words: ['catat', 'jajan', 'beli tadi', 'habis beli', 'bayar', 'pengeluaran hari ini', 'keluar uang', 'belanja tadi'] },
  { id: 'salary', title: 'Catat gaji atau uang masuk', href: 'harian/mutasi/gaji', action: 'Catat gaji',
    steps: ['Isi jumlah yang benar-benar masuk rekening.', 'Cek tanggalnya.', 'Simpan. Coinoy membandingkannya dengan anggaran.'],
    words: ['gaji masuk', 'gajian', 'terima gaji', 'kiriman', 'uang masuk', 'transfer masuk', 'dapat uang', 'freelance', 'bonus', 'thr'] },
  { id: 'accounts', title: 'Tambah rekening atau e-wallet', href: 'harian/rekening', action: 'Buka rekening',
    steps: ['Isi nama, misalnya BCA atau GoPay.', 'Isi saldo sekarang.', 'Simpan. Jenisnya ditebak otomatis.'],
    words: ['rekening', 'bank', 'e-wallet', 'ewallet', 'gopay', 'ovo', 'dana', 'shopeepay', 'dompet', 'saldo', 'tunai'] },
  { id: 'runway', title: 'Cek cukup sampai gajian', href: 'keputusan/kalender', action: 'Buka kalender kas',
    steps: ['Isi uang yang kamu pegang sekarang.', 'Tambahkan tanggal gajian dan tagihan rutin.', 'Coinoy menghitung berapa yang aman dipakai per hari.'],
    words: ['cukup', 'tanggal tua', 'akhir bulan', 'sampai gajian', 'kehabisan', 'minus', 'per hari', 'aman dipakai'] },
  { id: 'before-buy', title: 'Cek aman beli sesuatu', href: 'keputusan/kalender/beli', action: 'Cek sebelum belanja',
    steps: ['Isi harga dan tanggal mau beli.', 'Coinoy mengecek saldo terendah sampai gajian.', 'Kalau mepet, ada saran tanggal yang lebih aman.'],
    words: ['aman beli', 'aman nggak beli', 'aman gak beli', 'boleh beli', 'sebelum belanja', 'checkout', 'kalau aku beli', 'kalau gue beli'] },
  { id: 'bills', title: 'Tambah tagihan rutin', href: 'keputusan/kalender/jadwal', action: 'Buka saldo dan jadwal',
    steps: ['Tekan "Tambah tagihan".', 'Isi nama, jumlah, dan tanggal bayar.', 'Pilih "Tiap bulan" kalau rutin.'],
    words: ['tagihan', 'langganan', 'listrik', 'internet', 'cicilan rutin', 'jatuh tempo', 'bayar bulanan', 'netflix', 'spotify'] },
  { id: 'couple', title: 'Atur uang bersama', href: 'rencana/bersama', action: 'Buka ruang bersama',
    steps: ['Buat tautan undangan untuk email anggota.', 'Minta anggota menerima undangan dari akunnya sendiri.', 'Atur tujuan bersama dan pilih data pribadi yang ingin dibagikan.'],
    words: ['pasangan', 'pacar', 'suami', 'istri', 'berdua', 'gabung', 'keluarga', 'bareng', 'izin berbagi', 'undang anggota'] },
  { id: 'split', title: 'Bagi biaya atau patungan', href: 'rencana/bersama', action: 'Buka ruang bersama',
    steps: ['Isi untuk apa dan totalnya.', 'Pilih siapa yang bayar dan cara bagi.', 'Catat saat uangnya sudah diganti.'],
    words: ['patungan', 'split', 'bagi bayar', 'bagi biaya', 'urunan', 'teman'] },
  { id: 'reimburse', title: 'Lacak uang talangan atau reimburse', href: 'keputusan/kalender/klaim', action: 'Buka uang kembali',
    steps: ['Isi uang untuk apa dan berapa yang kamu bayar dulu.', 'Opsional: kira-kira kapan uangnya kembali.', 'Catat saat uangnya sudah masuk.'],
    words: ['talang', 'talangan', 'reimburse', 'reimbursement', 'diganti kantor', 'dibayarin', 'refund', 'uang kembali', 'klaim'] },
  { id: 'payoff', title: 'Lunasi utang lebih cepat', href: 'keputusan/pelunasan', action: 'Buka pelunasan',
    steps: ['Isi sisa utang, bunga per tahun, dan cicilan sekarang.', 'Isi tambahan bayar per bulan.', 'Coinoy menunjukkan bunga yang dihemat dan kapan lunas.'],
    words: ['utang', 'hutang', 'pinjaman', 'lunas', 'pelunasan', 'paylater', 'kartu kredit', 'pinjol'] },
  { id: 'import', title: 'Masukkan mutasi dari bank', href: 'harian/mutasi/impor', action: 'Buka impor',
    steps: ['Unduh mutasi dari aplikasi bank dalam bentuk CSV.', 'Pilih rekening, lalu unggah file-nya.', 'Periksa pratinjau, lalu simpan.'],
    words: ['csv', 'impor', 'import', 'mutasi bank', 'rekening koran', 'excel', 'unggah'] },
  { id: 'bca-notifications', title: 'Sambungkan notifikasi BCA', href: 'data/integrasi/bca', action: 'Buka Notifikasi BCA',
    steps: ['Pilih notifikasi Android atau email myBCA.', 'Pilih rekening tujuan dan ikuti langkah sambungan.', 'Tinjau transaksi pertama dari Notifikasi BCA.'],
    words: ['notifikasi bca', 'bca mobile', 'mybca', 'email bca', 'transaksi otomatis'] },
];

const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}/]+/gu, ' ').trim();

// Keyword match used without AI and as a check on the AI's choice. Longer phrases weigh more.
export function matchHelp(text, isAvailable = () => true) {
  const input = ' ' + normalize(text ?? '') + ' ';
  if (input.trim().length < 2) return [];
  return HELP_INTENTS.filter(intent => isAvailable(intent.href)).map(intent => {
    const score = intent.words.reduce((total, word) => {
      const needle = normalize(word);
      return input.includes(' ' + needle) ? total + needle.split(' ').length * 2 + needle.length / 10 : total;
    }, 0);
    return { intent, score };
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(row => row.intent);
}

export function helpIntent(id) {
  return HELP_INTENTS.find(intent => intent.id === id) ?? null;
}

export const helpIds = HELP_INTENTS.map(intent => intent.id);

// Keep only known ids from an AI answer, in order, without repeats.
export function verifiedHelp(response) {
  let value = response;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return []; } }
  const ids = Array.isArray(value?.intents) ? value.intents : [];
  return [...new Set(ids.filter(id => helpIds.includes(id)))].slice(0, 3);
}
