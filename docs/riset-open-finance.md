# Riset open finance (Pilot 6), 2 Desember 2026

Pertanyaan riset: adakah jalur resmi untuk membaca saldo dan mutasi rekening pengguna, supaya Coinoy tidak bergantung pada format email notifikasi bank?

Riset ini hanya meja (desk research) dari sumber publik. Belum ada kontak ke bank atau penyedia.

## Jalur yang ada

### 1. SNAP Bank Indonesia (langsung ke bank)

- SNAP adalah standar nasional Open API Pembayaran yang ditetapkan Bank Indonesia ([BI](https://www.bi.go.id/id/layanan/Standar/SNAP/default.aspx), [PADG 23/15/2021](https://www.bi.go.id/id/publikasi/peraturan/Pages/PADG_231521.aspx)).
- Bank besar sudah punya layanan informasi rekening berbasis SNAP:
  - BRI menyediakan Balance Inquiry yang mengembalikan saldo tersedia dan saldo buku secara real time ([BRI](https://developers.bri.co.id/en/snap-bi/apidocs-balance-inquiry-snap-bi)).
  - CIMB Niaga menyediakan cek saldo dan riwayat transaksi ([CIMB Niaga](https://www.cimbniaga.co.id/content/dam/cimb/tb/riplay/RIPLAY-Umum-Layanan-API.pdf)).
  - BCA memigrasikan Account Information dan Balance Inquiry ke SNAP ([BCA](https://bca.co.id/en/Campaign/2023/Migrasi-SNAP), [developer BCA](https://developer.bca.co.id/en/pages/homepage/snap%20api)).
- **Hambatan:** pengguna SNAP harus penyelenggara jasa pembayaran (PJP) atau "pihak selain PJP" yang bekerja sama dengan PJP untuk konsumennya. Untuk itu dibutuhkan badan usaha, perjanjian kerja sama, dan uji keamanan dengan tiap bank. Layanan bank umumnya ditujukan untuk rekening korporat, bukan untuk membaca rekening pribadi orang lain atas izinnya. Syarat persetujuan nasabah untuk aplikasi pihak ketiga tidak ditemukan di dokumen publik.

### 2. Agregator berlisensi (satu integrasi, banyak bank)

- **Brick:** punya Financial Data Aggregation API dan Transaction Data API ([onebrick.io](https://onebrick.io/), [syarat data](https://www.onebrick.io/en/terms-conditions-data)). Harga produk data tidak dipublikasikan; [halaman harga](https://www.onebrick.io/pricing) hanya memuat produk pembayaran, dan produk lain lewat tim sales.
- **Ayoconnect:** menyediakan saldo, transaksi, dan liabilitas dengan persetujuan konsumen. Bermitra dengan BRI untuk API open banking ([Finextra](https://www.finextra.com/pressarticle/91785/bank-rakyat-indonesia-moves-into-open-banking-with-ayoconnect), [PYMNTS](https://pymnts.com/?p=1233897)). Mengklaim satu-satunya pemain open finance berlisensi BI (klaim perusahaan, belum diverifikasi).
- Daftar agregator lain di Indonesia: [Open Banking Tracker](https://openbankingtracker.com/api-aggregators?country=ID).
- **Hambatan:** perlu kontrak B2B dengan badan usaha. Ada biaya per koneksi atau per panggilan yang belum diketahui. Ada kewajiban pelindungan data pribadi (UU PDP) sebagai pengendali data. Cakupan bank digital seperti Jago perlu dicek per penyedia.

### 3. Yang sudah dipakai Coinoy

- **Email notifikasi bank** (BCA, Jago, dan lain-lain): gratis, tanpa kontrak, sudah otomatis. Kelemahannya: rapuh saat template email berubah, QRIS menyamarkan nomor rekening, dan tidak ada saldo.
- **Impor CSV:** sudah ada, tapi manual.

## Rekomendasi

**Tunggu untuk API; perkuat jalur yang sudah ada.** Selama Coinoy masih proyek pribadi tanpa badan usaha, SNAP langsung dan agregator belum realistis.

Yang dikerjakan sekarang (sudah masuk di putaran ini):

- **Cek saldo mingguan** menutup kelemahan "email tidak membawa saldo".
- **Kotak masuk transaksi** menjadi jaring pengaman kalau parser email salah baca.
- **Penghitung pemakaian** menunjukkan seberapa sering pencatatan otomatis dipakai, sebagai dasar keputusan nanti.

Langkah berikutnya bila Coinoy akan dipakai orang lain:

1. Bentuk badan usaha, lalu minta penawaran harga dan sandbox dari Brick dan Ayoconnect untuk produk data (saldo dan mutasi). Tanyakan cakupan BCA dan Jago.
2. Tambahkan pemantau kesehatan parser email: kalau satu bank tidak mengirim email yang bisa dibaca selama 3 hari, beri tahu pemilik.
3. Tambahkan impor e-statement PDF resmi dari aplikasi bank sebagai cadangan bulanan, memakai pembaca PDF yang sudah ada.
