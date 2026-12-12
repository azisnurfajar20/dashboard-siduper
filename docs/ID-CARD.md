# ID Card SIDUPER

Implementasi satu sisi menggunakan `public/id-card/template.png` (1004 Ã— 638). Pilih siswa untuk preview otomatis; unduh PNG/PDF individual, ZIP/PDF massal, atau buka dialog cetak. Maksimal 100 siswa per unduhan, proses berurutan, kegagalan dilaporkan per siswa. Tidak ada penulisan Sheets/Drive maupun penyimpanan kartu permanen.

## Mapping

| Data kartu | Header sumber Data Siswa Duper |
|---|---|
| Nama | Nama Siswa |
| Student Number | No. Induk |
| D.O.B | Tanggal Lahir |
| Department | Jurusan |
| Angkatan | Tahun |
| Foto | Foto; proxy autentikasi yang sudah tersedia |
| QR default | Folder Drive yang cocok secara unik dengan tahun dan nama/nomor induk |

Kode Batch global seperti XLIII tidak dianggap sebagai GELOMBANG I/II. Pencocokan ambigu diblokir. Mode QR identifier tersedia sebagai pilihan eksplisit dan tidak membuka folder. Foto dan data wajib yang tidak valid memblokir export.

## Konfigurasi

Folder induk yang diberikan pemilik disimpan sebagai konfigurasi nonrahasia di `server/id-card-config.mjs`. Environment opsional `GOOGLE_DRIVE_STUDENT_FOLDER_ID` dapat mengganti nilai tersebut. Nilai folder saat ini: `1nkrkcXayfisldkURGvA245NGiuzGJ6a4`. Service account tetap memerlukan akses Viewer dan Drive API aktif. Izin siswa membuka folder harus diatur terpisah di Google Drive.

Tanggal diatur di halaman; opsi satu tahun sejak penerbitan mengikuti instruksi implementasi terbaru. Masa berlaku lain, termasuk dua tahun setelah lulus, dapat diisi manual. Tanggal tidak ditulis kembali ke Sheets.

Pengaturan Template hanya tampil untuk ADMIN/SUPER_ADMIN. Posisi, font, warna, visibility, foto dan QR bisa diedit; layout tersimpan per akun di browser, dapat Export/Import JSON untuk perangkat lain. Tidak tersimpan di filesystem production.

Lebar cetak default 85,60 mm; tinggi mengikuti rasio asli template (sekitar 54,40 mm). PNG 300/600 DPI memiliki metadata DPI yang sesuai. Resolusi aset asli tetap membatasi detail foto/template. Satu siswa menghasilkan satu halaman PDF.

## Perbaikan 12 Desember 2026

- User Management berhasil dibaca langsung: lima akun, schema valid. Penyebab historis screenshot tidak dapat dibuktikan tanpa log saat kejadian.
- Pembacaan otorisasi sebelumnya mengirim dua request Sheets pada setiap request foto. Cache otorisasi lima detik dan deduplikasi request mengurangi risiko kuota. Cache dihapus setelah perubahan; tidak ada fallback otorisasi kedaluwarsa ketika pembacaan gagal. Perubahan hak akses dari luar aplikasi terlihat paling lambat setelah lima detik pada request berikutnya.
- Pesan 429/403/404 membedakan kuota, izin, dan spreadsheet tidak ditemukan tanpa membocorkan credential.
- Folder induk kini memiliki konfigurasi yang ikut deployment, bukan hanya `.env.local`.
- Template disertakan dalam file tracing Vercel dan disajikan sebagai image/png sebelum middleware backend.

## Verifikasi

Audit baca data asli: 1083 siswa, 1082 tautan foto, 602 metadata lengkap, 691 folder cocok, 597 lengkap dengan folder. Satu foto privat berhasil dibaca sebagai JPEG. Sebanyak 481 profil bermasalah pada nomor induk kosong/duplikat, tiga tanggal lahir tidak valid dan satu program kosong (kategori dapat tumpang tindih). Data sumber tidak diubah.

25 tes ID Card, renderer, akses dan foto lulus; satu tes tambahan cache otorisasi lulus. Build/typecheck berhasil; peringatan chunk besar tetap ada. Tidak ada konfigurasi lint dalam project. Vercel template route diuji HTTP200 image/png. Cetak fisik memerlukan printer dan pengaturan ukuran aktual tanpa duplex.

## Menjalankan perubahan

Lokal: hentikan server lama lalu jalankan `npm run dev` dari D:\siduper. Production: deploy commit perubahan dengan build command `npm run build:vercel`. Tidak ada credential baru untuk fitur ini. Jika memakai override folder di Vercel: Project â†’ Settings â†’ Environment Variables â†’ GOOGLE_DRIVE_STUDENT_FOLDER_ID, isi folder ID, pilih environment yang relevan lalu redeploy. Perubahan lokal tidak otomatis mengubah deployment Vercel.

## File utama

Frontend: `src/siduper/id-card/{IdCardPage,TemplateEditor}.tsx`, `layout.ts`, `renderer.ts`, `exports.ts`, `types.ts`; route menggunakan menu ID Card yang sudah ada. Backend: `server/id-card.mjs`, `server/id-card-config.mjs`, `server/bootstrap.mjs`, `server/access/student-scope.mjs`, `server/access/directory.mjs`. Packaging: `app.mjs`, `scripts/vercel-assets.mjs`. Library: qrcode, jspdf, jszip.

Browser QA memakai fixture TEST yang terpisah dari data operasional: preview/PNG identik pixel, PNG1011x642 metadata300DPI, PDF individual satu halaman dan massal dua halaman, ZIP dua kartu + satu error foto terpisah, editor pointer/keyboard/import/export, nama/program panjang, responsif1440/768/390 tanpa overflow, fallback foto memblokir export, nol error console. Seluruh request fitur memakai GET.
