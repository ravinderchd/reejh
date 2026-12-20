#!/usr/bin/env node
// Reejh Closet — load or remove SAMPLE data from the command line. The same thing is in the app: Settings → Sample data.
//
//   node tools/sample-data.mjs load   https://reejh.vercel.app
//   node tools/sample-data.mjs remove https://reejh.vercel.app
//
// Signs in as the owner (asks for the username and password; or set RC_USER / RC_PASS).
// What it creates and how it is marked: see app/js/sample.js.
import readline from 'node:readline';
import zlib from 'node:zlib';
import { runSample } from '../app/js/sample.js';

const [mode = 'load', baseArg = 'http://localhost:8080'] = process.argv.slice(2);
const BASE = baseArg.replace(/\/+$/, '') + '/api';
let token = null;

const ask = (q, hidden = false) => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(q); };
  rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); res(a.trim()); });
});

function png({ w, h, paint }) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) { const [r, g, b] = paint(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const env = {
  async call(method, path, body, form) {
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    if (body && !form) headers['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
    return r.json().catch(() => ({ ok: false, error: `HTTP ${r.status} (not JSON)` }));
  },
  async raw(path, signedIn) {
    const r = await fetch(BASE + path, { headers: signedIn ? { Authorization: 'Bearer ' + token } : {}, redirect: signedIn ? 'follow' : 'manual' });
    return { ok: r.ok, status: r.status, bytes: (await r.arrayBuffer()).byteLength };
  },
  image: async (picture) => new Blob([png(picture)], { type: 'image/png' }),
  log: (type, text) => console.log(type === 'step' ? '\n▸ ' + text : type === 'ok' ? '  ✓ ' + text : type === 'fail' ? '  ✗ ' + text : text.startsWith('  ') ? text : '\n' + text),
};

console.log(`Reejh Closet sample data — ${mode} → ${BASE}`);
if (!['load', 'remove'].includes(mode)) { console.log('Usage: node tools/sample-data.mjs load|remove <site url>'); process.exit(1); }
const h = await fetch(BASE + '/health').then(r => r.json()).catch(() => null);
if (!h?.data?.db || h.data.db !== 'connected') { console.error('The site is not reachable or its database is not connected: ' + BASE + '/health'); process.exit(1); }
console.log(`  ✓ site is up (${h.data.driver}, files: ${h.data.storage?.files || 'unknown'})`);
const username = process.env.RC_USER || await ask('Owner username: ');
const password = process.env.RC_PASS || await ask('Password: ', true);
const j = await env.call('POST', '/auth/login', { username, password });
if (!j.ok) { console.error('Sign-in failed: ' + j.error); process.exit(1); }
if (j.data.user.must_change_password) { console.error('Please sign in once in the browser and set a new password first.'); process.exit(1); }
token = j.data.token;
console.log(`  ✓ signed in as ${j.data.user.name} (${j.data.user.role})`);
const { calls, failures } = await runSample(mode, env);
console.log(`\n${failures ? `✗ ${failures} problem(s)` : '✓ All done'} · ${calls} API calls`);
process.exit(failures ? 1 : 0);
