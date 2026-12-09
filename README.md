# Sistem SIDUPER

Dashboard internal untuk mengelola data siswa, placement, OJT, dokumen, dan laporan. Frontend menggunakan React dan MUI; API Express membaca serta menyimpan data melalui service account Google Sheets dari sisi server.

## Mulai lokal

Memerlukan Node.js 22.12+.

1. Buat akun admin lokal dengan `npm run create-user`. Kata sandi disimpan sebagai hash scrypt.
2. Pastikan `.env` menunjuk ke spreadsheet SIDUPER dan kredensial service account.
3. Jalankan `npm run dev`, lalu buka `http://127.0.0.1:5173`. API berjalan pada port 3001 dan terikat ke loopback.

File `.env` lokal sudah diarahkan ke spreadsheet produksi. JSON key tetap berada di luar project. Jangan menaruh key di `src`, `public`, `dist`, atau Git. File `.env`, akun, dan sesi lokal berada di penyimpanan privat dan diabaikan Git.

## Konfigurasi produksi

Server memakai environment variable berikut:

- `GOOGLE_SPREADSHEET_ID`: ID workbook produksi.
- `GOOGLE_SERVICE_ACCOUNT_JSON`: seluruh JSON service account, disimpan sebagai secret pada lingkungan server. Untuk penggunaan lokal, `GOOGLE_SERVICE_ACCOUNT_FILE` dapat menunjuk ke file JSON di luar project. Jika keduanya diisi, JSON environment variable dipakai.
- `SESSION_SECRET`: secret sesi acak dengan panjang minimal 32 karakter.
- `USERS_FILE` dan `SESSION_DIR`: lokasi persisten yang hanya dapat diakses server untuk akun dan sesi.
- `HOST` dan `PORT`: alamat bind lokal; konfigurasi saat ini sengaja membatasi server ke `127.0.0.1` atau `localhost`.

Contoh nama variabel tersedia di `.env.example`. Jangan commit nilai credential atau secret. Server membuat JWT service account dengan scope `https://www.googleapis.com/auth/spreadsheets`, karena form SIDUPER memiliki fitur CRUD. Seluruh request baca dashboard menggunakan HTTP GET; pengujian integrasi tidak menulis ke workbook.

## Pemetaan data

API membaca range `A:ZZ` pada tab `Data Siswa`, `Data Siswa Duper`, `Data Proses Placement`, `Data Proses OJT`, dan `Data Proses Dokumen`. Nama field berasal dari header baris pertama, sehingga urutan kolom tidak menjadi kunci mapping. Relasi proses memakai `No. Induk` bila tersedia dan unik pada kedua tab; jika tidak, API memakai `No` bila unik pada tab profil dan tab proses. Baris yang kuncinya tidak unik atau tidak cocok ditandai tidak terhubung, tidak dipasangkan berdasarkan nama.

Cache hanya berada di memori server selama lima menit dan tidak ada snapshot spreadsheet di disk atau browser. Jika sumber tidak dapat dibaca saat server baru mulai, API mengembalikan error tanpa data contoh. Ubah environment variable koneksi lalu restart server agar koneksi dan cache dimulai dari workbook yang benar.

`Design ID Card Karsis` belum dapat dipetakan ke tampilan karena tab tersebut belum memiliki header. Tab ini tidak diubah.

## Build produksi lokal

Jalankan `npm run build` untuk typecheck dan build frontend. Atur `NODE_ENV=production`, lalu jalankan `npm start` untuk membuka bundle dari API server.
