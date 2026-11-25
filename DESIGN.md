# Desain Coinoy

## Arah

Coinoy membantu orang melihat posisi uang, mencatat kejadian, dan mengecek rencana sebelum mengambil keputusan. Tipografinya editorial. Navigasinya memakai nama yang orang cari sehari-hari.

## Tata letak

- Desktop memakai bar aplikasi di atas dengan lima bagian, pencarian fitur, dan pengaturan. Ponsel memakai lima tujuan yang sama di tab bawah. Pilih Beranda untuk pulang dan pilih lagi saat di Beranda untuk kembali ke atas.
- Kembali membuka halaman sebelumnya di Coinoy dan memulihkan posisi gulir. Tautan langsung memakai menu induk sebagai tujuan Kembali. Desktop juga menampilkan jalur kategori.
- Beranda memakai satu alur baca. Setelah posisi uang, aksi cepat membuka form secara langsung. Kategori membuka kelompok fitur terkait, lalu tiap fitur punya layar sendiri. Saran, progres, dan angka rinci ada di bawah menu.
- Transaksi membuka riwayat. Anggaran membuka gambaran rencana. Simulasi memisahkan dampak bulanan, pembelian pada tanggal tertentu, dan cicilan.
- Halaman pengaturan, arsip, fitur tambahan, dan contoh terkumpul di Lainnya. Pencarian menemukan tujuan berdasarkan nama maupun istilah sehari-hari.

## Sistem visual

- Kanvas netral hangat, permukaan terang, teks grafit, dan aksen biru Coinoy. Bidang biru tua menampilkan posisi uang bulan ini. Token ada di `src/styles.css`.
- Newsreader untuk judul dan nominal utama. DM Sans untuk teks dan input. Manrope untuk merek serta angka dan label penunjang.
- Jarak mengikuti kelipatan 4 piksel. Gunakan garis tipis untuk mengelompokkan informasi. Isi fungsi utama menentukan bentuk halaman.
- Aksi primer memakai warna solid dengan label kerja yang spesifik. Tautan navigasi memakai label singkat, ikon pendamping, dan tanda aktif.
- Setelah penyimpanan transaksi, anggaran, atau saldo berhasil, layar menampilkan konfirmasi dan tautan ke langkah berikutnya. Setelah menyimpan transaksi, pengguna juga bisa memilih untuk mencatat transaksi lain.
- Skenario pembelian memakai tiga langkah yang terlihat. Sumber dan angka diperiksa sebelum hasil perbandingan. Konfirmasi penyimpanan tetap berada di layar hasil.
- Progres dokumen tampil sebagai status singkat dengan tautan kembali ke pekerjaan saat pengguna pindah halaman. Transisi pilih penawaran ke detail mempertahankan tombol Kembali, fokus, dan pengaturan pengurangan gerak.
- Setiap input punya label, fokus yang terlihat, serta keadaan kosong, memuat, gagal, dan berhasil saat relevan. Transisi singkat mengikuti preferensi pengurangan gerak.
