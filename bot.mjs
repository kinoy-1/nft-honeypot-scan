// Telegram bot untuk NFT honeypot scan.
// Jalankan: TELEGRAM_BOT_TOKEN=xxx node bot.mjs
// Kirim link mint/OpenSea atau alamat kontrak ke bot, bot membalas laporan scan.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import fs from 'node:fs';
let TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) {
  try {
    const env = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '.env'), 'utf8');
    TOKEN = env.match(/TELEGRAM_BOT_TOKEN=(.+)/)?.[1]?.trim();
  } catch {}
}
if (!TOKEN) { console.error('Token belum ada. Jalankan dulu: node setup.mjs'); process.exit(1); }
const API = `https://api.telegram.org/bot${TOKEN}`;
const here = path.dirname(fileURLToPath(import.meta.url));

async function tg(method, body) {
  const r = await fetch(`${API}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json();
}
function runScan(input) {
  return new Promise(resolve => {
    execFile('node', [path.join(here, 'scan.mjs'), input], { timeout: 120000 }, (err, stdout) => {
      try { resolve(JSON.parse(stdout)); }
      catch { resolve({ verdict: 'GAGAL', detail: 'Scan gagal: ' + (err?.message || 'output tidak terbaca') }); }
    });
  });
}
function format(d) {
  if (d.verdict === 'GAGAL' || d.verdict === 'TIDAK DITEMUKAN') return `⚠️ ${d.verdict}\n${d.detail || ''}`;
  const icon = d.verdict.startsWith('BAHAYA') ? '🚨' : d.verdict.startsWith('HATI') ? '⚠️' : '✅';
  const lines = [
    `${icon} ${d.name || 'NFT'} (${d.symbol || '-'}) — ${d.chain}`,
    `Verdict: ${d.verdict}`,
    `Supply: ${d.totalSupply}${d.maxSupply ? ' / ' + d.maxSupply : ''}`,
    `Kontrak: ${d.address}`,
  ];
  if (d.transferSim) lines.push(`Simulasi transfer: ${d.transferSim.ok}/${d.transferSim.tested} lolos`);
  if (d.royaltyBps !== undefined) lines.push(`Royalty: ${Number(d.royaltyBps) / 100}%`);
  if (d.flags?.length) lines.push('', 'Catatan:', ...d.flags.map(f => '• ' + f));
  return lines.join('\n');
}

let offset = 0;
console.log('bot jalan, polling...');
while (true) {
  try {
    const j = await tg('getUpdates', { offset, timeout: 30 });
    for (const u of j.result || []) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg?.text) continue;
      const input = msg.text.trim();
      if (input === '/start') {
        await tg('sendMessage', { chat_id: msg.chat.id, text: 'Kirim link mint/OpenSea atau alamat kontrak NFT, saya scan honeypot-nya.' });
        continue;
      }
      await tg('sendMessage', { chat_id: msg.chat.id, text: 'Scanning...' });
      const d = await runScan(input);
      await tg('sendMessage', { chat_id: msg.chat.id, text: format(d) });
    }
  } catch (e) {
    console.error('poll error', e.message);
    await new Promise(r => setTimeout(r, 5000));
  }
}
