# Rencana dari rekaman layar 30 November 2026

File ini menyimpan isi rekaman layar pemilik, rencana kerjanya, dan status tiap bagian. Tujuannya supaya konteks tidak hilang setelah percakapan dipadatkan (compact). Status rilis umum dan keputusan lain tetap ada di [konteks.md](konteks.md). Kalau keduanya berbeda, yang lebih baru yang benar, dan perbarui keduanya.

Angka keuangan pribadi pemilik sengaja tidak ditulis. Contoh angka di bawah memakai angka rekaan.

## Cara melanjutkan

1. Baca bagian **Status** di bawah untuk tahu batch mana yang sedang berjalan.
2. Ikuti alur rilis di AGENTS.md: staging dulu, produksi hanya setelah pemilik bilang OK, lalu commit dan push kalau diminta.
3. Setelah satu batch selesai, perbarui file ini dan `docs/konteks.md`.

## Status (30 November 2026)

| Batch | Isi | Status |
|---|---|---|
| 1 | Bug Isi dengan AI, kotak AI melompat, label Inggris, kalkulator di kolom nominal, pintasan dialog Beranda, konfirmasi singkat | **Di produksi** `72bea48d-e268-4da9-b1d8-773440fe9956`, di-commit dan di-push. |
| 2 | Tombol aksi yang sebenarnya, menggantikan teks biru bergaris bawah, di semua halaman | **Di produksi** (rilis yang sama), di-commit dan di-push. |
| 3 | Halaman visualisasi data, serta rencana vs realisasi dengan insight dan insight AI | **Di produksi** (rilis yang sama, migrasi 0021), di-commit dan di-push. |

Produksi terakhir: Worker `72bea48d-e268-4da9-b1d8-773440fe9956` (hash `index-C9LnMZnR.js`), berisi batch 1–3. Di-commit dan di-push ke `feature/cash-decisions` (PR #1, masih terbuka).

Hal yang menggantung:
- Claude in Chrome terputus saat batch 1 dicek. Staging yang perlu login belum dibuka, dan model AI asli belum diuji dengan kalimat pemilik ("Tambahkan gaji gue sebesar Rp…").
- Pemilik belum menjawab "Rilis + commit push" untuk batch 1.

## Sumber dan cara transkrip

- Video: rekaman Snipping Tool `20261130-0515-26.9359640.mp4` (sekitar 10 menit 21 detik, 2238×1338, ada audio). Lokasinya di folder TempState Snipping Tool milik pemilik, jadi bisa hilang.
- Audio ditranskrip lokal dengan faster-whisper model `base` (bahasa Indonesia, beam 5, potongan 45 detik). Model `small` selalu gagal `mkl_malloc` karena memori laptop.
- Frame diambil tiap 3 detik dan disusun menjadi lembar kontak. Semua file kerja ada di scratchpad sesi (`…/scratchpad/video/`) dan tidak disimpan di repo.
- Bagian transkrip yang kurang jelas: sekitar 03:42–04:20 dan 08:10–08:47. Kalau ada permintaan di sana yang terlewat, tanyakan ke pemilik.

## Isi rekaman (diringkas per waktu)

- **00:00–01:09: dialog cepat di Beranda.** Pemilik membuka Emergency fund, Expenses, dan Cash balance dari "Complete your plan". Dialognya sederhana, tapi ia ingin ada pintasan ke halaman lengkap (Monthly budget), karena kategori bisa banyak. Pengisian cepat tetap di dialog, sedangkan yang lengkap di halamannya. Ini berlaku juga untuk item di bawahnya.
- **01:09–02:00: visualisasi data.** "Lebih banyak lagi data yang bisa tervisualisasi", bukan hanya satu grafik. Beranda cukup seperti sekarang, tapi tambahkan tombol yang membuka semua visualisasi data dalam berbagai format yang detail: ada legend, sumbu X dan Y, dan rincian.
- **02:06–03:19: Isi dengan AI dan kalkulator.** Pemilik menulis "tambahkan gaji" sebesar tunjangan rumah, karena 8 bulan pertama kerjanya di luar kota dan tunjangan itu di atas gaji pokok. AI malah mengganti pemasukan menjadi jumlah tunjangan. Ia juga ingin kolom angka bisa langsung dihitung: klik, ketik plus, minus, kali, atau bagi, lalu simpan, tanpa membuka kalkulator lain.
- **03:19–03:42: kotak cerita AI melompat atau turun terus saat diketik.** Seharusnya tidak, kecuali tulisannya memang sudah penuh.
- **04:20–05:45: tinjau draf.** Hasil "Review the draft" membingungkan: nilai lama hilang, lalu muncul "Budget and goals · 1". Pemilik: "gue ga terlalu suka review draft … kalau lu masih seragu itu … AI-nya masih bodoh". Perintah sederhana seharusnya langsung diterapkan, cukup dengan konfirmasi akhir.
- **05:46–08:10: rencana vs realisasi dengan insight.** Ada fitur planning vs actual (pakai bahasa yang mudah) dengan insight, "jangan cuma angka-angka, itu nggak ada bedanya sama Google Sheets". Karena notifikasi email bank sudah otomatis, transaksi bisa dikategorikan dan dibandingkan per kategori. Contohnya Phone & internet bulan ini dibanding bulan lalu, dua bulan terakhir, tahun lalu, atau bulan tertentu tahun ini: lebih mahal berapa persen dan berapa rupiah, plus saran ("try lowering down"). Hal yang sama untuk rokok dan kategori lain. AI harus benar-benar paham kategorinya.
- **09:00–10:15: UI/UX tombol aksi.** Contohnya baris di Transactions: "Accounts → Budget vs actual → Payday → Close the month → Bank notifications". Pemilik tidak suka aksi yang hanya teks biru dan bergaris bawah saat hover. Ia ingin tombol dengan state yang jelas, yang mengarahkan pengguna ke halaman atau fitur yang berguna pada momen itu. Ada juga kebutuhan rekomendasi langkah berikutnya dan insight. Ini berlaku di banyak halaman, bukan hanya contoh tadi.
- **Ditemukan agen saat menonton (09:21):** filter arah transaksi versi Inggris tertulis "Semua / Sign in / Sign out".

## Batch 1: yang sudah dikerjakan (di staging, belum di-commit)

| # | Permintaan | Yang dibuat | Kode |
|---|---|---|---|
| 1 | AI mengganti alih-alih menambah | `changeOf(kind, source, story)` membaca kalimat pengguna: "tambah/naik/tunjangan/bonus/plus/extra" berarti tambah, "kurangi/turun/potong/pangkas" berarti kurangi, dan "jadi/ganti/ubah" atau angka biasa berarti ganti. `guidedPlan` menghitung dari nilai yang tersimpan (pemasukan, pos anggaran, pos tambahan, setoran, target). Instruksi AI diberi contoh "Tambahkan gaji 1 juta". | `domain/ai-guide.js`, `worker/ai-guide.js` |
| 2 | Kotak AI melompat | Tinggi kotak hanya bertambah saat teks tidak muat, dan kembali ke awal saat dikosongkan. `transition: height` dihapus. | `src/ai-intake.jsx`, `src/ai-intake.css` |
| 3 | Label Inggris "Sign in/Sign out" | `flowPills(items, language)`: All / Money in / Money out / Move. Juga diterapkan di form transaksi dan form usaha. | `src/preview/ledger.jsx`, `src/preview/records.jsx` |
| 4 | Kalkulator di kolom nominal | Semua kolom nominal memakai `Num`. Begitu ada operator (+ − × ÷ * x / :), ekspresi disimpan apa adanya dan "= Rp …" tampil di bawah kolom. Nilai disimpan setiap kali ekspresi valid. Enter, =, atau blur menutup ekspresi. Operator di awal melanjutkan dari nilai yang sudah ada. Hasil minus di kolom tak bertanda tidak dipakai. | `src/number-input.js` (`evaluateAmount`, `hasOperator`), `src/ui.jsx` (`Num`), `.field-calc` di `src/forms.css` |
| 5 | Pintasan dari dialog cepat | Tombol di bawah dialog: Pemasukan dan Pengeluaran ke `#rencana/anggaran`, Dana darurat ke `#rencana/tujuan`. Saldo kas sudah punya "Buka kalender kas". Item "Rincian tambahan" sudah membuka halamannya sendiri. | `src/home-start.jsx` (`fullPages`), `.home-basics-more` di `src/home.css` |
| 6 | Tinjau draf dibuang untuk perintah jelas | `QuickConfirm` muncul kalau semua isian adalah perubahan anggaran lengkap (tidak ada yang kurang, pending, atau target yang diganti). Isinya sebelum → sesudah, label Tambah/Kurangi, dampak ke sisa bulanan, Simpan, dan "Periksa detail dulu". Baris draf juga punya pilihan Ganti nilai / Tambah / Kurangi. | `src/ai-intake.jsx`, `.ai-quick*` di `src/ai-intake.css` |

Semua teks baru punya versi Inggris di `src/advanced/bca-copy.js`, yang digabung ke `languageStrings`, jadi berlaku global. Kunci "Ganti" sudah dipakai di tempat lain ("Change"), jadi label pilihannya "Ganti nilai".

Bukti:
- Ada 168 tes yang lulus. Tes baru ada di `test/number-input.test.js` (kalkulator) dan `test/ai-guide.test.js` (tambah, kurangi, dan ganti dari kalimat).
- Halaman uji Vite sementara (sudah dihapus, `launch.json` sudah dikembalikan) dengan data contoh dan AI tiruan menunjukkan:
  - "8.000.000+1.000.000" menampilkan "= Rp 9.000.000" dan tersimpan, lalu setelah Enter kembali ke format angka.
  - Dialog Pengeluaran menampilkan "Lihat semua kategori di Anggaran".
  - Konfirmasi menampilkan "Tambah Rp 1.000.000 · Rp 8.000.000 → Rp 9.000.000" beserta sisa bulanan.
  - Versi Inggris menampilkan All / Money in / Money out / Move dan "Set it in Targets and contributions".
  - Lebar 360 px tanpa gulir horizontal, dan kotak AI stabil (tinggi 96 px, posisi gulir tetap) selama 67 karakter diketik.

Belum terbukti:
- ~~Model AI asli di staging dengan kalimat pemilik.~~ Sudah dicek 30 November: masuk konfirmasi singkat dengan mode Tambah.
- Keyboard angka di HP tidak punya tombol +, jadi kalkulator di HP hanya bisa dipakai dengan keyboard yang punya operator. Opsi lanjutan: tombol kalkulator kecil di kolom.

File yang berubah (belum di-commit): `docs/konteks.md`, `domain/ai-guide.js`, `src/advanced/bca-copy.js`, `src/ai-intake.css`, `src/ai-intake.jsx`, `src/forms.css`, `src/home-start.jsx`, `src/home.css`, `src/number-input.js`, `src/preview/ledger.jsx`, `src/preview/records.jsx`, `src/ui.jsx`, `test/ai-guide.test.js`, `test/number-input.test.js`, `worker/ai-guide.js`, dan file ini.

Untuk merilis batch 1 setelah OK: `npm test`, `npm run deploy:check`, lalu `npx wrangler deploy --keep-vars` (tanpa migrasi baru). Cek hash dan halaman di Chrome pemilik, perbarui konteks.md dan file ini, lalu commit dan push.

## Batch 2: tombol aksi (di staging, belum di-commit)

Yang dikerjakan:
- `NextSteps` (`src/journeys.jsx`) menggantikan baris "Rekening → Anggaran vs kenyataan → Gajian → Tutup bulan → Notifikasi bank" di Transaksi. `transactionSteps` di `src/daily/workspace.jsx` menonjolkan langkah yang relevan: notifikasi menunggu (badge), belum ada rekening, gaji bulan ini tercatat, akhir/awal bulan untuk Tutup bulan.
- Kelas `.action-link` (`src/styles.css`, state di `src/motion.css`) dipakai 36 tautan yang dulu `a.quiet`; `.preview-inline-link` memakai gaya yang sama. Panah ditambahkan ke tautan internal yang belum punya ikon. Override `padding-inline: 0` di `.home-flow-link` dan `.hh-link` dihapus. `.section-links` dihapus.
- Teks baru (EN di `src/advanced/bca-copy.js`): Atur notifikasi bank, Tambahkan rekening dulu, Gaji bulan ini sudah tercatat, Awal bulan: rekap bulan lalu, Akhir bulan: rekap pemakaian dan saldo, {n} menunggu ditinjau.
- Sebelum: teks biru bergaris bawah tanpa bingkai. Sesudah: kartu/tombol berbingkai dengan hover, tekan, fokus. Dicek di 360 px dan versi Inggris lewat halaman uji (sudah dihapus).
- Belum: langkah berikutnya kontekstual di halaman lain selain Transaksi (sekarang hanya gaya tombolnya yang berubah).

File batch 2: `src/journeys.jsx`, `src/daily/workspace.jsx`, `src/styles.css`, `src/motion.css`, `src/redesign.css`, `src/preview/workspace.css`, `src/home-cashflow.css`, `src/household.css`, `src/advanced/bca-copy.js`, `DESIGN.md`, dan 18 file JSX yang tautannya diganti ke `action-link`.

### Rencana awal batch 2

Tujuan: aksi navigasi tidak lagi berupa teks biru bergaris bawah. Aksi menjadi tombol dengan state yang jelas (hover, tekan, fokus, nonaktif), dan setiap halaman menawarkan langkah berikutnya yang relevan.

Rencana:
1. Inventaris semua aksi berbentuk tautan teks (`className="quiet"` pada `<a>`, baris "→" di Transaksi, "Check dates and balances", "See all goals", "View transactions", "Open the form", dan sejenisnya). Mulai dari `src/preview/ledger.jsx` (baris Accounts → Budget vs actual → …), lalu `src/dashboard.jsx`, `src/home-*.jsx`, `src/daily/*`, dan `src/advanced/*`.
2. Buat satu komponen bersama, misalnya `ActionLink` atau `NextStep`, berupa tombol atau kartu kecil dengan ikon, judul, dan keterangan singkat. State-nya: hover terangkat sedikit, ditekan, `:focus-visible`, dan menghormati reduced motion.
3. Baris "→" di Transaksi menjadi deretan tombol atau chip yang rapi di 360 px. Urutannya kontekstual, misalnya "Tutup bulan" ditonjolkan di akhir bulan dan "Notifikasi bank" ditonjolkan kalau ada notifikasi menunggu.
4. Tautan dalam kalimat (bukan aksi) tetap tautan.
5. Bandingkan sebelum dan sesudah, karena alurnya sudah disetujui. Cek di 360 px dan desktop, lalu perbarui DESIGN.md.

## Batch 3: grafik dan insight (di staging, belum di-commit)

Yang dikerjakan:
- Halaman `#harian/grafik` (`src/insights.jsx`, `src/insights.css`): Apa yang berubah?, Anggaran vs kenyataan, Uang masuk dan keluar per bulan, Saldo per hari, Tren kategori 6 bulan. Semua grafik punya legend, sumbu, tooltip atau readout, dan tabel.
- Pintu masuk: "Lihat semua grafik" di kartu arus kas Beranda, kartu "Grafik keuangan" di baris pintasan Transaksi, dan panel "Apa yang berubah?" di Anggaran vs kenyataan (`src/daily/workspace.jsx`). Entri pencarian di `src/navigation.js`.
- Domain `domain/insights.js` + tes `test/insights.test.js`. Bulan berjalan dibandingkan sampai tanggal yang sama.
- Saran AI: `POST /api/insight-advice`, `worker/insight-ai.js`, `domain/ai-insight.js`, jatah `insight` di `worker/ai-usage.js`, migrasi `migrations/0021_ai_insight_usage.sql`. AI tidak boleh menulis angka; saran berangka dibuang.
- Palet masuk/keluar divalidasi dengan `validate_palette.js` (gagal untuk hijau/merah lama, lolos untuk `#199e70`/`#eb6834`).
- Teks Inggris di `src/advanced/bca-copy.js`.

Rilis produksi batch 1–3: `npm test`, `npm run deploy:check`, `npx wrangler d1 migrations apply ruang-dana --remote` (0021), lalu `npx wrangler deploy --keep-vars`.

Cek staging di Chrome pemilik (30 November): baris pintasan, halaman grafik, Beranda, dan Isi dengan AI dengan model asli sudah dicek; perbaikannya tercatat di konteks.md. Belum: saran AI kategori dengan model asli (data staging baru satu bulan).

### Rencana awal batch 3

**Halaman visualisasi data**
- Tombol dari Beranda, misalnya di kartu "Uang masuk dan keluar bulan ini" atau di "Mau cek apa?": "Lihat semua grafik". Beranda tetap seperti sekarang.
- Isinya grafik detail dengan legend, sumbu X dan Y, tooltip, dan tabel alternatif:
  - arus kas bulanan (masuk, keluar, selisih) per bulan;
  - saldo harian per rekening;
  - pengeluaran per kategori (batang, bukan pie);
  - anggaran vs realisasi per kategori;
  - tren kategori beberapa bulan.
- Pakai skill dataviz: validasi palet dengan `validate_palette.js`, satu sumbu, warna mengikuti entitas, dan dark mode tidak perlu karena aplikasi belum punya. Bisa memakai `BalanceChart` (`src/balance-chart.jsx`, dengan `niceTicks`), `accountFlow`, dan `dailyBalance` (`domain/preview/ledger.js`).

**Rencana vs realisasi dengan insight**
- Sudah ada rute "Budget vs actual" (tautan di Transaksi). Halaman itu perlu diperkaya: per kategori, rencana vs realisasi bulan ini, dan perbandingan dengan bulan lalu, rata-rata dua atau tiga bulan, bulan yang sama tahun lalu, atau bulan pilihan.
- Insight deterministik dihitung di domain dari transaksi (termasuk transaksi otomatis dari notifikasi bank): selisih persen dan rupiah, kategori yang paling naik, dan kategori yang melewati anggaran. Contoh kalimat: "Phone & internet bulan ini Rp… (20%) lebih mahal dari rata-rata dua bulan terakhir."
- Saran AI (Workers AI, model `@cf/meta/llama-3.3-70b-instruct-fp8-fast`) hanya merangkai saran dari angka yang sudah dihitung domain. AI tidak boleh mengarang angka, jadi angka di saran diverifikasi terhadap data. Pakai jatah AI harian. Hormati privasi (`viewFor` untuk endpoint baru) dan mode Berbagi atau Gabungan.
- Kategori: pemilik ingin AI paham kategori. Kategori dari notifikasi bank sudah ditebak `guessCategory`, dan kategori bawaan ada di `domain/preview/ledger.js`.

## Aturan yang tetap berlaku

- Balas dalam bahasa Indonesia santai. Staging dulu, produksi setelah OK pemilik. Commit dan push hanya kalau diminta. Wrangler selalu dengan `--keep-vars`. Sebutkan version ID Worker.
- Setiap teks baru butuh versi Inggris. Setiap dropdown punya ikon. Layout harus rapi di 360 px. Hormati `prefers-reduced-motion`.
- Endpoint baru yang membaca state lewat `viewFor`. Perubahan state harus kompatibel ke belakang.
- Jangan membaca atau menampilkan `.dev.vars`, kunci, token, atau angka keuangan pribadi di log, konteks, atau file ini.
- Kalau menyentuh alur yang sudah disetujui, bandingkan sebelum dan sesudah.
