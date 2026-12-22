# Product Requirements Document (PRD)
# Sistem Lokal Racepack Collection (RPC) Event Lari

**Versi:** 1.0  
**Tanggal:** 10 Desember 2026  
**Status:** Draft Siap Review  

---

## 1. Ringkasan Produk
Aplikasi **Racepack Collection (RPC) Lokal** adalah sistem berbasis web yang berjalan secara **offline / jaringan lokal (LAN/Wi-Fi Access Point)** tanpa memerlukan koneksi internet. Sistem ini dirancang untuk mempercepat dan mengamankan proses verifikasi tiket peserta, pencocokan identitas (KTP), serta pencatatan penyerahan racepack pada event lari—baik menggunakan **1 laptop saja** maupun **banyak perangkat (laptop, tablet, HP panitia)** yang terhubung ke satu Wi-Fi Access Point lokal.

### Masalah yang Diselesaikan
- Antrean panjang saat pengambilan racepack karena pencatatan manual/spreadsheet lambat dan rawan bentrok antar meja.
- Risiko *double-claim* (satu tiket dipakai mengambil racepack dua kali di meja berbeda).
- Kesulitan melacak sisa stok ukuran jersey dan progres pengambilan secara *real-time* saat acara berlangsung tanpa internet yang stabil.

---

## 2. Pengguna & Peran (User Roles)

| Peran | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **Koordinator / Admin** | Penanggung jawab operasional RPC sebelum, selama, dan sesudah acara. | Import data peserta (Excel/CSV), melihat dashboard statistik & stok lengkap, melakukan *Undo/Rollback* status pengambilan (jika ada kesalahan input), dan export laporan akhir. |
| **Panitia Meja (Operator)** | Petugas yang berjaga di meja distribusi racepack. | Memilih identitas meja & nama petugas, melakukan scan QR / pencarian manual, verifikasi KTP, mencatat pengambilan (sendiri atau diwakilkan), dan menekan tombol konfirmasi penyerahan. |

---

## 3. Arsitektur Lokal & Dukungan Perangkat

### 3.1 Topologi Jaringan Lokal
- **Mode 1 Perangkat (Standalone):** Aplikasi server + database berjalan di 1 laptop, dan panitia membuka browser di laptop yang sama (`http://localhost:3000`).
- **Mode Multi-Perangkat (Wi-Fi Access Point / LAN):**
  - **1 Laptop Server:** Menjalankan aplikasi backend, frontend, dan database lokal (**SQLite**).
  - **Perangkat Klien (Laptop Meja Lain / HP / Tablet):** Terhubung ke Wi-Fi Access Point yang sama, lalu membuka alamat IP lokal laptop server (disediakan QR Code alamat IP di layar server agar HP panitia tinggal scan untuk masuk).

### 3.2 Dukungan Metode Scan
1. **Barcode/QR Scanner USB atau Bluetooth:** Bekerja sebagai *keyboard wedge* (otomatis mengetik kode tiket + `Enter` ke kolom scan yang selalu *auto-focus*).
2. **Webcam Laptop:** Scan QR langsung melalui browser menggunakan kamera laptop.
3. **Kamera HP / Tablet via Browser:** Scan QR langsung dari perangkat mobile panitia.
   > **Catatan Teknis Penting (HTTPS Lokal):** Browser modern (Chrome/Safari) di HP/laptop klien mewajibkan koneksi **HTTPS** untuk mengakses kamera (`getUserMedia`) jika bukan `localhost`. Sistem akan menyediakan setup **HTTPS lokal** (sertifikat lokal / `mkcert`) agar fitur kamera HP berjalan mulus di jaringan Wi-Fi lokal.

---

## 4. Kebutuhan Data & Import (Pre-Event)

### 4.1 Format Import
- Mendukung unggah file **Excel (`.xlsx`)** atau **CSV (`.csv`)**.
- Tersedia tombol **Download Template Excel/CSV** untuk memudahkan panitia menyiapkan data.
- Menampilkan **Preview & Validasi** sebelum data disimpan (mendeteksi jika ada `ticket_code` atau `bib_number` yang duplikat atau kosong).

### 4.2 Struktur Data Peserta
| Field | Wajib | Keterangan |
| :--- | :---: | :--- |
| `ticket_code` | Ya | Kode unik pada QR Code tiket (contoh: `REG-2026-00123`). |
| `bib_number` | Ya | Nomor dada / BIB peserta (contoh: `5001`). |
| `full_name` | Ya | Nama lengkap peserta sesuai KTP/registrasi. |
| `nik_ktp` | Ya | Nomor KTP / Identitas untuk dicocokkan panitia di meja. |
| `category` | Ya | Kategori lari (contoh: `5K`, `10K`, `HM`, `FM`). |
| `jersey_size` | Ya | Ukuran jersey/singlet (contoh: `XS`, `S`, `M`, `L`, `XL`, `XXL`). |
| `gender` | Opsional | Laki-laki / Perempuan. |
| `phone` | Opsional | Nomor HP/WhatsApp peserta (berguna untuk pencarian manual). |
| `email` | Opsional | Email peserta. |
| `community` | Opsional | Nama komunitas/klub lari. |
| `notes` | Opsional | Catatan khusus dari panitia registrasi. |

---

## 5. Fitur & Alur Kerja Utama (Core Flows)

### 5.1 Identifikasi Meja & Panitia (Session Setup)
- Saat pertama kali membuka aplikasi di perangkat meja, panitia mengisi:
  - **Nama Meja / Pos** (contoh: `Meja 1 - 5K`, `Meja VIP`, dll.)
  - **Nama Panitia** (contoh: `Budi`)
- Informasi ini tersimpan di browser perangkat tersebut dan otomatis tercatat pada setiap transaksi penyerahan racepack.

### 5.2 Alur Scan & Penyerahan Normal (Diambil Sendiri)
1. Peserta datang menunjukkan **QR Code tiket** dan **KTP asli**.
2. Panitia melakukan scan QR Code (via Scanner USB/Bluetooth, Webcam, atau Kamera HP).
3. Sistem langsung menampilkan kartu data peserta dengan tipografi besar & jelas:
   - **Status Pengambilan** (`BELUM DIAMBIL` hijau vs `SUDAH DIAMBIL` merah)
   - **Nomor BIB**, **Kategori**, dan **Ukuran Jersey** (ditonjolkan agar panitia cepat mengambil barang)
   - **Nama Lengkap** & **NIK KTP** (untuk dicocokkan dengan KTP fisik)
4. Setelah data cocok dan fisik racepack diserahkan, panitia menekan tombol **"Sudah Diberikan, Scan Ulang"**. Status **belum berubah**.
5. Kamera terbuka dan panitia men-scan ulang tiket yang sama sebagai validasi checkout (nomor BIB bisa diketik bila tiket tidak punya QR). Tiket yang tidak cocok ditolak.
6. Setelah cocok, sistem memainkan suara konfirmasi (*beep* sukses), mencatat waktu, `desk_name`, dan `officer_name`, lalu status menjadi `SUDAH DIAMBIL`.

### 5.3 Alur Pengambilan Diwakilkan (Titip Ambil)
1. Pada halaman detail peserta yang berstatus `BELUM DIAMBIL`, panitia memilih tab/opsi **"Diwakilkan"**.
2. Muncul form singkat yang wajib diisi:
   - **Nama Pengambil** (sesuai KTP pengambil)
   - **NIK / No. HP Pengambil**
   - **Keterangan / Catatan** (contoh: *"Surat kuasa + foto KTP peserta ada"*)
3. Panitia menekan tombol **"Serahkan ke Wakil"**.
4. Sistem menandai status menjadi `SUDAH DIAMBIL (DIWAKILKAN)` beserta seluruh detail pengambilnya.

### 5.4 Pencegahan Double-Claim (Scan Ulang Tiket)
- Jika QR Code yang sudah berstatus `SUDAH DIAMBIL` di-scan kembali (di meja yang sama maupun meja berbeda):
  - Sistem menampilkan layar/banner peringatan **MERAH** disertai bunyi *alert*.
  - Menampilkan detail riwayat pengambilan sebelumnya: **Tanggal & Jam**, **Meja**, **Nama Panitia**, dan **Diambil oleh siapa** (sendiri atau nama wakil).
  - Tombol penyerahan **dinonaktifkan** agar tidak terjadi penyerahan ganda.

### 5.5 Pencarian Manual (Fallback)
- Jika QR Code peserta buram, HP mati, atau tiket hilang, panitia dapat mencari peserta di kolom pencarian berdasarkan:
  - **Nama Lengkap**
  - **Nomor BIB**
  - **NIK KTP**
  - **Nomor HP**
- Setelah ditemukan dan diklik, alur verifikasi KTP dan penyerahan berjalan sama seperti alur scan.

---

## 6. Dashboard Monitoring, Audit Log & Export

### 6.1 Dashboard Real-Time
- **Ringkasan Global:** Total peserta terdaftar, jumlah sudah diambil, jumlah belum diambil, dan persentase progres.
- **Breakdown per Kategori Lari:** Progres pengambilan untuk `5K`, `10K`, `HM`, `FM`, dll.
- **Breakdown per Ukuran Jersey:** Jumlah total vs sudah keluar vs sisa stok di meja per ukuran (`S`, `M`, `L`, `XL`, dll.).
- **Statistik per Meja:** Berapa racepack yang sudah dilayani masing-masing meja.

### 6.2 Riwayat & Pembatalan Status (Admin Only)
- Tabel riwayat penyerahan terbaru secara *real-time* (bisa difilter per meja, kategori, atau status diwakilkan).
- Fitur **Batalkan Pengambilan (Undo)** yang hanya bisa diakses dengan PIN Admin, mewajibkan pengisian alasan pembatalan (tercatat di audit log) jika panitia tidak sengaja menekan tombol selesai.

### 6.3 Export Laporan
- Tombol **Export ke Excel (`.xlsx`) / CSV** yang menghasilkan laporan lengkap seluruh peserta: data registrasi, status pengambilan (`Belum` / `Sudah` / `Diwakilkan`), waktu pengambilan, nama meja, nama panitia, serta nama & NIK pengambil jika diwakilkan.

---

## 7. Kebutuhan Non-Fungsional

1. **Kecepatan & Responsivitas:** Pencarian dan proses scan harus merespons dalam `< 200ms` di jaringan lokal.
2. **Keamanan Konkurensi (Atomic Transaction):** Jika dua meja secara tidak sengaja men-scan QR yang sama pada detik yang bersamaan, database harus memproses secara atomik sehingga hanya satu yang berhasil dan meja kedua langsung mendapat notifikasi `SUDAH DIAMBIL`.
3. **Antarmuka Ramah Lapangan:** Tombol aksi berukuran besar (mudah disentuh di HP/tablet), kontras warna jelas (hijau = aman diserahkan, merah = sudah diambil/ditolak, kuning = diwakilkan), dan dukungan audio feedback.
4. **Kemudahan Backup:** Database lokal tersimpan dalam satu file (SQLite) yang mudah disalin sebagai cadangan berkala.

---

## 8. Usulan Tech Stack (Untuk Tahap Implementasi)
- **Backend & Frontend:** Next.js (atau Node.js + Express/Fastify + React/Vite) — ringan, satu paket, mudah dijalankan dengan satu perintah di laptop.
- **Database:** SQLite (`better-sqlite3` / Prisma) — zero-configuration, tidak perlu install service database terpisah, transaksi atomik sangat cepat.
- **QR Scanner di Browser:** `html5-qrcode` / `@zxing/browser` (untuk kamera) + input listener global untuk scanner USB/Bluetooth.
- **Excel/CSV:** `xlsx` (SheetJS) untuk import & export `.xlsx`/`.csv`.
- **Local HTTPS:** Dukungan sertifikat lokal (`mkcert` atau generator self-signed built-in) agar kamera HP bisa langsung dipakai melalui Wi-Fi lokal.
