# Panduan agen untuk Coinoy

File ini dibaca otomatis oleh Codex (`AGENTS.md`) dan Claude Code (lewat `CLAUDE.md`). Isinya aturan kerja yang tidak terlihat dari kode. Detail produk ada di [README.md](README.md), arah desain di [DESIGN.md](DESIGN.md), dan rencana di [docs/roadmap.md](docs/roadmap.md).

## Proyek

Coinoy (nama repo `ruang-dana`) adalah perencana uang pribadi dan berdua. Live di https://coinoy.id.

- `domain/` berisi logika murni seperti anggaran, proyeksi, mode rumah tangga, dan privasi. Ubah logika di sini dan beri tes.
- `src/` berisi UI React 19 + Vite 7. Gaya per area ada di `*.css`, dan token warna di `src/styles.css`.
- `worker/index.js` adalah Cloudflare Worker untuk API, sesi, enkripsi state per ruang, Workers AI, dan header keamanan. D1 dipakai lewat binding `DB`.
- `migrations/` berisi migrasi D1. `test/` berisi tes `node --test`, termasuk tes API ujung ke ujung dengan basis data dalam memori.

## Perintah

```sh
npm ci
npm test              # wajib lulus sebelum commit atau deploy
npm run dev           # Worker lokal di 127.0.0.1:8787
npm run deploy:check  # build dan dry-run Wrangler
npm run test:smoke    # tes browser 360 px dengan data contoh, memakai Chrome yang terpasang
npm run backup -- --env production   # ekspor D1 ke backups/ lalu latihan pulih (cocokkan jumlah baris)
```

## Deploy

Selalu ke staging dulu. Produksi hanya setelah pemilik bilang OK.

1. Staging (https://coinoy-staging-afi.pages.dev):
   - Kalau ada migrasi baru, jalankan `npx wrangler d1 migrations apply coinoy-staging --remote --env staging`.
   - Lalu `npm run build` dan `npx wrangler deploy --env staging --keep-vars`.
2. Produksi (https://coinoy.id):
   - Jalankan `npm test` dan `npm run deploy:check`.
   - Kalau ada migrasi baru, jalankan `npx wrangler d1 migrations apply ruang-dana --remote`.
   - Lalu `npx wrangler deploy --keep-vars`.
3. Cek setelah deploy:
   - Hash `assets/index-*.js` di `dist/index.html` harus sama dengan yang dilayani situs.
   - Login dan Beranda harus jalan.

Selalu pakai `--keep-vars` supaya vars di dashboard tidak terhapus. Sebutkan version ID Worker saat melapor.

Notifikasi push memakai `VAPID_PUBLIC_KEY` (var di `wrangler.jsonc`) dan secret `VAPID_PRIVATE_JWK`.

- Staging dan produksi sudah punya keduanya.
- Kalau perlu ganti kunci, buat pasangan baru, salurkan JWK privat langsung ke `npx wrangler secret put VAPID_PRIVATE_JWK` tanpa ditampilkan, dan ganti public key di `vars`. Langganan lama harus dinyalakan ulang.

Produksi hanya terbuka lewat coinoy.id dan staging lewat coinoy-staging-afi.pages.dev (keduanya `workers_dev: false`; staging dicapai lewat service binding di `deploy/staging-entry`). API key Firebase produksi dibatasi ke `coinoy.id/*` dan `ruang-dana-afi.firebaseapp.com/*`, staging ke `coinoy-staging-afi.pages.dev/*` dan `coinoy-staging-afi.firebaseapp.com/*`; domain baru harus ditambahkan di Google Cloud → Credentials dan di Firebase → Authorized domains.

Cadangan produksi jalan otomatis tiap Minggu 09.00 lewat tugas Windows "Coinoy backup produksi" di laptop pemilik (log `backups/backup.log`).

## Aturan

- **Rahasia:** jangan membaca, mencetak, atau menyalin `.dev.vars`, `VAULT_KEY`, `OWNER_RECOVERY_KEY`, atau token apa pun. Untuk cek tampilan tanpa login, pakai halaman uji Vite sementara dengan data contoh, lalu hapus setelahnya.
- **Git:** commit dan push hanya kalau diminta. Kerja di branch fitur, bukan langsung di `main`.
- **Bahasa:** pemilik menulis dalam bahasa Indonesia santai, jadi balas dalam bahasa Indonesia. Teks UI utama berbahasa Indonesia. Setiap teks baru juga butuh versi Inggris di `src/language-strings.js` atau `src/home-copy.js`, karena `t()` mencari terjemahan di sana.
- **Mode rumah tangga:**
  - Ada tiga mode: `solo` (Pribadi), `shared` (Berbagi), dan `combined` (Gabungan).
  - Jangan pakai label yang menyebut status hubungan seperti sendiri, pacaran, menikah, atau pasangan suami-istri. Pemilik menganggapnya sensitif.
  - Tampilan antarmode harus terasa satu identitas. Perbedaannya cukup ditandai dengan jelas.
- **Privasi:**
  - Orang dalam ruang bersama bisa menyembunyikan rinciannya (`members.<role>.private`). Ini opsional.
  - Redaksi dilakukan di server lewat `redactFor` dan `mergeFromViewer` di `domain/privacy.js`. Setiap endpoint baru yang membaca state wajib lewat `viewFor(state, role)`.
  - Mode Gabungan ditolak selama ada yang memilih privat.
- **Skema state:** perubahan harus kompatibel ke belakang lewat normalisasi di `validateState` (lihat `normalizeJoint` di `domain/finance.js`). Data lama pengguna tidak boleh rusak.
- **UI:**
  - Setiap dropdown punya ikon (`src/dropdown-icons.js`).
  - Motion memakai kurva spring di `src/motion.css` dan `src/motion.js`, dan harus menghormati `prefers-reduced-motion`.
  - Layout harus rapi di lebar 360 px.
- **Pratinjau link:** meta Open Graph ada di `index.html`. Gambar `public/og-image.png` dibuat ulang dengan `python scripts/og-image.py`, yang butuh Pillow dan font Windows.
- **Konsol:** pemilik ingin agen sendiri yang mengubah dashboard Cloudflare, Firebase, atau Google Cloud lewat Chrome miliknya yang sudah login, bukan memberi daftar langkah. Kata sandi, OTP, dan pembayaran tetap dilakukan pemilik.
- **DNS:** kalau coinoy.id tidak terbuka dari laptop pemilik, cek dulu lewat DNS 8.8.8.8. DNS hotspot iPhone pernah salah menjawab NXDOMAIN. Jangan langsung mengubah konfigurasi Cloudflare.

## Konteks wajib: docs/konteks.md

[docs/konteks.md](docs/konteks.md) adalah ingatan bersama antaragen. Pemilik tidak akan meminta file handoff, jadi aturan berikut berlaku tanpa diminta:

1. **Di awal kerja**, baca `docs/konteks.md` sebelum mengubah apa pun. Ikuti keputusan dan preferensi di dalamnya. Kalau permintaan baru bertentangan dengan keputusan lama, tanyakan dulu atau catat bahwa keputusannya berubah.
2. **Sebelum membalas pesan terakhir sebuah tugas**, perbarui `docs/konteks.md` kalau ada yang baru:
   - **Keputusan** baru, beserta alasannya. Kutip singkat kata-kata pemilik kalau itu penentunya.
   - **Preferensi** atau koreksi dari pemilik.
   - **Fitur** yang ditambah, diubah, atau dihapus, termasuk letak kodenya.
   - **Status:** apa yang sudah di-commit, di-push, dan di-deploy ke mana, serta apa yang belum selesai atau belum dicek.
3. **Kalau percakapan panjang atau berhenti di tengah jalan**, perbarui file ini sambil jalan supaya agen berikutnya bisa langsung melanjutkan.
4. **Saat commit**, sertakan perubahan `docs/konteks.md` dalam commit yang sama dengan kodenya. Aturan "commit hanya kalau diminta" tetap berlaku. Kalau belum diminta commit, cukup ubah filenya; agen berikutnya tetap melihatnya di working tree.
5. **Isi file harus ringkas.** Ganti status yang sudah usang, jangan ditumpuk. Jangan menulis rahasia, token, email, atau angka keuangan pribadi.

Claude Code punya Stop hook (`.claude/hooks/konteks-check.mjs`) yang menahan agen di akhir giliran kalau kode berubah tetapi `docs/konteks.md` belum diperbarui. Codex tidak punya hook, jadi patuhi aturan ini secara manual.
