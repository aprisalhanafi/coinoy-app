# Coinoy

Perencana keuangan pribadi dengan opsi dua profil. Perhitungan utama berjalan di browser. Data tersimpan disinkronkan lewat Cloudflare Workers dan D1.

[Roadmap pengembangan](docs/roadmap.md) berisi fitur yang bisa dipilih untuk tahap berikutnya.

## Pakai

Masuk dengan Google atau gunakan email dan kata sandi. Buka **Buat akun** untuk mendaftar dengan email, lalu verifikasi alamatnya. **Lupa kata sandi?** mengirim tautan reset. Setup menanyakan pemasukan, pengeluaran, dan tujuan. Isi angka yang sudah diketahui atau pilih **Impor data**.

**Beranda** menjawab tiga pertanyaan: cukup sampai gajian, rencana bulan ini sehat, dan tujuan sesuai jadwal. Aksi cepat dan kategori fitur tetap terlihat di layar pertama. Gunakan **Uji keputusan** untuk mengukur efek biaya bulanan, pembayaran sekali, atau penurunan pemasukan sebelum menyimpan perubahan apa pun. Tombol **Panduan** membuka tur per bab yang menyorot tiap bagian dan fitur. **Bantu isi dengan AI** menerima teks atau dikte suara dari browser. Preferensi bahasa dan panduan disimpan di browser.

Kalau sudah punya ruang yang dibuka lewat PIN, masuk dengan PIN dulu. Buka **Akses dan data → Cara masuk → Hubungkan akun**, lalu pilih Google atau email. Login berikutnya akan membuka ruang yang sama. Kode akun dan undangan juga bisa dipakai untuk memasangkan perangkat dengan PIN enam digit. Pemilik bisa membuat atau mengganti kode di **Akses dan data**. Saat Firebase belum dikonfigurasi, halaman masuk menampilkan opsi PIN dan kode akun.

Pemilik dapat membuat undangan sekali pakai untuk anggota atau perangkat lain. Anggota yang menerima undangan bisa melihat rencana di ruang tersebut.

**Anggaran → Cara mengatur uang** memilih satu dari tiga cara. **Pribadi** memakai satu profil. **Berbagi** mempertahankan anggaran masing-masing dan menambah kantong bersama berisi biaya bersama dan setoran tujuan bersama. Iurannya dibagi sesuai pemasukan, sama rata, atau persentase sendiri, lalu memotong anggaran pribadi tiap orang. **Gabungan** menjumlahkan dua pemasukan ke satu anggaran dan satu set tujuan. Tab nama dan **Bersama** di atas halaman menunjukkan sudut pandang yang sedang dibuka.

Dalam ruang berdua, tiap orang bisa menyalakan **Rahasiakan detail anggaranku**. Worker lalu mengirim profil itu ke orang lain tanpa pemasukan, pos, tujuan, catatan, dan saldo, serta mempertahankan data aslinya saat orang lain menyimpan. Hanya pemilik profil yang bisa mengubah pilihan ini. Mode Gabungan ditolak selama ada profil yang dirahasiakan. Pembagian sesuai pemasukan tetap memperlihatkan persentasenya.

Komputer Windows saat pemasangan menyimpan kunci pemulihan dengan perlindungan akun Windows. Skrip `scripts/pasang-pemilik.ps1` membuka pemasangan ulang khusus pemilik di komputer tersebut.

**Rencana** menyimpan pemasukan, anggaran, dan tujuan. Tambahkan pos kebutuhan, pengeluaran fleksibel, atau cicilan dengan **Tambah pos**. Dalam **Catatan**, isi saldo tujuan yang aktif. Saldo gabungan memakai bulan yang lengkap di kedua profil. Proyeksi dimulai dari saldo tujuan aktual terakhir yang lengkap. **Simulasi** memakai biaya dan syarat pembiayaan yang dimasukkan untuk menguji belanja, kendaraan, atau rumah.

Impor `.xlsx` membaca tab Input, Realisasi, dan Posisi di browser. Angka rencana pemilik diperbarui saat impor disimpan. Catatan web yang sudah ada pada bulan yang sama dipertahankan. Cadangan JSON berisi data pribadi dalam teks biasa.

CSV bisa diunduh di **Akses dan data** dalam bentuk template atau ekspor isi ruang. Header mengikuti `bagian,profil,bulan,pos,nilai`. Impor menerima koma atau titik koma sebagai pemisah. Isi bulan dengan `YYYY-MM` untuk realisasi atau saldo akhir. Kosongkan nilai untuk melewati pos, atau isi `0` untuk nominal nol. Ekspor menyertakan pos dan nama tujuan yang diatur pengguna. CSV lama masih bisa diimpor. Teks yang diawali karakter formula di-escape saat diekspor.

## Pengembangan lokal

Jalankan `npm ci`, `npm test`, lalu `npm run dev`. Worker lokal tersedia pada loopback port 8787. Kode pemulihan lokal dibuat sekali di `.dev.vars` sebagai `OWNER_RECOVERY_KEY`. File itu dikecualikan dari Git. D1 lokal terpisah dari produksi dan binding AI ditiadakan di mode lokal.

## Cloudflare

Worker menggunakan aset statis, binding D1 `DB`, serta binding Workers AI `AI`. `VAULT_KEY` dan `OWNER_RECOVERY_KEY` adalah secret terpisah, masing-masing 32 byte dalam base64url. Simpan kunci pemulihan pemilik di pengelola kata sandi. Jangan masukkan secret ke source code atau mengganti `VAULT_KEY` pada database yang masih menyimpan ciphertext tanpa migrasi.

### Login Google dan email

1. Di proyek Firebase paket Spark, daftar aplikasi Web dan aktifkan Google serta Email/Password di **Authentication → Sign-in method**. Pertahankan satu akun per alamat email. Setel minimum kata sandi 12 karakter di pengaturan autentikasi.
2. Tambahkan hostname deployment Coinoy ke **Authentication → Settings → Authorized domains**. Firebase memakai domain `firebaseapp.com` milik proyek untuk callback dan halaman verifikasi serta reset.
3. Masukkan `projectId`, `apiKey`, dan `appId` dari konfigurasi aplikasi Web sebagai vars `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, dan `FIREBASE_APP_ID` di `wrangler.jsonc`. Ini pengenal aplikasi Web. Jangan unggah kredensial administrator atau OAuth client secret ke Worker.
4. Untuk menampilkan domain sendiri di jendela login Google, isi `FIREBASE_AUTH_HOSTS` dengan hostname tersebut, misalnya `coinoy.id`. Worker meneruskan `/__/*` di host itu ke `<projectId>.firebaseapp.com` tanpa cookie Coinoy. Tambahkan `https://<host>/__/auth/handler` ke **Authorized redirect URIs** pada OAuth client Web di Google Cloud Console sebelum deploy. Host lain tetap memakai domain `firebaseapp.com`.
5. Terapkan migrasi D1. Setelah deploy, periksa pendaftaran, verifikasi, masuk, reset, dan pemasangan akun ke ruang lama. Selama vars belum lengkap, opsi Google dan email disembunyikan.

Firebase menangani identitas dan pengiriman email. Worker memverifikasi token proyek dan alamat email sebelum menerbitkan sesi Coinoy. D1 menyimpan HMAC dari identitas dan rujukan ke ruang. Aplikasi mengirim data keuangan langsung ke Worker.

Paket Workers Free membatasi penggunaan D1 dan Workers AI sesuai kuota akun.

PIN diverifikasi di server dengan HMAC yang terikat pada token perangkat. Cookie perangkat dan sesi bersifat Secure dan HttpOnly. Percobaan PIN dibatasi per perangkat. Kode akun acak disimpan sebagai HMAC. Setiap ruang punya vault dan daftar perangkat sendiri. Ciphertext ruang baru diikat ke ruang dan revisinya dengan AES-GCM. Ruang pribadi awal memakai tabel dan ciphertext yang sudah ada. Revisi dan identitas ruang pada permintaan melindungi penyimpanan saat dua tab memakai akun berbeda.

Asisten otomatis memakai kondisi kualitatif dari rencana tersimpan, seperti adanya defisit atau tenggat yang diperkirakan meleset. Workers AI menerima daftar kondisi umum itu. Cache terenkripsi dipisahkan per ruang, profil, dan bahasa. Tombol **Jeda AI** menonaktifkan komentar model di browser. Saran dari perhitungan anggaran tetap tampil.

### Produksi

[Buka Coinoy live](https://coinoy.id/). Worker `ruang-dana` memakai Firebase `ruang-dana-afi` dan D1 produksi `ruang-dana`. Pengunjung bisa daftar dengan Google atau email terverifikasi. Rekening, mutasi, patungan, simulasi, dan dokumen memerlukan sesi akun. Pembayaran melalui mitra dan Ruang Uji hanya tersedia sesuai pengaturan staging. Alamat workers.dev produksi dan staging dimatikan; produksi hanya lewat coinoy.id dan staging lewat coinoy-staging-afi.pages.dev.

```sh
npm test
npm run deploy:check
npx wrangler d1 migrations apply ruang-dana --remote
npx wrangler deploy --keep-vars
```

Rumahweb mengarahkan nameserver `coinoy.id` ke Cloudflare. Rute Custom Domain ada di konfigurasi produksi. `www.coinoy.id` dialihkan permanen ke `coinoy.id` dengan path dan query yang sama, dan `coinoy.id` terdaftar di Authorized Domains pada Firebase produksi. Saat pindah dari URL Cloudflare ke `coinoy.id`, login kembali untuk menetapkan sesi di alamat baru. Kedua alamat memakai akun dan data produksi yang sama.

### Staging privat

[Buka Coinoy staging](https://coinoy-staging-afi.pages.dev/). Cloudflare Pages meneruskan permintaan ke Worker `coinoy-staging`. Firebase memakai proyek `coinoy-staging-afi` dan Worker memeriksa daftar akun undangan. Host deployment sementara Pages mendapat respons 404.

- **Harian** membuka rekening, mutasi, realisasi, dan patungan. **Ruang Uji** membuka data contoh yang terpisah.
- **Keputusan** memuat kalender, perbandingan penawaran, pelunasan, dan proyeksi. **Data** berisi portofolio, laporan, dokumen, pembukuan, serta akses baca. Lampiran privat sampai 1 MB. Ekstraksi PDF memeriksa delapan halaman pertama dan OCR PDF scan memeriksa tiga halaman pertama.
- **Koneksi** menampilkan kurs beli dan jual USD, SGD, dan EUR dengan tanggal publikasi dari [Bank Indonesia](https://www.bi.go.id/id/statistik/informasi-kurs/transaksi-bi/Default.aspx). Tab ini juga membuat kunci baca dengan cakupan dan masa berlaku. Pemegang kunci memakai header `Authorization: Bearer <key>` di `GET /api/v1/financial-summary`. Impor, salinan Excel, dan pencatatan tindak lanjut bisa dipakai langsung. Sinkronisasi bank dan dompet digital serta pembayaran lewat mitra berstatus **Terkunci**. Ruang Uji menyediakan simulasi dengan data contoh.

Jalankan `node --test test/payroll-pilot.test.js test/bi-rates.test.js` untuk mengulang simulasi dua akun saat gaji terlambat dan bulan berganti, percobaan ulang pembayaran, serta penanganan respons kurs. Tes memakai basis data dalam memori.

[Paket onboarding mitra](docs/onboarding-mitra.md) menyimpan isian pengajuan dan perangkat uji untuk dipakai saat onboarding dilanjutkan. Webhook Xendit dinonaktifkan oleh `COINOY_PARTNER_SANDBOX=0` pada staging.

```sh
npm run build
npx wrangler d1 migrations apply coinoy-staging --remote --env staging
npx wrangler deploy --env staging --keep-vars
```

Konfigurasi entry point Pages ada di `deploy/staging-entry`. Perubahan Worker langsung dilayani dari hostname Pages. Deploy ulang entry point hanya saat perilaku penerus atau binding berubah. Pastikan hostname tercantum di Firebase Authorized Domains untuk proyek staging.
