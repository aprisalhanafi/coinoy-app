# Riset improvement produksi, putaran 3 (2 Desember 2026)

Pemilik: "silakan riset lagi aja gunakan, money planner gua, yang udah live itu kira-kira ya ada improvement apa gitu ya. You can go small but you can also go very big, very huge other than creating an application."

Dicek di coinoy.id dengan akun pemilik, hanya melihat dan tidak menyimpan apa pun. Pengukuran waktu dilakukan dari laptop pemilik lewat Chrome. Tidak ada angka keuangan pribadi di dokumen ini. Belum ada yang dibangun.

Riset sebelumnya: [audit-strategis-2des.md](audit-strategis-2des.md) (pilot 1–6 dan F1–F5) dan [riset-open-finance.md](riset-open-finance.md). Usulan di bawah tidak mengulang yang sudah ada di sana.

## Yang terlihat di produksi

### 1. Beranda baru lengkap sekitar 11 detik setelah dibuka

Tampilan pertama muncul cepat (first paint sekitar 0,95 detik). Tapi datanya datang berurutan, bukan sekaligus:

| Waktu mulai | Panggilan | Lama |
|---|---|---|
| 2,1 dtk | `/api/session` | 0,4 dtk |
| 2,6 dtk | `/api/state` | 0,8 dtk |
| 3,6 dtk | `/api/cash-calendar`, `/api/account-profile`, `/api/brief` (bersamaan) | 2,3 dtk |
| 7,1 dtk | `/api/session` **lagi** | 0,3 dtk |
| 8,4 dtk | `/api/personal-ledger`, `/api/private-workspace` | 2,5–2,7 dtk |

- Beranda memuat **31 file JS dan CSS**. Sebagian baru diminta setelah file lain selesai, dan beberapa butuh sampai 4 detik karena antre.
- Saat hangat, tiap panggilan cuma 0,55–0,86 detik, dan empat panggilan bersamaan selesai dalam 0,77 detik.
- D1 ada di Singapura (APAC, primary) dan kuerinya di bawah 1 ms. Permintaan dari laptop pemilik lewat colo Hong Kong.
- **Kesimpulan:** lambatnya bukan dari database. Penyebabnya rantai panggilan yang berurutan, start dingin, dan file yang dimuat bertahap.
- `/api/cash-calendar` paling lambat karena sejak F1 ikut membaca dan mendekripsi ledger. Akibatnya ledger dibaca **dua kali** per pembukaan Beranda.
- Belum ada header `Server-Timing`, jadi waktu di Worker belum bisa dipecah per langkah.

### 2. Ukuran pemakaian hampir kosong

Tabel `usage_counts` di produksi baru berisi 2 jenis kejadian, yaitu `inbox.open` dan `bank.health-open`, masing-masing satu kali. Pilot 1–5 belum bisa dinilai lanjut atau berhenti karena kejadian lain belum tercatat. Halaman yang dibuka juga belum dihitung.

### 3. Coinoy hanya bekerja saat dibuka

Worker belum punya handler `scheduled` (Cron Trigger). Tagihan mendekat, saldo kurang sebelum gajian, dan email bank yang berhenti baru ketahuan kalau pemilik membuka Coinoy. Karena PWA dan push tidak dikerjakan, belum ada jalur yang "datang sendiri".

### 4. Saldo BCA masih belum dicocokkan

Rekening BCA masih minus dan statusnya "Never compared". Karena itu kartu "Cukup sampai gajian" di atas Beranda masih menyuruh mencocokkan saldo.

Di Beranda ada dua judul untuk tindakan yang sama, yaitu "Cocokkan saldo rekening dulu" dan kartu "Cocokkan saldo". Ini melanggar aturan "tindakan berbeda harus terlihat berbeda" dari arah sebaliknya: satu tindakan tampil dua kali.

### 5. Anggaran diisi tangan, terpisah dari transaksi

Halaman Anggaran (`#rencana/anggaran`) berupa form angka per pos yang diketik manual. Padahal Harian sudah punya transaksi berkategori beberapa bulan, dan kategori sudah terhubung ke pos anggaran (`ledgerBudgetPosition`).

### 6. Navigasi tiga lapis

Ada tiga lapis hub: Beranda, Rencana (berisi tautan saja, tanpa tombol), dan Lainnya. Beranda masih sekitar 3,1 layar dengan 48 tombol dan 6 lipatan.

### Yang sudah baik

- Tidak ada tombol atau isian tanpa label di halaman yang dicek.
- Halaman selain Beranda pendek, 1–1,6 layar.
- Peringatan email bank sepi muncul dengan benar.

## Usulan

Ukurannya dibagi tiga: kecil (paling lama sehari), sedang (1–2 minggu), dan besar (strategis, bulanan).

### Kecil

- **K1. Satu panggilan pembuka.**
  - Buat `GET /api/bootstrap` yang mengembalikan sesi, rencana, profil, Kalender kas, dan ledger dalam satu respons. Ledger cukup dibaca sekali.
  - Tambah `modulepreload` untuk chunk Beranda supaya tidak dimuat bertahap.
  - Hapus `/api/session` yang dipanggil dua kali.
  - **Target:** Beranda lengkap di bawah 2,5 detik saat dingin.
- **K2. `Server-Timing` di Worker.** Pecah waktu per langkah (auth, D1, dekripsi, hitung). Dengan begitu K1 bisa dibuktikan, bukan ditebak.
- **K3. Satu ajakan cocokkan saldo.** Kalau kartu kas sudah mengarahkan ke Cocokkan saldo, kartu "Cocokkan saldo" yang terpisah disembunyikan.
- **K4. Hitung pemakaian yang cukup untuk memutuskan.**
  - Catat kejadian per halaman yang dibuka dan per tindakan utama pilot (draf AI disetujui, tagihan dijadwalkan, saldo dicocokkan, baris inbox diproses).
  - Tetap tanpa nominal, label, atau identitas.
  - Dinilai setelah 2 minggu.
- **K5. Isi anggaran dari 3 bulan terakhir.** Tombol "Isi dari pengeluaran nyata" di Anggaran memakai rata-rata per pos dari Harian, lalu bisa diubah. Isian manual tetap ada.

### Sedang

- **S1. Coinoy yang datang sendiri lewat email (bukan aplikasi).**
  - Tambah Cron Trigger harian, lalu kirim email ringkas lewat Cloudflare Email.
  - Ringkasan Senin berisi: tagihan minggu ini, perkiraan cukup atau tidak sampai gajian, jumlah transaksi yang belum ditinjau, dan bank yang sepi.
  - Peringatan langsung hanya untuk tiga kejadian yang sama dengan Pilot 2.
  - Bawaannya **tanpa nominal**, cukup "cukup" atau "kurang" dengan tautan ke Coinoy. Nominal bisa dinyalakan sendiri.
- **S2. Tutup bulan otomatis.** Tanggal 1, laporan bulan lalu dibuat dari Catatan dan dikirim sebagai PDF ke email. Isinya: pemasukan, pengeluaran per pos, selisih terhadap anggaran, dan tabungan.
- **S3. Kekayaan bersih yang harganya ikut bergerak.**
  - Portofolio sekarang diisi manual. Cron harian bisa mengambil harga emas, NAB reksa dana, saham IDX, kripto, dan kurs.
  - Hasilnya: grafik kekayaan bersih per bulan.
  - Sumber harga yang resmi dan gratis perlu dicek dulu.
- **S4. Bot Telegram untuk mencatat dan bertanya.**
  - Kirim "kopi 25rb jago" ke bot, lalu bot membalas draf. Satu ketuk untuk menyimpan.
  - Memakai `ask-coinoy` yang sudah ada, kuota AI yang sama, dan akun yang ditautkan dengan kode sekali pakai.
  - Ini kanal, bukan aplikasi baru. WhatsApp Business API berbayar per percakapan; Telegram gratis.
- ~~**S5. Muat 3 bulan terakhir saja.**~~ **Ditolak pemilik:** "gue nggak setuju sih kalau misalnya halaman cuma muat 3 bulan terakhir … dari awal login aja tetap ada". Semua transaksi sejak awal tetap dimuat. Penyimpanan per bulan (F2) tetap dipakai.

### Besar

- **B1. Asisten SPT Tahunan (Coretax).**
  - Batas SPT orang pribadi adalah 31 Maret. Coinoy sudah punya portofolio, utang, ledger, dan pembaca dokumen AI.
  - Asisten ini menyusun daftar harta dan utang per 31 Desember, membaca bukti potong 1721-A1, dan menyiapkan isian yang tinggal disalin ke Coretax.
  - Coinoy tidak mengirim ke DJP.
  - **Target:** siap Februari 2027. Perlu dicek ulang aturan pajak tahun ini.
- **B2. Kilas Balik 2026 (akhir Desember).**
  - Satu halaman ringkasan setahun: pos terbesar, rasio tabungan, bulan yang sesuai anggaran, tujuan yang tercapai, dan kebiasaan yang berubah.
  - Ada versi gambar yang bisa dibagikan **tanpa angka**.
  - Waktunya pas karena sekarang Desember. Kartu ini juga bisa jadi pintu masuk B1.
- **B3. Cadangan yang benar-benar terpisah.**
  - D1 Time Travel hanya menyimpan 30 hari. Tambah ekspor terenkripsi mingguan ke R2 lewat cron.
  - Lakukan latihan pemulihan sekali, lalu catat langkahnya di [rotasi-kunci.md](rotasi-kunci.md) atau dokumen baru.
- **B4. Siap dipakai orang lain.** Langkah ini dipilih kalau Coinoy mau dibuka di luar pemilik dan undangan.
  - **Kepatuhan UU PDP:** kebijakan privasi, persetujuan, hapus akun beserta datanya, dan prosedur pemberitahuan kebocoran 3×24 jam.
  - **Halaman depan:** daftar tunggu dan onboarding dengan data contoh, yang sudah ada sebagai Ruang Uji.
  - **Model harga:** misalnya gratis dengan kuota AI, dan berbayar untuk email, bot, atau SPT.
  - **Syarat:** K1, K4, dan B3 selesai lebih dulu.
- **B5. Rumah tangga.** Ruang bersama sudah ada. Arahnya jadi alur pasangan:
  - uang bersama dan pribadi terpisah;
  - patungan yang dihitung sendiri, siapa berutang ke siapa;
  - tujuan bersama dengan kontribusi masing-masing.

## Status K1–K5 (2 Des malam, sudah di produksi)

Pemilik: "K1 sampai K5 boleh dikerjain aja." Lalu: "Rilis + commit push". Produksi `80781b42-461d-4d10-b30e-93b90e16ac2b`. Di produksi, semua API Beranda selesai sekitar 5,8 detik (sebelumnya sekitar 11 detik), dan tiap API sekitar 0,1 detik.

| Usulan | Yang dibangun | Letak kode |
|---|---|---|
| K1 | Setelah sesi diketahui, ledger, Kalender kas, dan profil diambil bersamaan dengan `/api/state`, dan chunk Beranda ikut dimuat. GET yang sama dibagi selama berjalan, dan hasil prefetch dipakai semua kartu selama 10 detik. Setiap POST yang menyimpan data menghapus cache. POST yang hanya menjawab (brief, AI) tidak menghapusnya. Tidak jadi endpoint `/api/bootstrap`, karena hasilnya sama dengan perubahan lebih kecil. | `api`, `prefetchHome`, `answersOnly` di `src/main.jsx` |
| K2 | Header `Server-Timing` di setiap respons API: `app`, `db` dengan jumlah panggilan D1, dan `cold`. Tanpa isi kueri atau data. | `worker/timing.js`, dipasang di `fetch` pada `worker/index.js` |
| K3 | Kartu "Cukup sampai gajian" tidak lagi membuka halaman lain. Tombolnya "Isi saldo di bawah", yang menggulir ke kartu Cocokkan saldo di Beranda dan fokus ke tombol pertamanya. Kalau kartu itu tidak ada, tetap ke `#harian/rekening`. | `showBalanceCheck` di `src/dashboard.jsx` |
| K4 | Kunjungan halaman dihitung sebagai `page.<halaman>` atau `page.<halaman>.<bagian>`, hanya dari daftar tetap di server. Kejadian baru: `budget.from-actual`, `budget.from-actual-open`, `balance.jump`, `export.download`. | `worker/usage.js`, efek `pageName` di `src/main.jsx` |
| K5 | Tombol "Isi dari pengeluaran nyata" di Anggaran → Pengeluaran rutin. Isinya rata-rata hingga 3 bulan lengkap terakhir yang punya transaksi. Pos tanpa transaksi tidak diubah, dan kategori yang tidak terhubung ke pos masuk ke Pengeluaran lain. Angkanya masuk ke isian dan baru tersimpan saat Simpan. Ledger hanya dibaca saat tombol ditekan, dan komponennya dimuat lazy. | `budgetFromActual` di `domain/personal-ledger.js`, `src/budget-from-actual.jsx` |

**Hasil di staging** (akun pemilik):

- Semua API Beranda selesai sekitar 2,5 detik setelah halaman dibuka. Ledger dibaca sekali, ditambah tampilan `?view=payday`.
- Sebelumnya, di produksi data baru lengkap sekitar 11 detik. Ini bukan perbandingan yang setara karena servernya berbeda. Ukur ulang di produksi setelah rilis.

**Temuan dari Server-Timing:** hampir seluruh waktu Worker habis menunggu D1, sekitar 100 ms per panggilan dari Indonesia. Satu permintaan memakai 2–4 panggilan. Langkah berikutnya bisa mengurangi panggilan per permintaan, misalnya sesi dan data dalam satu batch, atau memakai replika baca D1. Belum dikerjakan.

## Status B2 Kilas Balik 2026 (2 Des malam, sudah di produksi)

Pemilik: "lanjut ke batch selanjutnya". B2 adalah langkah berikutnya di urutan. Lalu: "Rilis + commit push". Produksi `a46ec732-e1fc-444b-b109-3731802b0f85`.

**Halaman `#harian/kilas`** (bisa `?tahun=2026`):

- **Kartu utama:** uang masuk, uang keluar, selisih, rasio tabungan, dan satu kalimat tentang tabungan.
- **Grafik per bulan:** memakai `MonthlyFlowChart` yang sama dengan halaman Grafik.
- **Kategori:** lima kategori utama, sudah dikurangi uang kembali yang diterima, dengan porsinya.
- **Yang menonjol:**
  - bulan dengan pengeluaran terbesar dan terkecil (hanya bulan penuh);
  - kategori yang paling berubah antara paruh awal dan akhir pencatatan;
  - tempat bayar yang paling sering.
- **Aturan bulan:** bulan kosong sebelum transaksi pertama, dan bulan berjalan yang belum ada transaksi, tidak ditampilkan.

**Akses:**

- **Tautan:** "Kilas Balik 2026 sudah siap" muncul di Beranda (kartu arus kas) pada Desember dan Januari. Kilas balik juga masuk ke Alat transaksi.
- **Bagikan tanpa angka:** gambar PNG 1080×1350 dibuat di browser. Isinya tahun, jumlah bulan dan hari mencatat, tiga kategori terbesar, dan kalimat tabungan. Tidak ada nominal. Di HP memakai menu Bagikan; kalau tidak tersedia, gambarnya diunduh.

**Letak kode:**

- Hitungan: `domain/year-review.js`, dites di `test/year-review.test.js`.
- Halaman: `src/year-review.jsx`.
- Tautan: `src/year-review-link.jsx`.
- Gaya: `src/year-review.css`.

**Perubahan global:**

- **Grafik bulanan:** kalau kolomnya sempit, label bulan tampil selang-seling dan bulan terakhir selalu diberi label. Ini juga berlaku di halaman Grafik.
- **Smoke test:** tidak lagi menganggap isi kotak gulir samping, misalnya tabel, sebagai pelebar halaman.

**Pengecekan:**

- **Smoke test:** sekarang 8 tes, termasuk Kilas Balik di 360 px dan pembuatan gambar.
- **Hitungan pemakaian:** `review.share` dan `page.harian.kilas`.

## Status S1 Email ringkasan (3 Des, sudah di produksi)

Pemilik: "lanjut ke batch selanjutnya". S1 adalah langkah berikutnya di urutan. Lalu: "Rilis + commit push". Produksi `c2777297-9e97-471c-b839-64355b921873`, migrasi `0024` sudah diterapkan.

**Cara kerjanya:**

- **Mengaktifkan:** Pengaturan → Email ringkasan (`#data/akses/email`). Pemilik mengisi alamat email, lalu memilih:
  - ringkasan tiap Senin;
  - peringatan penting;
  - tampilkan nominal (bawaannya mati).
  - Ada juga tombol "Kirim email percobaan" dan "Matikan". Matikan menghapus alamat beserta catatan peringatan yang sudah terkirim.
- **Penyimpanan:** tabel `email_digests` (migrasi `0024`). Isinya hanya hash akun dan ciphertext. Alamat, pilihan, dan catatan peringatan terkirim dienkripsi dengan kunci data.
- **Pengiriman:** cron harian `0 0 * * *` (07.00 WIB) lewat `scheduled` di `worker/index.js`, memanggil `runDigests` di `worker/email-digest.js`.
  - **Senin:** ringkasan berisi cukup atau tidak sampai gajian, tagihan 7 hari, dan bagian "Perlu dicek" (transaksi otomatis yang belum dicek, bank yang sepi, rekening yang perlu dicocokkan).
  - **Setiap hari:** peringatan, masing-masing dikirim sekali:
    - saldo kurang sebelum gajian, sekali per tanggal gajian;
    - tagihan besok, sekali per tagihan;
    - bank sepi, sekali per masa sepi.
  - Di hari Senin peringatan ikut ringkasan, tidak dikirim terpisah.
- **Format email:** pengirim `ringkasan@coinoy.id` lewat binding `send_email` `DIGEST_MAIL`. MIME multipart teks dan HTML, UTF-8, dibuat sendiri tanpa dependensi.

**Letak kode:**

- `domain/email-digest.js`: fakta, isi, peringatan, dan render.
- `worker/email-digest.js`: penyimpanan, MIME, API `GET/POST /api/email-digest`, dan cron.
- `src/email-digest-settings.jsx`: panel di Pengaturan.
- Tes: `test/email-digest.test.js`, ditambah smoke (9 tes, panel email di 360 px).

**Syarat di Cloudflare** (dicek 3 Des: Email Routing aktif, alamat tujuan pemilik terverifikasi, dan email percobaan dari staging masuk inbox):

- Email Routing harus aktif di zona coinoy.id supaya `ringkasan@coinoy.id` bisa mengirim.
- Alamat tujuan harus terdaftar dan terverifikasi sebagai *destination address*. Ini batasan `send_email`: hanya bisa mengirim ke alamat yang terverifikasi di akun.
  - Untuk pemilik, ini cukup.
  - Untuk banyak pengguna nanti, perlu layanan kirim email sungguhan (B4).
- **Kalau alamat belum terverifikasi:** "Kirim email percobaan" menjawab bahwa email belum bisa dikirim.

## Status B1 Asisten SPT tahunan (3 Des, sudah di produksi)

Pemilik: "kerjakan aja skrg gapapa". Lalu: "ya rilis dulu aja". Produksi `4cc731f0-99f0-4513-89ed-92f8326a0888`.

**Dasar aturan (riset 3 Des):**

- Sejak tahun pajak 2025, SPT orang pribadi di Coretax memakai satu formulir, yaitu induk dan lampiran (PER-11/PJ/2025).
- Yang wajib untuk semua orang adalah Lampiran 1 Bagian A (harta per akhir tahun) dan Bagian C (tanggungan). Utang dan bukti potong diisi sesuai jawaban di induk.
- Data bukti potong A1 biasanya sudah terisi otomatis.
- Kode harta resmi belum bisa dipastikan dari sumber yang terbaca, jadi asisten tidak menebak kode. Kelompoknya ditulis dengan nama saja.
- Batas lapor: 31 Maret.

**Halaman `#data/pajak`** (Lainnya → Dokumen dan laporan → Asisten SPT tahunan):

- **Tahun pajak:** Januari–April untuk tahun yang baru selesai, selain itu tahun berjalan. Bisa pilih tahun sebelumnya.
- **Harta per 31 Desember:**
  - Kas dan setara kas memakai saldo setiap rekening non-kartu-kredit pada 31 Desember. Saldo minus ditandai "cocokkan saldo awal dulu" dan tidak dihitung.
  - Investasi memakai harga perolehan unit yang masih dimiliki pada 31 Desember, plus tahun beli pertama dan nilai terakhir.
  - Kendaraan, rumah, dan aset lain memakai nilai yang tercatat. Pemilik diminta mengisi harga dan tahun perolehan sendiri.
- **Utang:** saldo kartu kredit yang minus, pinjaman di Lunasi lebih cepat, dan aset berjenis Utang.
- **Penghasilan:** gaji yang masuk rekening setahun, sebagai pembanding dengan A1. Gaji di rekening biasanya lebih kecil dari bruto. Pemasukan lain ada di lipatan.
- **Langkah di Coretax:** 7 centang, tersimpan di browser saja. Unduh CSV daftar harta dan utang.
- **Tombol Salin** di setiap nominal.
- **Catatan tetap di halaman:** Coinoy tidak mengirim ke DJP.
- **Tautan dari Kilas Balik:** "Siapkan SPT {tahun}".

**Letak kode:**

- Hitungan: `domain/tax-return.js`, dites di `test/tax-return.test.js`.
- Halaman: `src/tax-assistant.jsx` dan `src/tax-assistant.css`.
- Dipasang di `LedgerData` dan `views.pajak` pada `src/advanced/workspace.jsx`.
- Smoke: 10 tes, termasuk asisten SPT di 360 px dan unduhan CSV.

**Belum:**

- Tanggungan tidak dicatat di Coinoy, hanya diingatkan.
- PPh terutang tidak dihitung, karena terlalu berisiko tanpa data A1 lengkap.
- Bukti potong A1 belum bisa dibaca otomatis dari dokumen.

## Putaran lanjutan 3 Des: push, laporan bulanan, cadangan, observability, audit Firebase (di produksi)

Pemilik: "lakukan apa yang menurut lo bisa lo lakukan aja sih, tapi dengan luas skopnya ya … push notification kalau misalnya ada website yang bisa nge-allow itu ya nggak apa-apa."

### Yang dibangun

- **Notifikasi push di browser** (bukan PWA, tanpa manifest):
  - **Pengiriman:** `public/sw.js` hanya menangani push dan klik, tanpa cache. Push dikirim dengan VAPID **tanpa isi**, jadi layanan push hanya tahu ada pesan. Service worker lalu mengambil teksnya dari `GET /api/push/pending` memakai cookie sesi. Route ini dikecualikan dari header ruang karena service worker tidak tahu ruangnya.
  - **Penyimpanan:** langganan, pesan tertunda, dan kunci peringatan terkirim disegel per akun di `push_state` (migrasi `0025`).
  - **Peringatan:** cron harian mengirim tiga peringatan yang sama dengan email, masing-masing sekali.
  - **Pengaturan:** Pengaturan → Email dan notifikasi → "Notifikasi di perangkat ini", dengan tombol nyalakan, percobaan, dan matikan.
  - **Kunci:** VAPID staging dan produksi terpasang. Kunci produksi dibuat 3 Des, JWK privat disalurkan langsung ke secret tanpa ditampilkan.
  - **Letak kode:** `worker/push.js`, `src/push-settings.jsx`, `test/push.test.js`.
- **S2 Laporan bulanan:** tiap tanggal 1, email berisi rangkuman bulan lalu.
  - Isinya kalimat tabungan, perubahan pengeluaran dalam persen, dan tiga kategori terbesar dalam persen. Nominal hanya muncul kalau dipilih.
  - Pilihan "Laporan bulanan" dan tombol "Kirim contoh laporan bulanan" ada di Pengaturan.
  - Letak kode: `monthFacts` dan `monthlyLines` di `domain/email-digest.js`.
- **B3 Cadangan:** `npm run backup -- --env production|staging` (`scripts/backup-d1.mjs`).
  - Langkahnya: `wrangler d1 export` ke `backups/` (diabaikan git, ikut tersinkron OneDrive), muat ke SQLite kosong, lalu cocokkan jumlah baris per tabel dengan database asli.
  - **Latihan 3 Des:** staging (27 tabel) dan produksi (27 tabel) cocok, tanpa tautan rusak.
  - R2 dan KV tidak dipakai. API Cloudflare menolak keduanya dengan *Authentication error*: R2 belum diaktifkan di akun, dan token Wrangler belum punya akses KV.
  - **Terjadwal:** tugas Windows "Coinoy backup produksi" tiap Minggu 09.00 (jalan nanti kalau laptop mati saat itu). Log di `backups/backup.log`. Uji jalan 3 Des: 28 tabel cocok.
- **Observability Worker:** menyala dengan `invocation_logs: false`, jadi URL dan metadata permintaan tidak tersimpan. Yang dicatat hanya:
  - error API: nama, pesan dipotong 160 karakter, dan path;
  - hasil cron: jumlah saja.

### Audit Firebase produksi (hanya melihat, 3 Des)

- **Sudah baik:**
  - Email enumeration protection menyala.
  - Kebijakan password diwajibkan, minimal 12 karakter.
  - Penggabungan akun dengan email yang sama aktif.
- **Pendaftaran (sign-up) terbuka.** Sesuai kalau Coinoy memang menerima pendaftar baru.
- **Risiko:** API key browser (`Browser key (auto created by Firebase)`) **tanpa pembatasan aplikasi** (Application restrictions: None). Pembatasan API-nya sudah ada (25 API).
  - **Diperbaiki 3 Des** (pemilik: "ya boleh dan lakukan"): Websites `https://coinoy.id/*` dan `https://ruang-dana-afi.firebaseapp.com/*`. Dicek: referer coinoy.id 200, situs lain dan tanpa referer 403. Kunci ini hanya dipakai browser, Worker tidak memakainya.
- **workers.dev dimatikan 3 Des:** `workers_dev: false` di produksi (alamat lama kini 404) dan `ruang-dana.aprisalhanafi6.workers.dev` dihapus dari Authorized domains. Tersisa coinoy.id dan dua domain bawaan Firebase.
- **Belum diperiksa:** proyek Firebase staging.

## Usulan urutan

1. K1, K2, dan K3. Ini kecil, dan Beranda yang cepat dan jelas memperbaiki semua fitur sekaligus.
2. K4. Supaya keputusan berikutnya berdasarkan pemakaian, bukan tebakan.
3. B2, karena waktunya Desember.
4. S1, supaya Coinoy datang sendiri tanpa aplikasi.
5. B1, dikerjakan Januari supaya siap sebelum musim SPT.
6. Sisanya diputuskan dari hasil K4.
