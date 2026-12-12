# Roadmap Coinoy

## Temuan riset UI/UX

**Status** Keempat temuan sudah diterapkan dalam alur keputusan Coinoy. [Issue #2](https://github.com/aprisalhanafi/coinoy-app/issues/2)

### 1. Generative UI

Pertanyaan pengguna dapat membuka kalkulator, grafik interaktif, perbandingan, atau form yang sesuai. Uji apakah pengguna bisa mengubah input dan melihat hasilnya langsung dalam alur yang sama. Gunakan komponen Coinoy agar label, navigasi, dan format rupiah konsisten. [ChatGPT Intelligent UI](https://openai.com/index/gpt-6-for-everyone/) · [Google A2UI 1.0](https://developers.googleblog.com/a2ui-10-build-delightful-fast-reliable-agentic-experiences/) · [MCP Apps](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)

### 2. Asisten yang menyiapkan tindakan

Asisten bisa menyiapkan draf dari dokumen atau permintaan pengguna. Tampilkan sumber, kolom yang perlu diperiksa, dan apa yang akan disimpan. Pengguna dapat mengoreksi, membatalkan, atau mengonfirmasi draf. WebMCP dicatat sebagai eksperimen browser yang menyediakan fungsi situs dalam bentuk terstruktur. [Chrome Auto Browse](https://blog.google/products-and-platforms/products/chrome/gemini-3-auto-browse/) · [Uji coba WebMCP](https://developer.chrome.com/blog/ai-webmcp-origin-trial)

**Bantu isi dengan AI** membaca cerita pendek untuk membuat draf anggaran, kalender kas, transaksi, atau penawaran cicilan. Setiap angka bisa ditinjau dan dilewati. Perhitungan memakai kalkulator Coinoy, dan pengguna memilih kapan menyimpan perubahan.

### 3. Transisi web dan desain seperti aplikasi

Uji View Transitions untuk hubungan yang jelas, misalnya kartu penawaran yang berlanjut ke halaman detail. Periksa fokus keyboard, posisi gulir saat Kembali, dan preferensi pengurangan gerak. Pelajari penggunaan lapisan visual dan animasi pada Liquid Glass dan Material 3 Expressive untuk memberi petunjuk perpindahan halaman dan respons tombol dengan kontras yang terbaca. [Chrome Web UI](https://developer.chrome.com/blog/new-in-web-ui-io26) · [Apple WWDC26 Design](https://developer.apple.com/wwdc26/guides/design/) · [Material 3 Expressive](https://blog.google/products-and-platforms/platforms/android/material-3-expressive-android-wearos-launch/)

### 4. Status yang bisa dilihat sekilas

Uji tampilan status ringkas untuk proses yang sedang berjalan, misalnya impor atau pembacaan dokumen, dengan progres dan tautan kembali ke prosesnya. Untuk perubahan rencana, tampilkan ringkasan yang relevan di Beranda dengan tindakan yang bisa langsung dibuka. Android Live Updates jadi referensi desain untuk proses yang sedang berlangsung. [Android Live Updates](https://developer.android.com/develop/ui/views/notifications/live-update)

## Contoh penerapan di Coinoy

Mulai dari **Simulasi → Cek keputusan** untuk mengetik pertanyaan. Untuk memakai dokumen atau penawaran tersimpan, buka **Simulasi → Bandingkan penawaran → Uji pembelian**.

### 1. Bandingkan pilihan dari penawaran

Mulai dari **Simulasi → Bandingkan penawaran**. Pengguna bisa membuka penawaran tersimpan, unggah screenshot atau PDF, atau memasukkan angka sendiri.

- Tampilkan DP, cicilan, tenor, dan biaya awal sebagai isian yang bisa diperiksa. Tautkan kutipan atau halaman sumber bila tersedia. Tandai angka yang meragukan atau belum terisi sebelum menjalankan hitungan yang membutuhkannya.
- Untuk contoh mobil listrik, bandingkan ambil sekarang, tunda tiga bulan, dan ubah DP. Pengguna bisa mengedit tanggal dan nominal sambil melihat perubahan ruang tabungan bulanan, proyeksi saldo kas, dan bulan pencapaian tujuan yang dipilih.
- Pakai pembaca dokumen, pembanding penawaran, hitungan kalender kas, dan proyeksi tujuan yang sudah ada. AI dapat menyiapkan draf isian dan memilih tampilan yang sesuai. Angka hasil memakai rumus Coinoy dan menampilkan asumsi yang dipakai.
- **Simpan skenario** mencatat pilihan, sumber angka, versi asumsi, dan hasil perbandingan di ruang yang sedang dibuka. Pengguna bisa membuka ulang skenario yang sama.

### 2. Tinjau ulang saat rencana berubah

Bandingkan hasil terakhir yang disimpan dengan rencana terbaru. Tampilkan satu kartu tindakan di Beranda saat perubahan angka mengubah status keputusan, melewati batas yang ditentukan pengguna, atau menggeser target yang dipilih. Tunjukkan angka sebelum dan sesudah serta penyebab yang teridentifikasi.

Tombol **Bandingkan ulang** membuka skenario dan opsi yang sama dengan hitungan terkini. Pengguna meninjau selisih, lalu memilih apakah ingin menyimpan versi baru.

### Cara kerja

- Pertanyaan yang didukung langsung membuka perhitungan anggaran, kalender kas, proyeksi tujuan, atau draf pembiayaan. Pembacaan PDF dan OCR foto berjalan di browser. Saat pindah halaman di tab yang sama, pengguna bisa melihat progres dan kembali ke hasilnya.
- Kalender kas memeriksa DP dan biaya awal hingga 45 hari. Proyeksi tujuan memakai cicilan selama tenor dan biaya kepemilikan mulai bulan setelah pembelian. Jika penawaran berisi nominal cicilan tetap, pengguna mengisi cicilan alternatif untuk perubahan DP.
- Satu skenario per ruang bisa dipantau di Beranda. Versi tersimpan menyimpan asumsi dan rujukan sumber. Perubahan penting pada ruang bulanan, saldo kas, atau waktu mencapai target membuka perbandingan ulang yang terkait.
- Perpindahan dari penawaran ke detail memakai View Transitions pada browser yang mendukungnya. Perpindahan langsung tersedia saat pengguna memilih pengurangan gerak.

### Kriteria uji

- Satu alur dari penawaran sampai hasil tersimpan bisa dijalankan di HP dan desktop. Tombol Kembali mengembalikan pengguna ke konteks asal.
- Sumber yang kurang lengkap, data kas yang belum siap, dan skenario yang sudah tersimpan memiliki status dan langkah berikutnya yang jelas. Perubahan skenario terlihat sebelum konfirmasi penyimpanan.
- Uji dengan data contoh di staging. Periksa bahwa perubahan yang relevan menampilkan kartu dengan tautan ke skenario yang benar, dan hitungan sesuai dengan hasil kalkulator Coinoy untuk input yang sama.

## Tindak lanjut uji pengguna 25 November 2026

| Temuan | Jalur di Coinoy |
|---|---|
| Tanggal belanja terbaca sebagai tanggal kekurangan saldo. Pemasukan belum tentu masuk pada tanggal yang direncanakan. | **Kalender kas → Cek sebelum belanja** menampilkan kedua tanggal, pemicu pertama, dan kekurangannya. Jadwal menerima tanggal pasti, status kepastian, dan pilihan geser Jumat atau Senin untuk gajian bulanan yang jatuh di akhir pekan. |
| Kas awal, cicilan, biaya kepemilikan, dan dampak ke target perlu dinilai terpisah. | **Simulasi → Bandingkan penawaran** membandingkan penawaran awal, tunda, DP alternatif, dan tunai. Hasil menunjukkan angka yang belum lengkap. Cicilan yang sudah termasuk biaya awal dihitung sekali. |
| Pertanyaan dengan beberapa nominal ditolak dan sumber penawaran belum mengisi biaya bulanan. | **Cek keputusan** memisahkan saldo, harga beli, tanggal, dan pemasukan berikutnya untuk ditinjau. Pembaca dokumen mengenali nominal dengan keterangan “per bulan” dan memberi tahu kolom yang masih perlu diisi. |
| Tautan undangan membuka layar kosong dan cakupan data bersama kurang jelas. | **Patungan** membuka undangan untuk ditinjau. Penerima melihat cakupan data yang dibagikan. Penerimaan menggunakan email terverifikasi yang diundang. |
| Target setoran dan pengeluaran yang sudah dibayar masuk ke alur yang sama. | **Patungan** punya alur dana bersama dan alur bagi pengeluaran. Pengeluaran sudah dibayar mencatat pembayar, bagian masing-masing, dan penggantian yang diterima. |
| Impor menampilkan jumlah baris tanpa menunjukkan nilai yang berubah. | **Impor atau ekspor rencana** menampilkan profil, bulan, pos, nilai lama dan baru, serta jenis perubahan sebelum konfirmasi. |
| Setup menganggap seluruh ruang bulanan sudah dipilih untuk setoran. Target darurat nominal ikut mengubah biaya pokok. | **Tujuan tabungan** menerima setoran pilihan dan nominal dana darurat terpisah. Beranda membedakan ruang yang tersedia dari setoran yang dipilih. |
| Realisasi sulit dicocokkan dengan anggaran. Talangan mengaburkan biaya dan uang yang sudah diterima. | **Anggaran vs realisasi** menampilkan rencana, pemakaian, dan sisa per pos. **Talangan dan uang kembali** menautkan penerimaan ke pengeluaran asal dan mengurangi biaya setelah uang masuk. |
| Total pelunasan tidak menyatakan apakah sudah mencakup penalti. Kontrol profil sulit dipanggil dari teks yang terlihat. | **Lunasi lebih cepat** memasukkan biaya ke total dan tetap merinci nominalnya. Nama aksesibel kontrol profil menyertakan inisial yang ditampilkan. |

Verifikasi menggunakan akun dan data sintetis. Untuk mengukur kemudahan dan manfaat pada keputusan sungguhan, ulangi tugas yang sama dengan pengguna nyata dan bandingkan dengan cara yang mereka pakai sehari-hari.
