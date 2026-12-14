# NFT Honeypot Scan
Pakai: `node scan.mjs 0x<alamat kontrak>` (butuh env proxy: source ~/workspace/tools/env.sh)
Read-only, tanpa wallet/transaksi. Deteksi chain BSC/ETH/Base/Arb/Robinhood,
baca state pause/lock (salesPaused, tradableUpTo, defaultLocked, permanentlyLocked),
cek proxy, scan source terverifikasi Sourcify, daftar fungsi owner.
Verdict: BAHAYA / HATI-HATI / BERSIH.
Dibuat 14 Des 2026 sesudah kasus Brilhante (salesPaused tersembunyi, tradableUpTo 306).
Upgrade 14 Des 22:26 WIB: simulasi transfer ke conduit OpenSea/RH/Seaport,
simulasi setApprovalForAll, royaltyInfo bps, maxSupply, tokenURI.
Sisa manual: floor/offer palsu, copycat vs alamat resmi, situs mint palsu.

## Bot Telegram (VPS)
1. Buat bot di @BotFather, ambil tokennya.
2. Di VPS: `git clone <repo ini> && cd nft-honeypot-scan`
3. `TELEGRAM_BOT_TOKEN=<token> node bot.mjs`
4. Kirim link mint/OpenSea atau alamat kontrak ke bot.
Butuh Node 18+ dan Foundry `cast` di PATH (untuk selector fungsi).
