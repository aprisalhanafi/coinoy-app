# Roadmap Coinoy

## Alur keputusan keuangan

**Status** Menunggu permintaan pengembangan. Mulai saat Afi meminta melanjutkan alur keputusan Coinoy atau memilih salah satu bagian di bawah. [Issue #2](https://github.com/aprisalhanafi/coinoy-app/issues/2)

### 1. Bandingkan pilihan dari penawaran

Mulai dari **Simulasi → Bandingkan penawaran**. Pengguna bisa membuka penawaran tersimpan, unggah screenshot atau PDF, atau memasukkan angka sendiri.

- Tampilkan DP, cicilan, tenor, dan biaya awal sebagai isian yang bisa diperiksa. Tautkan kutipan atau halaman sumber bila tersedia. Tandai angka yang meragukan atau belum terisi sebelum menjalankan hitungan yang membutuhkannya.
- Untuk contoh mobil listrik, bandingkan ambil sekarang, tunda tiga bulan, dan ubah DP. Pengguna bisa mengedit tanggal dan nominal sambil melihat perubahan ruang tabungan bulanan, proyeksi saldo kas, dan bulan pencapaian tujuan yang dipilih.
- Pakai pembaca dokumen, pembanding penawaran, hitungan kalender kas, dan proyeksi tujuan yang sudah ada. AI dapat menyiapkan draf isian dan memilih tampilan yang sesuai. Angka hasil memakai rumus Coinoy dan menampilkan asumsi yang dipakai.
- **Simpan skenario** mencatat pilihan, sumber angka, versi asumsi, dan hasil perbandingan di ruang yang sedang dibuka. Pengguna bisa membuka ulang skenario yang sama.

### 2. Tinjau ulang saat rencana berubah

Bandingkan hasil terakhir yang disimpan dengan rencana terbaru. Tampilkan satu kartu tindakan di Beranda saat perubahan angka mengubah status keputusan, melewati batas yang ditentukan pengguna, atau menggeser target yang dipilih. Tunjukkan angka sebelum dan sesudah serta penyebab yang teridentifikasi.

Tombol **Bandingkan ulang** membuka skenario dan opsi yang sama dengan hitungan terkini. Pengguna meninjau selisih, lalu memilih apakah ingin menyimpan versi baru.

### Kriteria uji

- Satu alur dari penawaran sampai hasil tersimpan bisa dijalankan di HP dan desktop. Tombol Kembali mengembalikan pengguna ke konteks asal.
- Sumber yang kurang lengkap, data kas yang belum siap, dan skenario yang sudah tersimpan memiliki status dan langkah berikutnya yang jelas. Perubahan skenario terlihat sebelum konfirmasi penyimpanan.
- Uji dengan data contoh di staging. Periksa bahwa perubahan yang relevan menampilkan kartu dengan tautan ke skenario yang benar, dan hitungan sesuai dengan hasil kalkulator Coinoy untuk input yang sama.
