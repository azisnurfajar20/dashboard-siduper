# Aktivasi Supabase Auth di SIDUPER

SIDUPER menggunakan Supabase Auth untuk password dan Google Sheets API untuk profil, role, hak akses, serta cakupan sekolah. Instalasi di `D:\siduper` disetel ke `AUTH_PROVIDER=local` hingga project Supabase dan akun Super Admin pertama siap. Untuk aktivasi, gunakan project Supabase yang sudah Anda miliki.

## 1. Siapkan Google Sheets

1. Buka **Share** di kedua workbook. Bagikan masing-masing langsung ke alamat email service account yang digunakan server. Untuk workbook siswa, gunakan **Editor** jika CRUD operasional tetap dipakai, atau **Viewer** untuk monitoring. Untuk workbook User Management, gunakan **Editor** jika SIDUPER akan menyimpan profil, sekolah, izin, dan waktu login.
2. Ubah **General access** pada masing-masing workbook ke **Restricted** setelah akses langsung service account diverifikasi. Guru mengakses data melalui dashboard.
3. Pertahankan tab `USERS`, `SCHOOLS`, dan `ROLES`. SIDUPER memetakan data menggunakan header pada baris pertama. Gunakan format **Plain text** untuk identifier dan username agar formatnya terjaga. Jika owner menyetujui perluasan struktur, tambahkan bagian yang diperlukan berikut.

| Lokasi | Header | Penggunaan |
| --- | --- | --- |
| `USERS` | `DEPARTMENT` | Wajib untuk akun `STAFF`. Pilihan `DOKUMEN`, `OJT`, `PLACEMENT`, atau `ADMINISTRASI`. |
| `USERS` | `CREATED_AT`, `UPDATED_AT`, `LAST_LOGIN` | SIDUPER mengisi waktu yang relevan setelah kolom tersedia. Waktu disimpan dalam ISO 8601. |
| `ROLES` | `STATUS` | Opsional. Isi setiap role yang digunakan dengan `ACTIVE` saat menambahkan header. |
| `PERMISSIONS` | `ROLE`, `MODULE`, `CAN_VIEW`, `CAN_CREATE`, `CAN_UPDATE`, `CAN_DELETE`, `CAN_EXPORT` | Opsional. Gunakan `TRUE` atau `FALSE`. Siapkan daftar modul lengkap untuk setiap role yang ingin dikustomisasi. |

Tanpa aturan kustom, SIDUPER memberi izin bawaan sesuai role. Saat role memiliki baris di `PERMISSIONS`, modul yang tercatat dan memiliki `CAN_VIEW=TRUE` menjadi modul yang diizinkan, dengan batas role tetap berlaku. Profil sendiri dan modul pengelolaan inti Super Admin selalu tersedia. Untuk mengizinkan ekspor guru secara khusus, atur `reports` dengan `CAN_VIEW` dan `CAN_EXPORT` bernilai `TRUE`, lalu sertakan juga seluruh modul guru lain yang perlu terbuka. Semua aksi tulis guru ditolak server.

Untuk guru, isi `USERS.SCHOOL_ID` dengan ID sekolah aktif di `SCHOOLS`. Jika profil siswa hanya memiliki `Asal Sekolah`, nama sekolah harus cocok penuh setelah spasi dan kapitalisasi dinormalisasi. Periksa halaman **School Management** untuk jumlah siswa terkait. Kecocokan ganda atau konflik ID dan nama menahan akses ke baris tersebut. Guru menerima data setelah pembacaan roster terkini terverifikasi. Jaga keunikan `No` pada profil siswa.

## 2. Konfigurasi project Supabase

1. Buka project Anda. Ambil Project URL dan kedua key dari bagian **Connect** atau **Project Settings → API Keys**. Gunakan publishable key atau legacy anon key untuk `SUPABASE_PUBLISHABLE_KEY`. Gunakan secret key atau legacy service role key untuk `SUPABASE_SERVICE_ROLE_KEY`. Simpan nilai tersebut melalui environment server.
2. Pada **Authentication → Providers**, aktifkan metode Email/password. Nonaktifkan pendaftaran publik pada pengaturan Auth. Atur SMTP pada **Authentication → SMTP Settings** untuk email produksi, lalu uji pengiriman pada akun uji. [Panduan Supabase untuk password](https://supabase.com/docs/guides/auth/passwords)
3. Di **Authentication → URL Configuration**, isi **Site URL** dengan origin SIDUPER, misalnya `https://siduper.domain-anda.id`. Pada **Redirect URLs**, tambahkan `https://siduper.domain-anda.id/authentication/reset-password`. Untuk pengujian development dengan Vite, tambahkan `http://127.0.0.1:5173/authentication/reset-password`. Pilih origin yang persis sama dengan `APP_ORIGIN`. [Panduan Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
4. Pada **Authentication → Email Templates → Reset Password**, gunakan tautan berikut dalam template. Fragmen URL membawa token ke browser dan form mengirimkannya ke backend saat pengguna menetapkan password. [Panduan template email Supabase](https://supabase.com/docs/guides/auth/auth-email-templates)

```html
<a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Atur kata sandi SIDUPER</a>
```

5. Buka **Authentication → Users**, lalu buat atau pilih akun Email/password milik Super Admin. Verifikasi email akun dan salin UUID dari kolom **User UID**. Pada baris terkait di `USERS`, isi `USER_ID` unik, `USERNAME` unik dengan 3–64 karakter huruf/angka/titik/garis/pemisah, `EMAIL` yang sama, `AUTH_USER_ID` sesuai UUID, `FULL_NAME`, `ROLE=SUPER_ADMIN`, dan `STATUS=ACTIVE`. `SCHOOL_ID` boleh kosong untuk akun internal. Simpan password hanya di Supabase Auth.
6. Sesudah Super Admin dapat masuk, gunakan **User Management** untuk membuat akun lain. Untuk akun Supabase yang sudah ada, tautkan profil ke UUID dan email akun tersebut lewat workbook, seperti pada langkah Super Admin pertama. Perubahan nama akun, role, dan sekolah dibaca ulang dari workbook oleh backend.

## 3. Environment SIDUPER

Untuk pengujian lokal, isi `D:\siduper\.env.local` dengan nilai Supabase dan pengaturan origin yang diperlukan. Nilai dari process environment didahulukan, diikuti `.env.local` lalu `.env`. Mulai ulang proses SIDUPER setelah mengganti konfigurasi. Gunakan `npm run dev` untuk Vite pada port 5173 atau `npm run build` dan `npm start` untuk menjalankan Express dan frontend hasil build pada origin API.

| Environment variable | Isi |
| --- | --- |
| `AUTH_PROVIDER` | `supabase` setelah akun pertama siap. `local` untuk instalasi lama sebelum aktivasi. |
| `APP_ORIGIN` | Origin aplikasi. Contoh Vite lokal `http://127.0.0.1:5173`, Express lokal `http://127.0.0.1:3001`, production `https://siduper.domain-anda.id`. |
| `SUPABASE_URL` | Project URL HTTPS. |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key atau legacy anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key atau legacy service role key. Wajib untuk Vercel, pembuatan akun, dan perubahan email Supabase. |
| `SESSION_SECRET` | Nilai acak stabil minimal 32 karakter. Pertahankan di seluruh instance pada environment yang sama. Mengganti nilai mengakhiri sesi yang ada. |
| `GOOGLE_SPREADSHEET_ID` | ID workbook siswa yang sudah digunakan. |
| `GOOGLE_SHEETS_USER_SPREADSHEET_ID` | ID terpisah untuk User Management. Sudah diisi pada `.env` lokal. |
| `GOOGLE_SHEETS_USERS_TAB`, `GOOGLE_SHEETS_ROLES_TAB`, `GOOGLE_SHEETS_SCHOOLS_TAB`, `GOOGLE_SHEETS_PERMISSIONS_TAB` | Isi jika nama tab berbeda dari `USERS`, `ROLES`, `SCHOOLS`, dan `PERMISSIONS`. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Salah satu pilihan penyimpanan, berisi JSON service account utuh. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` dan `GOOGLE_PRIVATE_KEY` | Pilihan pengganti JSON. Private key menerima newline asli atau escape literal `\n`. |
| `GOOGLE_SERVICE_ACCOUNT_FILE` | Pilihan lokal untuk jalur file JSON yang sudah ada. Biarkan konfigurasi yang sekarang jika masih digunakan. |
| `GOOGLE_USER_SERVICE_ACCOUNT_JSON`, `GOOGLE_USER_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_USER_PRIVATE_KEY`, atau `GOOGLE_USER_SERVICE_ACCOUNT_FILE` | Opsional bila workbook User Management menggunakan service account berbeda. Jika kosong, SIDUPER menggunakan service account yang sama. |

Gunakan satu format credential per service account. Environment file lokal dan hasil build server tidak masuk ke Git. `HOST`, `PORT`, `USERS_FILE`, dan `SESSION_DIR` merupakan pengaturan proses lokal. File sesi lokal Supabase menyimpan token dalam bentuk terenkripsi. Di browser, SIDUPER menggunakan cookie ID sesi `HttpOnly` dan `SameSite=Strict`, dengan `Secure` pada HTTPS.

## 4. Vercel

1. Di Supabase **SQL Editor**, jalankan skrip `D:\siduper\docs\supabase-access.sql` pada project yang digunakan untuk environment tujuan. Skrip menyiapkan tabel sesi, audit, dan penguncian perubahan User Management dengan RLS dan akses server. Pada proyek multi-instance, pertahankan data serta tabel ini ketika redeploy. Atur pekerjaan pemeliharaan internal untuk menghapus sesi dengan `expires_at < now()` secara berkala, termasuk tombstone yang sudah lewat masa retensinya.
2. Hubungkan root SIDUPER sebagai project **Express**. Gunakan Node.js 22.12 atau lebih baru dan build command `npm run build:vercel` dari `vercel.json`. Biarkan pengaturan output directory menggunakan preset. [Panduan Express di Vercel](https://vercel.com/docs/frameworks/backend/express)
3. Di **Project → Settings → Environment Variables**, isi variabel yang diperlukan dari tabel di atas untuk Production. Gunakan JSON atau pasangan email/private key untuk Google pada Vercel. Untuk Preview, gunakan origin stabil yang terdaftar pada Supabase serta akun dan workbook uji yang terpisah. Hindari menyalin akses workbook production ke Preview.
4. Atur rate limit di Vercel Firewall untuk jalur `/api/auth/login`, `/api/auth/forgot-password`, dan `/api/auth/reset-password` jika digunakan pada beberapa instance. Pembatas SIDUPER di proses Express bekerja per instance. Pastikan SMTP dan redirect memakai domain deployment yang sama.
5. Lakukan deployment setelah verifikasi pada data uji. Uji login seluruh role, pemulihan password, pembatasan sekolah, akun nonaktif, audit, dan pembuatan akun dengan alur kompensasi. Periksa log jika *Audit Log* menunjukkan perubahan `pending`, lalu cocokkan akun Supabase dan baris Google Sheets sebelum mencoba ulang.

## Verifikasi lokal

Jalankan `npm run test:access`, `npm run test:tracking`, `npm run typecheck`, dan `npm run build:vercel` dari root SIDUPER. Uji koneksi Google dan Supabase melalui environment milik host aplikasi. Gunakan workbook dan akun terisolasi untuk pengujian yang menulis data. Jika izin Google Sheets berubah atau direktori pengguna gagal diverifikasi, SIDUPER menolak permintaan yang membutuhkan otorisasi.

