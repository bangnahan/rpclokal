# Menjalankan RPC di CloudPanel

Contoh di panduan ini memakai:

| Hal | Contoh | Ganti dengan |
|---|---|---|
| Domain | `rpc.domainkamu.id` | Subdomain milikmu |
| Site user | `rpc` | User yang kamu buat di langkah 2 |
| Port aplikasi | `3000` | Port lain bila sudah dipakai situs lain |

Yang perlu disiapkan: VPS dengan CloudPanel v2, dan akses ke pengaturan DNS domain.

> **Data peserta berisi NIK dan repositori ini publik.** Jangan pernah commit `.env`, isi folder
> `data/`, atau file Excel peserta.

## 1. Arahkan domain

Di pengaturan DNS, buat **A record** `rpc` ke IP VPS.

Kalau memakai Cloudflare, pilih **DNS only** (awan abu-abu). Dengan proxy menyala, pembatas percobaan
login melihat IP Cloudflare, bukan IP pengunjung.

## 2. Buat situs Node.js

Di CloudPanel: **+ Add Site → Create a Node.js Site**

- **Domain Name:** `rpc.domainkamu.id`
- **Node.js Version:** `22` atau `24` (versi di bawah 22 tidak bisa)
- **App Port:** `3000`
- **Site User** dan kata sandinya: simpan, dipakai untuk SSH

## 3. Pasang sertifikat HTTPS

Buka situsnya → **SSL/TLS → Actions → New Let's Encrypt Certificate → Create and Install**.

Ini wajib: tanpa HTTPS yang sah, login dan kamera HP tidak berfungsi. Kalau gagal, biasanya DNS
belum menyebar; tunggu sebentar lalu ulangi.

## 4. Unduh dan bangun aplikasi

Masuk lewat SSH sebagai **site user**, bukan root:

```bash
ssh rpc@IP-VPS
```

Cek versinya, harus 22.13 atau lebih baru:

```bash
node -v
```

Folder bawaan CloudPanel diganti dengan kode aplikasi. **Lakukan hanya pada situs yang baru dibuat**,
karena perintah kedua menghapus isi folder itu:

```bash
cd ~/htdocs
rm -rf rpc.domainkamu.id
git clone https://github.com/bangnahan/rpclokal.git rpc.domainkamu.id
cd rpc.domainkamu.id
npm ci
npm run build
```

### Cara cepat

Skrip ini mengerjakan langkah 5 sampai 8 sekaligus. Ia menanyakan domain dan App Port, membuat kata
sandi acak, lalu menunggu kamu mengunggah database (`rpc.db`):

```bash
bash deploy/setup-cloudpanel.sh
```

Setelah selesai, lanjut ke langkah 9. Kalau ingin mengerjakannya satu per satu, ikuti langkah di bawah.

## 5. Isi konfigurasi

Buat dua kata sandi dengan menjalankan perintah ini dua kali:

```bash
openssl rand -base64 18
```

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

| Isi | Keterangan |
|---|---|
| `ADMIN_PASSWORD` | Hanya koordinator |
| `STAFF_PASSWORD` | Panitia meja dan pos checkout, harus berbeda |
| `PUBLIC_URL` | `https://rpc.domainkamu.id` |
| `PORT` | Harus sama dengan **App Port** di langkah 2 |
| `TZ` | `Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura` |

Jangan memakai kata sandi yang sama dengan yang di laptop.

## 6. Pindahkan data peserta dari laptop

Lewati langkah ini kalau ingin mulai kosong lalu impor lewat menu **Data**.

**Di laptop**, dari folder proyek, buat salinan database. Perintah ini menampilkan lokasi filenya:

```bash
node deploy/backup.mjs
```

Siapkan folder di VPS:

```bash
ssh rpc@IP-VPS "mkdir -p -m 700 ~/htdocs/rpc.domainkamu.id/data"
```

Kirim file tadi (ganti `NAMA-FILE`):

```bash
scp data/backups/NAMA-FILE.db rpc@IP-VPS:htdocs/rpc.domainkamu.id/data/rpc.db
```

Lakukan **sebelum** aplikasi pertama kali dinyalakan. Kalau sudah terlanjur menyala, jalankan
`pm2 stop rpc` dan hapus `data/rpc.db-wal` serta `data/rpc.db-shm` di VPS sebelum mengirim.
Mengirim ulang database akan menimpa semua pencatatan yang sudah ada di VPS.

## 7. Nyalakan dengan PM2

Di VPS, dari folder aplikasi:

```bash
npm install -g pm2@latest
pm2 start deploy/ecosystem.config.cjs
pm2 logs rpc --lines 20
```

Log harus menampilkan `Mode VPS: https://rpc.domainkamu.id`. Tekan Ctrl+C untuk keluar dari log, lalu:

```bash
pm2 save
```

## 8. Nyala otomatis setelah reboot, dan backup tiap 10 menit

Tampilkan PATH, lalu salin hasilnya:

```bash
echo $PATH
```

```bash
crontab -e
```

Tambahkan tiga baris ini, dengan `PATH` diganti hasil tadi:

```
PATH=TEMPEL_HASIL_ECHO_PATH_DI_SINI
@reboot pm2 resurrect > /dev/null 2>&1
*/10 * * * * cd ~/htdocs/rpc.domainkamu.id && node deploy/backup.mjs > /dev/null
```

Backup tersimpan di `data/backups` selama 3 hari. Selama event, unduh juga satu salinan ke luar VPS
secara berkala.

## 9. Amankan server

Di CloudPanel → **Admin Area → Security**:

- Port `3000` **tidak** perlu dibuka. Aplikasi hanya menerima koneksi dari Nginx di mesin yang sama.
- Batasi port `22` (SSH) dan `8443` (CloudPanel) ke IP-mu kalau IP-mu tetap. Kalau tidak, aktifkan
  **Basic Auth** untuk CloudPanel. Pastikan kamu tidak mengunci diri sendiri.

## Pemeriksaan sebelum event

- [ ] `https://rpc.domainkamu.id` menampilkan halaman login dengan gembok HTTPS
- [ ] `http://IP-VPS:3000` tidak bisa dibuka
- [ ] Scan dengan kamera berhasil dari satu iPhone dan satu Android
- [ ] Satu putaran serah → checkout berhasil, lalu dibatalkan lagi dengan sandi admin
- [ ] Jam di riwayat Dashboard sesuai waktu setempat
- [ ] Setelah VPS di-reboot, situs menyala sendiri
- [ ] `data/backups` terisi file `auto-...db`
- [ ] Ada internet cadangan (hotspot) di venue

## Memperbarui aplikasi

Jangan lakukan saat meja sedang melayani peserta.

```bash
cd ~/htdocs/rpc.domainkamu.id
node deploy/backup.mjs
git pull
npm ci
npm run build
pm2 restart rpc
```

Setelah mengubah `.env`, jalankan `pm2 restart rpc`. Kalau kata sandi berubah, semua perangkat harus
masuk ulang.

## Kalau ada masalah

| Gejala | Yang dicek |
|---|---|
| **502 Bad Gateway** | `pm2 status` harus `online`; `PORT` di `.env` harus sama dengan App Port |
| Status `errored` | `pm2 logs rpc`. Biasanya `.env` belum diisi atau sandi kurang dari 12 karakter |
| `No such built-in module: node:sqlite` | Versi Node di bawah 22.13. Ganti versi, lalu ulangi `npm ci` dan langkah 7 |
| Login berhasil tapi kembali ke halaman login | Buka lewat `https://`, bukan `http://` atau IP |
| Kamera tidak terbuka | Izinkan akses kamera di browser, dan pastikan alamatnya `https://` |
| "Terlalu banyak percobaan gagal" | Tunggu 15 menit, atau `pm2 restart rpc` |

## Setelah event

Unduh laporan dari menu **Data**, lalu matikan aplikasi:

```bash
pm2 delete rpc && pm2 save
```

Hapus juga dua baris cron di langkah 8. Bila data sudah tidak diperlukan, hapus folder `data/`
beserta backup-nya di VPS, karena berisi NIK peserta.

---

Rujukan: [Node.js dengan PM2](https://www.cloudpanel.io/docs/v2/nodejs/deployment/pm2/) ·
[Add Site](https://www.cloudpanel.io/docs/v2/frontend-area/add-site/) ·
[SSL/TLS](https://www.cloudpanel.io/docs/v2/frontend-area/tls/)
