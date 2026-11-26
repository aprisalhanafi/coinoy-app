# Desain Coinoy

## Arah

Coinoy membantu orang melihat posisi uang, mencatat kejadian, dan mengecek rencana sebelum mengambil keputusan. Tipografinya editorial. Navigasinya memakai nama yang orang cari sehari-hari.

## Tata letak

- Desktop memakai bar aplikasi di atas dengan lima bagian, pencarian fitur, dan pengaturan. Ponsel memakai lima tujuan yang sama di tab bawah. Pilih Beranda untuk pulang dan pilih lagi saat di Beranda untuk kembali ke atas.
- Kembali membuka halaman sebelumnya di Coinoy dan memulihkan posisi gulir. Tautan langsung memakai menu induk sebagai tujuan Kembali. Desktop juga menampilkan jalur kategori.
- Beranda memakai satu alur baca. Setelah posisi uang, aksi cepat membuka form secara langsung. Kategori membuka kelompok fitur terkait, lalu tiap fitur punya layar sendiri. Saran, progres, dan angka rinci ada di bawah menu.
- Transaksi membuka riwayat. Anggaran membuka gambaran rencana. Simulasi memisahkan dampak bulanan, pembelian pada tanggal tertentu, dan cicilan.
- Halaman pengaturan, arsip, fitur tambahan, dan contoh terkumpul di Lainnya. Pencarian menemukan tujuan berdasarkan nama maupun istilah sehari-hari.

## Mulai dari pertanyaan pengguna

- Setiap halaman dan kartu dibuka dengan pertanyaan yang dijawabnya ("Sisa uangku tiap bulan berapa?", "Bisa nggak aku…?", "Cukup sampai gajian?"). Jawabannya langsung tampil sebagai angka atau kalimat, lalu rinciannya.
- Jawaban utama Beranda tampil di kartu biru dengan angka besar dan visual (bar pembagian), bukan hanya sebagai judul teks. Jangan menulis "aman" kalau angkanya nol, datanya belum ada, atau belum ada uang yang disetor.
- Menu kategori ditulis sebagai pertanyaan; nama fitur menjadi subjudul.
- Tampilan menyesuaikan mode pakai (Uang saku, Penghasilan sendiri, Rumah tangga). Mode dipilih dari sumber uang utama dan mengubah patokan, langkah awal, urutan menu, dan aksi cepat. Fitur lanjutan disembunyikan dulu untuk mode sederhana, bukan dihapus. Penjelasan tiap mode ada di dialog, bukan di Beranda.
- Patokan selalu bisa diatur sendiri. Rekomendasi bawaan disertai alasannya.
- Satu pusat perhatian per layar. Hanya satu kartu biru (jawaban utama); kartu lain terang. Tiap kartu cukup satu angka besar, satu kalimat, dan satu visual. Rincian dipindah ke kartu atau halaman lain.
- Dialog berupa sheet: sudut besar, latar blur, footer tetap untuk aksi, dan scrollbar yang tidak mencolok. Di ponsel, dialog muncul sebagai bottom sheet.
- Kalau orang bingung harus ke mana, ada Bantuan: tulis atau ucapkan apa yang mau dilakukan, lalu Coinoy menunjukkan langkah dan halamannya.

## Form: isi yang penting dulu

Coinoy menggantikan spreadsheet, jadi orang cukup mengisi sedikit dan sisanya dihitung otomatis.

- Tampilkan hanya isian yang dibutuhkan kebanyakan orang. Untuk transaksi: jumlah, untuk apa, dan tanggal. Untuk rekening: nama dan saldo sekarang.
- Pilihan tambahan masuk ke `Extras` ("Pilihan lain (boleh dilewati)") di `src/ui.jsx`. Deskripsinya menyebut isinya dengan kata sehari-hari.
- Isi otomatis apa yang bisa ditebak: jenis rekening dari namanya, kategori dari keterangan, tanggal hari ini, rekening kalau cuma punya satu, dan tanggal saldo saat saldo diubah. Tebakan itu ditampilkan sebagai catatan kecil, bukan isian.
- Pilihan yang dipakai di setiap entri (keluar/masuk/pindah, sekali/tiap bulan, cara bagi) memakai `ChoicePills`, bukan dropdown.
- Tanggal memakai `DatePicker` (`src/date-picker.jsx`). Isinya: tombol cepat (Hari ini, Kemarin, Besok), kotak tanggal besar, lembar bawah di ponsel, dan navigasi keyboard. Jangan pakai `<input type="date">`.
- Pakai kata sehari-hari, bukan istilah ekonomi. Contohnya transaksi (bukan mutasi), pemakaian (bukan realisasi), perkiraan (bukan proyeksi), jumlah (bukan nominal), belum selesai (bukan pending), dan uang harian (bukan kas operasional). Label sebaiknya berupa pertanyaan, misalnya "Untuk apa?" atau "Siapa yang bayar?".
- Nilai yang tersimpan sebagai data (misalnya jenis dokumen `Mutasi`) tidak diganti. Yang diganti cukup label tampilannya.

## Sistem visual

- Kanvas netral hangat, permukaan terang, teks grafit, dan aksen biru Coinoy. Bidang biru tua menampilkan posisi uang bulan ini. Token ada di `src/styles.css`.
- Newsreader untuk judul dan nominal utama, termasuk angka di kotak isian jumlah utama (`.amount-hero`). DM Sans untuk teks dan input lain. Manrope untuk merek serta angka dan label penunjang.
- Jarak mengikuti kelipatan 4 piksel. Gunakan garis tipis untuk mengelompokkan informasi. Isi fungsi utama menentukan bentuk halaman.
- Aksi primer memakai warna solid dengan label kerja yang spesifik. Tautan navigasi memakai label singkat, ikon pendamping, dan tanda aktif.
- Biru pekat menandai angka utama, aksi utama, dan pilihan aktif. Panduan, catatan, dan kelompok aksi menggunakan permukaan netral dengan pemisah tipis. Status keuangan dan kepemilikan data tetap ditandai dengan label serta warna pada ikon atau penanda kecil.
- Di Bantuan, langkah utama menjadi bagian dari sheet dengan daftar bernomor. Saran lain tampil sebagai baris yang bisa dibuka. Setelah hasil muncul, tombol menuju langkah berikutnya menjadi aksi utama sheet.
- Setelah penyimpanan transaksi, anggaran, atau saldo berhasil, layar menampilkan konfirmasi dan tautan ke langkah berikutnya. Setelah menyimpan transaksi, pengguna juga bisa memilih untuk mencatat transaksi lain.
- Skenario pembelian memakai tiga langkah yang terlihat. Sumber dan angka diperiksa sebelum hasil perbandingan. Konfirmasi penyimpanan tetap berada di layar hasil.
- Progres dokumen tampil sebagai status singkat dengan tautan kembali ke pekerjaan saat pengguna pindah halaman. Transisi pilih penawaran ke detail mempertahankan tombol Kembali, fokus, dan pengaturan pengurangan gerak.
- Setiap input punya label, fokus yang terlihat, serta keadaan kosong, memuat, gagal, dan berhasil saat relevan. Transisi singkat mengikuti preferensi pengurangan gerak.
- Pesan muncul dekat isian atau tindakan yang bermasalah. Isian yang bisa dikoreksi memakai keterangan pendek tepat di bawahnya. Saat suatu bagian gagal dimuat, tampilkan alasan dan satu langkah pemulihan pada permukaan yang sama, dengan garis pemisah tipis bila perlu.
