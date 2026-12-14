// NFT honeypot scanner: node scan.mjs <contract-address>
// Read-only. Detects chain, reads pause/lock state, scans verified source.
let addr = process.argv[2];
if (addr && /^https?:\/\//.test(addr)) {
  // Link mint / OpenSea: ambil alamat kontrak dari URL atau isi halaman
  const inUrl = addr.match(/0x[0-9a-fA-F]{40}/);
  if (inUrl) addr = inUrl[0];
  else {
    try {
      const r = await fetch(addr, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const html = await r.text();
      const found = [...html.matchAll(/0x[0-9a-fA-F]{40}/g)].map(m => m[0].toLowerCase());
      const freq = {};
      for (const a of found) freq[a] = (freq[a] || 0) + 1;
      const skip = new Set(['0x0000000000000000000000000000000000000000','0x1e0049783f008a0085193e00003d00cd54003c71','0x0000000000000068f116a894984e2db1123eb395']);
      const cand = Object.entries(freq).filter(([a]) => !skip.has(a)).sort((x, y) => y[1] - x[1]);
      if (!cand.length) { console.log(JSON.stringify({ verdict: 'GAGAL', detail: 'Alamat kontrak tidak ditemukan di link itu. Kirim link item OpenSea atau alamat kontraknya.' }, null, 2)); process.exit(0); }
      addr = cand[0][0];
      console.error('kontrak dari link:', addr);
    } catch (e) { console.log(JSON.stringify({ verdict: 'GAGAL', detail: 'Link tidak bisa dibuka: ' + e.message }, null, 2)); process.exit(0); }
  }
}
if (!/^0x[0-9a-fA-F]{40}$/.test(addr || '')) { console.error('usage: node scan.mjs <0x... | link mint/OpenSea>'); process.exit(1); }
import fs from 'node:fs';
const CHAINS = [
  { name: 'BSC', id: 56, rpc: (() => { try { return fs.readFileSync(process.env.HOME + '/workspace/tools/bsc-rpc-url.txt', 'utf8').trim(); } catch { return process.env.BSC_RPC || 'https://bsc-dataseed.binance.org'; } })() },
  { name: 'Ethereum', id: 1, rpc: 'https://ethereum-rpc.publicnode.com' },
  { name: 'Base', id: 8453, rpc: 'https://mainnet.base.org' },
  { name: 'Arbitrum', id: 42161, rpc: 'https://arb1.arbitrum.io/rpc' },
  { name: 'Robinhood', id: 4663, rpc: 'https://rpc.mainnet.chain.robinhood.com' },
];
let rpcId = 0;
async function rpc(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'rpc error');
  return j.result;
}
const sel = {}; // filled from known selectors
const SELECTORS = {
  'name()':'06fdde03','symbol()':'95d89b41','totalSupply()':'18160ddd','owner()':'8da5cb5b',
  'paused()':'5c975abb','salesPaused()':'a1c9c0b5','tradableUpTo()':'c4f4d2a9',
  'defaultLocked()':'c0a5b90e','permanentlyLocked()':'d5abeb01','tradingLocked()':'b7d4f6c1',
  'locked(uint256)':'b45a3c0e','tradingEnabled()':'4a74bb02','transfersEnabled()':'c3c8cd80',
};
// NOTE: selectors above for custom fns are verified by eth_call success; wrong ones just revert.
async function call(url, data) {
  try { return await rpc(url, 'eth_call', [{ to: addr, data }, 'latest']); } catch { return null; }
}
function decString(hex) {
  if (!hex || hex === '0x') return null;
  const b = Buffer.from(hex.slice(2), 'hex');
  if (b.length < 64) return null;
  const len = Number(BigInt('0x' + b.subarray(32, 64).toString('hex')));
  return b.subarray(64, 64 + len).toString('utf8');
}
const decUint = hex => (!hex || hex === '0x') ? null : BigInt(hex);
const decBool = hex => { const v = decUint(hex); return v === null ? null : v !== 0n; };
const decAddr = hex => (!hex || hex.length < 42) ? null : '0x' + hex.slice(-40);

let chain = null, code = null;
for (const c of CHAINS) {
  try { const cd = await rpc(c.rpc, 'eth_getCode', [addr, 'latest']);
    if (cd && cd !== '0x') { chain = c; code = cd; break; } } catch {}
}
if (!chain) { console.log(JSON.stringify({ address: addr, verdict: 'TIDAK DITEMUKAN', detail: 'Tidak ada kontrak di BSC/ETH/Base/Arb/Robinhood' }, null, 2)); process.exit(0); }

const out = { address: addr, chain: chain.name, chainId: chain.id, flags: [] };
out.name = decString(await call(chain.rpc, '0x' + SELECTORS['name()']));
out.symbol = decString(await call(chain.rpc, '0x' + SELECTORS['symbol()']));
const supply = decUint(await call(chain.rpc, '0x' + SELECTORS['totalSupply()']));
out.totalSupply = supply === null ? null : supply.toString();
out.owner = decAddr(await call(chain.rpc, '0x' + SELECTORS['owner()']));
if (out.owner && out.owner !== '0x0000000000000000000000000000000000000000') {
  const oc = await rpc(chain.rpc, 'eth_getCode', [out.owner, 'latest']).catch(() => '0x');
  out.ownerType = (oc && oc !== '0x') ? 'kontrak' : 'EOA (wallet biasa)';
}
// proxy check
const impl = await rpc(chain.rpc, 'eth_getStorageAt', [addr, '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc', 'latest']).catch(() => null);
out.proxy = !!(impl && BigInt(impl) !== 0n);
if (out.proxy) out.flags.push('PROXY: kontrak bisa di-upgrade owner');

// bytecode selector presence for known lock/pause functions (cast sig values)
const KNOWN = { 'paused()':'5c975abb','pause()':'8456cb59','unpause()':'3f4ba83a',
  'salesPaused()':null,'tradableUpTo()':null,'setSalesPaused(bool)':null,'setTradableUpTo(uint256)':null,
  'defaultLocked()':null,'permanentlyLocked()':null,'locked(uint256)':'b45a3c0e',
  'blacklisted(address)':null,'isBlacklisted(address)':null,'operatorFilterRegistry()':'a07d2295' };
import { execSync } from 'node:child_process';
for (const sig of Object.keys(KNOWN)) {
  let s = KNOWN[sig];
  if (!s) { try { s = execSync(`cast sig "${sig}"`, { encoding: 'utf8' }).trim().slice(2); } catch { continue; } }
  if (code.toLowerCase().includes(s.toLowerCase())) (out.functions ||= []).push(sig);
}
// state reads using cast-derived selectors
async function stateBool(sig) {
  let s; try { s = execSync(`cast sig "${sig}"`, { encoding: 'utf8' }).trim(); } catch { return null; }
  return decBool(await call(chain.rpc, s));
}
async function stateUint(sig) {
  let s; try { s = execSync(`cast sig "${sig}"`, { encoding: 'utf8' }).trim(); } catch { return null; }
  const v = decUint(await call(chain.rpc, s)); return v === null ? null : v.toString();
}
out.state = {
  paused: await stateBool('paused()'),
  salesPaused: await stateBool('salesPaused()'),
  tradableUpTo: await stateUint('tradableUpTo()'),
  defaultLocked: await stateBool('defaultLocked()'),
  permanentlyLocked: await stateBool('permanentlyLocked()'),
  tradingLocked: await stateBool('tradingLocked()'),
};
if (out.state.paused) out.flags.push('PAUSED: kontrak sedang di-pause');
if (out.state.salesPaused) out.flags.push(`SALES PAUSED: penjualan di-pause owner, hanya token ID <= ${out.state.tradableUpTo} yang bisa trade`);
if (out.state.defaultLocked) out.flags.push('DEFAULT LOCKED: token terkunci secara default');
if (out.state.permanentlyLocked) out.flags.push('PERMANENTLY LOCKED: token tidak akan pernah bisa ditransfer');
if ((out.functions || []).some(f => /blacklist/i.test(f))) out.flags.push('BLACKLIST: owner bisa memblokir wallet');


// transfer validator + live transfer simulation (catches hidden honeypots)
try {
  const vs = execSync('cast sig "getTransferValidator()"', { encoding: 'utf8' }).trim();
  out.transferValidator = decAddr(await call(chain.rpc, vs));
  if (out.transferValidator && out.transferValidator !== '0x0000000000000000000000000000000000000000') {
    const vc = await rpc(chain.rpc, 'eth_getCode', [out.transferValidator, 'latest']).catch(() => '0x');
    out.transferValidatorIsContract = !!(vc && vc !== '0x');
    if (!out.transferValidatorIsContract) out.flags.push('VALIDATOR EOA: transfer validator adalah wallet biasa, semua transfer revert');
    else out.flags.push('VALIDATOR AKTIF: transfer harus lolos kontrak validator owner');
  }
} catch {}
try {
  const os = execSync('cast sig "ownerOf(uint256)"', { encoding: 'utf8' }).trim();
  const tf = execSync('cast sig "transferFrom(address,address,uint256)"', { encoding: 'utf8' }).trim();
  const pad = a => a.replace('0x','').padStart(64,'0');
  let tested = 0, okCount = 0;
  for (const id of [1n, 100n, 200n]) {
    if (supply !== null && id > supply) continue;
    const ownerHex = await call(chain.rpc, os + id.toString(16).padStart(64,'0'));
    const owner = decAddr(ownerHex);
    if (!owner) continue;
    tested++;
    const data = tf + pad(owner) + pad('0x000000000000000000000000000000000000dEaD') + id.toString(16).padStart(64,'0');
    try { await rpc(chain.rpc, 'eth_call', [{ from: owner, to: addr, data }, 'latest']); okCount++; } catch {}
  }
  out.transferSim = { tested, ok: okCount };
  if (tested > 0 && okCount === 0) out.flags.push('SIMULASI TRANSFER GAGAL SEMUA: NFT tidak bisa dipindah/dijual saat ini');
} catch {}


// marketplace conduit transfer sim + approval sim + royalty + maxSupply
try {
  const os = execSync('cast sig "ownerOf(uint256)"', { encoding: 'utf8' }).trim();
  const tf = execSync('cast sig "transferFrom(address,address,uint256)"', { encoding: 'utf8' }).trim();
  const pad = a => a.replace('0x','').padStart(64,'0');
  const conduits = ['0x1E0049783F008A0085193E00003D00cd54003c71','0x963F00d3ff000064fFCbA824b800c0000000C300','0x0000000000000068F116a894984e2DB1123eB395'];
  const ownerHex = await call(chain.rpc, os + (1n).toString(16).padStart(64,'0'));
  const owner1 = decAddr(ownerHex);
  if (owner1) {
    out.conduitSim = [];
    for (const cd of conduits) {
      const data = tf + pad(owner1) + pad(cd) + (1n).toString(16).padStart(64,'0');
      let ok = true;
      try { await rpc(chain.rpc, 'eth_call', [{ from: owner1, to: addr, data }, 'latest']); } catch { ok = false; }
      out.conduitSim.push({ conduit: cd, ok });
    }
    const walletOk = out.transferSim && out.transferSim.ok > 0;
    const conduitOk = out.conduitSim.some(c => c.ok);
    if (walletOk && !conduitOk) out.flags.push('MARKETPLACE DIBLOKIR: transfer wallet bisa, ke conduit OpenSea/Seaport gagal');
    // approval sim
    const sa = execSync('cast sig "setApprovalForAll(address,bool)"', { encoding: 'utf8' }).trim();
    const adata = sa + pad(conduits[0]) + (1n).toString(16).padStart(64,'0');
    let aok = true;
    try { await rpc(chain.rpc, 'eth_call', [{ from: owner1, to: addr, data: adata }, 'latest']); } catch { aok = false; }
    out.approvalSim = aok;
    if (!aok) out.flags.push('APPROVAL DIBLOKIR: setApprovalForAll ke OpenSea revert, tidak bisa listing');
  }
} catch {}
try {
  const rs = execSync('cast sig "royaltyInfo(uint256,uint256)"', { encoding: 'utf8' }).trim();
  const data = rs + (1n).toString(16).padStart(64,'0') + (10000n).toString(16).padStart(64,'0');
  const r = await call(chain.rpc, data);
  if (r && r.length >= 130) {
    const amt = BigInt('0x' + r.slice(66, 130));
    out.royaltyBps = amt.toString();
    if (amt >= 5000n) out.flags.push(`ROYALTY BESAR: ${amt} bps (${Number(amt)/100}%) dari harga jual`);
  }
} catch {}
for (const sig of ['maxSupply()','MAX_SUPPLY()','maxTotalSupply()']) {
  const v = await stateUint(sig);
  if (v !== null) { out.maxSupply = v; break; }
}
if (!out.maxSupply) out.flags.push('MAX SUPPLY tidak terbaca on-chain: supply bisa saja ditambah owner');
try {
  const ts = execSync('cast sig "tokenURI(uint256)"', { encoding: 'utf8' }).trim();
  out.tokenURI = decString(await call(chain.rpc, ts + (1n).toString(16).padStart(64,'0')));
  if (out.tokenURI && !/^(ipfs:|ar:|https:\/\/)/.test(out.tokenURI)) out.flags.push('METADATA aneh: tokenURI bukan ipfs/ar/https');
  if (!out.tokenURI) out.flags.push('METADATA kosong: tokenURI(1) tidak terbaca');
} catch {}

// Sourcify verified source scan
try {
  const r = await fetch(`https://sourcify.dev/server/v2/contract/${chain.id}/${addr}?fields=sources`);
  const j = await r.json();
  const src = j.sources || {};
  out.sourcifyVerified = Object.keys(src).length > 0;
  if (out.sourcifyVerified) {
    const all = Object.values(src).map(v => v.content || '').join('\n');
    const checks = [
      [/salesPaused|setSalesPaused/, 'source: sales-pause tersembunyi (listing tetap terlihat di OpenSea)'],
      [/tradableUpTo/, 'source: batas tradableUpTo (token baru beku saat pause)'],
      [/PermanentlyLocked|permanentlyLocked/, 'source: lock permanen tersedia'],
      [/blacklist/i, 'source: blacklist'],
    ];
    for (const [re, msg] of checks) if (re.test(all)) out.flags.push(msg);
    const oo = [...all.matchAll(/function\s+(\w+)\s*\([^)]*\)[^{]*onlyOwner/g)].map(m => m[1]);
    out.ownerFunctions = [...new Set(oo)].slice(0, 20);
  } else out.flags.push('SOURCE TIDAK TERVERIFIKASI di Sourcify: isi kontrak tidak bisa dibaca');
} catch { out.sourcifyVerified = 'gagal cek'; }

out.verdict = (out.transferSim && out.transferSim.tested > 0 && out.transferSim.ok === 0) ? 'BAHAYA: transfer terbukti revert, NFT tidak bisa dijual'
  : out.state.permanentlyLocked ? 'BAHAYA: terkunci permanen'
  : (out.state.salesPaused || out.state.paused || out.state.defaultLocked) ? 'BAHAYA: sedang di-pause/terkunci, jangan mint/beli token baru'
  : out.flags.length ? 'HATI-HATI: ada fungsi lock/pause yang bisa diaktifkan owner'
  : 'BERSIH: tidak ditemukan lock/pause';
console.log(JSON.stringify(out, null, 2));
