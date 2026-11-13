# Migrasi Modul Transfusi ke Gmail Lab

> Dari: Gmail pribadi → Ke: Gmail lab (@gmail.com)
> Kode: **tidak ada yang diubah**. Hanya nilai secret yang diganti.
> Perkiraan waktu: 30–45 menit.

## Daftar Isi
1. Ringkasan & prinsip
2. Prasyarat
3. Tutorial: Setup Google Cloud Console (dari nol)
4. Langkah A — Transfer kepemilikan Drive & Sheet
5. Langkah B — Mint refresh token Gmail lab
6. Langkah C — Pasang secret + deploy
7. Langkah D — Verifikasi
8. Langkah E — Backup & rollback
9. Troubleshooting
10. Lampiran: nilai secret & ID

---

## 1. Ringkasan & prinsip

Akun Google **tidak tersimpan di kode**. Yang "menempel" ke akun hanyalah
**nilai** dari 5 secret Edge Function:

| Secret | Milik siapa | Berubah saat migrasi? |
|---|---|---|
| `GOOGLE_OAUTH_CLIENT_ID` | Cloud Project | ✗ tetap |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Cloud Project | ✗ tetap |
| `GOOGLE_OAUTH_REFRESH_TOKEN` | **akun Google** | ✓ **diganti** (ini intinya) |
| `GDRIVE_TRANSFUSI_FOLDER_ID` | folder Drive | ✗ tetap (ID sama, pemilik pindah) |
| `GTRANSFUSI_SHEET_ID` | spreadsheet | ✗ tetap |

Alur singkat:

```
Transfer kepemilikan folder+sheet ke Gmail lab
        │
        ▼
Mint refresh token BARU dengan login Gmail lab
        │
        ▼
Pasang 5 secret + deploy ulang upload-transfusi
        │
        ▼
Uji: PDF masuk Drive milik Gmail lab
```

**Aturan emas: saat browser terbuka di Langkah B, pastikan yang login adalah
Gmail LAB, bukan Gmail pribadi.** Memori browser sering masih menyimpan login
akun pribadi dari sesi sebelumnya.

---

## 2. Prasyarat

- [ ] Gmail lab sudah dibuat, bisa login, dan password tersimpan aman
- [ ] Akses ke [Google Cloud Console](https://console.cloud.google.com) dengan akun **yang punya project** (akun pribadi Anda — boleh, karena Cloud Project tidak ikut pindah)
- [ ] `supabase` CLI terpasang & sudah login (`supabase projects list` jalan)
- [ ] Sudah berada di root project: `cd ~/ramscl_workspace/lab-vision-qc`
- [ ] Akun pribadi masih bisa login (untuk Langkah A)

---

## 3. Tutorial: Setup Google Cloud Console (dari nol)

> Lewati bagian ini **hanya jika** semua sudah pernah dikerjakan sesi sebelumnya
> (Drive API aktif, consent In production, OAuth client Desktop). Kalau ragu,
> ikuti saja — aman diulang.

### 3.1 Pilih / buat project

1. Buka https://console.cloud.google.com
2. Di **bar paling atas**, klik dropdown project.
3. Pilih project yang sama dengan key Gemini modul QC (project lama).
   **Tidak perlu project baru** — client OAuth lama tetap dipakai.
4. Kalau belum punya project: **New Project** → beri nama, mis.
   `lab-vision-qc` → **Create**.

### 3.2 Aktifkan Google Drive API

1. Menu kiri → **APIs & Services** → **Library**
2. Cari **Google Drive API** → klik hasilnya → **Enable**
3. Status berubah jadi **Manage** = aktif ✓

### 3.3 Aktifkan Google Sheets API (untuk auto-isi arsip)

1. **APIs & Services** → **Library**
2. Cari **Google Sheets API** → **Enable**
3. Tunggu 1–2 menit setelah aktif sebelum menguji

### 3.4 OAuth consent screen → In production ⚠️ (langkah paling penting)

> Ini yang menentukan refresh token hidup lama atau mati 7 hari.

1. **APIs & Services** → **OAuth consent screen**
   (di UI baru: **Google Auth Platform** → **Audience**)
2. **User type: External** → **Create**
3. Isi:
   - **App name**: `Lab Vision Transfusi`
   - **User support email**: email Anda
   - **Developer contact email**: email Anda
4. **Scopes** → **Add or remove scopes** → tambahkan:
   - `https://www.googleapis.com/auth/drive`
   - `https://www.googleapis.com/auth/spreadsheets`
5. Halaman **Test users**: karena status masih Testing, tambahkan Gmail lab
   dulu di sini (opsional, untuk uji sebelum publish).
6. Klik **Publish app** → konfirmasi → status jadi **In production**.

> ⚠️ **Wajib**: kalau tetap di **Testing**, refresh token **mati dalam 7 hari**.
> Arsip RS tidak boleh begitu. Verifikasi Google **tidak perlu** untuk pemakaian
> sendiri / <100 user dikenal — abaikan prompt verifikasi setelah publish.
> Status yang benar: **In production** + unverified.

### 3.5 Buat OAuth client — Desktop app

> **Jika OAuth client sudah ada dari sesi sebelumnya, SKIP ke Langkah A.**
> Client lama (project & client_id/secret) tetap dipakai lewat mode `--from-env`.

Kalau belum ada:
1. **APIs & Services** → **Credentials** → **+ Create Credentials** →
   **OAuth client ID**
2. Application type: **Desktop app** (bukan Web, bukan Service account)
3. Nama: `lab-vision-drive-desktop` → **Create**
4. **Download JSON** → simpan di luar repo, mis.
   `~/Downloads/gdrive-oauth-client.json`

> 🔒 JSON ini + refresh token = kunci penuh ke Drive. **Jangan commit, jangan
> kirim via WhatsApp.**
>
> ❌ **Jangan** buat Service account. Google menolak unggahan SA ke My Drive
> Gmail (`storageQuotaExceeded`, kuota 0).

> ℹ️ Google sekarang **menyembunyikan tombol download JSON** untuk sebagian
> client. Kalau tak bisa unduh JSON, Anda tidak perlu itu — pakai mode
> `--from-env` di Langkah B yang membaca client_id/secret dari file env lama.

---

## 4. Langkah A — Transfer kepemilikan Drive & Sheet (akun pribadi)

> Semua dilakukan **manual di web**, login sebagai **Gmail pribadi**.

### A.1 Folder "Berkas Transfusi"

1. Buka Drive → folder **Berkas Transfusi**
2. Klik **Share** → masukkan alamat **Gmail lab** → atur **Editor** → **Send**
3. Setelah Gmail lab jadi Editor, buka lagi **Share** → pada baris Gmail lab
   klik dropdown perannya → pilih **Transfer ownership**
   (atau **Change owner**)
4. Konfirmasi → **Send invitation**. Gmail lab akan menerima email
   "permintaan transfer kepemilikan" → **buka & terima** dari akun lab.

> ⚠️ Google kadang **menyembunyikan/menolak** opsi "Transfer ownership" untuk
> Gmail↔Gmail. **Kalau gagal, share Editor saja sudah cukup** — modul tetap
> jalan penuh; kepemilikan tinggal di akun pribadi (lihat Plan B di §9).
>
> ⚠️ Kepemilikan folder **tidak otomatis** memindahkan file di dalamnya.
> Jika ingin file lama ikut pindah, transfer juga (atau abaikan — arsip lama
> tetap bisa diakses selama akun pribadi masih ada).

### A.2 Spreadsheet "Arsip Transfusi"

1. Buka file spreadsheet arsip
2. **Share** → Gmail lab sebagai **Editor** → kirim
3. Buka lagi **Share** → dropdown Gmail lab → **Transfer ownership** → konfirmasi
4. Terima undangan dari akun lab

### A.3 Catat ID (nilai tidak berubah)

- **Folder ID**: `1zIG5k1CnGhjj6Sz3x6DMstM1_pIWLmEg`
- **Sheet ID**: `1Jb_OnAaZte-BHYEkh2ZJUtHqG7MmiDucUPCgYCBcUYA`

> ID tidak berubah saat kepemilikan pindah. Buka folder/sheet → lihat URL untuk
> konfirmasi. Ambil hanya bagian setelah `/folders/` (folder) atau di antara
> `/spreadsheets/d/` dan `/edit` (sheet), **tanpa** `?usp=...`.

---

## 5. Langkah B — Mint refresh token Gmail lab

> ⚠️ **TUTUP semua sesi Gmail pribadi di browser dulu**, atau gunakan jendela
> **Incognito**. Saat script membuka browser, PASTIKAN login Gmail LAB.

Jalankan dari root project:

```bash
cd ~/ramscl_workspace/lab-vision-qc

bash scripts/mint-gdrive-oauth.sh --from-env ~/.config/lab-vision-qc/gdrive-oauth.env
```

Yang terjadi:
1. Script membaca `client_id` / `client_secret` dari file env lama
   (Cloud Project tetap sama — tidak perlu buat client baru)
2. Browser terbuka → **login dengan Gmail LAB**
3. Kalau muncul **"Google hasn't verified this app"**:
   **Advanced** → **Go to Lab Vision Transfusi (unsafe)** → **Allow**
4. Script menyimpan token baru &
   mem-backup file lama ke `gdrive-oauth.env.bak`

**Cek output — WAJIB:**

- ✅ Muncul: `✓ Refresh token disimpan: .../gdrive-oauth.env`
- ✅ **Tidak** ada baris `refresh_token_expires_in` (kalau ada angkanya →
  consent masih Testing → kembali ke §3.4, publish, ulangi)

Setelah selesai, **verifikasi identitas token** (opsional tapi disarankan):

```bash
# Lihat sufiks refresh token — harus berbeda dari sebelumnya
grep GOOGLE_OAUTH_REFRESH_TOKEN ~/.config/lab-vision-qc/gdrive-oauth.env | tail -c 8
```

> Mode `--from-env` butuh file env lama ada. Kalau file lama hilang, pakai
> mode JSON: `bash scripts/mint-gdrive-oauth.sh ~/Downloads/gdrive-oauth-client.json`

---

## 6. Langkah C — Pasang secret + deploy

```bash
cd ~/ramscl_workspace/lab-vision-qc

# Pastikan project tertaut (sekali saja)
supabase link --project-ref tpyocjcjoucyymsptbbw

bash scripts/setup-drive-secrets.sh \
  ~/.config/lab-vision-qc/gdrive-oauth.env \
  1zIG5k1CnGhjj6Sz3x6DMstM1_pIWLmEg \
  1Jb_OnAaZte-BHYEkh2ZJUtHqG7MmiDucUPCgYCBcUYA
```

Yang dilakukan script:
1. Memvalidasi file env (menolak JSON service account)
2. Menimpa 5 secret (`GOOGLE_OAUTH_*` → token Gmail lab, folder & sheet ID)
3. Memverifikasi via `supabase secrets list`
4. `supabase functions deploy upload-transfusi --no-verify-jwt`

Cek manual bila perlu:

```bash
supabase secrets list
# harus ada: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET,
#            GOOGLE_OAUTH_REFRESH_TOKEN, GDRIVE_TRANSFUSI_FOLDER_ID,
#            GTRANSFUSI_SHEET_ID
```

---

## 7. Langkah D — Verifikasi (jangan dilewati)

### D.1 Cek migrasi DB (sekali saja, kalau belum)
Supabase Dashboard → SQL Editor:
```sql
select column_name from information_schema.columns
where table_name = 'transfusion_documents';
-- harus memuat: blood_product, bag_number, blood_type_rh, origin, dst.
```
Kalau kolom belum ada, jalankan berurutan:
1. `supabase/migrations/004_transfusi_documents.sql`
2. `supabase/migrations/009_transfusi_scan_fields.sql`

### D.2 Uji dari HP (bukan laptop — inti fiturnya kamera)
1. Login portal → **Transfusi Darah → Scan Baru**
2. Isi nama pasien, No. RM, produk darah, jumlah kantong, goldar, nomor kantong, asal kantong
3. Ambil foto → Simpan
4. **Hasil yang harus benar:**
   - PDF muncul di `Berkas Transfusi / YYYY / MM` — **milik Gmail LAB**
   - Nama file: `Transfusi_Nama_NoRM_YYYYMMDD_PRC.pdf`
   - Satu baris baru di tab **Arsip Transfusi**
   - Data baru di tabel `transfusion_documents`, `request_date` = tanggal form

### D.3 Konfirmasi migrasi benar
- Buka Drive **Gmail lab** → file uji harus ada ✓
- Buka Drive **Gmail pribadi** → file barus **tidak** muncul ✓

### D.4 Uji penolakan
- Coba simpan tanpa nama pasien → harus muncul pesan jelas, **tidak ada file** masuk Drive

---

## 8. Langkah E — Backup & rollback

- File `~/.config/lab-vision-qc/gdrive-oauth.env.bak` = token **Gmail pribadi**
  (otomatis dibuat Langkah B). **Simpan** untuk rollback.
- Karena Anda memilih **"biarkan (backup)"**, **JANGAN** revoke akses di
  https://myaccount.google.com/permissions.

**Rollback ke Gmail pribadi** (kalau perlu kembali):
```bash
bash scripts/setup-drive-secrets.sh \
  ~/.config/lab-vision-qc/gdrive-oauth.env.bak \
  1zIG5k1CnGhjj6Sz3x6DMstM1_pIWLmEg \
  1Jb_OnAaZte-BHYEkh2ZJUtHqG7MmiDucUPCgYCBcUYA
```
> Rollback hanya berhasil bila akun pribadi **masih punya akses Editor** ke
> folder & sheet (karena itu jangan di-revoke).

---

## 9. Troubleshooting

| Gejala / pesan | Penyebab & perbaikan |
|---|---|
| `invalid_grant` | Token dicabut / di-mint saat Testing. Pastikan consent **In production**, cabut grant lama, mint ulang Langkah B |
| `refresh_token_expires_in = 604800` | Consent masih **Testing**. Publish (§3.4), mint ulang |
| `Folder Drive tidak bisa diakses` / 404 | Gmail lab belum di-share ke folder (Langkah A), atau mint dengan akun salah |
| `Spreadsheet tidak ditemukan` / 403 Sheet | Sheet belum di-share ke Gmail lab, atau Sheets API belum aktif (§3.3) |
| `storageQuotaExceeded` | Fungsi lama (service account) masih ter-deploy → deploy ulang Langkah C |
| File PDF **tidak** muncul di Drive lab | Salah login saat mint → cek sufiks token, mint ulang |
| File malah muncul di Drive pribadi | Masih pakai token lama → ulangi Langkah B & C |
| `GOOGLE_OAUTH_* belum di-set` | `setup-drive-secrets.sh` gagal → cek `supabase secrets list` |
| Toast kuning "sheet_warning" saat upload | Upload tetap sukses; Sheet gagal. Cek share Editor & Sheets API |

**Plan B — transfer kepemilikan ditolak Google:**
1. Di akun lab: buat folder baru `Berkas Transfusi` + spreadsheet baru (tab `Arsip Transfusi`, 16 kolom)
2. Salin isi file lama ke folder baru (opsional)
3. Ambil ID baru → pakai di Langkah C
> Modul tidak butuh kepemilikan penuh — **share Editor sudah cukup**.

---

## 10. Lampiran

### Nilai yang berubah saat migrasi
| Secret | Sebelum | Sesudah |
|---|---|---|
| `GOOGLE_OAUTH_REFRESH_TOKEN` | token Gmail pribadi | **token Gmail lab** (baru) |
| `GDRIVE_TRANSFUSI_FOLDER_ID` | `1zIG5k1...` | `1zIG5k1...` (sama, pemilik pindah) |
| `GTRANSFUSI_SHEET_ID` | `1Jb_OnA...` | `1Jb_OnA...` (sama, pemilik pindah) |
| Client ID / Secret | project | project (sama) |

### Referensi
- Consent screen: https://console.cloud.google.com/apis/credentials/consent
- Credentials: https://console.cloud.google.com/apis/credentials
- Cabut izin akun: https://myaccount.google.com/permissions
- Handover teknis: `HANDOVER_TRANSFUSI_DRIVE.md`
- Panduan Console interaktif: `.scratch/gdrive-setup.html`

### Yang TIDAK berubah
- Kode `supabase/functions/upload-transfusi/*`, frontend — **nol perubahan**
- Dokumen lama di DB & Drive tetap bisa dipreview
  (`DocumentPreview.tsx` pakai file ID per-dokumen)