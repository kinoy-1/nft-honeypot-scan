// Wizard setup bot Telegram: node setup.mjs
// Minta token, verifikasi ke Telegram, simpan ke .env (chmod 600).
import readline from 'node:readline/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log('=== Setup Bot Telegram NFT Honeypot Scan ===');
console.log('1. Buka Telegram, cari @BotFather');
console.log('2. Kirim /newbot, isi nama dan username bot');
console.log('3. Salin token yang diberikan BotFather\n');
const token = (await rl.question('Tempel token bot di sini: ')).trim();
rl.close();
if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) { console.error('Format token tidak valid.'); process.exit(1); }
const r = await fetch(`https://api.telegram.org/bot${token}/getMe`);
const j = await r.json();
if (!j.ok) { console.error('Token ditolak Telegram:', j.description || 'tidak valid'); process.exit(1); }
console.log(`Token valid. Bot: @${j.result.username} (${j.result.first_name})`);
const envPath = path.join(here, '.env');
fs.writeFileSync(envPath, `TELEGRAM_BOT_TOKEN=${token}\n`, { mode: 0o600 });
console.log('Token tersimpan di .env (hanya bisa dibaca pemilik file).');
console.log('\nJalankan bot dengan:');
console.log('  node bot.mjs');
