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

## Status terakhir

Diperbarui 26 November 2026. Perbarui bagian ini setiap selesai satu pekerjaan besar.

- Branch `feature/cash-decisions` sudah di-push dan sudah live di staging dan coinoy.id.
- Isinya:
  - Beranda menjawab "cukup sampai gajian?".
  - Panduan per bab.
  - Mode Pribadi, Berbagi, dan Gabungan dengan opsi privat.
  - Dikte suara (`Permissions-Policy: microphone=(self)`).
  - Pratinjau link yang lengkap.
- Belum dikerjakan: merge ke `main`.
