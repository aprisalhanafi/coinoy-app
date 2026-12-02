# Audit strategis produksi, 2 Desember 2026

Audit ketiga, kali ini di luar penyempurnaan kecil. Pemilik meminta: "be more innovative, future proof … feel free to put on a pilot project type strategic solution". Tiap usulan di bawah berupa pilot dengan cakupan, ukuran berhasil, dan batas waktu. Tidak ada angka keuangan pribadi di sini.

## Yang terlihat di produksi

1. **Coinoy belum bisa dipasang seperti aplikasi.** Tidak ada manifest dan service worker. Akibatnya tidak bisa dipasang di layar utama, tidak bisa menerima file dari menu Bagikan HP, tidak jalan offline, dan tidak bisa mengirim notifikasi push.
2. **Kepercayaan angka bergantung pada satu isian manual.** Saldo awal BCA belum diisi, jadi grafik saldo, Kalender kas, dan "uang aman per hari" semuanya ikut salah. Satu isian yang terlewat membuat seluruh Beranda tidak bisa dipercaya.
3. **Pencatatan otomatis masih sempit.** Sumbernya hanya email notifikasi BCA, dan email QRIS menyamarkan nomor rekening. Rekening Jago dan dompet digital masih dicatat manual.
4. **Beranda menjawab "berapa", belum "apa yang harus kulakukan sekarang".** Isinya kartu dan simulasi. Belum ada yang datang sendiri saat ada hal penting, misalnya tagihan rutin mendekat atau pengeluaran tidak biasa.
5. **Bundle awal besar.** File JS utama sekitar 740 KB sebelum kompresi, ditambah React 217 KB. Di HP dengan sinyal lemah, pembukaan pertama terasa berat.
6. **Belum ada ukuran pemakaian.** Belum diketahui fitur mana yang benar-benar dipakai. Pilot di bawah butuh ukuran ini supaya bisa diputuskan lanjut atau berhenti.

## Sudah dikerjakan di putaran ini

**Hapus transaksi cepat** (permintaan pemilik), sudah di staging:

- Tiap baris punya tombol hapus. Tidak perlu membuka detail transaksi.
- **Geser kiri** untuk hapus, **geser kanan** untuk memilih.
- **Tekan lama lalu seret jari** untuk memilih banyak baris sekaligus. Di desktop, Shift-klik memilih rentang.
- **Seret pegangan baris** (⋮⋮) ke dock di bawah. Lepas di tong sampah untuk menghapus, atau di salah satu kategori yang paling sering dipakai untuk memindahkannya. Kalau beberapa baris sudah dipilih, semuanya ikut terseret.
- Bar pilihan menempel di bawah layar: Semua, Ubah kategori, dan Hapus. Tombol Delete menghapus pilihan dan Esc membatalkannya.
- Tanpa dialog konfirmasi. Penghapusan ditahan 6 detik di balik toast **Urungkan**, baru dikirim ke server dalam satu permintaan (maksimal 200 baris).

## Status pilot (diperbarui 2 Des)

Pemilik: "Langsung semuanya aja lah. Kecuali yang aplikasi". Pilot 2 (PWA, Bagikan, push) **tidak dikerjakan**. Passkey juga belum: Firebase Auth tidak mendukung passkey, dan membangun WebAuthn sendiri berarti mengubah sistem masuk.

| Pilot | Status | Letak kode |
|---|---|---|
| 1. Kotak masuk transaksi | Dibangun (staging) | `src/transaction-inbox.jsx`, `#harian/mutasi/tinjau`, perintah `transaction-review` |
| 3. Cek saldo sekali ketuk | Dibangun (staging) | `src/balance-check.jsx`, perintah `account-reconcile` |
| 4. Tagihan rutin terdeteksi | Dibangun (staging) | `unscheduledBills` di `domain/personal-ledger.js`, `BillSuggestions` di `src/cash-calendar.jsx` |
| 5. Tanya Coinoy | Dibangun (staging) | `domain/ask-coinoy.js`, `worker/ask-coinoy.js`, `src/ask-coinoy.jsx`, `POST /api/ask-coinoy` |
| 6. Riset open finance | Selesai | [riset-open-finance.md](riset-open-finance.md) |
| Pecah bundle | Dibangun | Terjemahan Inggris dimuat hanya saat English (`src/i18n.jsx`); JS awal 759 KB → 439 KB |
| Hitung pemakaian | Dibangun (staging) | `src/usage.js`, `worker/usage.js`, migrasi `0022_usage_counts.sql` |

## Temuan putaran 2: fondasi (2 Des, setelah rilis pilot)

Pemilik: "cari findings2 lagi yg besar selain app developing". Dicek di produksi (hanya melihat, tidak menyimpan) dan di kode.

### F1. Tiga sumber saldo yang tidak saling tahu

- Beranda mengambil angka dari tiga tempat yang terpisah:
  - **rencana bulanan** (`/api/state`), yang diisi manual;
  - **Rekening dan transaksi** (`/api/personal-ledger`);
  - **saldo Kalender kas** (`/api/cash-calendar`), yang punya isian saldo sendiri.
- Akibatnya, dalam satu layar Beranda bisa sekaligus menampilkan:
  - "Sehat" dengan sisa uang besar, dari rencana;
  - saldo rekening minus, dari transaksi;
  - "Saldo hari ini tercatat Rp0", dari Kalender kas (`paydayRunway` memakai `projection.opening`).
- Cocokkan saldo memperbaiki rekening, tetapi Kalender kas tetap memakai angkanya sendiri.
- **Usulan (1 minggu):**
  - Kalender kas membaca saldo dari rekening uang harian di `personal-ledger`. Isian manualnya hanya dipakai kalau belum ada rekening.
  - Lencana "Sehat" baru boleh tampil kalau kas nyata tidak minus.
  - Pemasukan di rencana diberi saran dari gaji yang terdeteksi.

### F2. Kapasitas data akan habis dalam hitungan bulan

- Semua transaksi satu orang disimpan sebagai satu blok terenkripsi (`personal_ledgers.ciphertext`), dengan batas sekitar 950 KB (`worker/account-vault.js`).
- Di produksi, rata-rata satu transaksi sekitar 785 byte JSON, karena membawa data notifikasi bank. Jadi batasnya kira-kira 1.200 transaksi.
- Dengan pencatatan otomatis BCA dan Jago, itu bisa tercapai dalam kurang dari setahun.
- Setelah penuh, setiap penyimpanan ditolak dengan pesan "mencapai kapasitas pilot", dan email bank ditahan untuk dicek ulang.
- Setiap perubahan juga membaca, mendekripsi, dan mengenkripsi ulang seluruh blok. Setiap halaman mengunduh semua transaksi.
- **Usulan (1–2 minggu):**
  - Pecah penyimpanan per bulan dalam tabel baru `personal_ledger_months`, dienkripsi per baris. Baris utama hanya berisi rekening, aturan, dan pengaturan.
  - Bulan yang sudah ditutup jarang ditulis lagi. Halaman cukup memuat 3 bulan terakhir.
  - Migrasi dilakukan saat data dibaca, jadi data lama tidak rusak.
  - Bisa juga dimulai dengan langkah cepat: buang salinan teks notifikasi mentah dari transaksi yang sudah ditinjau.

### F3. Tidak ada jaring pengaman saat terjadi error

- Belum ada `ErrorBoundary` React. Satu error saat render membuat seluruh aplikasi jadi layar kosong.
- Belum ada laporan error dari browser. Pemilik baru tahu ada masalah kalau melihatnya sendiri.
- Belum ada tanda kalau email bank berhenti masuk, misalnya karena forward Gmail putus atau template bank berubah. Pencatatan otomatis bisa diam berhari-hari tanpa ada yang sadar.
- Tes hanya di Node. Masalah tampilan, seperti tata letak 360 px atau gesture, selama ini ditemukan manual.
- **Usulan (3–4 hari):**
  - Tambah `ErrorBoundary` per halaman, dengan tombol "Muat ulang halaman ini".
  - Hitung error tanpa isi lewat `usage_counts` (rute dan nama error saja, tanpa pesan atau data).
  - Tampilkan "Notifikasi BCA terakhir masuk N hari lalu" di Beranda dan Rekening, dengan peringatan kalau sudah lebih dari 3 hari.
  - Tambah tes asap Playwright di lebar 360 px pada halaman uji dengan data contoh.

### F4. Satu kunci untuk semua, tanpa rotasi dan cadangan

- `vaultKeys(env.VAULT_KEY)` menurunkan kunci HMAC untuk identitas dan kunci AES untuk data dari satu rahasia yang sama. Tidak ada nomor versi kunci di baris data.
- Kalau kunci bocor, tidak ada jalan untuk merotasinya tanpa memutus semua akun. Kalau kunci hilang, semua data tidak bisa dibaca.
- Pengguna belum bisa mengunduh **semua** datanya dalam satu file. Ekspor yang ada hanya rencana (Excel/CSV) dan aktivitas (CSV).
- Situs belum mengirim header `Strict-Transport-Security`.
- **Usulan (1 minggu):**
  - Tambah versi kunci (`key_id`) di setiap baris, plus `VAULT_KEY_NEXT` untuk rotasi bertahap saat data dibaca.
  - Pisahkan rahasia untuk identitas dan untuk data.
  - Tulis prosedur cadangan kunci untuk pemilik.
  - Tambah tombol "Unduh semua data" (JSON) di Pengaturan.
  - Tambah HSTS di header Worker.

### F5. Beranda terlalu panjang dan mencampur tujuan

- Di desktop, Beranda sekitar 3,6 layar, berisi 22 judul dan 69 tombol atau tautan.
- Isinya mencampur jawaban harian (kas, kotak masuk, cocokkan saldo) dengan simulator besar seperti DP nikah, DP kendaraan, cek keputusan, dan cicilan.
- **Usulan (1 minggu, setelah F1):**
  - Beranda berisi satu jawaban ("aman sampai gajian", dari saldo nyata), lalu kotak masuk dan cocokkan saldo, lalu satu tindakan berikutnya.
  - Simulator pindah ke Simulasi.
  - Targetnya maksimal 1,5 layar.

### Status F1–F5 (2 Des malam, di staging)

Pemilik: "Semua F1–F5". Semuanya dibangun dan di-deploy ke staging. Produksi, commit, dan push belum dilakukan.

| Temuan | Yang dibangun | Letak kode |
|---|---|---|
| F1 | Kalender kas membaca saldo dari rekening uang harian (`balanceSource:'accounts'`). Isian manual hanya dipakai kalau belum ada rekening atau ada rekening minus yang belum dicocokkan. Lencana kartu rencana kini "Rencana sehat/kurang". | `liveCashBalance` dan `withAccountBalance` di `domain/personal-ledger.js`, `accountBalance` di `worker/personal-ledger.js`, `CashSettings`/`AccountSync` di `src/cash-calendar.jsx`, `src/home-questions.jsx` |
| F2 | Transaksi disimpan per bulan di tabel `personal_ledgers_parts`, dikompres gzip lalu dienkripsi. Hanya bulan yang berubah yang ditulis ulang. Data lama satu baris tetap terbaca dan pindah ke format baru saat ditulis berikutnya. | `worker/account-vault.js` (`parts`), `ledgerParts` di `domain/personal-ledger.js`, `sealPacked` di `worker/crypto.js`, migrasi `0023` |
| F3 | `PageBoundary` per halaman dan di akar aplikasi, dengan muat ulang otomatis sekali kalau file versi lama hilang setelah deploy. Error dihitung lewat `usage_counts` (jenis dan halaman saja). Penanda "Notifikasi BCA terakhir masuk N hari lalu" kalau lebih dari 3 hari. Tes browser `npm run test:smoke`. | `src/error-boundary.jsx`, `domain/bank-health.js`, `src/bank-health.jsx`, `test/smoke.e2e.mjs`, `test/smoke/` |
| F4 | `IDENTITY_KEY` dan `VAULT_KEY_PREVIOUS` untuk rotasi kunci, endpoint `GET /api/export` dengan tombol "Unduh semua data" di Pengaturan → Cadangan data, dan header HSTS satu tahun. | `vaultKeys`/`workerKeys` di `worker/crypto.js`, `worker/index.js`, `src/settings.jsx`, [rotasi-kunci.md](rotasi-kunci.md) |
| F5 | Kartu "Cukup sampai gajian" naik ke paling atas Beranda, sebelum kartu rencana. Form cek keputusan dilipat di balik tombol. DP, "Bisa nggak aku…", dan pembagian ideal pindah ke lipatan "Simulasi cepat". | `src/dashboard.jsx`, `src/home-decisions.jsx`, `src/home.css` |

Belum selesai:

- Sapuan enkripsi ulang untuk membuang `VAULT_KEY_PREVIOUS`.
- Halaman tetap memuat semua transaksi. Pemuatan 3 bulan terakhir butuh saldo berjalan per bulan.
- Tampilan baru belum dicek di staging dengan akun pemilik, karena perlu login.

## Pilot yang diusulkan

Urutannya dari dampak terbesar per usaha.

### Pilot 1. Kotak masuk transaksi (2 minggu)

Transaksi yang masuk otomatis dari BCA, impor, atau struk tidak lagi langsung tercampur di daftar. Semuanya masuk ke antrean kartu yang bisa digeser: kanan untuk benar, kiri untuk abaikan, ketuk untuk ganti kategori. Setiap koreksi menjadi aturan kategori, jadi transaksi berikutnya dari merchant yang sama sudah benar.

- **Dasar yang sudah ada:** gesture dari putaran ini, aturan kategori di ledger, dan tinjauan BCA.
- **Ukuran berhasil:** setelah 2 minggu, lebih dari 80% transaksi otomatis masuk tanpa koreksi, dan antrean beres dalam satu menit per hari.

### Pilot 2. Coinoy sebagai aplikasi: PWA, Bagikan, dan push (2 minggu)

- Tambah manifest dan service worker supaya Coinoy bisa dipasang di layar utama dan bisa dibuka tanpa sinyal.
- Tambah **Web Share Target**: screenshot struk, bukti QRIS, atau PDF penawaran dibagikan dari WhatsApp atau aplikasi bank langsung ke Coinoy. Setelah itu terbuka sebagai draf di Isi dengan AI atau pembaca dokumen.
- Kirim **Web Push** hanya untuk tiga kejadian:
  - saldo diperkirakan kurang sebelum gajian;
  - tagihan rutin besok;
  - tidak ada email bank selama 3 hari, yang menandakan sambungan putus.
- **Ukuran berhasil:** lebih dari 50% transaksi manual baru datang lewat Bagikan, dan notifikasi dibuka lebih dari 40%.

### Pilot 3. Saldo yang menjaga dirinya sendiri (1 minggu)

Ganti "saldo awal" yang diisi sekali dengan **cek saldo mingguan sekali ketuk**: "Saldo BCA di aplikasi bank sekarang berapa?". Selisihnya dicatat sebagai penyesuaian yang terlihat, bukan diam-diam mengubah saldo awal. Beranda memberi label kesegaran pada setiap angka kas, misalnya "dicocokkan 2 hari lalu".

- **Masalah yang dipecahkan:** temuan nomor 2 dari akar, bukan dengan peringatan lagi.
- **Ukuran berhasil:** tidak ada rekening yang minus palsu, dan selisih saat dicocokkan di bawah 1%.

### Pilot 4. Tagihan rutin terdeteksi sendiri (1 minggu)

Deteksi pola dari transaksi: merchant yang sama, jumlah yang mirip, dan selang sekitar 30 hari, misalnya pulsa, langganan, atau cicilan. Tawarkan "Jadwalkan di Kalender kas?" dengan satu tombol. Kalender kas dan "aman sampai gajian" lalu terisi tanpa input manual.

- **Ukuran berhasil:** lebih dari 70% tagihan rutin di Kalender kas berasal dari deteksi ini.

### Pilot 5. Tanya Coinoy yang bisa bertindak (3 minggu)

Satu kolom tanya, dengan suara atau ketik, yang memakai alat Coinoy sendiri lewat tool calling. Contohnya:

- "catat kopi 25 ribu pakai Jago";
- "pindahkan semua Grab bulan ini ke Transportasi";
- "bisa beli HP 4 juta tanggal 20?".

Setiap tindakan muncul sebagai draf yang ditinjau dulu, sama seperti Isi dengan AI, dan tetap memakai kuota AI per fitur. Pilot ini sejalan dengan arah "asisten yang menyiapkan tindakan" dan WebMCP di roadmap.

- **Ukuran berhasil:** lebih dari 90% draf disetujui tanpa diubah, dan waktu mencatat lebih cepat dari form.

### Pilot 6. Riset open finance (riset 1 minggu, belum membangun)

Ketergantungan pada format email bank itu rapuh: satu perubahan template bisa memutus pencatatan otomatis. Pilot ini memetakan jalur resmi untuk membaca saldo dan mutasi dengan izin pengguna:

- standar SNAP Bank Indonesia;
- agregator berlisensi;
- ekspor resmi dari aplikasi bank.

Untuk setiap jalur, catat biaya, syarat legal, dan sandbox yang tersedia. Keluarannya keputusan: lanjut, tunggu, atau tetap memakai email.

### Fondasi teknis yang menopang semua pilot

- **Pecah bundle per halaman.** Halaman berat dimuat saat dibuka, misalnya Simulasi, pembaca dokumen, dan grafik. Target: JS awal di bawah 300 KB sebelum kompresi.
- **Ukuran pemakaian yang menjaga privasi.** Catat hitungan kejadian per fitur, misalnya "kotak masuk dibuka" atau "draf AI disetujui", tanpa nominal, label transaksi, atau identitas. Ini dibutuhkan untuk menilai keenam pilot.
- **Passkey** sebagai opsi masuk selain Google, untuk login yang lebih cepat dan tahan phishing di HP.

## Usulan urutan

1. Pilot 3 dan Pilot 4 dulu. Cepat dikerjakan, dan langsung membuat Beranda bisa dipercaya.
2. Lalu Pilot 1, yang memakai gesture yang baru dibuat.
3. Lalu Pilot 2, yang membawa Coinoy ke kebiasaan harian di HP.
4. Pilot 5 dan Pilot 6 menyusul setelah ukuran pemakaian ada.
