# Audit awal dan pemetaan — Sistem SIDUPER

Tanggal: 9 Desember 2026.

## Audit project Dashboard Marketing
Project acuan: C:\Users\Acer\Documents\Codex\2026-11-09\say\work\dashboard-marketing.

- Frontend React 19 + Vite 8; Bootstrap 5, DM Sans, Lucide.
- API Express 5 same-origin. Login akun internal memakai session cookie, hash password, rate limiting, Helmet, dan session store; demo dibatasi loopback.
- Loader Google Sheets memakai scope spreadsheets.readonly. Sinkronisasi tervalidasi dan kegagalan tidak diam-diam mengubah cache menjadi nol.
- UI memakai sidebar responsif, header/pencarian, KPI, panel, tabel/filter, state loading/kosong/error dan halaman status.
- Project acuan bersifat read-only; perubahan operasional dilakukan di Google Sheets.

Fondasi SIDUPER memakai React/Vite, Bootstrap, DM Sans, Lucide, dan pola navigasi serupa. Istilah maupun fitur bisnis Marketing tidak digunakan.

## Project SIDUPER sebelum perubahan
D:\siduper kosong. Fondasi frontend awal dan dokumen pemetaan dibuat di lokasi tersebut.

## Google Sheet yang diperiksa
Workbook: TEST DATA SISWA. Metadata dan baris header dibaca menggunakan credential service account yang diberikan, dengan scope read-only. Tidak ada baris data siswa yang dibaca dan tidak ada perubahan pada Sheet. Sel kosong tidak diperlakukan sebagai data bermasalah.

### Header yang terbaca persis

| Tab | Header baris pertama |
|---|---|
| Data Siswa | No; Timestamp; Nama Siswa; Jenis Kelamin; Tempat; Tanggal Lahir; Usia; Tinggi Badan; Berat Badan; No. Handphone; Jurusan; Tahun; Gelombang; Status; Keterangan; No. Induk (ditambahkan) |
| Data Siswa Duper | No; Nama Siswa; No. Induk; Jenis Kelamin; Tempat; Tanggal Lahir; Usia; Tinggi Badan; Berat Badan; No. Handphone; Asal Daerah; Asal Sekolah; Jurusan; Tahun; Batch; Foto; English Grade; Status Siswa; Status Keuangan |
| Data Proses Placement | No; Nama Siswa; No. Induk (ditambahkan); Progress Interview; Posisi; Periode; Status Placement; Nama Company; Negara; Location; Keterangan |
| Data Proses OJT | No; Nama Siswa; No. Induk (ditambahkan); Progress Interview; Proses On The Job Training; Periode OJT; Placement On The Job Training; Negara [header memiliki spasi akhir]; Tahun; Lokasi; Keterangan |
| Data Proses Dokumen | No; Nama Siswa; No. Induk (ditambahkan); Paspor; BST; SAT; Buku Pelaut; Crowd Management; Crisis Management; Visa; File Dokumen; Keterangan Dokument |
| Design ID Card Karsis | Tidak ada nilai header pada baris pertama. Struktur desain atau file terkait belum diverifikasi. |

### Pemetaan ke modul
- Data Siswa: Data Siswa memuat atribut pendataan dasar termasuk gelombang/status/keterangan; Data Siswa Duper menambah nomor induk, asal sekolah/daerah, foto, nilai English, batch, dan status keuangan. Keduanya mungkin mewakili tahap/profil berbeda, tetapi alur dan fungsi masing-masing belum dipastikan.
- Placement: progres interview, posisi/periode, status placement, company, negara, lokasi, keterangan.
- OJT: progres interview, proses/periode OJT, placement OJT, negara, tahun, lokasi, keterangan.
- Dokumen: checklist paspor, BST, SAT, buku pelaut, Crowd Management, Crisis Management, visa, file dokumen, keterangan.
- ID Card: belum dipetakan karena tidak ada header di baris pertama; jangan menyimpulkan baris kosong berarti desain tidak ada.
- Laporan: filter tahun, batch, status siswa, status placement, proses OJT, dan jumlah 7 kolom checklist bernilai. Rekap per siswa memakai Data Siswa Duper secara teknis; data proses digabung hanya jika No. Induk cocok dengan satu profil unik. Nilai checklist tidak dianggap sebagai bukti dokumen sudah selesai.

## Kunci penghubung dan keputusan
Sebelum perubahan flow, No ada di semua tab tetapi belum terbukti unik; No. Induk hanya tersedia di Data Siswa Duper. Setelah pemilik menyetujui perubahan struktur, No. Induk ditambahkan ke Data Siswa serta tab Placement, OJT, dan Dokumen. Kini No. Induk dipakai untuk relasi; catatan proses tanpa satu profil Duper yang cocok tetap ditandai belum terhubung.

Pemilik menyetujui CRUD SIDUPER langsung di Google Sheet. Aplikasi menjaga No. Induk tetap, menolak No. Induk ganda untuk Data Siswa dan Data Siswa Duper, memilih siswa master untuk tab proses, serta mempertahankan kolom No saat menghapus. Profil utama yang masih dipakai oleh Placement, OJT, atau Dokumen ditolak penghapusannya. Status tetap teks bebas karena daftar status resmi belum diberikan.

Login internal SIDUPER sudah aktif dengan session cookie. Akun pertama belum dibuat; jalankan npm run create-user dari folder project untuk membuat admin lokal. Kredensial service account tetap di luar project, di bawah %LOCALAPPDATA%\siduper\secrets, dan tidak masuk Git atau aset publik. Audit awal dilakukan read-only; perubahan header setelahnya memakai persetujuan pemilik.

## Langkah berikutnya
1. Konfirmasi peran dan alur bisnis antara Data Siswa dan Data Siswa Duper. Saat ini keduanya tetap tampil sebagai tabel terpisah; Duper hanya menjadi acuan teknis relasi karena memiliki profil lengkap dan No. Induk.
2. Periksa contoh visual/file pada Design ID Card Karsis sebelum menentukan format ID card.
3. Tentukan arti nilai status bebas dan apakah checklist bernilai berarti dokumen tersedia atau hanya status sudah dicatat.
4. Buat akun admin lokal dengan npm run create-user sebelum login pertama.
5. Uji alur isi data di Sheet setelah pengguna mulai mengisi catatan nyata; Sheet saat ini kosong sehingga nilai status dan pola file belum bisa diverifikasi.

## Perubahan flow yang diterapkan
Atas persetujuan pemilik, kolom No. Induk ditambahkan ke Data Siswa, Data Proses Placement, Data Proses OJT, dan Data Proses Dokumen. Pada Data Siswa kolom ditaruh setelah Keterangan agar header/form yang sudah ada tidak bergeser. Pada tab proses kolom ditaruh setelah Nama Siswa. Setiap header diberi catatan agar memakai nomor induk yang sama dengan Data Siswa Duper. Seluruh kolom dan isi lain dipertahankan; Design ID Card Karsis tidak diubah.

## CRUD aplikasi
Akun internal yang berhasil login dapat membaca, menambah, mengubah, dan menghapus baris pada Data Siswa, Data Siswa Duper, Placement, OJT, dan Dokumen. No. Induk menjadi kunci relasi; perubahan ID ditolak. Kolom No tidak ditimpa saat menyimpan maupun menghapus. Penghapusan mengosongkan sel B hingga kolom terakhir, dan profil Duper yang masih dirujuk tab proses tidak bisa dihapus. Dashboard merangkum tahun, batch, status siswa, placement, OJT, serta nilai pada tujuh kolom checklist. Halaman Laporan menyediakan filter tahun, batch, status siswa, placement, OJT, dan checklist dokumen. Design ID Card Karsis belum diubah.
