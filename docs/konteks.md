# Konteks kerja Coinoy

Ini ingatan bersama untuk semua agen (Codex, Claude Code, dan lainnya) dan untuk pemilik. Isinya hal-hal yang tidak terlihat dari kode: keputusan beserta alasannya, preferensi pemilik, fitur yang sudah ada, dan pekerjaan yang masih terbuka. Agen membaca file ini di awal kerja dan memperbaruinya sendiri tanpa diminta (aturannya ada di [AGENTS.md](../AGENTS.md)).

Tulis singkat dan konkret. Jangan masukkan rahasia, token, email, atau data keuangan pribadi.

## Status sekarang

Diperbarui 26 November 2026.

- Branch kerja: `feature/cash-decisions`. Sudah di-push dan menjadi isi [PR #1](https://github.com/aprisalhanafi/coinoy-app/pull/1) ke `main` yang masih terbuka.
- Staging dan produksi (coinoy.id) sama-sama menjalankan commit `fd38495` beserta file dokumentasi sesudahnya.
- Tidak ada pekerjaan setengah jadi.

## Preferensi pemilik

- Pemilik menulis dalam bahasa Indonesia santai. Balas dalam bahasa Indonesia.
- Semua perubahan ke staging dulu ("di staging dulu aja"). Produksi hanya setelah pemilik bilang OK.
- Commit dan push hanya kalau diminta.
- Kalau perlu mengubah sesuatu di dashboard Cloudflare, Firebase, atau Google Cloud, agen sendiri yang mengerjakannya lewat Chrome pemilik yang sudah login, jangan memberi daftar langkah ("lu yg lakukan lah jgn gua"). Kata sandi, OTP, dan pembayaran tetap dilakukan pemilik.
- Standar tampilan tinggi:
  - motion halus setingkat aplikasi Apple;
  - layout lega ("breathable");
  - kotak input tidak boleh polos;
  - setiap dropdown punya ikon.
- Fitur baru harus terasa menyatu di seluruh aplikasi, bukan tempelan ("harus shared across all platform").
- Konteks percakapan, keputusan, dan fitur harus selalu tercatat di repo tanpa pemilik perlu minta file handoff (26 November 2026).

## Keputusan

Yang terbaru di atas. Setiap keputusan ditulis bersama alasannya.

### 26 November 2026

- **Catatan konteks otomatis.** File ini dan aturan di AGENTS.md dibuat supaya Codex dan Claude Code bisa melanjutkan pekerjaan tanpa file handoff. Claude Code juga diberi Stop hook (`.claude/hooks/konteks-check.mjs`): kalau kode berubah tetapi file ini belum diperbarui, agen diminta memperbaruinya dulu.
- **Pratinjau link yang lengkap.** Sebelumnya WhatsApp hanya menampilkan "Coinoy · Money Planner / Aktifkan JavaScript untuk memakai Coinoy", dan pemilik menganggapnya terlalu polos. Sekarang `index.html` punya meta Open Graph dan Twitter, ditambah gambar `public/og-image.png` (1200×630) yang dibuat dengan `scripts/og-image.py`. Kedua file gambar dikecualikan dari `run_worker_first` di `wrangler.jsonc`.
- **Nama mode rumah tangga dibuat netral.** Labelnya Pribadi (`solo`), Berbagi (`shared`), dan Gabungan (`combined`). Nama seperti sendiri, pacaran, atau menikah ditolak karena dianggap sensitif secara sosial. Kunci internalnya juga ikut dinetralkan.
- **Dua cara mengatur uang berdua.**
  - Berbagi: anggaran masing-masing tetap terpisah (dua pemasukan, dua pengeluaran), ditambah pos bersama seperti dana nikah. Kontribusi dibagi menurut proporsi pendapatan, rata, atau persentase sendiri.
  - Gabungan: semua disatukan (dua pemasukan, satu pengeluaran).
  - Tampilan kedua mode sengaja sama identitasnya. Bedanya ditandai lewat badge, tab lensa, dan diagram alur.
- **Privasi per orang bersifat opsional.**
  - Pemilik memilih "Ya, buat privat" lalu "jadi opsi aja".
  - Redaksi dilakukan di server: `redactFor` saat membaca dan `mergeFromViewer` saat menyimpan, keduanya di `domain/privacy.js`. Server, bukan UI, yang menjamin angka orang lain tidak bocor dan tidak tertimpa.
  - Mode Gabungan ditolak selama ada yang memilih privat, karena menggabungkan anggaran berarti membuka angkanya.
- **Mikrofon diizinkan untuk domain sendiri.** `Permissions-Policy` diubah dari `microphone=()` menjadi `microphone=(self)` di Worker dan `public/_headers`. Sebelumnya dikte selalu gagal dengan pesan "Izin mikrofon ditolak".
- **Beranda menjawab "cukup sampai gajian?".**
  - Pemilik menilai Beranda lama kurang strategis karena hanya menonjolkan angka sisa setoran terbesar.
  - Sekarang urutannya:
    1. ringkasan penilaian;
    2. kartu runway sampai gajian;
    3. kesehatan rencana;
    4. jalur tujuan tabungan;
    5. prioritas.
  - Aksi cepat dan kategori fitur harus terlihat di layar pertama.
  - Logikanya ada di `domain/home-insights.js`.
- **Panduan per bab, bukan lima langkah umum.** Pemilik ingin panduan yang menjelaskan fungsi setiap fitur secara mendalam. Isinya ada di `src/guide-content.js` dan progresnya disimpan di localStorage.

### 25 November 2026

- **Produksi di coinoy.id.**
  - `www` dialihkan permanen ke domain utama.
  - Login Google menampilkan coinoy.id: Worker meneruskan `/__/*` ke Firebase, dibatasi oleh `FIREBASE_AUTH_HOSTS`.
  - Semua path halaman melewati Worker.
- **Navigasi berdasarkan tugas.** Aplikasi disusun menurut tugas keuangan sehari-hari, dengan tombol Kembali yang bisa ditebak dan konfirmasi setelah menyimpan. Hasil uji pengguna dicatat di [docs/roadmap.md](roadmap.md).
- **Workers AI dipakai untuk membantu isian dan memberi komentar.** Model hanya menerima kondisi kualitatif, tidak pernah angka mentah. Ada tombol Jeda AI.

### 24 November 2026

- **Integrasi mitra (BRI, Xendit, Brankas) ditunda.** Fiturnya tampil sebagai Terkunci, dan `COINOY_PARTNER_SANDBOX=0` mematikan webhook uji. Paket pengajuannya tersimpan di [docs/onboarding-mitra.md](onboarding-mitra.md) sampai pemilik memutuskan melanjutkan.
- **Staging privat.** Staging memakai proyek Firebase dan D1 sendiri, dan hanya akun yang diundang yang bisa masuk.
- **Keamanan data.**
  - Data keuangan dienkripsi per ruang dengan AES-GCM.
  - Sesi menggunakan cookie HttpOnly.
  - PIN diverifikasi di server.

## Fitur yang sudah ada

| Area | Isi | Kode utama |
|---|---|---|
| Beranda | Runway sampai gajian, kesehatan rencana, tujuan tabungan, prioritas, aksi cepat, kategori fitur | `src/dashboard.jsx`, `domain/home-insights.js`, `src/home.css` |
| Panduan | Tur per bab dengan spotlight; bottom sheet di ponsel | `src/guide.jsx`, `src/guide-content.js` |
| Motion | Kurva spring, reveal saat menggulir, View Transitions, angka berhitung | `src/motion.js`, `src/motion.css` |
| Isi dengan AI | Composer dengan topik, saran, dikte suara, dan indikator berpikir | `src/ai-intake.jsx`, `src/dictation.js`, `domain/ai-guide.js` |
| Mode rumah tangga | Pribadi / Berbagi / Gabungan, pos bersama, pembagian kontribusi, tab lensa | `src/household.jsx`, `domain/finance.js` |
| Privasi | Sembunyikan rincian dari anggota lain, disaring di server | `domain/privacy.js`, `worker/index.js` |
| Anggaran | Rencana per orang atau bersama, anggaran vs realisasi | `src/planning.jsx`, `src/plan-inputs.jsx` |
| Kalender kas | Cek sebelum belanja, tanggal kekurangan saldo, jadwal gajian | `src/cash-calendar.jsx`, `domain/cash-calendar.js` |
| Keputusan | Bandingkan penawaran, pelunasan, proyeksi | `src/decision-cards.jsx`, `domain/decisions.js`, `domain/purchase-scenarios.js` |
| Harian | Rekening, mutasi, patungan, talangan | `src/daily/`, `domain/personal-ledger.js`, `domain/shared-contributions.js`, `domain/cash-claims.js` |
| Data | Impor/ekspor CSV dan Excel, dokumen dengan OCR, kunci baca API | `domain/csv.js`, `domain/document-import.js`, `src/access.jsx` |
| Pratinjau link | Meta OG dan gambar | `index.html`, `scripts/og-image.py` |

## Terbuka dan ide

- Merge PR #1 ke `main` setelah pemilik setuju.
- Uji kemudahan dan manfaat dengan pengguna nyata, bukan data sintetis (lihat bagian akhir roadmap).
- Lanjutkan integrasi mitra kalau pemilik memutuskan.
