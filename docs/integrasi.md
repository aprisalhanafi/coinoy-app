# Integrasi Coinoy

## Tersedia di aplikasi

| Kebutuhan | Alur | Data dan izin |
| --- | --- | --- |
| Catat notifikasi BCA | Integrasi → Notifikasi BCA | Notifikasi HP memerlukan aplikasi penerus dan izin di Android. Email myBCA memakai penerusan khusus transaksi saat alamat masuk siap. |
| Masukkan histori bank dan dompet | Integrasi → Impor transaksi CSV | Pengguna memilih file dan meninjau pemetaan kolom serta transaksi baru. |
| Pindahkan rencana dari spreadsheet | Integrasi → Impor atau ekspor rencana | Pengguna memilih file Excel atau CSV dan meninjau perubahan sebelum menyimpan. |
| Pakai kurs dan hubungkan alat lain | Integrasi → Kurs dan izin data | Kurs referensi Bank Indonesia dan kunci baca dengan cakupan terbatas yang bisa dicabut. |

Alamat email mengidentifikasi inbox penerima myBCA. Aksesnya tetap diberikan dari inbox tersebut. Alur awal memakai satu alamat Coinoy per akun, persetujuan penerusan, dan filter pesan transaksi. Gmail dapat meminta verifikasi alamat tujuan. Gmail API dapat mengotomatisasi sebagian langkah, dengan verifikasi Google untuk cakupan membaca pesan atau pengaturan penerusan. Untuk data terbatas yang melewati server, cek persyaratan penilaian keamanan. [Notifikasi myBCA](https://www.bca.co.id/id/informasi/edukatips/2026/04/15/09/53/mudahnya-mengatur-notifikasi-transaksi-email-di-mybca) · [Penerusan Gmail](https://support.google.com/mail/answer/10957) · [Cakupan Gmail API](https://developers.google.com/workspace/gmail/api/auth/scopes)

## Kandidat integrasi

| Urutan | Solusi | Aktivasi dan dependensi |
| --- | --- | --- |
| 1 | Notifikasi dari bank atau dompet tambahan | Setelah alamat masuk aktif, pilih penyedia dan izinkan penerusan. Verifikasi format tiap penyedia terhadap contoh dan mutasi sebelum mengaktifkan pencatatan otomatis. |
| 2 | Google Sheets untuk impor atau ekspor terpilih | Masuk Google dan pilih satu file dengan Google Picker. Gunakan izin `drive.file` yang memberi akses ke file terpilih. Pertahankan pratinjau dan pemeriksaan duplikat. [Google Picker](https://developers.google.com/workspace/drive/picker/guides/overview) |
| 3 | Kalender tagihan dan gajian | Mulai dari ekspor kalender. Sambungan Google Calendar dapat memakai kalender terpisah yang dibuat Coinoy. [Cakupan Calendar](https://developers.google.com/workspace/calendar/api/auth) |
| 4 | Struk dan dokumen dari perangkat | Gunakan impor dan OCR yang sudah ada. Tambahkan penerimaan berkas dari menu Berbagi di perangkat yang mendukung, dengan pemeriksaan pengguna sebelum mencatat. |
| 5 | Coinoy sebagai sumber MCP untuk asisten | Pengguna masuk ke Coinoy lalu memilih ringkasan yang boleh dibaca. Mulai dari ringkasan tanpa hak tulis. Koneksi ke sumber bank atau Gmail tetap mengikuti izin penyedia asal. [Otorisasi MCP](https://modelcontextprotocol.io/specification/latest/basic/authorization) |
| 6 | Akses bank melalui mitra Open API | Setelah penerbit dan kontrak tersedia, pengguna mengizinkan akses di penyedia. Bedakan mutasi rekening, saldo, dan akses pembayaran. [SNAP Bank Indonesia](https://www.bi.go.id/id/layanan/standar/snap/default.aspx) |

Daftar ini mencatat kandidat pengembangan. Cek data yang tersedia dan tindakan yang diizinkan sebelum menampilkan fitur sambungan.
