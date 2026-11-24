# Onboarding mitra Coinoy

**Status ditunda.** Gunakan paket ini setelah pemilik memutuskan melanjutkan pengajuan mitra. Staging menampilkan fitur mitra sebagai terkunci. Konfigurasi `COINOY_PARTNER_SANDBOX=0` menonaktifkan webhook uji.

Coinoy memakai [staging privat](https://coinoy-staging-afi.pages.dev/) untuk uji penyedia. Isi nama pemohon, status usaha, email, dan dokumen legal sesuai data yang berlaku. Tempel deskripsi di bawah pada formulir yang meminta tujuan penggunaan.

## Bagian pemilik akun

| Penyedia | Langkah pemilik |
| --- | --- |
| BRIAPI | Daftar atau masuk dan verifikasi email untuk akses developer **Bank Statement SNAP BI v2.1**. Jika portal meminta kode undangan, gunakan jalur kemitraan BRI. Pengajuan produksi mengikuti syarat badan usaha dan persetujuan BRI. [Portal BRIAPI](https://developers.bri.co.id/id/user/login) · [FAQ](https://developers.bri.co.id/id/faq) · [Formulir go-live dan UAT](https://developers.bri.co.id/id/go-live) |
| Xendit | Daftar atau masuk dan verifikasi email. Pilih **Test Mode** di dashboard. Isi identitas dan dokumen legal hanya pada jalur verifikasi akun yang sesuai jika nanti mengajukan Live Mode. [Dashboard](https://dashboard.xendit.co/login) · [Pendaftaran](https://dashboard.xendit.co/register/) · [Persyaratan akun](https://docs.xendit.co/v1/docs/create-account) |
| Brankas | Gunakan draf di bawah saat diminta mengajukan akses data dompet. Cakupan wallet Indonesia dan bentuk consent perlu konfirmasi tertulis dari penyedia. [Katalog produk](https://docs.brankas.com/docs/product-overview) · [Bantuan Brankas](https://support.brankas.com/general/) |

Begitu dua dashboard pertama bisa dibuka, serahkan kembali pengaturan ke pengelola teknis. Kata sandi, OTP, dan dokumen identitas masuk langsung ke portal penyedia. Secret API dan token webhook masuk lewat terminal terlindung saat pengujian.

## Isian yang sudah disiapkan

| Kolom | Isi |
| --- | --- |
| Nama produk atau aplikasi | Coinoy |
| URL aplikasi untuk sandbox | `https://coinoy-staging-afi.pages.dev/` |
| Kategori produk | Perencanaan keuangan pribadi dan rekonsiliasi catatan kas |
| Pemakaian BRI | Baca mutasi rekening uji untuk mencocokkan transaksi masuk dan keluar dengan catatan harian. Tujuan akses produksi adalah menampilkan mutasi pemilik data dengan persetujuan yang bisa dicabut. |
| Pemakaian Xendit | Uji checkout satu kali untuk tagihan contoh dalam IDR, lalu cocokkan status sesi dengan notifikasi dari Xendit pada Test Mode. |
| Ruang lingkup uji | Pilot privat dengan rekening uji dan nilai simulasi. |
| Nama legal, jenis entitas, email pemohon, nomor legalitas, volume produksi | Pemilik mengisi berdasarkan keadaan sebenarnya dan persyaratan portal. |

RIPLAY BRIAPI V2.0 mencantumkan badan usaha dengan legalitas dan perizinan sebagai syarat aktivasi layanan. BRI meminta formulir pengajuan, hasil uji, asesmen pihak ketiga, dan dokumen perikatan. Untuk sandbox, mulai dari portal developer. Untuk pilot pribadi, minta BRI mengonfirmasi apakah ada jalur mitra yang bisa menyediakan akses data atas persetujuan pengguna. [RIPLAY BRIAPI V2.0](https://developers.bri.co.id/sites/default/files/2026-10/Format%20RIPLAY%20UMUM%20BRIAPI%20V2.0.pdf)

Untuk pengajuan produksi melalui pemohon yang memenuhi syarat, pilih **API Informasi → Informasi Mutasi** pada halaman 3. Halaman 1–2 meminta data rekening, badan usaha, pengurus, dan PIC. [Form BRIAPI-01 yang ditautkan BRI](https://drive.google.com/file/d/1G8GKETvjTIIXeIC21w20eAjaQzVWD-gF/view)

## BRIAPI dan Brankas

### Draf permohonan BRIAPI

> Yth. tim BRIAPI,
>
> Saya sedang menyiapkan Coinoy, aplikasi perencanaan keuangan pribadi yang membantu pengguna mencocokkan mutasi dengan catatan kas. Saya ingin menguji Bank Statement SNAP BI v2.1 secara baca saja dengan data sandbox.
>
> Mohon arahan untuk aktivasi produk sandbox, registrasi public key SNAP, serta rekening uji dan rentang tanggal dengan contoh transaksi debit dan kredit. Dalam RIPLAY BRIAPI, aktivasi layanan mensyaratkan badan usaha. Apakah pilot privat bisa menggunakan mitra yang sudah disetujui BRI? Mohon juga informasi mengenai UAT, alur persetujuan pemilik rekening, kebutuhan IP allowlist, serta lokasi pemrosesan dan penyimpanan data untuk skema tersebut.
>
> Terima kasih.

### Draf permintaan akses data dompet ke Brankas

> Hi Brankas team,
>
> I'm preparing Coinoy, a private money planner for Indonesia. I'd like to test whether a user can grant read-only access to their personal e-wallet transaction history and then revoke that access.
>
> Could you confirm which Indonesian wallets currently support this, whether a private pilot is eligible, and how to request the current sandbox API documentation? I would also appreciate details on the hosted consent flow, transaction history limits, data retention, and pricing. The use case is reading the user's existing transaction history for reconciliation.
>
> Thank you.

## Pengaturan teknis setelah login

### BRIAPI

1. Di **My Apps**, siapkan aplikasi sandbox `Coinoy Sandbox` dengan produk **Bank Statement SNAP BI v2.1**. Tambahkan [public key Coinoy](coinoy-bri-sandbox-public.pem) di **Pengaturan Kunci SNAP**. Private key berada di penyimpanan terenkripsi untuk profil Windows yang membuatnya. [Autentikasi BRIAPI](https://developers.bri.co.id/en/snap-bi/apidocs-oauth-snap-bi) · [Kontrak Bank Statement](https://developers.bri.co.id/en/node/54255)
2. Pakai Client ID, Client Secret, Partner ID, Channel ID, rekening uji resmi, dan rentang tanggal uji dari aplikasi sandbox. Tes mencetak jumlah baris kredit dan debit. Raw response dan nomor rekening tidak dicetak. Jalankan dari repo di PowerShell.

```powershell
./scripts/partner-sandbox.ps1 -Action bri
```

3. Catat apakah token B2B dan Bank Statement diterima. Untuk bukti kontrak mutasi, pakai fixture BRI yang berisi sekurangnya satu kredit dan satu debit. Susun akses baca akun pengguna setelah penyedia mengonfirmasi alur consent dan pencabutannya.

### Xendit Test Mode

1. Saat pengujian sandbox dilanjutkan, siapkan secret key khusus pengujian dengan izin **Money-in Write** serta Business ID dan verification token webhook dari Test Mode. Pasang Business ID dan token ke staging dari terminal berkredensial Cloudflare. Untuk menerima webhook uji, ubah `COINOY_PARTNER_SANDBOX` menjadi `1` pada konfigurasi staging dan deploy Worker staging.

```powershell
./scripts/partner-sandbox.ps1 -Action xendit-webhook
```

2. Daftarkan `https://coinoy-staging-afi.pages.dev/api/partners/xendit/test-webhook` pada webhook **Payment Session – Completed** dan **Payment Session – Expired**. Uji penyimpanan URL dari dashboard setelah token terpasang. [Pengaturan pembayaran dan webhook](https://docs.xendit.co/docs/payments-integration-setup) · [Verifikasi pengirim](https://docs.xendit.co/docs/handling-webhooks)
3. Buat sesi dengan nilai tetap Rp15.000 dalam Test Mode. Buka tautan `dev.xen.to` yang dikembalikan dan jalankan simulasi sukses. Jalankan satu kasus expired juga. Cocokkan ID, referensi, dan status dari API Xendit dengan tanda terima webhook staging. Pakai referensi yang sudah dicetak untuk mencari sesi di dashboard jika pembuatan checkout terputus.

```powershell
./scripts/partner-sandbox.ps1 -Action checkout
./scripts/partner-sandbox.ps1 -Action checkout-status -Session <id-sesi> -Reference <referensi>
./scripts/partner-sandbox.ps1 -Action xendit-receipt -Session <id-sesi> -Reference <referensi>
```

4. Verifikasi pengiriman ulang webhook tetap menghasilkan satu bukti. Tanda terima ini khusus checkout uji dan disimpan di tabel staging sendiri. Koneksi wallet pribadi, payout, dan penerimaan dana riil masing-masing memerlukan produk serta persetujuan yang sesuai. [Payment Sessions](https://docs.xendit.co/docs/payment-sessions-overview/)

## Bukti dan status

- Tes lokal merekonstruksi tanda tangan BRI, menolak key Xendit di luar Test Mode, dan memeriksa otentikasi serta pengiriman ulang webhook. Jalankan `node --test test/partner-sandbox.test.js`.
- Uji dengan kredensial penyedia dimulai setelah dashboard dan data sandbox tersedia. UAT mitra memakai bukti panggilan sandbox dari penyedia.
- Form BRIAPI-01 yang ditautkan BRI mencantumkan pusat data dan pusat pemulihan di Indonesia. Pada pemeriksaan staging, D1 melaporkan APAC/NRT. Gunakan rekening uji untuk jalur BRI ini. Bila persyaratan lokasi tersebut berlaku untuk kontrak Bank Statement Coinoy, siapkan penyimpanan, pemrosesan, dan pemulihan data BRI di Indonesia sebelum menerima mutasi asli. Minta BRI mengonfirmasi cakupannya sebelum menandatangani. [Form BRIAPI-01, halaman 5](https://drive.google.com/file/d/1G8GKETvjTIIXeIC21w20eAjaQzVWD-gF/view) · [Lokasi data Cloudflare D1](https://developers.cloudflare.com/d1/configuration/data-location/)
- Workbook atau CSV yang sudah didukung Coinoy tetap bisa dipakai untuk rekonsiliasi dari file ekspor selama menunggu kontrak akses rekening dan dompet.
