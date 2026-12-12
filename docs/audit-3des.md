# Audit 3 Desember 2026

Dilakukan setelah rilis produksi `e0b297a1` (push, laporan bulanan, cadangan, pengetatan Firebase). Produksi belum login di Chrome agen, jadi tampilan diperiksa di staging dengan akun pemilik (bundle sama, `index-DKH9W1lS.js`), mode English, desktop. Tidak ada data yang disimpan. Angka tidak dicatat di sini.

## Yang sudah aman

- Produksi: 0 error 4xx/5xx dan 0 exception dalam 24 jam (Metrics Cloudflare). Konsol staging bersih di semua halaman yang dibuka.
- Header produksi lengkap: HSTS, CSP, `frame-ancestors 'none'`, `nosniff`, `no-referrer`, Permissions-Policy.
- Pembatasan API key Firebase cocok dengan `Referrer-Policy: no-referrer`: Google menerima header `Origin` (coinoy.id 200, situs lain 403, token refresh tidak diblokir). Login tidak rusak karena pembatasan ini.
- Tes smoke 360 px (10) lulus. Jendela Chrome pemilik tidak bisa diperkecil, jadi 360 px dengan data asli belum dicek langsung.
- Beranda: data buku kas tidak dibaca dua kali. Panggilan kedua adalah `?view=payday`.

## Temuan

Urut dari yang paling berdampak.

1. **Notifikasi dan kotak masuk saling bertentangan.** Lonceng dan halaman Notifikasi bilang "All caught up", sementara Beranda dan Transaksi bilang "11 automatic transactions to check". Pengguna tidak tahu mana yang benar. Usulan: halaman Notifikasi menampilkan kotak masuk transaksi otomatis (atau tautannya) dan badge lonceng ikut menghitungnya.
2. **Kalender kas membingungkan saat saldo rekening belum dicocokkan.** Tiga kotak Rp0, lalu dua peringatan dengan dua tombol berbeda ("Fix account balance" dan "Your balance is over a week old → Update balance and schedule"). Peringatan "lebih dari seminggu" berasal dari tanggal saldo ketik lama (`balance-old` di `domain/cash-calendar.js`), padahal sumbernya rekening (`accounts-unchecked`). Usulan: sembunyikan kotak angka dan `balance-old` selama sumbernya rekening, sisakan satu ajakan.
3. **Kalender kas kosong walau Anggaran punya pengeluaran rutin.** "Upcoming cash activity" kosong; tagihan baru terdeteksi setelah pola 2 bulan. Usulan: tawarkan "Jadwalkan dari anggaran" (tanggal ditanya sekali per pos).
4. **Beranda meminta hal yang sama tiga kali.** Kartu atas "Compare your account balances first", kartu Cocokkan saldo di arus kas, dan "Add a balance and schedule" di "What you can do next". Banner Kilas Balik biru solid juga bersaing dengan kartu hero. Usulan: satu ajakan saldo di atas, sisanya disembunyikan selama itu belum selesai; banner Kilas jadi tonal.
5. **Kartu hero hanya dari rencana.** Kartu biru menyebut sisa per bulan dari rencana, sementara arus kas bulan lalu bisa minus. Tidak ada jembatan rencana vs kenyataan di layar pertama. Usulan: satu baris kecil "Bulan lalu nyata: sisa/kurang …" di bawah angka hero, tautan ke Anggaran vs kenyataan.
6. **Kilas Balik dipromosikan terlalu dini.** Banner muncul di Beranda dan Transaksi walau baru 1 bulan tercatat; tingkat tabungan negatif besar tampil apa adanya, dan grafik berisi satu batang. Usulan: banner setelah minimal 3 bulan (atau judul "Kilas Balik (1 bulan)"), tingkat tabungan disembunyikan kalau baru 1 bulan.
7. **Daftar Transaksi terlalu jauh di bawah.** Sebelum transaksi pertama ada Tanya Coinoy, banner kotak masuk, tiga angka, dua banner (Kilas, Tutup bulan), dan lima pintasan, sekitar 1,5 layar. Usulan: gabungkan banner jadi satu baris saran, pintasan dipadatkan.
8. **Bahasa campur di mode English.** Contoh chip Tanya Coinoy tetap Indonesia; label transaksi otomatis tanpa nama pihak tersimpan sebagai "Pengeluaran BCA" (tarik tunai ATM); nama pos anggaran buatan pengguna sebagian diterjemahkan karena kebetulan cocok kamus, sebagian tidak. Usulan: chip contoh per bahasa, label tarik tunai "Tarik tunai ATM", nama buatan pengguna tidak diterjemahkan.
9. **Placeholder Anggaran mirip nilai asli.** Kolom kosong menampilkan angka contoh abu-abu (misalnya 1,500,000) yang sekilas terbaca sebagai isian. Usulan: placeholder "—" atau "contoh …".
10. **Letak Kalender kas tidak konsisten.** Beranda mengelompokkannya di "Sehari-hari", tapi tab dan breadcrumb menaruhnya di Simulasi.
11. **Halaman Email dan notifikasi tidak sejajar** dengan kolom halaman lain (bergeser ke kanan).
12. **Firebase staging belum diperketat.** API key tanpa pembatasan situs, dan domain workers.dev staging masih resmi. Risiko rendah karena staging khusus undangan; samakan dengan produksi.
13. **`/api/bca` dibaca dua kali saat Beranda dibuka** (lonceng dan penanda bank sepi), sekitar 0,3 detik D1 per baca. Bisa dibagi satu permintaan.

## Perbaikan

Pemilik: "Kerjakan semuanya". Dirilis ke produksi `0746d63c` (staging `bfa70ff4`).

1. `/api/bca` mengirim `toCheck` (transaksi otomatis belum dicek, jendela 45 hari sama dengan kotak masuk) di `worker/bca.js`. Lonceng menghitung `waiting + max(fresh, toCheck)`. Halaman Notifikasi menampilkan tautan ke kotak masuk, dan "Semua beres" hanya muncul kalau kotak masuk juga kosong. Konfirmasi di kotak masuk langsung memicu baca ulang lonceng.
2. Selama sumber saldo `accounts-unchecked`, Kalender kas menyembunyikan tiga kotak angka dan daftar peringatan. Yang tersisa satu ajakan "Perbaiki saldo rekening". `balance-old` diabaikan kalau saldo berasal dari rekening.
3. `BudgetBills` di `src/cash-calendar.jsx`: pos bertanggal (tempat tinggal, listrik, komunikasi, tagihan, cicilan) yang belum dijadwalkan ditawarkan dengan isian tanggal sekali, lalu dijadwalkan bulanan. Logikanya `budgetBills` dan `nextMonthDay` di `domain/personal-ledger.js`, dengan tes.
4. Ajakan ketiga ("Lengkapi saldo dan jadwal") di kartu keputusan Beranda disembunyikan selama rekening belum dicocokkan. Banner Kilas Balik jadi tonal seperti tautan kotak masuk.
5. `src/last-month-line.jsx`: baris "Bulan lalu nyata: sisa/kurang …" di kartu hero, tautan ke rekap bulan itu (`#harian/bulanan?bulan=`). Muncul kalau bulan lalu punya pemasukan dan pengeluaran tercatat.
6. `reviewReady` (minimal 3 bulan tercatat, `REVIEW_MIN_MONTHS`) mengatur banner Beranda dan sorotan di Transaksi. Di halaman Kilas, rasio tabungan diganti catatan kalau bulannya kurang dari 3, dan grafik per bulan baru tampil mulai 2 bulan.
7. Pintasan "Alat transaksi" dipindah ke bawah daftar transaksi.
8. Chip contoh Tanya Coinoy punya versi Inggris. Transaksi tarik tunai tanpa nama pihak diberi label "Tarik tunai ATM". Nama pos anggaran buatan pengguna (`custom` di `budgetLines`) tidak diterjemahkan.
9. Placeholder angka memakai "mis. …" / "e.g. …" (`Num` di `src/ui.jsx`, berlaku di semua kolom angka).
10. Kalender kas pindah ke grup "Rencana" di menu Beranda, sejalan dengan tab Simulasi.
11. Halaman rincian Pengaturan (profil, bahasa, email, cadangan) rata kiri seperti halaman lain (`.settings-workspace.is-detail`).
12. Lihat konteks.md: key staging dibatasi, workers.dev staging dihapus dan dimatikan.
13. Bacaan `/api/bca` yang sudah selesai disimpan 10 detik (`keptBriefly` di `src/main.jsx`), kecuali ada penulisan di tengahnya.

## Data pemakaian

`usage_counts` produksi sejak 2 Des baru berisi 5 kejadian (Beranda 2 kali, Kilas, kotak masuk, penanda bank). Terlalu sedikit untuk dasar keputusan; tunggu beberapa minggu.

## Audit putaran 2 (setelah rilis `0746d63c`)

Pemilik: "cek audit lagi … UI UX-nya juga … notification tuh di mana. Oh, preference." Diperiksa di produksi dengan akun pemilik (sudah login), mode English, desktop. Hanya melihat, tidak ada yang disimpan. Angka tidak dicatat.

**Yang sudah aman:** 0 error Worker dan 0 aset 4xx/5xx dalam 24 jam (Metrics Cloudflare), konsol bersih. Perbaikan putaran 1 terlihat jalan: chip Tanya Coinoy berbahasa Inggris, pintasan Transaksi di bawah daftar, tautan kotak masuk di Notifikasi, "Jadwalkan dari anggaran" muncul untuk tiga pos, Kilas Balik tidak dipromosikan, halaman email rata kiri. Push sudah menyala di satu perangkat.

**Belum dicek:** tampilan HP (jendela Chrome tidak bisa diperkecil). Baris "Bulan lalu nyata" tidak tampil; sesuai aturan, baris itu hanya muncul kalau bulan lalu punya pemasukan dan pengeluaran tercatat. Belum dipastikan apakah November memang tanpa pemasukan.

Temuan, urut dari yang paling berdampak:

1. **Pengaturan notifikasi HP dan email susah dicari** (yang dialami pemilik). Letaknya Lainnya → Pengaturan → Preferensi → Email dan notifikasi. "Cari fitur" dengan kata "notification" memberi 6 hasil yang semuanya notifikasi bank; halaman ini tidak punya entri pencarian (`data/akses/email` tidak ada di `src/navigation.js`). Halaman lonceng juga tidak menautkannya. Usulan: entri pencarian (notifikasi, push, email, pengingat), tautan "Atur pemberitahuan" di halaman lonceng, dan baris di menu avatar.
2. **Kata "Notifikasi" dipakai untuk dua hal.** Halaman lonceng berisi transaksi dari notifikasi bank, dan tombolnya "Atur sumber notifikasi" membuka integrasi bank. Sementara itu, pemberitahuan dari Coinoy ke HP dan email juga disebut notifikasi. Usulan: pemberitahuan Coinoy disebut "Pengingat", dan notifikasi bank tetap disebut notifikasi bank.
3. **Kalender kas masih bertentangan selama saldo rekening belum dicocokkan.** Kartu "Cek rencana kas" tetap muncul ("di bawah minimum mulai hari ini") dengan tombol Perbarui saldo dan Ubah batas. Daftar "Aktivitas kas mendatang" juga menghitung saldo berjalan dari nol, sehingga saldonya tampak sama dengan gaji. Usulan: sembunyikan kartu itu dan kolom saldo berjalan selama `accounts-unchecked`.
4. **Angka lonceng sempat berbeda dengan labelnya.** Badge menunjukkan 9, sedangkan label dan halaman menunjukkan 8, karena badge memakai `max(fresh, toCheck)` dan label memakai `toCheck`. Angkanya jadi 8 setelah halaman dibuka. Usulan: badge memakai angka yang sama dengan label.
5. **Lebar halaman tidak seragam.** Beranda, Transaksi, Notifikasi, dan Kalender lebar dan rata kiri. Anggaran, Simulasi, Lainnya, dan daftar Pengaturan sempit di tengah. Halaman Email sekarang rata kiri, sedangkan induknya di tengah, jadi tampilan meloncat saat berpindah. Usulan: satu aturan kolom untuk semua halaman.
6. **Halaman Anggaran hanya berisi total.** Rincian per pos baru terlihat setelah "Edit anggaran". Usulan: daftar pos (baca saja) dengan terpakai/sisa bulan ini.
7. **Nama transaksi dari bank masih mentah**, misalnya "CIRCLE K - JAK0380 - QRIS", dan kategorinya "Other". Usulan: rapikan jadi nama merchant (buang kode cabang dan metode) dan tebak kategori dari kamus merchant.
8. **Teks kecil di halaman email:** "1 devices receive notifications" (bentuk jamak salah), dan "not through the notification service" terdengar teknis.

### Perbaikan putaran 2

Pemilik: "kerjakan semuanya dan juga … resolve bug-nya … BCA dan jago integration gue kan udah record automatically, tapi kenapa harus selalu gue review ya manual". Dirilis ke produksi `04648943` (staging `7cc509ab`).

- **Bug pencatatan otomatis.** Ada dua penyebab.
  - Transaksi bank yang sudah tercatat tetap masuk kotak masuk "perlu dicek", dan lonceng menghitung setiap catatan baru. Sekarang kotak masuk hanya berisi impor dan struk (`needsCheck` di `domain/preview/ledger.js`, dipakai kotak masuk, `/api/bca` `toCheck`, dan email ringkasan). Transaksi bank tetap tampil di "Sudah tercatat" untuk dilihat sekilas, tanpa menambah angka lonceng.
  - Mode otomatis masih menahan notifikasi tanpa nama pihak (`details`) dan semua transfer ke pihak lain (`movement`). Sekarang mode otomatis mencatat keduanya. Transfer hanya ditahan kalau teksnya menyebut nama rekening lain milik pemilik (`mightBeOwnMove` di `domain/own-transfer.js`), supaya pindahan antarrekening tidak terhitung sebagai pengeluaran. Mode tinjau tidak berubah.
  - Yang tetap ditahan di mode otomatis: format yang dibaca AI, nomor rekening tidak cocok, waktu janggal, kemungkinan dobel, hari saldo awal, dan masalah pembukuan.
1–2, 8. Halaman pengaturan dinamai "Pengingat HP dan email", ditaruh paling atas di Preferensi, punya entri "Cari fitur" (notifikasi, push, pengingat, email), dan ditautkan dari halaman lonceng. Halaman lonceng dinamai "Notifikasi bank". Teks perangkat sekarang memakai bentuk tunggal/jamak yang benar, dan deskripsinya tanpa istilah teknis.
3. Selama `accounts-unchecked`, kartu "Cek rencana kas", saldo berjalan di jadwal, dan peringatan kas Beranda disembunyikan.
4. Badge lonceng = menunggu ditinjau + impor/struk yang perlu dicek, sama dengan label dan halamannya.
5. `.directory-workspace` dan `.plan-summary-page` rata kiri, dan `scrollbar-gutter: stable` mencegah halaman pendek bergeser. Semua judul halaman mulai di x yang sama (dicek di staging).
6. Halaman Anggaran punya "Rincian pos anggaran" (baca saja, terbuka). Nama bawaan lama (`LEGACY_EXPENSE_NAMES`) ikut diterjemahkan; hanya nama ketikan pemilik yang tampil apa adanya (`customExpenseName`).
7. Nama merchant dirapikan (`tidyName` di `domain/bca-ledger.js`), misalnya "CIRCLE K - JAK0380 - QRIS" menjadi "Circle K". Aturan kategori lama yang dicocokkan dengan nama mentah tetap terpakai (`rawLabelFor`). Circle K, Lawson, FamilyMart, dan 7-Eleven ditebak "kebutuhan". Transaksi lama tidak diubah.
