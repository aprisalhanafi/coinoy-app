# Konteks kerja Coinoy

Ini ingatan bersama untuk semua agen (Codex, Claude Code, dan lainnya) dan untuk pemilik. Isinya hal-hal yang tidak terlihat dari kode: keputusan beserta alasannya, preferensi pemilik, fitur yang sudah ada, dan pekerjaan yang masih terbuka. Agen membaca file ini di awal kerja dan memperbaruinya sendiri tanpa diminta (aturannya ada di [AGENTS.md](../AGENTS.md)).

Tulis singkat dan konkret. Jangan masukkan rahasia, token, email, atau data keuangan pribadi.

## Status sekarang

Diperbarui 27 November 2026.

- Commit rilis `62dc66b` sudah di-push ke branch `feature/cash-decisions` di [PR #1](https://github.com/aprisalhanafi/coinoy-app/pull/1).
- [Produksi](https://coinoy.id/) menjalankan commit `62dc66b` pada Worker `317a776e-c21f-42b8-9266-a8308bdcb76b` untuk 100% trafik. Migrasi D1 `0014_bca_notifications.sql` dan `0015_account_profiles.sql` sudah diterapkan. `www.coinoy.id` mengarah ke `coinoy.id`.
- [Staging](https://coinoy-staging-afi.pages.dev/) menjalankan kandidat rilis Beranda, arus kas, Notifikasi BCA, serta Profil dan Pengaturan pada Worker `e26fe639-eb57-452b-af11-8b6922798616`. D1 staging sampai `0015_account_profiles.sql`.
- Kilau kartu lulus 140 tes repo dan 4 skenario Chrome. Cek visual di Beranda pada lebar 360, 390, dan 1.280 px, serta kartu saldo Ruang Uji. Kontras teks kecil yang diukur mencapai minimal 4,5:1.
- Profil dan Pengaturan lulus 140 tes repo dan 7 skenario Chrome dengan akun contoh pada lebar 320–1.280 px. Uji mencakup tambah dan hapus foto, akses lintas browser, isolasi akun, preferensi, skeleton, Kembali, fokus keyboard, hover, dan pengurangan gerak.
- Aset HTML, JavaScript, dan CSS produksi serta staging cocok dengan build lokal. Cek produksi memuat opsi masuk Google dan email pada layar ponsel. Endpoint Profil dan BCA memakai autentikasi. Alur setelah masuk diuji dengan akun contoh.
- Penanda arus kas lulus 138 tes repo dan 6 skenario Chrome, termasuk pemasukan nol, selisih minus, nominal panjang, laporan berisi uang kembali, dan tata letak 320–1.440 px.
- Revisi tampilan lulus 138 tes repo dan 10 skenario Chrome, termasuk tata letak 320–1.440 px, nominal besar, selisih minus, navigasi di lebar tablet, edit kategori, dan ekspor CSV.
- Notifikasi BCA lulus 138 tes repo dan 9 skenario Chrome dengan akun contoh, termasuk tampilan riwayat pada 320–1440 px. Uji telepon dan email BCA asli menunggu sumber aktif dari pemilik. Email Routing atau relay perlu dikonfigurasi saat myBCA tersedia.
- Revisi Beranda lulus 128 tes repo dan 67 skenario Chrome dengan data contoh, termasuk durasi kustom, draf tujuan, perpindahan ke simulasi angsuran, dan pengujian layar 320–1440 px. Alur setelah masuk diuji dengan akun contoh lokal.

## Preferensi pemilik

- **Produk dimulai dari pertanyaan nyata pengguna, bukan dari daftar fitur.** Asal-usul Coinoy: pemilik ingin tahu sisa gaji tiap bulan, berapa yang bisa ditabung, rekomendasi pembagian seperti 50/30/20, dan "bisa nggak aku nikah, beli rumah, atau beli mobil listrik dengan gaji ini, dan butuh gaji berapa". Setiap halaman harus menjawab pertanyaan seperti itu dengan jelas, tanpa perlu onboarding. Jangan menambah fitur sebanyak mungkin; komunikasikan yang ada.
- **Persona berbeda, kebutuhan berbeda.** Mahasiswa (uang saku dari orang tua, ngekos), fresh graduate (gaji, bensin, makan, kirim orang tua, ingin nabung dan menikah), dan keluarga (pindah rumah, mobil kedua, ART, sopir). Fitur boleh umum, tapi tiap persona harus gampang memakainya: mahasiswa tidak butuh yang ribet, keluarga tidak cukup dengan yang terlalu sederhana.
- **Beranda harus punya pusat perhatian yang visual**, seperti kartu biru "Cukup sampai gajian?" dengan angka besar. Judul atau kalimat deskriptif saja dianggap "tulisan doang". Semua angka nominal utama, termasuk di kotak isian jumlah, memakai huruf angka yang sama dengan angka besar di kartu (Newsreader).
- **Persona adalah mode pakai, bukan sekadar profil.** Tiap mode harus mengubah cara Coinoy dipakai (urutan, patokan, langkah awal), dan bedanya dijelaskan di tempat terpisah (dialog), bukan dijejalkan di Beranda.
- **Patokan tidak boleh kaku.** Tampilkan rekomendasi yang dipakai perencana keuangan, tapi pengguna boleh mengatur pembagiannya sendiri.
- **Target rasa: elegan seperti Apple**, bukan "slop dan scrappy". Ruang napas lega, sedikit teks dan angka per kartu, satu pusat perhatian per layar, dialog berupa sheet halus (sudut besar, latar blur, tanpa scrollbar yang mencolok).
- **Uji sendiri secara kritis.** Pemilik hanya sempat mencoba 1–2 menit, jadi agen harus jadi devil's advocate terhadap hasilnya sendiri: berguna nggak, membingungkan nggak, terlalu banyak nggak.

- **Gesekan serendah mungkin.** Coinoy menggantikan spreadsheet, jadi pengguna cukup mengisi hal kecil dan sisanya diurus otomatis oleh logika, perhitungan, atau AI. Fleksibilitas tetap ada, tapi disembunyikan di "Pilihan lain". Pakai kata yang dimengerti orang yang tidak kuliah ekonomi.
- **Perbaikan selalu menyeluruh.** Keluhan pemilik tentang satu layar hanyalah contoh. Terapkan perbaikannya di semua halaman yang punya pola sama.
- **Kontrol mengikuti standar Apple, Google, dan Microsoft**, bukan kontrol bawaan browser yang kecil dan polos (contohnya pemilih tanggal).
- Pemilik menulis dalam bahasa Indonesia santai. Balas dalam bahasa Indonesia.
- Semua perubahan ke staging dulu ("di staging dulu aja"). Produksi hanya setelah pemilik bilang OK.
- Commit dan push hanya kalau diminta.
- Kalau perlu mengubah sesuatu di dashboard Cloudflare, Firebase, atau Google Cloud, agen sendiri yang mengerjakannya lewat Chrome pemilik yang sudah login, jangan memberi daftar langkah ("lu yg lakukan lah jgn gua"). Kata sandi, OTP, dan pembayaran tetap dilakukan pemilik.
- Standar tampilan tinggi:
  - motion halus setingkat aplikasi Apple;
  - layout lega ("breathable");
  - kotak input tidak boleh polos;
  - setiap dropdown punya ikon.
- Fitur baru harus terasa menyatu di seluruh aplikasi, bukan tempelan ("harus shared across all platform").
- Konteks percakapan, keputusan, dan fitur harus selalu tercatat di repo tanpa pemilik perlu minta file handoff (26 November 2026).

## Keputusan

Yang terbaru di atas. Setiap keputusan ditulis bersama alasannya.

### 27 November 2026

- **Pengaturan punya halaman per pekerjaan.** Avatar di bar aplikasi membuka direktori. Profil mengatur nama dan foto, Preferensi mengatur bahasa dan halaman awal, dan Keamanan mempertahankan kontrol perangkat. Koneksi, impor, dan cadangan tetap bisa dicari dari direktori. Tampilan ada di `src/settings.jsx` dan `src/account-profile.jsx`. `/api/account-profile` menyimpan profil terenkripsi per identitas di migrasi `0015_account_profiles.sql`. Browser memotong foto ke JPEG persegi sebelum mengirimnya. Foto hanya tampil di akun pemiliknya.
- **Kilau kartu biru harus terlihat sekilas.** Pemilik menilai gradien sebelumnya kurang terlihat. Token `--blue-hero-surface` di `src/styles.css` memberi sorot kanan atas, pantulan diagonal, dan biru tua di bawah. `src/home.css` memberi alas gelap pada label status agar tetap terbaca di area terang. Tombol utama terangkat saat disorot tetikus dan memberi umpan balik saat ditekan. Pengurangan gerak meniadakan perpindahan.
- **Peran angka arus kas harus terlihat dari bentuknya.** Transaksi, Ringkasan transaksi, dan Laporan arus kas memakai `CashFlowFigures` dengan simbol tambah, kurang, dan sama dengan. Selisih diberi penanda biru solid. Laporan memasukkan uang kembali yang sudah diterima ke dalam pemasukan dan memperlihatkan rinciannya di bawah, agar persamaan terbaca langsung.
- **Angka yang dibandingkan harus satu gaya.** Pemilik meminta tiga nominal Transaksi seragam dan tiap bagian punya ruang. `BigFigures` memakai Newsreader dengan ukuran dan warna setara di seluruh pemakai. Transaksi membaca Pemasukan → Pengeluaran → Selisih sebelum tautan alat. Riwayat merapatkan kategori dan sumber ke rincian transaksi. Impor, ekspor, talangan, dan pengaturan kategori ada di Alat transaksi lain. Pada layar sempit, label dan angka punya baris berpasangan dan toolbar memakai ruang secukupnya.
- **Notifikasi BCA masuk ke Harian melalui Android dan email.** Pemilik ingin catatan gaji serta belanja terbentuk tanpa ekspor mutasi. Kedua jalur mengisi rekening pribadi yang sama dan bisa diputus terpisah. Tinjauan menjadi setelan awal, dengan pilihan Catat otomatis untuk transaksi yang jelas. Parser dan pencocokan berada di `domain/bca-notifications.js` dan `domain/bca-ledger.js`. Routing per akun, API, dan handler MIME berada di `worker/bca.js`, dengan pencatatan atomik pada ledger terenkripsi. UI berada di `src/advanced/bca.jsx` dan riwayat Harian. [Panduan aktivasi dan batas cakupan](notifikasi-bca.md).
- **Cakupan BCA perlu diuji lewat akun dan perangkat pemilik.** Android bergantung pada detail yang benar-benar terlihat di panel notifikasi. Email bergantung pada myBCA dan satu kali pengaturan penerus. Gunakan format contoh untuk uji lokal. Isi mentah notifikasi tidak disimpan atau dikirim ke AI.
- **Beranda menjawab kebutuhan dasar sebelum orang memilih kategori.** Sisa bulanan, kas sampai gajian, progres tujuan, dan cek target tampil langsung. Kartu cek target memakai hasil netral gaya simulasi dengan ikon status. Nama contoh dan durasi kustom dipakai ulang di Rencana. Perkiraan tujuan juga menerima durasi dalam bulan atau tahun.
- **Pisahkan waktu menyiapkan DP dari kemampuan membayar setelah beli.** Beranda memakai anggaran saat ini, biaya bulanan tambahan, dan setoran yang dipilih untuk menunjukkan sisa atau defisit. Kalau angsuran belum diisi, yang muncul adalah ruang anggaran. Rincian penawaran menerima angka yang sudah diisi. Target dari Beranda masuk sebagai usulan yang ditinjau sebelum disimpan.

- **Kartu instruksi Panduan harus mudah dibedakan dari isi Beranda.** Kartu bersudut bulat memakai header gelap berlabel Panduan. Kartu bergerak dan berubah ukuran dalam satu transisi. Tombol navigasi tetap terlihat di layar sempit. Pengguna dengan pengurangan gerak langsung melihat langkah baru.
- **Bingkai sorotan mengikuti bagian Beranda saat halaman masih bergulir.** Bingkai bersudut bulat mengikuti area yang sudah terlihat. Panah menunjukkan arah saat bagian yang dituju masih di luar layar. Posisi kartu instruksi dihitung saat langkah berganti. Pembaruan sorotan saat gulir hanya mengukur target dan mengubah lapisan di atas halaman. Implementasi ada di `src/guide.jsx` dan `src/motion.css`.

### 26 November 2026

- **Biru Coinoy dipakai untuk penekanan yang jelas.** Pertahankan palet dan font yang sekarang. Panduan Bantuan, kartu ringkasan, pilihan mode, dan panel pendukung memakai garis tipis dan permukaan netral. Biru solid menandai aksi utama atau nilai utama Beranda. Pada layar kecil, Bantuan membuka lembar dari bawah dengan langkah bernomor dan tautan ke tindakan lain. [Panduan warna Apple](https://developer.apple.com/design/human-interface-guidelines/color)
- **Pesan gagal menyatu dengan layar.** Pesan muncul dekat tindakan yang memicunya. Koreksi email, kata sandi, dan PIN tampil di bawah kolom terkait. Pembatasan memakai judul ringkas dan langkah lanjut. Bagian yang gagal dimuat memakai garis pemisah tipis dan aksi pemulihan di tempat. [Panduan Feedback Apple](https://developer.apple.com/design/human-interface-guidelines/feedback)
- **Tampilkan penyebab dan langkah lanjut saat terhambat.** Pesan masuk, reset kata sandi, pengiriman tautan verifikasi, batas perangkat, serta kuota AI dan kunci baca mengikuti aksi yang sedang dilakukan. Waktu tunggu disebut kalau diketahui. Bantuan masih memberi langkah dari kata kunci, dan Isi dengan AI mempertahankan cerita yang diketik serta menawarkan isian langsung.
- **Tampilkan skeleton saat konten sedang dimuat.** Tampilan awal sebelum bundle memakai placeholder dari `index.html`. Halaman dan hasil asinkron memakai komponen di `src/feedback.jsx`, dengan label status dan animasi yang mengikuti preferensi gerakan pengguna. Uji ini memakai build lokal. Status rilis tercatat di bagian atas.

- **Satu browser pakai satu perangkat.** Login ulang akun yang sama di host yang sama memakai ulang cookie perangkat dan mengganti sesi. Logout hanya berlaku untuk sesi yang dikirim. Web Locks mengurutkan perubahan sesi antar-tab. Sesi kedaluwarsa dibersihkan saat masuk dan batas 12 sesi aktif berlaku per akun. Uji Chrome Windows memakai identitas contoh dan mencakup reload, logout/login, dua tab, dan profil terpisah.
- **Jatah AI per ruang dinaikkan.** Bantuan mendapat 60 dan Isi dengan AI 24 panggilan per hari. Plafon per proyek masing-masing 180 dan 60. Bantuan masih bisa memakai pencarian kata kunci setelah kuota harian habis.
- **Izin kunci baca dipersempit.** Kunci rencana hanya bisa membaca rencana Pribadi dengan satu akun. Kunci dijeda selama mode Berbagi/Gabungan. Penerbitan dibatasi 20 kunci per 24 jam per akun, termasuk kunci yang dicabut, dengan pengecekan masa berlaku pada pengulangan permintaan.
- **Pembatasan penyalahgunaan API.** Signup PIN lama ditutup. Perangkat PIN yang sudah ada tetap bisa mengakses rencananya. Worker membatasi trafik API per IP sebelum menyentuh D1 dan penulisan yang mahal per akun.
- **Verifikasi keamanan.** 125 tes lokal lulus, termasuk tes sesi, kunci baca, dan kuota AI. Semgrep CE menjalankan 83 aturan pada 121 file tanpa temuan. Perubahan lokal lolos cek Gitleaks. Audit dependensi sebelumnya tidak melaporkan advisori.
- **Beranda putaran ketiga: lebih tenang dan elegan.** Pemilik menilai kartu sisa "ramai banget" dan mepet, kartu biru "Belum ada uang yang bisa dipakai Rp 0/hari" terasa redundan dengan kartu sisa, dan dialog ganti mode terasa murah (scrollbar terlihat, tidak elegan).
  - **Kartu sisa** sekarang berisi:
    - satu angka besar;
    - satu kalimat ("Dari uang masuk … Patokanmu: sisihkan minimal …");
    - dua tombol;
    - cincin (donut) Kebutuhan/Keinginan/Sisa dengan persen tersisa di tengah.

    Baris Uang masuk − Pengeluaran = Sisa, judul kecil, dan bar dihapus. Ruang dalamnya juga dibuat lebih lega.
  - **"Cukup sampai gajian?"** menjadi kartu terang (`check-daily`), bukan biru, dan sejajar dengan kartu tujuan, supaya hanya ada satu pusat perhatian. Kalau saldo Rp 0 dan belum ada cadangan, kartunya meminta "Isi saldo" alih-alih menampilkan angka besar Rp 0/hari. Kata "gajian" di kartu ini mengikuti mode, misalnya "kiriman berikutnya".
  - **Dialog mode** (`PersonaGuide`) dibuat ulang sebagai sheet:
    - tiga ubin pilihan di atas, dengan detail mode yang sedang dilihat di bawahnya;
    - daftar centang;
    - dua angka besar (patokan dan dana darurat);
    - footer tetap dengan tombol "Pakai …";
    - tanpa scrollbar yang terlihat;
    - di ponsel berupa bottom sheet.
  - **Semua dialog `.feature-finder`** (Cari fitur, Bantuan, mode) memakai sudut 24 px, tanpa garis tepi, bayangan lembut, latar blur, dan scrollbar tipis.
  - Untuk mode Uang saku, menu memakai "Cukup sampai kiriman?" dan "Sisa uang sakuku berapa?".

- **Beranda putaran kedua: visual, patokan fleksibel, mode pakai.** Pemilik menilai versi pertama "terlalu simpel, nggak ada visual", persamaan sisa tidak rapi (tanda minus tidak sejajar, angka sisa patah baris), patokan terlalu saklek, persona hanya label, dan angka di kotak isian memakai huruf yang berbeda.
  - **Kartu utama** (diubah lagi di putaran ketiga) `MonthlyHero` (`src/home-questions.jsx`) memakai gaya kartu biru yang sama dengan "Cukup sampai gajian?": angka sisa besar per bulan, bar Kebutuhan/Keinginan/Sisa, lalu Uang masuk / − Pengeluaran / = Sisa sejajar dalam satu grid. Kalau data kosong, kotak "isi dua angka" ada di dalam kartu ini. Judul halaman sekarang "Uangmu bulan ini".
  - **"Idealnya dibagi berapa?"** (`SplitCard`): Rekomendasi sesuai mode, 50/30/20 (disembunyikan kalau rekomendasinya sudah 50/30/20), atau Atur sendiri dengan slider kebutuhan dan tabungan (keinginan otomatis sisanya). Ada juga dana darurat ideal dan cek cicilan maksimal 30% uang masuk, batas yang dipakai perencana keuangan dan OJK untuk pinjaman online mulai 2026. Pilihan disimpan di browser (`coinoy-split`, `coinoy-split-custom`). 70/20/10 dan 40/30/20/10 dihapus karena versi umum 40/30/20/10 memakai pos cicilan dan sosial yang tidak cocok dengan pembagian kebutuhan/keinginan.
  - **Mode pakai** dipilih berdasarkan sumber uang utama, bukan status kuliah atau kerja, supaya mahasiswa yang sudah bekerja tidak bingung. Ada tiga mode:
    - Uang saku: patokan 60/30/10, dana darurat 1–3× pengeluaran.
    - Penghasilan sendiri: patokan 50/30/20, dana darurat 3–6×.
    - Rumah tangga: patokan 60/20/20, dana darurat 6–12×.

    Mode menentukan patokan, contoh tujuan, urutan "Mau cek apa?", aksi cepat (Uang saku mendapat pintasan Tabungan), dan kartu "Mulai dari sini". Kartu itu berisi 3–4 langkah per mode yang dicentang otomatis dari data dan hilang kalau semuanya selesai. Bedanya dijelaskan di dialog `PersonaGuide`, yang dibuka dari "Bedanya apa?" atau tombol "Mode … · Ganti" di header. Label lama "Kuliah / uang saku", "Sudah kerja", dan "Berkeluarga" diganti. Kunci `coinoy-persona` tetap sama.
  - **Angka di kotak isian jumlah** (`.amount-hero` di `src/forms.css`) sekarang memakai Newsreader, sama dengan nominal utama.
  - **Kartu tujuan** tidak lagi bertuliskan "Aman" kalau belum ada uang yang disetor. Labelnya sekarang "Belum mulai", dan untuk yang sudah berjalan "Sesuai rencana". Kartunya selebar kolom, jadi tidak menyisakan ruang kosong.

- **Beranda dan menu disusun ulang berdasarkan pertanyaan.** Pemilik menilai Beranda lama tidak memberi info yang benar-benar berguna. Contohnya, judul "Semua aman bulan ini" muncul padahal uang yang bisa dipakai Rp 0/hari, dan terlalu banyak kategori fitur.
  - **Urutan Beranda baru:**
    1. Kartu "Sisa uangku tiap bulan berapa?". Kalau data kosong, cukup isi dua angka langsung di Beranda (`quickSetup` di `src/main.jsx`, yang mengisi `income` dan `budget.unlisted`).
    2. "Mulai dari sini", lalu "Idealnya dibagi berapa?" (lihat putaran kedua di atas).
    3. Kartu "Bisa nggak aku…?" berisi tujuan, jumlah, dan lama waktu. Jawabannya: bisa atau belum, berapa per bulan, berapa lama kalau memakai sisa sekarang, butuh gaji berapa, atau berapa pengeluaran yang perlu dikurangi.
    4. Di bawahnya, "Cukup sampai gajian/kiriman?" dan tujuan tabungan.
  - **Logika:** `domain/money-questions.js` (diuji di `test/money-questions.test.js`). Catatan: patokan 50/30/20 artinya kebutuhan 50%, keinginan 30%, tabungan 20%. Ini bukan 30% tabungan dan 20% dana darurat seperti yang disebut pemilik.
  - **Persona:** sekarang menjadi mode pakai (lihat putaran kedua di atas). Disimpan di browser (`coinoy-persona`). Mode Uang saku menyembunyikan Portofolio, Usaha, dan Dokumen, yang tetap bisa dibuka lewat "Tampilkan fitur lain".
  - **Menu "Mau cek apa?":** setiap kategori ditampilkan sebagai pertanyaan, misalnya "Uangku habis ke mana?" atau "Sisa gajiku berapa?". Subjudul halaman utama juga diawali pertanyaan.
- **"Aman" tidak lagi muncul saat uangnya Rp 0.** `paydayRunway` memberi status `tight` kalau tidak ada uang yang bisa dipakai, dan kartunya bertuliskan "Belum ada uang yang bisa dipakai".
- **Bantuan dengan bahasa sehari-hari.** Ada tombol "Bantuan" di sebelah "Cari fitur". Pengguna mengetik atau mendikte, misalnya "gue mau nikah 2 tahun lagi, bisa nggak?", lalu Coinoy menunjukkan langkah dan tombol ke halaman yang tepat. Pencarian fitur dengan tiga kata atau lebih juga menawarkan "Tanya Bantuan".
  - Daftar tugas tetap ada di `domain/help-intents.js`. AI (`POST /api/help`, `worker/help.js`) hanya memilih id dari daftar itu, dan jawabannya diverifikasi. Kalau AI tidak tersedia, Coinoy memakai pencocokan kata kunci. Langkah yang ditampilkan selalu teks yang sudah ditulis, bukan buatan AI.
- **Pemilih bulan** sekarang satu kontrol "‹ November 2026 ›", karena dua dropdown bulan dan tahun sebelumnya saling menimpa. Kotak centang di "Pilihan lain" juga diberi jarak.

- **Semua form disusun ulang: isi yang penting dulu.** Pemilik mencoba "Catat gaji" sebagai pengguna baru dan kewalahan oleh terlalu banyak isian dan kotak centang. Yang paling mengganggu adalah "Sudah tercermin di saldo" ("kayak apakah sudah ke mirror"), padahal mereka cuma ingin mengisi gaji dan tanggalnya. Mereka juga minta perbaikannya berlaku di seluruh aplikasi ("tetap harus globally improvementnya").
  - Form transaksi: tombol Keluar/Masuk/Pindah, jumlah besar, "Untuk apa?", dan tanggal. Rekening dan kategori diisi otomatis dan ditampilkan sebagai catatan. Kategori, talangan, catatan, bagi kategori, dan status belum selesai pindah ke "Pilihan lain".
  - "Catat gaji" tanpa rekening sekarang langsung menampilkan langkah satu kali "Gajinya masuk ke mana?" (nama dan saldo saja), lalu lanjut ke form gaji. Jenis rekening ditebak dari nama (`guessAccountKind` di `domain/preview/ledger.js`).
  - Kalender kas: "Uang yang kamu pegang sekarang", lalu tiap jadwal cukup Uang masuk/Tagihan, nama, jumlah, tanggal, dan Sekali/Tiap bulan. Gaji baru otomatis dihitung (`reliable`) dan berulang tiap bulan. Tanggal saldo otomatis jadi hari ini saat saldo diubah. Menyimpan dianggap konfirmasi jadwal, jadi kotak centang "jadwal utama sudah dimasukkan" dihapus. Status "sudah termasuk di saldo", "bisa ditunda", dan aturan akhir pekan pindah ke "Pilihan lain".
  - Pola yang sama dipakai di patungan, talangan, pelunasan, penawaran, investasi, dan usaha.
- **Pemilih tanggal baru untuk seluruh aplikasi.** Pemilik tidak suka kotak tanggal bawaan browser karena kecil dan polos. `DateField` sekarang memakai `src/date-picker.jsx`.
- **Istilah ekonomi diganti kata sehari-hari di seluruh aplikasi** (sekitar 230 teks). Contohnya mutasi → transaksi, realisasi → pemakaian, proyeksi → perkiraan, nominal → jumlah, pending → belum selesai, dan kas operasional → uang harian. Kata lama tetap jadi kata kunci pencarian. Nama sheet impor Excel (`Realisasi`) dan nilai data `Mutasi` sengaja tidak diubah supaya file dan data lama tetap terbaca.

- **Catatan konteks otomatis.** File ini dan aturan di AGENTS.md dibuat supaya Codex dan Claude Code bisa melanjutkan pekerjaan tanpa file handoff. Claude Code juga diberi Stop hook (`.claude/hooks/konteks-check.mjs`): kalau kode berubah tetapi file ini belum diperbarui, agen diminta memperbaruinya dulu.
- **Pratinjau link yang lengkap.** Sebelumnya WhatsApp hanya menampilkan "Coinoy · Money Planner / Aktifkan JavaScript untuk memakai Coinoy", dan pemilik menganggapnya terlalu polos. Sekarang `index.html` punya meta Open Graph dan Twitter, ditambah gambar `public/og-image.png` (1200×630) yang dibuat dengan `scripts/og-image.py`. Kedua file gambar dikecualikan dari `run_worker_first` di `wrangler.jsonc`.
- **Nama mode rumah tangga dibuat netral.** Labelnya Pribadi (`solo`), Berbagi (`shared`), dan Gabungan (`combined`). Nama seperti sendiri, pacaran, atau menikah ditolak karena dianggap sensitif secara sosial. Kunci internalnya juga ikut dinetralkan.
- **Dua cara mengatur uang berdua.**
  - Berbagi: anggaran masing-masing tetap terpisah (dua pemasukan, dua pengeluaran), ditambah pos bersama seperti dana nikah. Kontribusi dibagi menurut proporsi pendapatan, rata, atau persentase sendiri.
  - Gabungan: semua disatukan (dua pemasukan, satu pengeluaran).
  - Tampilan kedua mode sengaja sama identitasnya. Bedanya ditandai lewat badge, tab lensa, dan diagram alur.
- **Privasi per orang bersifat opsional.**
  - Pemilik memilih "Ya, buat privat" lalu "jadi opsi aja".
  - Redaksi dilakukan di server: `redactFor` saat membaca dan `mergeFromViewer` saat menyimpan, keduanya di `domain/privacy.js`. Server, bukan UI, yang menjamin angka orang lain tidak bocor dan tidak tertimpa.
  - Mode Gabungan ditolak selama ada yang memilih privat, karena menggabungkan anggaran berarti membuka angkanya.
- **Mikrofon diizinkan untuk domain sendiri.** `Permissions-Policy` diubah dari `microphone=()` menjadi `microphone=(self)` di Worker dan `public/_headers`. Sebelumnya dikte selalu gagal dengan pesan "Izin mikrofon ditolak".
- **Beranda menjawab "cukup sampai gajian?".**
  - Pemilik menilai Beranda lama kurang strategis karena hanya menonjolkan angka sisa setoran terbesar.
  - Sekarang urutannya:
    1. ringkasan penilaian;
    2. kartu runway sampai gajian;
    3. kesehatan rencana;
    4. jalur tujuan tabungan;
    5. prioritas.
  - Aksi cepat dan kategori fitur harus terlihat di layar pertama.
  - Logikanya ada di `domain/home-insights.js`.
- **Panduan per bab, bukan lima langkah umum.** Pemilik ingin panduan yang menjelaskan fungsi setiap fitur secara mendalam. Isinya ada di `src/guide-content.js` dan progresnya disimpan di localStorage.

### 25 November 2026

- **Produksi di coinoy.id.**
  - `www` dialihkan permanen ke domain utama.
  - Login Google menampilkan coinoy.id: Worker meneruskan `/__/*` ke Firebase, dibatasi oleh `FIREBASE_AUTH_HOSTS`.
  - Semua path halaman melewati Worker.
- **Navigasi berdasarkan tugas.** Aplikasi disusun menurut tugas keuangan sehari-hari, dengan tombol Kembali yang bisa ditebak dan konfirmasi setelah menyimpan. Hasil uji pengguna dicatat di [docs/roadmap.md](roadmap.md).
- **Workers AI dipakai untuk beberapa alur.** Ringkasan otomatis mengirim sinyal kualitatif dan bisa dijeda. Bantuan dan Isi dengan AI mengirim teks yang pengguna ajukan, termasuk nominal jika ditulis. Endpoint ringkasan berdasarkan permintaan (`/api/ai`) mengirim angka ringkas setelah persetujuan eksplisit.

### 24 November 2026

- **Integrasi mitra (BRI, Xendit, Brankas) ditunda.** Fiturnya tampil sebagai Terkunci, dan `COINOY_PARTNER_SANDBOX=0` mematikan webhook uji. Paket pengajuannya tersimpan di [docs/onboarding-mitra.md](onboarding-mitra.md) sampai pemilik memutuskan melanjutkan.
- **Staging privat.** Staging memakai proyek Firebase dan D1 sendiri, dan hanya akun yang diundang yang bisa masuk.
- **Keamanan data.**
  - Data keuangan dienkripsi per ruang dengan AES-GCM.
  - Sesi menggunakan cookie HttpOnly.
  - PIN diverifikasi di server.

## Fitur yang sudah ada

| Area | Isi | Kode utama |
|---|---|---|
| Beranda | Runway sampai gajian, kesehatan rencana, tujuan tabungan, prioritas, aksi cepat, kategori fitur | `src/dashboard.jsx`, `domain/home-insights.js`, `src/home.css` |
| Panduan | Tur per bab dengan spotlight; bottom sheet di ponsel | `src/guide.jsx`, `src/guide-content.js` |
| Motion | Kurva spring, reveal saat menggulir, View Transitions, angka berhitung | `src/motion.js`, `src/motion.css` |
| Isi dengan AI | Composer dengan topik, saran, dikte suara, dan skeleton hasil draf | `src/ai-intake.jsx`, `src/dictation.js`, `domain/ai-guide.js` |
| Mode rumah tangga | Pribadi / Berbagi / Gabungan, pos bersama, pembagian kontribusi, tab lensa | `src/household.jsx`, `domain/finance.js` |
| Privasi | Sembunyikan rincian dari anggota lain, disaring di server | `domain/privacy.js`, `worker/index.js` |
| Anggaran | Rencana per orang atau bersama, anggaran vs realisasi | `src/planning.jsx`, `src/plan-inputs.jsx` |
| Kalender kas | Cek sebelum belanja, tanggal kekurangan saldo, jadwal gajian | `src/cash-calendar.jsx`, `domain/cash-calendar.js` |
| Keputusan | Bandingkan penawaran, pelunasan, proyeksi | `src/decision-cards.jsx`, `domain/decisions.js`, `domain/purchase-scenarios.js` |
| Harian | Rekening, mutasi, patungan, talangan | `src/daily/`, `domain/personal-ledger.js`, `domain/shared-contributions.js`, `domain/cash-claims.js` |
| Data | Impor/ekspor CSV dan Excel, dokumen dengan OCR, kunci baca API | `domain/csv.js`, `domain/document-import.js`, `src/access.jsx` |
| Form dan tanggal | Pola isi yang penting dulu (`Extras`, `ChoicePills`), pemilih tanggal besar | `src/ui.jsx`, `src/date-picker.jsx`, `src/forms.css` |
| Beranda berbasis pertanyaan | Kartu sisa bulanan, mulai dari sini, pembagian ideal (rekomendasi/50-30-20/atur sendiri), bisa nggak, mode pakai | `src/home-questions.jsx`, `domain/money-questions.js`, `src/dashboard.jsx` |
| Bantuan | Tanya dengan bahasa sehari-hari, diarahkan ke halaman dan langkah | `src/help.jsx`, `domain/help-intents.js`, `worker/help.js` |
| Pratinjau link | Meta OG dan gambar | `index.html`, `scripts/og-image.py` |

## Terbuka dan ide

- Audit lanjutan perlu memeriksa pengaturan Firebase untuk spam tautan verifikasi dan reset, pembatasan API key klien, serta observability Worker.
- Di mode Berbagi, pembagian berbasis pemasukan menunjukkan porsi yang mencerminkan pemasukan masing-masing. Perlindungan terhadap inferensi dari porsi perlu keputusan tentang cara membagi biaya ketika salah satu anggota memilih privat.
- Mode pakai dan pembagian sendiri baru disimpan per browser. Kalau terbukti berguna, simpan di profil akun supaya ikut ke perangkat lain.
- "Jadikan tujuan tabungan" dari kartu "Bisa nggak aku…?" baru membuka halaman tujuan. Jumlah dan waktunya belum terisi otomatis.
- Bantuan bisa ditambah tugas baru di `domain/help-intents.js` setiap ada pertanyaan pengguna yang belum tertangani.

- Merge PR #1 ke `main` setelah pemilik setuju.
- Uji kemudahan dan manfaat dengan pengguna nyata, bukan data sintetis (lihat bagian akhir roadmap).
- Lanjutkan integrasi mitra kalau pemilik memutuskan.
