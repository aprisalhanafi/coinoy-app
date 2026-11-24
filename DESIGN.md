# Desain Coinoy

## Arah

Coinoy membantu orang melihat posisi uang, mencatat kejadian, dan mengecek rencana sebelum mengambil keputusan. Tipografinya editorial. Navigasinya memakai nama yang orang cari sehari-hari.

## Tata letak

- Desktop memakai bar aplikasi di atas dengan lima bagian, pencarian fitur, dan pengaturan. Halaman detail menampilkan jalur ke halaman yang menaunginya.
- Ponsel memakai lima tujuan yang sama di bawah. Halaman detail menampilkan tombol kembali ke induknya di bar atas.
- Beranda memakai satu alur baca. Setelah posisi uang, aksi cepat membuka form secara langsung. Kategori membuka kelompok fitur terkait, lalu tiap fitur punya layar sendiri. Saran, progres, dan angka rinci ada di bawah menu.
- Transaksi membuka riwayat. Anggaran membuka gambaran rencana. Simulasi memisahkan dampak bulanan, pembelian pada tanggal tertentu, dan cicilan.
- Halaman pengaturan, arsip, fitur tambahan, dan contoh terkumpul di Lainnya. Pencarian menemukan tujuan berdasarkan nama maupun istilah sehari-hari.

## Sistem visual

- Kanvas netral hangat, permukaan terang, teks grafit, dan aksen biru Coinoy. Bidang biru tua menampilkan posisi uang bulan ini. Token ada di `src/styles.css`.
- Newsreader untuk judul dan nominal utama. DM Sans untuk teks dan input. Manrope untuk merek serta angka dan label penunjang.
- Jarak mengikuti kelipatan 4 piksel. Gunakan garis tipis untuk mengelompokkan informasi. Isi fungsi utama menentukan bentuk halaman.
- Aksi primer memakai warna solid dengan label kerja yang spesifik. Tautan navigasi memakai label singkat, ikon pendamping, dan tanda aktif.
- Setiap input punya label, fokus yang terlihat, serta keadaan kosong, memuat, gagal, dan berhasil saat relevan. Transisi singkat mengikuti preferensi pengurangan gerak.
