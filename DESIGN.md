# Desain Coinoy

## Arah

Coinoy membantu orang melihat posisi uang, mencatat kejadian, dan mengecek rencana sebelum mengambil keputusan. Tipografinya editorial. Navigasinya memakai nama yang orang cari sehari-hari.

## Tata letak

- Desktop memakai bar aplikasi di atas dengan lima bagian, pencarian fitur, dan pengaturan. Ponsel memakai lima tujuan yang sama di tab bawah. Pilih Beranda untuk pulang dan pilih lagi saat di Beranda untuk kembali ke atas.
- Kembali membuka halaman sebelumnya di Coinoy dan memulihkan posisi gulir. Tautan langsung memakai menu induk sebagai tujuan Kembali. Desktop juga menampilkan jalur kategori.
- Beranda memakai satu alur baca. Aksi cepat membuka form secara langsung. Kategori membuka kelompok fitur terkait, lalu tiap fitur punya layar sendiri.
- Sisa bulanan, kas sampai gajian, progres tujuan, dan cek tujuan cepat bisa dibaca langsung di Beranda. Pilihan mode pakai boleh dilewati. Kategori membuka pekerjaan yang butuh rincian lebih dalam.
- Di desktop, Beranda punya tiga kolom. Lengkapi rencana dan panel rincian paling kiri, kartu bulanan di tengah, Aksi cepat dan Mau cek apa di kanan. Di layar kecil, progres dan rincian mengikuti kartu bulanan. Progres dasar mencakup pemasukan, pengeluaran, saldo kas, dan dana darurat.
- Di kolom utama Beranda, tindakan yang sesuai dengan data mengikuti ringkasan bulanan. Uji belanja satu kali, biaya bulanan, atau setoran rutin di tempat yang sama. Hasil menunjukkan nominal atau tanggal yang bisa dicoba.
- Transaksi membuka riwayat. Anggaran membuka gambaran rencana. Simulasi memisahkan dampak bulanan, pembelian pada tanggal tertentu, dan cicilan.
- Halaman pengaturan, arsip, fitur tambahan, dan contoh terkumpul di Lainnya. Pencarian menemukan tujuan berdasarkan nama maupun istilah sehari-hari.
- Integrasi membuka satu layar per sumber, dengan aktivasi, rekening tujuan, status kiriman, dan pemulihan di tempat yang sama. Pengaturan lanjutan dan uji format boleh dibuka saat perlu.
- Ruang bersama dibuka dari Anggaran dan bisa dicari dari Lainnya. Rencana bersama, Ringkasan gabungan, dan Izin berbagi mengikuti tugas masing-masing. Anggaran pribadi tetap dibuka dari akun sendiri.
- Lonceng di bar aplikasi menampilkan jumlah notifikasi bank yang menunggu keputusan dan membuka halaman Notifikasi. Halaman itu memisahkan yang perlu ditinjau dari yang belum terbaca, dan setiap kartu punya aksi Tinjau, Simpan, dan Abaikan di tempat. Jenis, kategori, dan pindah ke rekening sendiri sudah disarankan sejak awal, dan "Terima semua" mencatat yang sarannya cukup jelas setelah satu konfirmasi. Arah uang terlihat sekilas dari kotak ikon panah di awal kartu (hijau untuk masuk, merah untuk keluar, biru untuk pindah rekening), lalu dari nominal yang memakai warna sama, tanda + atau −, dan kata "Uang masuk" atau "Uang keluar". Kategori tampil sebagai teks di baris keterangan, bukan label pil.
- Di bawah kartu biru Beranda ada kartu terang "Uang masuk dan keluar bulan ini" dari transaksi tercatat. Angkanya disusun seperti rekening koran (baris masuk, keluar, pindah, lalu garis dan hasilnya), diikuti grafik saldo per hari yang bisa dibaca sendiri: tiga angka acuan (awal bulan, terendah, sekarang), sumbu nominal ringkas, tanggal per minggu, strip masuk/keluar per hari dengan skala sendiri, dan tooltip. Pilihan Semua rekening atau satu rekening memakai pil yang sama dengan halaman Transaksi untuk sampai tiga rekening; lebih dari itu menjadi satu pemilih yang menampilkan saldo tiap rekening. Di tampilan gabungan, pindah antar rekening sendiri tidak dihitung; di satu rekening, pindah tampil sebagai baris tersendiri dan angka terakhirnya adalah perubahan saldo.
- Kartu "Idealnya dibagi berapa?" dibuka dengan saran sebagai kalimat jawaban. Tiap pos berupa satu baris: nama, nominal, dan persen; bar tipis dengan penanda batas; lalu satu keterangan singkat. Dana darurat dan cicilan berupa baris biasa, bukan kotak.
- Avatar di bar aplikasi membuka Pengaturan. Foto dan nama ada di Profil. Bahasa, halaman awal, perangkat, dan data punya tujuan masing-masing supaya pengaturan mudah dipindai dari ponsel.

## Mulai dari pertanyaan pengguna

- Setiap halaman dan kartu dibuka dengan pertanyaan yang dijawabnya ("Sisa uangku tiap bulan berapa?", "Bisa nggak aku…?", "Cukup sampai gajian?"). Jawabannya langsung tampil sebagai angka atau kalimat, lalu rinciannya.
- Jawaban utama Beranda tampil di kartu biru dengan angka besar dan visual (bar pembagian), bukan hanya sebagai judul teks. Jangan menulis "aman" kalau angkanya nol, datanya belum ada, atau belum ada uang yang disetor.
- Menu kategori ditulis sebagai pertanyaan; nama fitur menjadi subjudul.
- Tampilan menyesuaikan mode pakai (Uang saku, Penghasilan sendiri, Rumah tangga). Mode dipilih dari sumber uang utama dan mengubah patokan, langkah awal, urutan menu, dan aksi cepat. Fitur lanjutan disembunyikan dulu untuk mode sederhana, bukan dihapus. Penjelasan tiap mode ada di dialog, bukan di Beranda.
- Patokan selalu bisa diatur sendiri. Rekomendasi bawaan disertai alasannya.
- Satu pusat perhatian per layar. Hanya satu kartu biru (jawaban utama); kartu lain terang. Tiap kartu cukup satu angka besar, satu kalimat, dan satu visual. Rincian dipindah ke kartu atau halaman lain.
- Dialog berupa sheet: sudut besar, latar blur, footer tetap untuk aksi, dan scrollbar yang tidak mencolok. Di ponsel, dialog muncul sebagai bottom sheet.
- Kalau orang bingung harus ke mana, ada Bantuan: tulis atau ucapkan apa yang mau dilakukan, lalu Coinoy menunjukkan langkah dan halamannya.
- Asisten Coinoy adalah satu percakapan yang bisa dibuka dari Beranda, Simulasi, Transaksi, Anggaran, Grafik, dan Bantuan. Pintu masuk memberi contoh pesan yang bisa diedit dan tetap memakai percakapan akun yang sedang aktif. Jawab pertanyaan dulu dengan dasar yang bisa diperiksa atau skenario bersyarat, lalu tanya satu hal yang paling mengubah keputusan. Hasil hitungan dan draf perubahan bisa ditinjau dari jawaban. Dikte mendeteksi bahasa dan menaruh transkrip di kotak pesan sebelum dikirim.
- Di Anggaran vs kenyataan, satu pos memuat nama, batang penggunaan, anggaran, pengeluaran tercatat, dan sisa atau kelebihan dalam satu kelompok. Nilai tetap terbaca tanpa warna dan tersedia dalam tampilan tabel.

## Form: isi yang penting dulu

Coinoy menggantikan spreadsheet, jadi orang cukup mengisi sedikit dan sisanya dihitung otomatis.

- Tampilkan hanya isian yang dibutuhkan kebanyakan orang. Untuk transaksi: jumlah, untuk apa, dan tanggal. Untuk rekening: nama dan saldo sekarang.
- Pilihan tambahan masuk ke `Extras` ("Pilihan lain (boleh dilewati)") di `src/ui.jsx`. Deskripsinya menyebut isinya dengan kata sehari-hari.
- Beri contoh nama yang bisa dipilih pada tujuan yang belum bernama, dengan pilihan untuk menulis sendiri. Durasi yang punya pilihan cepat juga bisa diisi dalam bulan atau tahun.
- Pembiayaan memakai harga, persentase DP, tenor, dan bunga untuk menghitung cicilan. Pisahkan dana yang harus terkumpul sebelum beli dari sisa bulanan setelah beli. Letakkan biaya tambahan, bunga setelah masa awal, dan tanggal cicilan di Pilihan lain.
- Di ruang bersama, izin dimulai kosong. Pemilik data bisa memilih semua, satu kelompok, atau per jenis data. Ringkasan menampilkan angka yang diizinkan oleh tiap akun.
- Kategori memakai kelompok umum yang mudah dipindai, seperti Makan, Belanja harian, Transportasi, Tagihan, Kesehatan, Top up, Kirim uang, dan Transfer masuk. Hindari kategori yang terlalu rinci. Lainnya hanya untuk transaksi yang benar-benar tidak cocok di kelompok mana pun.
- Isi otomatis apa yang bisa ditebak: jenis rekening dari namanya, kategori dari keterangan, tanggal hari ini, rekening kalau cuma punya satu, dan tanggal saldo saat saldo diubah. Tebakan itu ditampilkan sebagai catatan kecil, bukan isian.
- Pilihan yang dipakai di setiap entri (keluar/masuk/pindah, sekali/tiap bulan, cara bagi) memakai `ChoicePills`, bukan dropdown.
- Pemilih kategori saat mencatat atau meninjau transaksi selalu memberi jalan keluar: pos anggaran yang belum punya kategori tampil di grup "Dari pos anggaranmu", dan nama yang diketik tetapi belum ada bisa langsung ditambahkan. Kategori baru dibuat saat transaksi disimpan.
- Tanggal memakai `DatePicker` (`src/date-picker.jsx`). Isinya: tombol cepat (Hari ini, Kemarin, Besok), kotak tanggal besar, lembar bawah di ponsel, dan navigasi keyboard. Jangan pakai `<input type="date">`.
- Pakai kata sehari-hari, bukan istilah ekonomi. Contohnya transaksi (bukan mutasi), pemakaian (bukan realisasi), perkiraan (bukan proyeksi), jumlah (bukan nominal), belum selesai (bukan pending), dan uang harian (bukan kas operasional). Label sebaiknya berupa pertanyaan, misalnya "Untuk apa?" atau "Siapa yang bayar?".
- Nilai yang tersimpan sebagai data (misalnya jenis dokumen `Mutasi`) tidak diganti. Yang diganti cukup label tampilannya.

## Sistem visual

- Kanvas netral hangat, permukaan terang, teks grafit, dan aksen biru Coinoy. Kartu utama biru memakai pantulan cahaya di kanan atas yang memudar diagonal ke biru tua. Gunakan garis terang tipis di tepi dan alas gelap pada label status untuk menjaga kontras. Token ada di `src/styles.css`.
- Antarmuka memakai skala sistem yang sama pada judul halaman, judul bagian, tombol, label, dan keterangan. Bedakan tingkat dengan ukuran, jarak, dan bobot 400, 500, atau 600. Pakai bobot semitebal untuk aksi utama dan pilihan aktif. San Francisco tampil pada perangkat Apple dan Segoe UI pada Windows. Newsreader dipakai pada judul halaman dan satu angka saja: angka hero "Sisa uangku tiap bulan berapa?" di kartu biru Beranda. Semua angka lain, termasuk persentase donat, isian `.amount-hero`, hasil simulasi, angka arus kas, dan grafik, memakai font sistem dengan bobot 600 dan angka tabular. Bobot huruf tidak melebihi 600, karena Segoe UI memalsukan bobot yang lebih berat. Manrope dipakai untuk nama merek.
- Angka yang perlu dibandingkan dalam satu ringkasan memakai font, ukuran, serta warna yang sama. Pisahkan label dan angka dengan jarak yang konsisten. Di ponsel, setiap pasangan label dan angka mendapat satu baris tersendiri.
- Ringkasan arus kas memakai tanda tambah untuk pemasukan, kurang untuk pengeluaran, dan sama dengan untuk selisih. Tanda berdiri di samping label sehingga perannya terbaca dari bentuk, dan angka mengikuti persamaan yang ditampilkan.
- Jarak mengikuti kelipatan 4 piksel. Gunakan garis tipis untuk mengelompokkan informasi. Isi fungsi utama menentukan bentuk halaman.
- Aksi primer memakai warna solid dengan label kerja yang spesifik. Tautan navigasi memakai label singkat, ikon pendamping, dan tanda aktif.
- Aksi yang membawa ke halaman atau fitur lain berbentuk tombol `.action-link` (bingkai tipis, permukaan terang, panah), bukan teks biru bergaris bawah. Di dalam Notice, tombolnya berada di baris sendiri. Tautan di tengah kalimat yang bukan aksi tetap berupa tautan.
- Pintasan ke beberapa halaman memakai `NextSteps`: kartu kecil berikon. Langkah yang relevan saat itu mendapat satu baris penuh di atas, berlatar biru muda, dan menyebut alasannya (misalnya "3 menunggu ditinjau" dengan badge). Langkah lain sejajar di bawahnya, dan labelnya tidak pernah patah di tengah kata.
- Grafik di halaman Grafik keuangan mengikuti skill dataviz: satu sumbu per grafik, legend di atas, garis grid putus-putus samar, tooltip atau readout saat ditunjuk, navigasi panah, dan "Lihat sebagai tabel". Uang masuk memakai `#199e70` dan uang keluar `#eb6834` (lolos cek buta warna). Kalimat insight selalu memuat rupiah dan persen dengan ikon naik/turun, jadi tidak bergantung pada warna. Saran AI tampil sebagai kotak biru muda berikon kilau di bawah insight yang dibahas, tanpa angka.
- Pada panduan bertahap, tombol solid di bawah isi melanjutkan langkah di Coinoy. Tautan ke tab baru memakai ikon keluar. Aksi cek tetap di dalam langkah dan memakai ikon muat ulang.
- Saat ditunjuk dengan tetikus, aksi utama terangkat satu piksel dengan bayangan lembut. Saat ditekan, elevasinya turun. Pengaturan pengurangan gerak meniadakan pergeseran.
- Biru pekat menandai angka utama, aksi utama, dan pilihan aktif. Panduan, catatan, dan kelompok aksi menggunakan permukaan netral dengan pemisah tipis. Status keuangan dan kepemilikan data tetap ditandai dengan label serta warna pada ikon atau penanda kecil.
- Di Bantuan, langkah utama menjadi bagian dari sheet dengan daftar bernomor. Saran lain tampil sebagai baris yang bisa dibuka. Setelah hasil muncul, tombol menuju langkah berikutnya menjadi aksi utama sheet.
- Setelah penyimpanan transaksi, anggaran, atau saldo berhasil, layar menampilkan konfirmasi dan tautan ke langkah berikutnya. Setelah menyimpan transaksi, pengguna juga bisa memilih untuk mencatat transaksi lain.
- Skenario pembelian memakai tiga langkah yang terlihat. Sumber dan angka diperiksa sebelum hasil perbandingan. Konfirmasi penyimpanan tetap berada di layar hasil.
- Progres dokumen tampil sebagai status singkat dengan tautan kembali ke pekerjaan saat pengguna pindah halaman. Transisi pilih penawaran ke detail mempertahankan tombol Kembali, fokus, dan pengaturan pengurangan gerak.
- Setiap input punya label, fokus yang terlihat, serta keadaan kosong, memuat, gagal, dan berhasil saat relevan. Transisi singkat mengikuti preferensi pengurangan gerak.
- Pesan muncul dekat isian atau tindakan yang bermasalah. Isian yang bisa dikoreksi memakai keterangan pendek tepat di bawahnya. Saat suatu bagian gagal dimuat, tampilkan alasan dan satu langkah pemulihan pada permukaan yang sama, dengan garis pemisah tipis bila perlu.
