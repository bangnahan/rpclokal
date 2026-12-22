#!/usr/bin/env bash
# Pemasangan RPC di CloudPanel. Jalankan sebagai site user: bash deploy/setup-cloudpanel.sh
# Aman dijalankan ulang; database yang sudah ada tidak pernah dihapus.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
APP="$PWD"

stop() { echo; echo "BERHENTI: $*"; exit 1; }

[ "$(id -u)" -ne 0 ] || stop "Jangan jalankan sebagai root. Masuk sebagai site user dulu."
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' \
  || stop "Butuh Node.js 22.13 atau lebih baru."

read -r -p "Domain situs (contoh rpc.situsmu.id): " DOMAIN
DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
[[ "$DOMAIN" =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] || stop "Domain tidak valid."
[ "$DOMAIN" != "rpc.domainkamu.id" ] || stop "Itu domain contoh. Isi domain aslimu."

read -r -p "App Port di CloudPanel [3000]: " PORT
PORT="${PORT:-3000}"
[[ "$PORT" =~ ^[0-9]+$ ]] || stop "Port harus angka."

NEW=y
[ ! -f .env ] || read -r -p "Buat kata sandi baru? [Y/n]: " NEW

echo "1/5 Memasang paket dan membangun aplikasi..."
npm ci --include=dev --no-audit --no-fund --loglevel=error
npm run build -- --logLevel error > /dev/null

echo "2/5 Menulis konfigurasi..."
if [[ "$NEW" =~ ^[Nn] ]]; then
  ADMIN="$(sed -n 's/^ADMIN_PASSWORD=//p' .env)"
  STAFF="$(sed -n 's/^STAFF_PASSWORD=//p' .env)"
else
  ADMIN="$(openssl rand -hex 10)"
  STAFF="$(openssl rand -hex 10)"
fi
ZONE="$(sed -n 's/^TZ=//p' .env 2>/dev/null || true)"
printf 'ADMIN_PASSWORD=%s\nSTAFF_PASSWORD=%s\nPUBLIC_URL=https://%s\nPORT=%s\nTZ=%s\n' \
  "$ADMIN" "$STAFF" "$DOMAIN" "$PORT" "${ZONE:-Asia/Jakarta}" > .env
chmod 600 .env

echo "3/5 Memeriksa data peserta..."
mkdir -p data
chmod 700 data
if [ ! -f data/rpc.db ]; then
  echo "    Unggah rpc.db lewat File Manager CloudPanel ke folder:"
  echo "    $APP/data"
  read -r -p "    Tekan Enter setelah selesai (atau langsung Enter untuk mulai kosong): " _
fi
if [ -f data/rpc.db ]; then
  chmod 600 data/rpc.db
  node --no-warnings -e '
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync("data/rpc.db", { readOnly: true });
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") process.exit(1);
    console.log("    Peserta di database:", db.prepare("SELECT COUNT(*) n FROM participants").get().n);
  ' || stop "data/rpc.db rusak atau belum selesai diunggah."
else
  echo "    Mulai dengan database kosong."
fi

echo "4/5 Menyalakan aplikasi..."
command -v pm2 > /dev/null || npm install -g pm2@latest --no-audit --no-fund --loglevel=error
pm2 delete rpc > /dev/null 2>&1 || true
pm2 start deploy/ecosystem.config.cjs > /dev/null
READY=
for _ in $(seq 1 20); do
  if curl -fs "http://127.0.0.1:$PORT/api/session" > /dev/null 2>&1; then READY=1; break; fi
  sleep 1
done
[ -n "$READY" ] || { pm2 logs rpc --nostream --lines 20; stop "Aplikasi tidak menyala. Lihat pesan di atas."; }
pm2 save > /dev/null

echo "5/5 Memasang nyala otomatis dan backup..."
{
  crontab -l 2>/dev/null | grep -v '# rpc-auto$' || true
  echo "@reboot PATH=\"$PATH\" pm2 resurrect > /dev/null 2>&1 # rpc-auto"
  echo "*/10 * * * * cd \"$APP\" && \"$(command -v node)\" deploy/backup.mjs > /dev/null 2>&1 # rpc-auto"
} | crontab -

echo
if curl -fsS -m 15 "https://$DOMAIN/api/session" 2>/dev/null | grep -q '"role"'; then
  echo "SELESAI: https://$DOMAIN sudah bisa dibuka."
else
  echo "Aplikasi menyala, tapi https://$DOMAIN belum bisa dibuka. Periksa di CloudPanel:"
  echo "  - App Port harus $PORT"
  echo "  - SSL/TLS: sertifikat Let's Encrypt sudah dipasang"
  echo "  - DNS domain mengarah ke VPS ini"
fi
echo "Kata sandi ada di file .env. Lihat dengan: nano $APP/.env"
