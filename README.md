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

## Tutorial lengkap pasang bot Telegram di VPS

### 1. Buat bot di Telegram
1. Buka Telegram, cari **@BotFather**.
2. Kirim `/newbot`.
3. Isi nama bot (bebas), lalu username bot (harus berakhiran `bot`,
   contoh `kinoy_scan_bot`).
4. BotFather memberi **token**. Simpan baik-baik, token ini rahasia,
   jangan dibagikan ke siapa pun dan jangan ditulis di GitHub.

### 2. Siapkan VPS
Butuh: Node.js 18+ dan Foundry `cast`.

```bash
# Node.js (Ubuntu/Debian)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git

# Foundry (cast)
curl -L https://foundry.paradigm.xyz | bash
source ~/.bashrc
foundryup
cast --version
```

### 3. Clone repo ini (privat)
Repo ini privat, jadi clone butuh login GitHub. Cara paling gampang
pakai GitHub CLI:

```bash
gh auth login
gh repo clone kinoy-1/nft-honeypot-scan
cd nft-honeypot-scan
```

Atau pakai Personal Access Token GitHub sebagai password saat git clone:

```bash
git clone https://github.com/kinoy-1/nft-honeypot-scan.git
```

### 4. Jalankan bot
```bash
TELEGRAM_BOT_TOKEN=<token-dari-botfather> node bot.mjs
```

Kalau muncul `bot jalan, polling...`, bot sudah hidup. Buka bot-mu di
Telegram, kirim `/start`, lalu kirim link mint atau alamat kontrak.

### 5. Biar bot jalan terus (systemd)
Buat file `/etc/systemd/system/nft-scan-bot.service`:

```ini
[Unit]
Description=NFT Honeypot Scan Telegram Bot
After=network-online.target

[Service]
Type=simple
WorkingDirectory=/root/nft-honeypot-scan
Environment=TELEGRAM_BOT_TOKEN=<token-dari-botfather>
ExecStart=/usr/bin/node bot.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Sesuaikan `WorkingDirectory` dengan lokasi clone-mu. Lalu:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now nft-scan-bot
sudo systemctl status nft-scan-bot
```

Bot akan menyala sendiri lagi kalau VPS restart atau bot crash.

### 6. Update alat
```bash
cd nft-honeypot-scan
git pull
sudo systemctl restart nft-scan-bot
```

### Masalah umum
- `TELEGRAM_BOT_TOKEN belum diset`: token belum dimasukkan saat menjalankan.
- Bot tidak membalas: cek `sudo systemctl status nft-scan-bot` dan
  `journalctl -u nft-scan-bot -n 50`.
- `cast: command not found`: Foundry belum terpasang atau PATH belum
  memuat `~/.foundry/bin`.
- Scan gagal untuk satu kontrak: RPC chain-nya mungkin sedang sibuk,
  coba lagi beberapa menit. RPC BSC bisa diganti lewat env `BSC_RPC`.

## Riwayat
Dibuat 14 Des 2026 sesudah dua honeypot nyata malam itu:
Brilhante (salesPaused tersembunyi, tradableUpTo 306) dan avantart
(transfer validator wallet biasa, semua transfer revert).
