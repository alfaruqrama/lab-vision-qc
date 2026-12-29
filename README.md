# Portal Lab Internal — RS Petrokimia Gresik

Aplikasi web internal Unit Laboratorium RS Petrokimia Gresik. Satu portal untuk Pemantapan Mutu Internal (PMI/QC), pelaporan kunjungan & omzet, maintenance alat, manajemen B3, arsip dokumen transfusi, monitoring suhu, dan formulir TCM.

Backend sengaja **campuran** karena modul dimigrasikan bertahap: Supabase untuk data relasional dan Edge Functions, Google Apps Script + Google Sheets untuk modul yang belum dimigrasikan.

> Status: aplikasi internal, bukan open-source. Beberapa modul masih **WIP** (lihat tabel di bawah).

**Terakhir diperbarui:** 9 Desember 2026

---

## Status Modul

Status di bawah mengikuti flag `wip` pada kartu modul di `src/pages/PortalHome.tsx` (bukan label pemasaran). Developer dapat mengubah status/badge/deskripsi lewat tabel `module_config` melalui panel developer di Portal Home.

| Modul | Fungsi utama | Backend | Akses | Status |
|---|---|---|---|---|
| **QC / PMI** | Input QC harian, grafik Levey-Jennings, laporan bulanan, konfigurasi lot, evaluasi Westgard | Supabase | Semua role | **Aktif** |
| **Kunjungan** | Dashboard omzet/kunjungan/MCU, laporan harian, input harian, draft shift | Google Apps Script + Sheets; draft & penjamin di Supabase | Semua role | **Aktif** (badge LIVE/OFFLINE mengikuti konfigurasi URL) |
| **Maintenance** | Checklist harian/mingguan/bulanan per alat, uji fungsi, riwayat, jadwal, laporan | Supabase | Semua role | **Aktif** |
| **Admin User** | Manajemen user, role, reset password | Supabase | admin, developer | **Aktif** |
| **TCM** | Formulir pengiriman spesimen TCM (print + DOCX) | Tidak ada (client-side) | Publik | **Aktif** |
| **Transfusi Darah** | Scan dokumen (OpenCV) → PDF → upload ke Google Drive, arsip digital | Supabase metadata + Edge Function + Drive/Sheets | Route: semua role; kartu portal: admin/petugas/developer | **WIP / pilot** |
| **B3** | Inventaris, pemakaian, limbah, laporan neraca B3 | Google Apps Script + Sheets | admin, developer | **WIP** |
| **Monitor Suhu** | Suhu & kelembapan ruang proses/mikrobiologi/reagen dan tiga kulkas; ambang batas; ekspor CSV | Sesi browser (memori) + opsi POST ke GAS | admin, developer | **WIP** |
| **AI Extraction** | Scan struk QC via Gemini untuk mengisi form input | Supabase Edge Function + Gemini 2.5 Flash Lite | Pengguna `/qc/input` (admin, petugas, developer) | **Aktif terbatas** |

Legenda status:

- **Aktif** — berjalan dan tidak ditandai WIP di Portal Home.
- **WIP** — Portal Home menampilkan badge "WIP — DALAM PENGEMBANGAN".
- **Aktif terbatas** — berjalan dengan batasan jelas (instrumen dan kuota).
- Catatan: kartu Transfusi menampilkan badge `AKTIF`, tetapi tetap `wip: true`. Alurnya berjalan; perlakukan sebagai pilot, bukan modul matang.

**Penjamin** bukan modul mandiri. Daftar penjamin bawaan dan override badge/rename (`penjamin_overrides`) dipakai di dalam tab **Input Harian** pada modul Kunjungan.

---

## Arsitektur Singkat

```text
Browser — React SPA (Vite, dev :8080; produksi Vercel)
  │  custom auth: header x-session-token (bukan Supabase Auth)
  ├─ Supabase Postgres + RPC
  │    → QC, maintenance, draft input, penjamin, module config,
  │      metadata dokumen transfusi
  ├─ Supabase Edge Functions (Deno)
  │    ├─ extract-qc        → Gemini 2.5 Flash Lite (kuota 20 scan/user/hari)
  │    └─ upload-transfusi  → Google Drive + sheet "Arsip Transfusi"
  ├─ Google Apps Script
  │    ├─ Kunjungan → 3 endpoint: dashboard, input harian, laporan harian
  │    └─ B3        → 1 endpoint; sheet Materials/Stock/Pemakaian/Limbah
  └─ Browser-only
       ├─ TCM  → print + DOCX, tanpa penyimpanan server
       └─ Suhu → data sesi di memori; ambang batas & URL simpan di localStorage
```

- Semua rute non-publik dibungkus `ProtectedRoute`; token sesi dikirim sebagai header `x-session-token`.
- Tanpa `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, aplikasi masuk **mode demo**: QC, maintenance, dan transfusi memakai data `localStorage` (bukan database).
- RLS tidak seragam: aktif di sebagian tabel inti, dimatikan secara sengaja di `qc_ai_logs` dan `transfusion_documents`; tabel modul lain mengandalkan validasi aplikasi.

---

## Tech Stack

| Layer | Teknologi |
|---|---|
| Framework | React 18.3 · TypeScript 5.8 · Vite 5.4 (plugin SWC) |
| Routing | React Router 6.30 (`BrowserRouter`) |
| Server state | TanStack React Query 5.83 |
| UI | Tailwind CSS 3.4 · shadcn/ui (Radix) · lucide-react · Recharts 2.15 · sonner |
| Form & validasi | react-hook-form 7.61 · zod 3.25 |
| Backend | Supabase (Postgres, RPC, RLS) · Deno Edge Functions |
| Integrasi Google | Google Apps Script (Kunjungan, B3) · Google Drive API + Sheets v4 (Transfusi) |
| AI | Google Gemini 2.5 Flash Lite (`gemini-2.5-flash-lite`) |
| Scan dokumen | `@techstark/opencv-js` |
| Export | `xlsx` · `docx` · `jspdf` · `html-to-image` · `window.print` |
| Auth util | `bcryptjs` (buat/reset user) · `uuid` |
| Testing | Vitest 3.2 · jsdom · Testing Library |
| Lint | ESLint 9 (flat config) |
| Deploy | Vercel (frontend) · Supabase (DB + functions) |

Catatan: `@playwright/test` 1.57 dan `playwright.config.ts` ada di repo, tetapi config mengimpor `lovable-agent-playwright-config` yang tidak terpasang dan belum ada spec E2E. Jangan menganggap E2E tersedia.

---

## Quick Start (Local)

### Prasyarat

- Node.js 18+ (disarankan 20/22 LTS)
- Docker — dibutuhkan `supabase start` dan `supabase functions serve`
- Supabase CLI 2.x (`brew install supabase/tap/supabase`)

Repo memuat tiga lockfile (`package-lock.json`, `bun.lock`, `bun.lockb`). README ini memakai **npm**.

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Jalankan Supabase lokal (butuh Docker)
supabase start
# Salin API URL + anon key dari output

# 3. Siapkan env frontend
cp .env.example .env.local
# Isi nilainya — .env.example BELUM lengkap.
# Lihat tabel Environment Variables di bawah untuk daftar penuh.

# 4. (Opsional) Serve Edge Function AI di terminal terpisah
supabase functions serve extract-qc \
  --env-file supabase/.env \
  --no-verify-jwt

# 5. Jalankan dev server
npm run dev
# → http://localhost:8080
```

### Catatan penting saat development

- **Dev auth bypass aktif secara default.** Bila `import.meta.env.DEV` dan `VITE_DISABLE_AUTH_BYPASS !== 'true'`, aplikasi otomatis login sebagai admin sintetis. Set `VITE_DISABLE_AUTH_BYPASS=true` di `.env.local` untuk menguji login sungguhan.
- Token admin sintetis **tidak ada** di tabel `sessions`, sehingga Edge Function yang memvalidasi token (AI extraction) akan menolak request selama bypass aktif. Matikan bypass bila menguji AI.
- Tanpa Supabase, QC/maintenance/transfusi memakai data `localStorage` (mode demo).

---

## Environment Variables

### Frontend (`VITE_*`, ditanam saat build)

| Variabel | Wajib | Fungsi |
|---|---|---|
| `VITE_SUPABASE_URL` | Ya | URL project Supabase |
| `VITE_SUPABASE_ANON_KEY` | Ya | Anon/public key Supabase |
| `VITE_GAS_KUNJUNGAN_URL` | Untuk Kunjungan | Endpoint dashboard GAS (`getSummary`) |
| `VITE_GAS_INPUT_URL` | Untuk Input Harian | Endpoint GAS penulis sheet `KUNJUNGAN 2026` (`inputHarian`) |
| `VITE_GAS_LAPORAN_URL` | Untuk Laporan Harian | Endpoint GAS penulis `LAPORAN KUNJUNGAN HARIAN 2026` (`inputLaporan`) |
| `VITE_GAS_B3_URL` | Untuk B3 | Endpoint GAS modul B3 |
| `VITE_EDGE_FUNCTION_URL` | Tidak | Override URL Edge Function; default `.../functions/v1/extract-qc` dan `.../functions/v1/upload-transfusi`. Karena dipakai bersama, arahkan ke local stack hanya saat menguji satu function |
| `VITE_DISABLE_AUTH_BYPASS` | Tidak | `true` = matikan auto-login admin di mode dev |

> `.env.example` saat ini belum memuat `VITE_GAS_B3_URL`, `VITE_EDGE_FUNCTION_URL`, dan `VITE_DISABLE_AUTH_BYPASS`. Isi manual di `.env.local`.

Pemetaan file GAS yang mudah tertukar:

- `1 GAS_DASHBOARD_2026.md` → `VITE_GAS_KUNJUNGAN_URL`
- `2 GAS_INPUT_HARIAN.md` → `VITE_GAS_LAPORAN_URL` (menulis laporan harian)
- `3 GAS_INPUT_BULANAN.md` → `VITE_GAS_INPUT_URL` (input harian v3, sheet kunjungan)

### Edge Function secrets (bukan variabel frontend)

| Secret | Dipakai | Fungsi |
|---|---|---|
| `GEMINI_API_KEY` | `extract-qc` | Kunci Google Gemini |
| `GOOGLE_OAUTH_CLIENT_ID` | `upload-transfusi` | OAuth client Google |
| `GOOGLE_OAUTH_CLIENT_SECRET` | `upload-transfusi` | OAuth client secret |
| `GOOGLE_OAUTH_REFRESH_TOKEN` | `upload-transfusi` | Refresh token akun Drive |
| `GDRIVE_TRANSFUSI_FOLDER_ID` | `upload-transfusi` | Folder tujuan arsip PDF |
| `GTRANSFUSI_SHEET_ID` | `upload-transfusi` | Opsional — ID spreadsheet arsip tab "Arsip Transfusi" |

```bash
supabase secrets set GEMINI_API_KEY=...
# Drive: gunakan skrip, jangan tempel manual
bash scripts/mint-gdrive-oauth.sh <oauth-client.json>
bash scripts/setup-drive-secrets.sh ~/.config/lab-vision-qc/gdrive-oauth.env <FOLDER_ID>
```

Jangan commit `.env.local`, `supabase/.env`, atau file kredensial OAuth. `GEMINI_API_KEY` tidak pernah menjadi variabel `VITE_*`.

---

## Scripts

| Command | Keterangan |
|---|---|
| `npm run dev` | Dev server Vite di port 8080 |
| `npm run build` | Production build ke `dist/` |
| `npm run build:dev` | Build mode development |
| `npm run preview` | Preview hasil build |
| `npm run lint` | ESLint |
| `npm test` | Vitest sekali jalan |
| `npm run test:watch` | Vitest watch mode |

Tidak ada script typecheck terpisah. `npx tsc -p tsconfig.app.json --noEmit` saat ini masih gagal karena error pra-ada di beberapa halaman (B3, InputQC, LotConfig, TCMForm); jangan jadikan gate.

---

## Struktur Proyek

```text
src/
├── components/
│   ├── layout/          # AppLayout, PortalLayout, ProtectedRoute, layout modul
│   ├── kunjungan/       # Tab dashboard, laporan, input harian
│   └── ui/              # Komponen shadcn/ui
├── features/
│   ├── qc/              # Komponen, hooks, engine Westgard, export L-J
│   ├── kunjungan/       # Hooks draft & penjamin
│   ├── maintenance/     # Checklist, uji fungsi, hooks record
│   └── transfusi/       # Scan OpenCV, generator PDF, hooks
├── hooks/               # use-auth, use-qc-store, use-suhu-store, dll
├── lib/                 # api, auth-api, supabase, b3-api, transfusi-api, types
├── pages/
│   ├── InputQC/         # Form input QC multi-step + capture foto
│   ├── b3/              # Halaman modul B3
│   └── *.tsx            # Dashboard, L-J, laporan, maintenance, transfusi, TCM
└── main.tsx

supabase/
├── functions/
│   ├── extract-qc/      # Gemini extraction
│   └── upload-transfusi/# Drive + Sheets upload
└── migrations/          # 001–009 (lihat catatan urutan)

scripts/                 # Seed, migrasi data, OAuth Drive, backend GAS B3
docs/                    # Audit & catatan engine QC
```

---

## Rute & Hak Akses

Semua rute selain `/login` dan `/tcm` dibungkus `ProtectedRoute`. Role: `admin`, `petugas`, `viewer`, `developer`.

| Path | Halaman | Akses |
|---|---|---|
| `/login` | Login | Publik |
| `/tcm` | Form TCM | Publik |
| `/` | Portal Home | Semua role |
| `/kunjungan` | Dashboard Kunjungan (tab Omzet, Kunjungan, Omzet MCU, Laporan, Input Harian) | Semua role; tab Input Harian hanya admin/petugas/developer |
| `/suhu` | Monitor Suhu | Semua role (kartu portal hanya tampil untuk admin/developer) |
| `/qc`, `/qc/chart`, `/qc/report` | Dashboard QC, Levey-Jennings, laporan bulanan | Semua role |
| `/qc/input`, `/qc/config` | Input QC, konfigurasi lot | admin, petugas, developer |
| `/maintenance` | Dashboard maintenance | Semua role |
| `/maintenance/:alat` | Checklist per alat (`BC6800`, `BC760`, `CA500600`, `EasyLyte`, `ALAT_UMUM`) | Semua role |
| `/maintenance/history`, `/maintenance/schedule`, `/maintenance/laporan` | Riwayat, jadwal, laporan | Semua role |
| `/transfusi` | Dashboard arsip transfusi | Semua role (kartu portal hanya tampil untuk admin/petugas/developer) |
| `/transfusi/input` | Scan → PDF → upload | admin, petugas, developer |
| `/transfusi/:id` | Detail dokumen | Semua role |
| `/b3`, `/b3/inventory`, `/b3/pemakaian`, `/b3/limbah`, `/b3/report` | Modul B3 | admin, developer |
| `/admin/users` | Manajemen user | admin, developer |
| `*` | NotFound | Semua role |

Bila sesi habis, `ProtectedRoute` mengarahkan ke `/login?redirect=<path asli>`; setelah login pengguna kembali ke halaman tersebut. `LoginPage` hanya menerima redirect berupa path internal yang diawali `/`.

---

## Modul

### QC / PMI

- Instrumen: `CA660` (PT, APTT, INR), `EASYLITE` (Na, K, Cl — level NORMAL/HIGH), `ONCALL1`/`ONCALL2` (GDA), `CLEVER1`/`CLEVER2` (GDA).
- Aturan Westgard: `1-3s`, `1-2s`, `2-2s`, `4-1s`, `10x`, `R-4s`; hanya `1-2s` berstatus warning. Ditambah heuristik shift (6), trend (7), dan bias.
- Lot expiry: banner peringatan lot kedaluwarsa/hampir kedaluwarsa.
- Export: grafik L-J ke PNG dan print; laporan bulanan ke XLSX dan print.
- Referensi: [docs/WESTGARD_RULES.md](./docs/WESTGARD_RULES.md), [docs/QC_CODE_REPORT.md](./docs/QC_CODE_REPORT.md), [docs/QC_ENGINE_TODO.md](./docs/QC_ENGINE_TODO.md), [docs/QC_RULES_CHANGELOG.md](./docs/QC_RULES_CHANGELOG.md).

### AI Extraction

- Edge Function `extract-qc` memanggil Gemini 2.5 Flash Lite.
- Token sesi dikirim di **body** request (`sessionToken`), bukan header; deploy dengan `--no-verify-jwt`.
- Kuota: 20 scan/user/hari (`check_ai_rate_limit`).
- UI capture foto hanya tampil untuk `CA660` dan `EASYLITE`. Parser mengenali `CA660`, `EASYLITE`, `ONCALL1`, `ONCALL2`; `CLEVER1/2` belum didukung AI dan selalu input manual.
- Input manual selalu tersedia sebagai fallback.

### Kunjungan

- Kontrak GAS: `getSummary`, `ping`, `checkDay`, `inputHarian`, `getTarget`, `getKumulatif`, `getKumulatifMCU`, `inputLaporan`.
- Tiga URL GAS terpisah: dashboard, input harian, laporan harian. Menukar URL membuat dashboard kosong atau data masuk ke sheet yang salah.
- Draft input disimpan di Supabase (`input_drafts`) dengan fallback `localStorage`.
- Bila GAS tidak dikonfigurasi, dashboard memakai dataset embedded `src/lib/kunjungan-data.json`.
- Penjamin: daftar bawaan + override badge/rename dari `penjamin_overrides`.

### Maintenance

- Alat: `BC6800`, `BC760`, `CA500600`, `EasyLyte`, `ALAT_UMUM`.
- Tab: Harian, Mingguan, Bulanan, Uji Fungsi.
- Halaman: dashboard, checklist per alat, riwayat, jadwal, laporan validasi.
- Data di Supabase (`maintenance_records`, `uji_fungsi_records`, `laporan_validasi`); fallback `localStorage` saat mode demo.

### Transfusi Darah (WIP)

- Scan dokumen dengan OpenCV (deteksi sudut + koreksi perspektif) → gabung jadi PDF (jsPDF) → upload via Edge Function `upload-transfusi`.
- Hasil: file di Google Drive + metadata di `transfusion_documents`; opsional append ke sheet tab "Arsip Transfusi".
- Batas payload PDF: 4 MB (base64). Butuh OAuth secrets Google.
- Detail: `HANDOVER_TRANSFUSI_DRIVE.md`.

### B3 (WIP)

- Backend Google Sheets via `VITE_GAS_B3_URL`; sheet `Materials`, `Stock`, `Pemakaian`, `Limbah`.
- Template backend: `scripts/b3-gas-backend.js`. Panduan: `PANDUAN_B3.md`.
- Akses halaman hanya admin/developer.

### Monitor Suhu (WIP)

- Mencatat suhu dan kelembapan ruang proses, mikrobiologi, reagen, serta suhu tiga kulkas (GEA, Polytron, Sharp).
- Ambang batas dan URL simpan GAS disimpan di `localStorage` (`suhu_batas_ruang`, `suhu_batas_kulkas`, `suhu_gas_save`).
- Data pembacaan hanya ada di sesi browser; hilang saat reload. Ekspor CSV/print tersedia.

### TCM

- Formulir publik di `/tcm`, tanpa login dan tanpa penyimpanan server.
- Print langsung dan export DOCX (`docx`).

### Admin & Module Config

- `/admin/users`: buat user, ubah role, reset password (bcryptjs cost 10).
- `module_config` + `DevModulePanel`: developer dapat menyembunyikan modul, mengubah status WIP, badge, deskripsi, dan chip di Portal Home.
- `LaporanLayoutProvider`: konfigurasi layout laporan kunjungan.

---

## Autentikasi

Custom auth, **bukan** Supabase Auth:

1. `login()` memanggil RPC `verify_login(p_username, p_password)`; password diverifikasi di server dengan pgcrypto `crypt()`.
2. RPC membuat baris di `sessions` dengan token UUID dan `expires_at = now() + interval '24 hours'`.
3. Token disimpan di `localStorage` key `lab-portal-auth` dan dikirim sebagai header `x-session-token`.
4. Policy RLS membaca `request.headers->>'x-session-token'` lalu mencocokkan token dan masa berlaku sesi.

Role dan akses:

| Role | Kemampuan |
|---|---|
| `admin` | Semua modul, termasuk B3 dan manajemen user |
| `petugas` | Input QC, input harian kunjungan, input transfusi, maintenance |
| `viewer` | Baca dashboard QC, kunjungan, maintenance, transfusi |
| `developer` | Setara admin untuk akses; plus panel module config |

`canModifyRecords` mengizinkan `admin`, `petugas`, `developer`.

Catatan sesi: `SESSION_DURATION` (4 jam) ada di `src/lib/auth-types.ts`, dan `isSessionTimeValid()` di `src/lib/auth-api.ts` tidak pernah dipanggil. Sesi efektif berlaku **24 jam** sesuai `expires_at` di database, meskipun UI login masih menampilkan teks "Sesi login berlaku 4 jam".

---

## Database

Tabel Supabase:

| Tabel | Kegunaan |
|---|---|
| `profiles` | Akun user + role + `password_hash` |
| `sessions` | Token sesi (`token` UUID, `expires_at`) |
| `qc_records` | Data QC harian (parameter & status JSONB, kolom `excluded`) |
| `lot_config` | Konfigurasi lot per instrumen |
| `qc_ai_logs` | Log AI extraction + rate limit (RLS dimatikan) |
| `maintenance_records` | Checklist maintenance |
| `uji_fungsi_records` | Hasil uji fungsi |
| `laporan_validasi` | Validasi laporan maintenance |
| `transfusion_documents` | Metadata dokumen transfusi (RLS dimatikan) |
| `penjamin_overrides` | Override badge/rename penjamin |
| `input_drafts` | Draft input harian untuk serah terima shift |
| `module_config` | Override tampilan modul di Portal Home |

RPC: `verify_login`, `check_ai_rate_limit`, `get_remaining_ai_scans`.

Data B3 dan Kunjungan **tidak** ada di Postgres — keduanya di Google Sheets.

Migrasi: `001`–`009`. Ada dua file berprefix `003` (`003_maintenance`, `003_security_hardening`) dan dua berprefix `004` (`004_qc_record_exclusion`, `004_transfusi_documents`), sehingga urutan leksikografis tidak sepenuhnya linear. Untuk transfusi, pastikan `004_transfusi_documents.sql` dijalankan sebelum `009_transfusi_scan_fields.sql`.

---

## Deployment

### Vercel (frontend)

- Build command `npm run build`, output `dist`.
- Pasang semua variabel `VITE_*` di Environment Variables Vercel (nilai ditanam saat build).
- `vercel.json` sudah me-rewrite semua path ke `/index.html` untuk SPA routing.

### Supabase

```bash
supabase link --project-ref <REF>
supabase db push            # perhatikan urutan 004_transfusi_documents → 009
supabase secrets set GEMINI_API_KEY=...
supabase functions deploy extract-qc --no-verify-jwt
supabase functions deploy upload-transfusi --no-verify-jwt
```

### Google

- Deploy skrip GAS untuk Kunjungan (dashboard/input/laporan) dan B3, lalu isi URL-nya di env frontend.
- Untuk Drive transfusi: `scripts/mint-gdrive-oauth.sh` lalu `scripts/setup-drive-secrets.sh` (lihat `HANDOVER_TRANSFUSI_DRIVE.md`).

### Smoke test pasca-deploy

1. Login dengan akun asli (bukan bypass dev).
2. Buka `/qc`, cek dashboard dan grafik L-J.
3. Buka `/kunjungan`; pastikan badge LIVE dan data bulan berjalan muncul.
4. Login sebagai admin, buka `/b3` dan `/admin/users`.
5. Buka `/tcm` tanpa login.
6. Upload satu PDF kecil di `/transfusi/input`, cek file masuk Drive.

---

## Testing & Kualitas

```bash
npm test          # Vitest, 15 file test
npm run test:watch
npm run lint
npm run build
```

- Unit test tersebar di `src/lib/__tests__`, `src/features/transfusi/__tests__`, dan `src/test`.
- Baseline saat ini (9 Des 2026): **133 lulus / 4 gagal** — `zscore.test.ts` (3) dan `lot-expiry.test.ts` (1). Lint juga masih memunculkan error lama. Jangan mengklaim suite hijau.
- `npm run build` adalah verifikasi build yang dipakai; typecheck belum bersih.
- Playwright hanya config, belum ada spec.

---

## Dokumentasi Tambahan

| Dokumen | Isi |
|---|---|
| [SUPABASE_AI_SETUP.md](./SUPABASE_AI_SETUP.md) | Setup & deploy Edge Function `extract-qc`, rate limit, troubleshooting |
| [HANDOVER_TRANSFUSI_DRIVE.md](./HANDOVER_TRANSFUSI_DRIVE.md) | Alur scan → Drive, keputusan OAuth, secret yang dibutuhkan |
| [PANDUAN_B3.md](./PANDUAN_B3.md) | Setup spreadsheet B3 + deploy `scripts/b3-gas-backend.js` |
| [1 GAS_DASHBOARD_2026.md](./1%20GAS_DASHBOARD_2026.md) | Skrip GAS untuk `VITE_GAS_KUNJUNGAN_URL` |
| [SUPABASE_MIGRATION.md](./SUPABASE_MIGRATION.md) | Catatan migrasi GAS → Supabase (historis) |
| [DATABASE_ACCESS.md](./DATABASE_ACCESS.md) | Cara inspeksi database (Studio/psql) |
| [AUTH_FIX_INSTRUCTIONS.md](./AUTH_FIX_INSTRUCTIONS.md) | Catatan historis perbaikan auth token |
| [docs/QC_CODE_REPORT.md](./docs/QC_CODE_REPORT.md) | Audit modul QC (temuan P0/P1/P2) |
| [docs/QC_ENGINE_TODO.md](./docs/QC_ENGINE_TODO.md) | Rencana rewrite engine Westgard |
| [docs/QC_RULES_CHANGELOG.md](./docs/QC_RULES_CHANGELOG.md) | Temuan fase-0 aturan QC |
| [docs/WESTGARD_RULES.md](./docs/WESTGARD_RULES.md) | Arti tiap aturan Westgard, lokasi kode, dan perbedaan antar-engine |
| [2 GAS_INPUT_HARIAN.md](./2%20GAS_INPUT_HARIAN.md) | Skrip GAS untuk `VITE_GAS_LAPORAN_URL` (laporan harian) |
| [3 GAS_INPUT_BULANAN.md](./3%20GAS_INPUT_BULANAN.md) | Skrip GAS v3 untuk `VITE_GAS_INPUT_URL` (input harian) |
| [MIGRASI_KE_GMAIL_LAB.md](./MIGRASI_KE_GMAIL_LAB.md) | Prosedur pindah arsip Transfusi ke akun Gmail lab (rotasi OAuth) |
| [PANDUAN_DOWNTIME_LAPORAN_KUNJUNGAN.md](./PANDUAN_DOWNTIME_LAPORAN_KUNJUNGAN.md) | Prosedur manual saat web kunjungan tidak bisa diakses |
| [PERBAIKAN_DOCUMENT_SCANNER.md](./PERBAIKAN_DOCUMENT_SCANNER.md) | Catatan historis perbaikan scanner Transfusi |

Panduan operasional HTML untuk input harian kunjungan: `panduan-input-harian.html`.

---

## Lisensi

Internal use only — RS Petrokimia Gresik.

---

*Dikembangkan untuk Unit Laboratorium RS Petrokimia Gresik.*

### Shift Handover

- Modul **Operan Shift** (Step 4 InputQC + halaman `/handover`), format buku operan standar lab. Tidak ada widget di halaman depan.
- Tabel `shift_handovers` (migrasi 011) — `petugas jsonb`, `items jsonb`, fallback localStorage saat mode demo.
- Tiga shift: Pagi 07–14, Siang 14–21, Malam 21–07 (default ikut jam WIB), satu dokumen per `(tanggal, shift)`.
- Petugas dipilih dari dropdown user aktif, ditampilkan sebagai `profiles.username` (bukan nama depan).
- Kategori item: `BELUM_ENTRY`, `BELUM_SAMPEL`, `FOLLOW_UP_RUJUKAN`, `SAMPEL_RUJUKAN`, `LAIN_LAIN`; per item: pasien, keterangan, target/tgl, lab rujukan (preset Biogen/Prodia/Pramita/PKM Alun-Alun/PMI/BBLK/PA), CITO, status `PENDING`/`DONE`, carry-over.
- Alur serah-terima mengikuti referensi: `open` → modal **Serahkan Shift** (petugas penyerah min. 2 + catatan umum) → `diserahkan` (terkunci, bisa **Batalkan Penyerahan**) → shift berikutnya modal **Timbang Terima Shift** (petugas penerima, preview pending) → `diterima` + item `PENDING` otomatis diteruskan sebagai carry-over ke shift berikutnya. Migrasi `013_handover_serah_terima_ref.sql`.
- `/handover`: kartu **Operan Saat Ini** dengan sub-blok **Menunggu Timbang Terima** di dalamnya — preview isi tiap dokumen `diserahkan` (petugas, jam serah, Catatan Shift, item per seksi buku operan) + tombol Lihat / Tinjau & Terima; kartu juga memuat shift aktif WIB (termasuk yang sudah `diterima`), petugas, Pending/Selesai/Total, hitungan per kategori, Catatan Shift, dan preview item per seksi inline, buka/edit; mode Daftar (per bulan) → Detail read-only + **Cetak** + **Salin Rekap WA** (6 bagian) + **Edit**; mode Edit langsung di Step 4 InputQC, tombol **Tarik Pending Shift Sebelumnya** saat dokumen kosong.
- `src/lib/handover-api.ts` — CRUD, `listWaitingHandovers`, `acceptHandover`, `prevShift`/`nextShift`, `groupItemsLikeBook`, `buildWhatsAppRecap` (termasuk Catatan Shift).
