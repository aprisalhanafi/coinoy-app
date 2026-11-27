# Notifikasi BCA di Coinoy

Di Coinoy, buka **Lainnya → Integrasi → Notifikasi BCA**. Pilih Android atau Email myBCA. Coinoy memilih rekening BCA yang sudah tercatat jika hanya ada satu. Kalau belum ada, **Siapkan rekening BCA** membuka formulir dengan isian nama dan mata uang siap pakai. Setelah tersimpan, kamu kembali ke sambungan BCA.

Coinoy mulai dengan **Tinjau dulu**. Pilihan **Catat otomatis** tersedia setelah kamu puas dengan kiriman awal. Tinjauan menampung perpindahan uang, kemungkinan duplikat, atau data yang belum jelas. Transaksi yang disimpan masuk ke riwayat, saldo, dan laporan. Riwayat menunjukkan sumber dan jam WIB.

## Ponsel Android

1. Ikuti pengaturan **m-Admin → Atur Notifikasi Transaksi** di BCA mobile. Periksa apakah notifikasi berisi detail transaksi di panel Android. Jika detail hanya terlihat saat membuka aplikasi BCA, jalur ini belum bisa mengirimkannya. [Panduan BCA mobile](https://www.bca.co.id/id/informasi/edukatips/2026/06/19/14/11/langkah-mudah-mengatur-notifikasi-di-bca-mobile)
2. Di MacroDroid atau Tasker, berikan akses notifikasi dengan sadar. Pilih pemicu khusus aplikasi bank dan filter transaksi selesai yang memuat nominal. Kecualikan OTP, kode akses, dan verifikasi. Untuk iPhone, gunakan jalur email saat tersedia. [Akses notifikasi Android](https://developer.android.com/reference/android/service/notification/NotificationListenerService) · [Pemicu Shortcuts Apple](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios)
3. Pilih **Siapkan sambungan Android**. Coinoy membuat sambungan dan menyiapkan URL serta header yang bisa disalin. Di MacroDroid atau Tasker, pilih **HTTP Request (POST)**, salin nilai yang ditampilkan, lalu pakai teks notifikasi sebagai isi. Jika judul menjelaskan jenis transaksi, masukkan di baris pertama. Nama paket BCA mobile adalah `com.bca` dan paket myBCA adalah `com.bca.mybca.omni.android`. [BCA mobile](https://play.google.com/store/apps/details?id=com.bca) · [myBCA](https://play.google.com/store/apps/details?id=com.bca.mybca.omni.android)

Integrasi JSON juga menerima `source: "ANDROID_PUSH"`, `app_package`, `title`, `body`, `received_at` (ISO 8601 dengan zona waktu) dan `event_id` opsional yang stabil pada pengiriman ulang. Jika `received_at` kosong, Worker memakai jam kedatangan. Status kiriman terakhir tampil di Coinoy setelah jalur menerima pesan yang dapat dicatat atau ditinjau. **Uji format notifikasi** memeriksa contoh tanpa mengubah riwayat.

## Email myBCA

Aktifkan **Pengaturan → Personalisasi → Notifikasi → Email** setelah myBCA tersedia. Mulai dari email transaksi yang benar-benar diterima pada akun tersebut. Cakupan notifikasi mengikuti aturan BCA, sehingga riwayat perlu dicocokkan sesekali dengan mutasi bank. [Panduan email transaksi myBCA](https://www.bca.co.id/id/informasi/edukatips/2026/04/15/09/53/mudahnya-mengatur-notifikasi-transaksi-email-di-mybca)

Jika alamat langsung tersedia, pilih **Buat alamat penerusan**. Coinoy menampilkan alamat yang sama saat pengaturan dibuka lagi. Tambahkan alamat itu di Gmail. Coinoy menampilkan tautan verifikasi Gmail yang valid maksimal 30 menit. Setelah menyetujui verifikasi, buat filter khusus email transaksi BCA. [Penerusan terfilter di Gmail](https://support.google.com/mail/answer/10957)

Untuk pengelola infrastruktur, ada dua cara memberi sambungan masuk ke Coinoy.

- **Cloudflare Email Routing.** Setelah fitur routing aktif untuk zona, buat subdomain khusus lingkungan yang dipilih. Arahkan alamat dasar `notifikasi@<subdomain>` ke Worker lingkungan itu, aktifkan plus addressing, lalu isi `COINOY_BCA_INBOX` dengan alamat dasar. Coinoy akan menerbitkan alamat unik `notifikasi+<alias>@<subdomain>`. Jika penerusan mengubah pengirim dan verifikasi BCA gagal, gunakan relay terverifikasi. [Routing subdomain](https://developers.cloudflare.com/email-service/configuration/subdomains/) · [Plus addressing](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/) · [Otentikasi Email Worker](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/)
- **Relay terverifikasi.** Relay memvalidasi pengiriman dari penyedia, memverifikasi pengirim asli BCA, lalu mengirim HTTP POST ke `/api/webhooks/bca-email` dengan `Authorization: Bearer <kunci email>` dan JSON `{from, subject, text, html, date, message_id}`. Isi `text` atau `html`. Bentuk JSON Mailgun seperti `body-plain` dan `body-html` juga bisa dinormalisasi. Untuk Resend, ambil isi email dari Receiving API sebelum memanggil endpoint Coinoy. [Resend Receiving](https://resend.com/docs/dashboard/receiving/introduction)

Setiap kunci hanya berlaku untuk satu akun Coinoy dan satu jalur. Buat ulang atau putuskan jalur dari layar yang sama. Kunci lama langsung kehilangan akses untuk kiriman berikutnya. Driver perlu menyimpan kunci dengan aman dan mencoba ulang gangguan sementara, termasuk HTTP `429` setelah jeda yang diberikan.

## Pencocokan dan penyimpanan

- Referensi bank dan identitas pengiriman mendeteksi duplikat persis dalam rekening tujuan. Pencocokan antarjalur memakai jumlah, arah, pihak, metode, dan waktu bank. Jendela kandidat lima menit, dengan penggabungan otomatis hanya untuk kandidat tunggal dengan waktu bank paling jauh 30 detik pada hari yang sama. Kandidat yang meragukan masuk ke tinjauan.
- Data kedua jalur ditambahkan ke transaksi yang sama. Referensi dan detail sumber disimpan terpisah dari kategori yang pengguna ubah. Saldo, riwayat, dan laporan memakai transaksi yang sudah dicatat. Perpindahan antarrekening yang dicatat lewat tinjauan dikeluarkan dari total belanja.
- Ledger pribadi menyimpan data transaksi hasil ekstraksi secara terenkripsi. Parser mengabaikan pesan akses, verifikasi, dan transaksi gagal. Kerusakan format hanya menyimpan alasan dan waktu penerimaan. Isi mentah, lampiran, dan data notifikasi tidak diteruskan ke model AI.
- Ledger saat ini menampung sampai 1.200 transaksi per akun Coinoy. Jumlah dengan pecahan rupiah tampil di tinjauan karena Harian memakai rupiah bulat. Pada hari saldo awal, transaksi yang terjadi sebelum pengaturan ditahan untuk dicocokkan dengan saldo itu.

## Uji dan rilis

- `node --test test/bca-notifications.test.js` menguji contoh gaji, QRIS, dan penggabungan Android/email, termasuk pengiriman bersamaan serta pemeriksaan autentikasi email MIME.
- Lingkungan yang merilis alur ini perlu migrasi `0014_bca_notifications.sql` sampai `0016_bca_forwarding_setup.sql`. Staging dan produksi memakai database dan kunci jalur terpisah.
- Per 27 November 2026, Cloudflare meminta penambahan MX dan TXT di `coinoy.id` sebelum membuka pengaturan routing subdomain. Alamat langsung staging belum dipasang. Penerusan dan penggabungan diuji dengan data contoh. Pengiriman asli menunggu pengaturan di perangkat Android atau myBCA pemilik.
