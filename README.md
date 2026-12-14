# NFT Honeypot Scan + Bot Telegram

Alat scan honeypot NFT: kirim link mint/OpenSea atau alamat kontrak,
keluar laporan verdict BAHAYA / HATI-HATI / BERSIH dalam hitungan detik.
Read-only, tanpa wallet, tanpa transaksi.

Yang dicek:
- Deteksi chain otomatis: BSC, Ethereum, Base, Arbitrum, Robinhood Chain
- Status pause/lock on-chain: paused, salesPaused, tradableUpTo,
  defaultLocked, permanentlyLocked
- Transfer validator (termasuk validator wallet biasa yang bikin semua transfer revert)
- Simulasi transfer langsung dari pemilik token
- Simulasi transfer ke conduit OpenSea / Robinhood / Seaport
- Simulasi setApprovalForAll ke OpenSea (bisa listing atau tidak)
- Royalty on-chain, max supply, metadata tokenURI
- Proxy yang bisa di-upgrade owner
- Scan source terverifikasi Sourcify: sales-pause tersembunyi, batas
  tradable, lock permanen, blacklist, daftar fungsi owner

Sisa cek manual: floor/offer/volume palsu, kontrak copycat vs alamat
resmi, situs mint palsu. Tanda umpan klasik: top offer di atas floor.

## Cara pakai langsung (tanpa bot)

```bash
node scan.mjs https://opensea.io/collection/nama-koleksi
node scan.mjs 0xAlamatKontrak
```

## Tutorial pasang bot Telegram di VPS

### 1. Buat bot di Telegram
1. Buka Telegram, cari **@BotFather**.
2. Kirim `/newbot`.
3. Isi nama bot (bebas), lalu username bot (harus berakhiran `bot`,
   contoh `kinoy_scan_bot`).
4. BotFather memberi **token**. Simpan baik-baik, token ini rahasia,
   jangan dibagikan ke siapa pun dan jangan ditulis di GitHub.

### 2. Siapkan VPS
Butuh: Node.js 18+ dan Foundry `cast`. Jalankan perintah di bawah
satu per satu, jangan digabung, supaya kalau ada yang error langsung
ketahuan di langkah mana.

Install Node.js 22 (Ubuntu/Debian, sebagai root tanpa sudo):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
```

```bash
apt-get install -y nodejs git
```

Cek Node.js terpasang:

```bash
node --version
```

Install Foundry:

```bash
curl -L https://foundry.paradigm.xyz | bash
```

```bash
export PATH="$PATH:/root/.foundry/bin"
```

```bash
foundryup
```

```bash
cast --version
```

### 3. Clone repo ini

Jalankan dari folder home (`cd ~` dulu). Kalau muncul error
`destination path already exists`, folder sisa clone gagal harus
dihapus dulu: `rm -rf nft-honeypot-scan`, lalu ulangi clone.

```bash
cd ~
```

```bash
git clone https://github.com/kinoy-1/nft-honeypot-scan.git
```

```bash
cd nft-honeypot-scan
```

```bash
ls
```

`ls` harus menampilkan `README.md`, `bot.mjs`, `scan.mjs`, `setup.mjs`.

### 4. Setup dan jalankan bot
Jalankan wizard setup, tempel token dari BotFather saat diminta.
Wizard memverifikasi token ke Telegram lalu menyimpannya di `.env`:

```bash
node setup.mjs
```

Sesudah wizard selesai dan token tersimpan, jalankan bot-nya:

```bash
node bot.mjs
```

Kalau muncul `bot jalan, polling...`, bot sudah hidup. Buka bot-mu di
Telegram, kirim `/start`, lalu kirim link mint atau alamat kontrak.

### 5. Biar bot jalan terus (systemd)
Bagian ini supaya bot menyala sendiri lagi kalau VPS restart atau
bot crash. Lewati dulu juga boleh, bot tetap jalan selama
`node bot.mjs` tidak dimatikan.

Buat file service-nya:

```bash
nano /etc/systemd/system/nft-scan-bot.service
```

Tempel isi ini ke dalam nano. Sesuaikan `WorkingDirectory` dengan
folder tempat `bot.mjs` berada (cek dengan perintah `pwd` di folder
itu):

```ini
[Unit]
Description=NFT Honeypot Scan Telegram Bot
After=network-online.target

[Service]
Type=simple
WorkingDirectory=/root/nft-honeypot-scan
Environment=PATH=/root/.foundry/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/node bot.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Simpan di nano: tekan `Ctrl+O`, lalu `Enter`, lalu keluar dengan
`Ctrl+X`.

Muat ulang systemd:

```bash
systemctl daemon-reload
```

Nyalakan bot dan aktifkan supaya jalan tiap VPS menyala:

```bash
systemctl enable --now nft-scan-bot
```

Cek statusnya, harus tertulis `active (running)`:

```bash
systemctl status nft-scan-bot
```

Kalau perintah `systemctl` error (VPS sandbox gratis kadang tidak
punya systemd), jalankan bot di latar belakang saja:

```bash
nohup node bot.mjs > bot.log 2>&1 &
```

### 6. Update alat
```bash
cd nft-honeypot-scan
git pull
sudo systemctl restart nft-scan-bot
```

### Masalah umum
- `Token belum ada`: jalankan `node setup.mjs` dulu.
- Bot tidak membalas: cek `sudo systemctl status nft-scan-bot` dan
  `journalctl -u nft-scan-bot -n 50`.
- `cast: command not found`: Foundry belum terpasang atau PATH belum
  memuat `~/.foundry/bin`.
- Scan gagal untuk satu kontrak: RPC chain-nya mungkin sedang sibuk,
  coba lagi beberapa menit. RPC BSC bisa diganti lewat env `BSC_RPC`.

