# Menjalankan RPC di VPS (tanpa panel)

Memakai CloudPanel? Ikuti [DEPLOY-CLOUDPANEL.md](DEPLOY-CLOUDPANEL.md).

Contoh untuk Ubuntu 24.04. Kamu butuh satu domain/subdomain yang A record-nya mengarah ke IP VPS.
HTTPS wajib karena kamera HP tidak bisa dipakai tanpa itu.

## 1. Pasang Node.js dan Caddy

Butuh **Node.js 22.13 atau lebih baru** di `/usr/bin/node` (cek: `node -v`).

- Node.js: https://nodejs.org/en/download
- Caddy: https://caddyserver.com/docs/install

## 2. Pasang aplikasi

```bash
sudo useradd --system --home /opt/rpc --shell /usr/sbin/nologin rpc
sudo git clone https://github.com/bangnahan/rpclokal.git /opt/rpc
cd /opt/rpc
sudo npm ci
sudo npm run build
sudo install -d -o rpc -g rpc -m 700 data
sudo cp .env.example .env
```

## 3. Isi konfigurasi

Buat dua kata sandi berbeda dengan `openssl rand -base64 18`, lalu:

```bash
sudo nano /opt/rpc/.env
sudo chown root:rpc /opt/rpc/.env
sudo chmod 640 /opt/rpc/.env
```

| Isi | Keterangan |
|---|---|
| `ADMIN_PASSWORD` | Hanya koordinator |
| `STAFF_PASSWORD` | Panitia meja dan pos checkout |
| `PUBLIC_URL` | Wajib di VPS, contoh `https://rpc.domainkamu.id` |
| `TZ` | Zona waktu event |

## 4. Nyalakan

Ganti domain di `deploy/Caddyfile` dulu.
Perintah kedua menimpa Caddyfile yang ada; kalau VPS ini sudah melayani situs lain,
tambahkan isinya secara manual.

```bash
sudo cp deploy/rpc.service /etc/systemd/system/
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable --now rpc
sudo systemctl reload caddy
```

## 5. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

Port 3000 tidak perlu dibuka. Untuk SSH, pakai kunci dan matikan login kata sandi.

## 6. Backup otomatis tiap 10 menit saat event

```bash
sudo crontab -u rpc -e
```

Tambahkan baris ini:

```
*/10 * * * * cd /opt/rpc && /usr/bin/node deploy/backup.mjs > /dev/null
```

Berkas backup berisi NIK. Simpan juga satu salinan di luar VPS.

## Pemeriksaan sebelum event

- [ ] `https://domain` menampilkan halaman login, dan `http://IP-VPS:3000` tidak bisa dibuka
- [ ] `sudo journalctl -u rpc -n 20` menampilkan `Mode VPS`
- [ ] Impor data uji, coba serah lalu checkout dari HP memakai kamera
- [ ] Jam pada riwayat di Dashboard sesuai waktu setempat
- [ ] Data uji diganti data asli (pilih "Hapus Semua Data Lama & Ganti Baru")
- [ ] Ada internet cadangan (hotspot): tanpa internet, aplikasi di VPS tidak bisa dipakai

## Setelah event

Unduh laporan, lalu matikan server (`sudo systemctl disable --now rpc`) dan hapus data peserta,
termasuk `data/backups`, bila sudah tidak diperlukan.

## Memperbarui aplikasi

```bash
cd /opt/rpc && sudo git pull && sudo npm ci && sudo npm run build && sudo systemctl restart rpc
```

Mengganti kata sandi di `.env` lalu restart akan mengeluarkan semua perangkat yang sedang masuk.
