# Rotasi dan cadangan kunci

Semua data keuangan di D1 dienkripsi dengan kunci turunan dari rahasia Worker `VAULT_KEY`. Hash pencarian akun, perangkat, dan sesi (HMAC) juga diturunkan dari rahasia yang sama. Dokumen ini menjelaskan cara menyimpan cadangan rahasia itu dan cara menggantinya tanpa memutus akun.

Prosedur ini dijalankan oleh **pemilik**. Agen tidak boleh membaca, mencetak, atau menyalin nilai rahasia.

## Cadangan

- Simpan salinan `VAULT_KEY` (dan `IDENTITY_KEY` kalau sudah dipakai) di pengelola kata sandi, di luar laptop dan di luar Cloudflare.
- Tanpa salinan ini, data di D1 tidak bisa dibaca lagi kalau rahasia di Cloudflare terhapus.
- Pengguna juga bisa menyimpan salinan sendiri lewat **Pengaturan → Cadangan data → Unduh semua data**.

## Variabel yang dibaca Worker

Semua variabel di bawah diatur sebagai secret, bukan var biasa.

- **`VAULT_KEY`** (wajib): kunci untuk mengenkripsi semua penulisan baru.
- **`IDENTITY_KEY`** (opsional): sumber hash pencarian akun dan perangkat. Kalau kosong, hash diturunkan dari `VAULT_KEY` seperti sebelumnya.
- **`VAULT_KEY_PREVIOUS`** (opsional): kunci lama yang masih dipakai untuk membuka baris yang belum ditulis ulang.

Kodenya ada di `vaultKeys` dan `workerKeys` di `worker/crypto.js`. Tesnya ada di `test/foundation.test.js`.

## Mengganti kunci

1. Buat rahasia baru: 32 byte acak dalam base64url tanpa padding, jadi 43 karakter.
2. Di dashboard Cloudflare, Worker `ruang-dana`, bagian Settings → Variables and Secrets:
   - Isi `IDENTITY_KEY` dengan nilai `VAULT_KEY` yang **sekarang**. Ini menjaga semua akun dan sesi tetap dikenali.
   - Isi `VAULT_KEY_PREVIOUS` dengan nilai `VAULT_KEY` yang sekarang juga.
   - Ganti `VAULT_KEY` dengan rahasia baru.
3. Uji di staging dulu dengan langkah yang sama, lalu cek bahwa login dan Beranda jalan.
4. Sejak saat itu, setiap baris yang ditulis ulang dienkripsi dengan kunci baru. Baris yang tidak pernah ditulis lagi tetap memakai kunci lama.

## Batas yang perlu diketahui

- **`VAULT_KEY_PREVIOUS` belum boleh dihapus.** Baris lama, misalnya rencana yang tidak pernah diubah lagi, masih membutuhkannya. Untuk membuangnya perlu sapuan enkripsi ulang ke semua tabel. Sapuan ini belum dibuat.
- **Kalau kunci bocor**, rotasi ini melindungi data yang ditulis setelahnya. Baris yang belum ditulis ulang masih terbuka bagi orang yang memegang kunci lama dan salinan basis data, sampai sapuan enkripsi ulang dijalankan.
- `IDENTITY_KEY` sengaja tetap memakai rahasia lama supaya akun tidak terputus. Hash pencarian bukan data keuangan, tetapi menggantinya berarti memigrasi semua hash akun. Itu pekerjaan terpisah.
