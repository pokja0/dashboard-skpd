# Dashboard Kinerja Kepala Perangkat Daerah 2026

Dashboard ringkasan dan rincian kinerja kepala Perangkat Daerah Pemerintah Provinsi
Sulawesi Barat. Sumber data: **Rekap Tim Staf Sekda**.

## Isi

- **Ringkasan** — tiga indikator utama, tren bulanan, prioritas tindak lanjut, tujuan
  perjalanan dinas, dan peringkat Perangkat Daerah.
- **Daftar Perangkat Daerah** - pencarian, filter kelompok, filter periode bulanan
  (default semua bulan, pilihan mundur sampai Januari, atau rentang khusus), nomor urut,
  pengurutan per kategori, serta unduhan PDF dan XLSX.
- **Detail unit** — komposisi kehadiran, tren bulanan, grafik tujuan perjalanan,
  daftar lengkap disposisi, perjalanan, dan kehadiran, serta unduhan PDF dan XLSX.
- **Metodologi** — definisi indikator, periode, dan catatan data.
- **Login** — menu Perangkat Daerah hanya dapat diakses akun yang dibuat superadmin.
- **Superadmin** — pembuatan akun, catatan kualitas data, dan data mentah spreadsheet.
- Tampilan responsif dan mode terang/gelap.

## Menjalankan

```bash
bun install
bun run dev
```

Buka alamat yang ditampilkan Vite. Untuk build produksi:

```bash
bun run build
bun run start
```

Aplikasi memakai `@sveltejs/adapter-node`, sehingga build menghasilkan server Node di
`build/`. Jalankan dari direktori proyek agar folder `data/` dapat ditemukan.

## Akun dan akses

Saat pertama kali dijalankan, aplikasi membuat satu akun superadmin:

- Username: `diskusidc6`
- Kata sandi: `Sulbar2026!`

Segera ganti kata sandi bawaan dengan mengatur variabel lingkungan sebelum menjalankan
aplikasi pertama kali, lalu hapus `data/accounts.json` agar akun dibuat ulang:

| Variabel | Fungsi |
| --- | --- |
| `SUPERADMIN_USERNAME` | Username superadmin (default `diskusidc6`) |
| `SUPERADMIN_PASSWORD` | Kata sandi superadmin (default `Sulbar2026!`) |
| `AUTH_SECRET` | Kunci tanda tangan cookie sesi; wajib diatur di produksi |
| `ACCOUNTS_FILE` | Lokasi berkas akun (default `data/accounts.json`) |
| `REKAP_CSV` | Lokasi CSV mentah (default `data/rekap-tim-staf-sekda.csv`) |

Superadmin dapat membuat akun pengguna biasa melalui halaman **Admin**. Akun pengguna
hanya dapat membuka menu Perangkat Daerah dan tidak dapat mengakses halaman Admin.

## Data

Dashboard membaca data langsung dari Google Sheet pada setiap request/refresh melalui server
(`src/lib/server/sheet-data.ts`), lalu mengolahnya di runtime. `data/rekap-tim-staf-sekda.csv`
dan `src/lib/data/rekap.json` tetap disimpan sebagai cadangan bila Google Sheet gagal diakses.

Data mentah cadangan: `data/rekap-tim-staf-sekda.csv`  
Data olahan cadangan: `src/lib/data/rekap.json`

Kehadiran dihitung dari status **Hadir Langsung, Diwakili, Dinas Luar, dan Sakit**. Periode dan bulan
disposisi mengikuti kolom **Tenggat Waktu**. Rincian seluruh status tetap ditampilkan pada halaman
detail unit. Nilai Reward & Punishment dihitung dengan
rumus `((persentase kehadiran + persentase disposisi) / 2) x 30%`. Jika tidak ada catatan
kehadiran atau disposisi pada periode yang dipilih, komponen tersebut dianggap 100% agar nilai
tetap dapat dihitung. Nilai ini masih di level unit; penilaian individual memerlukan data masa
jabatan kepala yang terverifikasi.

Data perjalanan kini menyertakan nama pelaku perjalanan. Detail unit menampilkan riwayat atau
kandidat kepala beserta status verifikasi, sedangkan halaman superadmin memuat daftar kandidat
pergantian kepala dan varian ejaan nama untuk ditinjau.

Untuk membangun ulang data olahan (butuh Python 3):

```bash
bun run data:build
```

Skrip pengolahan ada di `scripts/build_data.py` dan hanya memakai pustaka standar
Python. Skrip menormalkan nama unit, membersihkan duplikat, memperbaiki tanggal, lalu
menulis JSON yang dipakai aplikasi. Catatan perbaikan (baris duplikat, tanggal salah,
baris tanpa nama, baris non-SKPD) ikut ditulis ke `rekap.json` dan ditampilkan pada
halaman superadmin.

### Sinkronisasi Google Sheet

Sumber publik:
`https://docs.google.com/spreadsheets/d/1Ryi-NH8Bb1PB3E0ejlTvf3_YDNzsOb7WL0mY8cSpCvo/edit?gid=874698858`

Secara default server mengambil ulang CSV dari Google Sheet pada setiap request (tanpa cache
lintas-request), sehingga refresh halaman menampilkan data terbaru. URL CSV dapat diganti lewat
environment variable `SHEET_CSV_URL`; isi `SHEET_CACHE_TTL_MS` bila ingin memberi cache
opsional dalam milidetik.

Pipeline file statis tetap tersedia sebagai cadangan dan arsip:

```bash
bun run data:sync      # tarik CSV lalu bangun ulang rekap.json
bun run data:watch     # pantau perubahan tiap 5 menit saat pengembangan
bun run data:sync:build
```

## Deploy ke Vercel

Build lokal memakai `@sveltejs/adapter-node`; saat build di Vercel, konfigurasi otomatis
memakai `@sveltejs/adapter-vercel`.

Langkah deploy:

1. Hubungkan repositori GitHub ke Vercel.
2. Atur environment variable di Vercel:
   - `SUPERADMIN_USERNAME` — default `diskusidc6`
   - `SUPERADMIN_PASSWORD` — wajib diatur
   - `AUTH_SECRET` — wajib diatur, gunakan string acak panjang
3. Deploy. Vercel akan menjalankan `bun run build`.
4. Opsional: aktifkan GitHub Actions pada repositori. Workflow
   `.github/workflows/sync-sheet.yml` berjalan setiap 10 menit untuk memperbarui salinan
   cadangan `data/rekap-tim-staf-sekda.csv` dan `src/lib/data/rekap.json`.

Data utama sudah dibaca live dari Google Sheet saat halaman dibuka/di-refresh, jadi tidak
perlu menunggu jadwal GitHub Actions atau build ulang Vercel.

Catatan Vercel:

- `data/accounts.json` tidak dipakai karena filesystem Vercel read-only. Akun superadmin
  dibaca dari environment variable.
- Pembuatan akun pengguna dinonaktifkan di Vercel. Untuk akun pengguna, diperlukan
  database eksternal (misalnya Neon Postgres atau Upstash Redis).
- CSV mentah dan `rekap.json` ikut dibundel sebagai cadangan; halaman data mentah dan unduhan
  CSV juga mengambil data live dari Google Sheet.

## Teknologi

- SvelteKit 3 + Svelte 5
- Vite
- Bun
- `@sveltejs/adapter-node`
- Autentikasi: cookie sesi bertanda tangan, kata sandi di-hash dengan scrypt
- Grafik SVG tanpa pustaka chart tambahan
- Unduhan PDF: jsPDF + jspdf-autotable
- Unduhan XLSX: SheetJS
- Font lokal: Plus Jakarta Sans dan Bricolage Grotesque

## Logo

Lambang Provinsi Sulawesi Barat, digunakan sebagai identitas pemerintah daerah pada
header dan footer.
