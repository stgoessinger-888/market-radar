// Market Radar – Ledger und andere Wallets nur lesen.
// Aus dem öffentlichen Kontoschlüssel (xpub) werden die Empfangsadressen berechnet, dann wird bei öffentlichen Diensten nach dem Guthaben gefragt.
// Private Schlüssel und die 24 Wörter kommen hier nirgends vor und werden abgelehnt.
const WALLET = (() => {
  // ---------- Rechnen auf der Bitcoin-Kurve (nur öffentliche Punkte) ----------
  const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n];
  const mod = (a, m = P) => { const r = a % m; return r < 0n ? r + m : r; };
  const pow = (b, e) => { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
  const inv = a => { let [x, y, u, v] = [mod(a), P, 1n, 0n]; while (x > 1n) { const q = y / x; [y, x] = [x, y - q * x]; [v, u] = [u, v - q * u]; } return mod(u); };
  // Jacobi-Koordinaten, damit fast keine Division nötig ist
  const dbl = ([x, y, z]) => { if (!y) return [0n, 0n, 0n]; const a = x * x % P, b = y * y % P, c = b * b % P, t = x + b, d = mod(2n * (t * t - a - c)), e = 3n * a, f = e * e % P, X = mod(f - 2n * d); return [X, mod(e * (d - X) - 8n * c), 2n * y * z % P]; };
  const add = (p, q) => {
    if (!p[2]) return q; if (!q[2]) return p; const [x1, y1, z1] = p, [x2, y2, z2] = q, a = z1 * z1 % P, b = z2 * z2 % P, u1 = x1 * b % P, u2 = x2 * a % P, s1 = y1 * z2 % P * b % P, s2 = y2 * z1 % P * a % P;
    if (u1 === u2) return s1 === s2 ? dbl(p) : [0n, 0n, 0n]; const h = mod(u2 - u1), r = mod(s2 - s1), hh = h * h % P, hhh = h * hh % P, v = u1 * hh % P, X = mod(r * r - hhh - 2n * v); return [X, mod(r * (v - X) - s1 * hhh), h * z1 % P * z2 % P];
  };
  let TAB = null; const mulG = k => { if (!TAB) { TAB = []; let q = G; for (let i = 0; i < 256; i++) { TAB.push(q); q = dbl(q); } } let r = [0n, 0n, 0n]; for (let i = 0; k > 0n; i++, k >>= 1n) if (k & 1n) r = add(r, TAB[i]); return r; };
  const affin = ([x, y, z]) => { const i = inv(z), j = i * i % P; return [x * j % P, y * j % P * i % P]; };
  const big = b => { let r = 0n; for (const x of b) r = (r << 8n) | BigInt(x); return r; };
  const b32 = n => { const o = new Uint8Array(32); for (let i = 31; i >= 0; i--) { o[i] = Number(n & 255n); n >>= 8n; } return o; };
  const lift = (x, odd) => { const c = mod(x * x * x + 7n), y = pow(c, (P + 1n) / 4n); if (y * y % P !== c) throw new Error('Punkt liegt nicht auf der Kurve'); return [x, (y & 1n) === (odd ? 1n : 0n) ? y : P - y, 1n]; };
  const komp = ([x, y]) => { const o = new Uint8Array(33); o[0] = y & 1n ? 3 : 2; o.set(b32(x), 1); return o; };
  // ---------- Prüfsummen ----------
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  const hmac512 = async (key, b) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']), b));
  const RL = [11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12, 11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12, 9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6], RR = [8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11, 9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8, 8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11];
  const ZL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8, 3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12, 1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2, 4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13], ZR = [5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12, 6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2, 15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13, 8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14, 12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11];
  const KL = [0, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e], KR = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0], rol = (x, n) => (x << n) | (x >>> (32 - n));
  const F = (j, x, y, z) => j < 16 ? x ^ y ^ z : j < 32 ? (x & y) | (~x & z) : j < 48 ? (x | ~y) ^ z : j < 64 ? (x & z) | (y & ~z) : x ^ (y | ~z);
  function ripemd(m) {
    const n = ((m.length + 8 >> 6) + 1) * 64, b = new Uint8Array(n); b.set(m); b[m.length] = 128; const d = new DataView(b.buffer); d.setUint32(n - 8, m.length * 8, true); let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for (let o = 0; o < n; o += 64) {
      const X = Array.from({ length: 16 }, (_, i) => d.getUint32(o + i * 4, true)); let [a, b1, c, e, f] = h, [A, B1, C, E, Q] = h;
      for (let j = 0; j < 80; j++) { let t = (rol((a + F(j, b1, c, e) + X[ZL[j]] + KL[j >> 4]) | 0, RL[j]) + f) | 0; a = f; f = e; e = rol(c, 10); c = b1; b1 = t; t = (rol((A + F(79 - j, B1, C, E) + X[ZR[j]] + KR[j >> 4]) | 0, RR[j]) + Q) | 0; A = Q; Q = E; E = rol(C, 10); C = B1; B1 = t; }
      h = [(h[1] + c + E) | 0, (h[2] + e + Q) | 0, (h[3] + f + A) | 0, (h[4] + a + B1) | 0, (h[0] + b1 + C) | 0];
    }
    const out = new Uint8Array(20), v = new DataView(out.buffer); h.forEach((x, i) => v.setUint32(i * 4, x >>> 0, true)); return out;
  }
  const h160 = async b => ripemd(await sha(b));
  // ---------- Schreibweisen ----------
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const enc58 = b => { let n = big(b), s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x) break; s = '1' + s; } return s; };
  async function dec58(s) { let n = 0n, z = 0; for (const c of s) { const i = A58.indexOf(c); if (i < 0) throw new Error('Unbekanntes Zeichen im Schlüssel'); n = n * 58n + BigInt(i); } for (const c of s) { if (c !== '1') break; z++; } const o = []; while (n > 0n) { o.unshift(Number(n & 255n)); n >>= 8n; } const b = new Uint8Array([...new Array(z).fill(0), ...o]), k = b.slice(0, -4), p = (await sha(await sha(k))).slice(0, 4); if (b.length < 5 || p.some((x, i) => x !== b[b.length - 4 + i])) throw new Error('Der Schlüssel ist nicht vollständig. Bitte noch einmal ganz kopieren.'); return k; }
  const chk58 = async b => enc58(cat(b, (await sha(await sha(b))).slice(0, 4)));
  const A32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', poly = v => { let c = 1; for (const x of v) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if (t >> i & 1) c ^= g; }); } return c >>> 0; };
  function bech(ver, b) { const d = [ver]; let a = 0, n = 0; for (const x of b) { a = (a << 8) | x; n += 8; while (n >= 5) { n -= 5; d.push((a >> n) & 31); } a &= (1 << n) - 1; } if (n) d.push((a << (5 - n)) & 31); const h = [3, 3, 0, 2, 3], c = poly([...h, ...d, 0, 0, 0, 0, 0, 0]) ^ (ver ? 0x2bc830a3 : 1); return 'bc1' + d.map(x => A32[x]).join('') + Array.from({ length: 6 }, (_, i) => A32[(c >>> (5 * (5 - i))) & 31]).join(''); }
  // ---------- Adressen aus dem öffentlichen Schlüssel ----------
  const VER = { '0488b21e': ['84', '86', '49', '44'], '049d7cb2': ['49'], '04b24746': ['84'] }, PRIV = ['0488ade4', '049d7878', '04b2430c'];
  async function parse(x) {
    const b = await dec58(x), v = [...b.slice(0, 4)].map(y => y.toString(16).padStart(2, '0')).join(''); if (PRIV.includes(v)) throw new Error('STOPP: Das ist ein geheimer Schlüssel. Gib ihn niemals irgendwo ein. Hier wurde nichts gespeichert.');
    if (!VER[v] || b.length !== 78) throw new Error('Das ist kein öffentlicher Bitcoin-Schlüssel (xpub, ypub oder zpub).'); const pub = b.slice(45, 78); if (pub[0] !== 2 && pub[0] !== 3) throw new Error('Das ist kein öffentlicher Bitcoin-Schlüssel.'); return { typ: VER[v], c: b.slice(13, 45), p: lift(big(pub.slice(1)), pub[0] === 3) };
  }
  async function kind(k, i) { const a = affin(k.p), I = await hmac512(k.c, cat(komp(a), new Uint8Array([i >>> 24, (i >> 16) & 255, (i >> 8) & 255, i & 255]))), t = big(I.slice(0, 32)); if (t >= N) throw new Error('Ungültiger Schlüssel'); return { c: I.slice(32), p: add(mulG(t), [a[0], a[1], 1n]) }; }
  const TAG = 'TapTweak';
  async function adresse(p, typ) {
    const a = affin(p), pub = komp(a); if (typ === '84') return bech(0, await h160(pub)); if (typ === '44') return chk58(cat(new Uint8Array([0]), await h160(pub))); if (typ === '49') return chk58(cat(new Uint8Array([5]), await h160(cat(new Uint8Array([0, 20]), await h160(pub)))));
    const x = b32(a[0]), th = await sha(new TextEncoder().encode(TAG)), t = big(await sha(cat(th, th, x))); return bech(1, b32(affin(add(lift(a[0], false), mulG(t)))[0]));
  }
  async function adressen(xpub, typ, chain, von, n) { const k = typeof xpub === 'string' ? await parse(xpub) : xpub, c = k['c' + chain] || (k['c' + chain] = await kind(k, chain)), o = []; for (let i = von; i < von + n; i++) o.push(await adresse((await kind(c, i)).p, typ)); return o; }
  // ---------- Guthaben abfragen ----------
  const ruhe = ms => new Promise(r => setTimeout(r, ms));
  const BTCQ = ['https://mempool.space/api/address/', 'https://blockstream.info/api/address/'];
  // Abwechselnd bei zwei Diensten fragen, damit keiner bremst. Bremst einer doch (429), kurz warten und den anderen nehmen
  async function btcAdr(a, st) {
    let q = st.i = ((st.i || 0) + 1) % 2; for (let v = 0; v < 6; v++, q ^= 1) try {
      const r = await fetch(BTCQ[q] + a, { cache: 'no-store' }); if (r.status === 429) { st.err = 'zu viele Abfragen'; await ruhe(600 + 500 * v); continue; } if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), c = j.chain_stats, m = j.mempool_stats || {}; return { sat: c.funded_txo_sum - c.spent_txo_sum + ((m.funded_txo_sum || 0) - (m.spent_txo_sum || 0)), n: c.tx_count + (m.tx_count || 0) };
    } catch (e) { st.err = e.message; }
    throw new Error('Der Bitcoin-Dienst antwortet nicht (' + st.err + '). Versuch es später noch einmal.');
  }
  async function viele(L, st) { const o = []; for (let i = 0; i < L.length; i += 5) o.push(...await Promise.all(L.slice(i, i + 5).map(a => btcAdr(a, st)))); return o; }
  // Alle benutzten Adressen eines Kontos: weitersuchen, bis 20 hintereinander leer sind
  async function btcKonto(x, sag) {
    const k = await parse(x), st = {}; let sat = 0, n = 0, typen = k.typ, adr = 0;
    if (typen.length > 1) { const da = []; for (const t of typen) { sag('Suche Adressen …'); if ((await viele([...await adressen(k, t, 0, 0, 3)], st)).some(r => r.n > 0)) da.push(t); } typen = da.length ? da : ['84']; }
    for (const t of typen) for (const c of [0, 1]) { let leer = 0, i = 0; while (leer < 20 && i < 400) { const m = Math.min(10, 20 - leer), R = await viele(await adressen(k, t, c, i, m), st); for (const r of R) { sat += r.sat; if (r.n) { n++; leer = 0; } else leer++; } i += m; adr += m; sag(`${adr} Adressen geprüft …`); } }
    return { b: sat / 1e8, n };
  }
  const rpc = async (urls, body, pick) => { let err; for (const u of urls) try { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => { throw new Error('HTTP ' + r.status); }), v = pick(j); if (v == null || !isFinite(v)) throw new Error((j.error && (j.error.message || j.error)) || 'HTTP ' + r.status); return v; } catch (e) { err = e; } throw new Error('Der Dienst antwortet nicht (' + (err && err.message) + '). Versuch es später noch einmal.'); };
  const SOLQ = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'], j2 = (method, params) => ({ jsonrpc: '2.0', id: 1, method, params });
  const COIN = {
    BTC: { name: 'Bitcoin', re: /^([xyz]pub[1-9A-HJ-NP-Za-km-z]{100,112}|bc1[a-z0-9]{25,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/, get: async (a, sag) => /pub/.test(a.slice(0, 4)) ? btcKonto(a, sag) : { b: (await btcAdr(a, {})).sat / 1e8, eine: true } },
    ETH: { name: 'Ethereum', re: /^0x[0-9a-fA-F]{40}$/, get: async a => ({ b: await rpc(['https://ethereum-rpc.publicnode.com', 'https://cloudflare-eth.com'], j2('eth_getBalance', [a, 'latest']), j => typeof j.result === 'string' ? Number(BigInt(j.result)) / 1e18 : null) }) },
    SOL: { name: 'Solana', re: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, get: async a => { const b = await rpc(SOLQ, j2('getBalance', [a]), j => j.result && j.result.value != null ? j.result.value / 1e9 : null); let st = null; try { st = await rpc(SOLQ, j2('getProgramAccounts', ['Stake11111111111111111111111111111111111111', { encoding: 'base64', dataSlice: { offset: 0, length: 0 }, filters: [{ memcmp: { offset: 44, bytes: a } }] }]), j => Array.isArray(j.result) ? j.result.reduce((x, y) => x + y.account.lamports, 0) / 1e9 : null); } catch (e) {} return { b: b + (st || 0), stake: st }; } },
    XRP: { name: 'XRP', re: /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/, get: async a => ({ b: await rpc(['https://xrplcluster.com/', 'https://s1.ripple.com:51234/'], { method: 'account_info', params: [{ account: a, ledger_index: 'validated' }] }, j => j.result && j.result.account_data ? +j.result.account_data.Balance / 1e6 : j.result && j.result.error === 'actNotFound' ? 0 : null) }) }
  };
  // Eingabe prüfen, bevor irgendetwas gespeichert oder verschickt wird
  function prüfe(sym, text) {
    const t = String(text || '').trim(); if (!t) return { leer: true }; const w = t.split(/\s+/);
    if (w.length >= 6 && w.every(x => /^[a-zA-Z]{2,10}$/.test(x))) return { err: 'STOPP: Das sieht nach deinen geheimen Wörtern aus. Gib sie niemals irgendwo ein, auch nicht hier. Es wurde nichts gespeichert. Hier gehört nur deine öffentliche Adresse hinein.' };
    if (/^([xyz]prv|[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$|(0x)?[0-9a-fA-F]{64}$)/.test(t)) return { err: 'STOPP: Das ist ein geheimer Schlüssel. Gib ihn niemals irgendwo ein. Es wurde nichts gespeichert.' };
    const L = w.map(x => x.replace(/^[",]+|[",]+$/g, '')).filter(Boolean); if (L.length > 10) return { err: 'Bitte höchstens 10 Adressen.' }; const bad = L.find(x => !COIN[sym].re.test(x)); if (bad) return { err: `Das ist keine ${COIN[sym].name}-Adresse: ${bad.slice(0, 12)}…` }; return { L };
  }
  // Guthaben für alle eingetragenen Adressen. eingabe: { BTC: 'xpub…', ETH: '0x…' }
  async function lesen(eingabe, sag = () => {}) {
    const b = {}, info = {}, err = {}; for (const [s, text] of Object.entries(eingabe)) { const p = COIN[s] && prüfe(s, text); if (!p || p.leer) continue; if (p.err) { err[s] = p.err; continue; } try { let sum = 0; for (const a of p.L) { sag(`${COIN[s].name} wird gelesen …`); const r = await COIN[s].get(a, t => sag(`${COIN[s].name}: ${t}`)); sum += r.b; info[s] = { ...(info[s] || {}), ...r }; } b[s] = +sum.toFixed(8); } catch (e) { err[s] = e.message; } } return { b, info, err };
  }
  return { parse, adressen, ripemd, prüfe, lesen, COIN };
})();
if (typeof globalThis !== 'undefined') globalThis.WALLET = WALLET;
