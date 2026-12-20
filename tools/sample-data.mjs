#!/usr/bin/env node
// Reejh Closet — load or remove SAMPLE data through the real API (so it also tests the whole system end to end).
//
//   node tools/sample-data.mjs load   https://reejh.vercel.app
//   node tools/sample-data.mjs remove https://reejh.vercel.app
//
// Signs in as the owner (asks for the username and password; or set RC_USER / RC_PASS).
// Everything it creates is marked so it can be found and removed again:
//   • stock items have the variant "Sample" and the note "SAMPLE DATA"
//   • customers use phone numbers 90000 001xx and leads carry the note "SAMPLE DATA"
// "remove" deletes the sample photos, deletes the sample leads, customers and stock items
// (they go to Deleted Items) and leaves your own records alone.
import readline from 'node:readline';
import zlib from 'node:zlib';

const [mode = 'load', baseArg = 'http://localhost:8080'] = process.argv.slice(2);
const BASE = baseArg.replace(/\/+$/, '') + '/api';
const TAG = 'SAMPLE DATA';
const PHONE = (n) => '90000' + String(100 + n).padStart(5, '0');   // 9000000101 …
let token = null, calls = 0, failures = 0;

// ---------------------------------------------------------------- tiny API client
async function api(method, path, body, { expectFail = false, form = null } = {}) {
  calls++;
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  if (body && !form) headers['Content-Type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status} (not JSON)` }));
  if (!!j.ok === expectFail) {
    failures++;
    console.log(`  ✗ ${method} ${path} → ${expectFail ? 'expected a refusal but it worked' : j.error}`);
  }
  return j.ok ? j.data : null;
}
const ask = (q, hidden = false) => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(q); };
  rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); res(a.trim()); });
});
const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toLocaleDateString('en-CA'); };
const step = (s) => console.log('\n▸ ' + s);
const okLine = (s) => console.log('  ✓ ' + s);

// ---------------------------------------------------------------- sample images (PNG, drawn here — no files needed)
function png(w, h, paint) {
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
const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
/** A fabric swatch: woven texture in the colour, with an optional gold border motif. */
function swatch(color, accent = '#C9A24B', motif = 'weave') {
  const c = hex(color), a = hex(accent);
  return png(480, 480, (x, y) => {
    const weave = ((Math.floor(x / 3) + Math.floor(y / 3)) % 2) * 0.05 + Math.sin((x + y) / 9) * 0.03;
    let px = mix(c, [255, 255, 255], Math.max(0, weave)); px = mix(px, [0, 0, 0], Math.max(0, -weave));
    if (motif === 'butti') { const cx = (x % 60) - 30, cy = (y % 60) - 30; if (cx * cx + cy * cy < 30) px = a; }
    if (motif === 'border' && (y > 400 && y < 440)) px = ((x + y) % 16 < 8) ? a : mix(a, [255, 255, 255], 0.4);
    if (motif === 'stripe' && (x % 48) < 6) px = a;
    return px;
  });
}
/** A simple outfit sketch: kurta / lehenga silhouette in the colour on a blush background. */
function sketch(top, bottom, kind = 'suit') {
  const t = hex(top), b = hex(bottom), bg = [251, 241, 244], line = [142, 24, 56];
  const inPoly = (x, y, pts) => { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
  const bodice = [[205, 140], [275, 140], [300, 175], [290, 300], [190, 300], [180, 175]];
  const skirt = kind === 'lehenga' ? [[190, 300], [290, 300], [395, 600], [85, 600]] : kind === 'sharara' ? [[190, 400], [290, 400], [345, 600], [135, 600]] : [[190, 300], [290, 300], [330, 470], [150, 470]];
  const pants = kind === 'suit' ? [[175, 470], [305, 470], [300, 600], [180, 600]] : kind === 'sharara' ? [[188, 300], [292, 300], [290, 400], [190, 400]] : null;
  const sleeveL = [[180, 175], [150, 280], [168, 286], [195, 200]], sleeveR = [[300, 175], [330, 280], [312, 286], [285, 200]];
  return png(480, 640, (x, y) => {
    const head = (x - 240) ** 2 + (y - 95) ** 2 < 34 ** 2;
    if (head) return [233, 205, 190];
    const dupatta = Math.abs((x - 170) - (y - 140) * 0.55) < 9 && y > 140 && y < 470;
    if (dupatta) return mix(b, [255, 255, 255], 0.35);
    if (inPoly(x, y, bodice) || inPoly(x, y, sleeveL) || inPoly(x, y, sleeveR)) return (Math.abs(y - 300) < 4) ? [201, 162, 75] : t;
    if (inPoly(x, y, skirt)) { const hem = kind === 'lehenga' ? 585 : kind === 'sharara' ? 585 : 455; return y > hem ? [201, 162, 75] : mix(t, b, (y - 300) / 300); }
    if (pants && inPoly(x, y, pants)) return b;
    if (x < 14 || y < 14 || x > 465 || y > 625) return line;
    return bg;
  });
}
async function upload(leadId, kind, caption, buf, name) {
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: 'image/png' }), name);
  fd.append('kind', kind);
  fd.append('caption', caption);
  return api('POST', `/leads/${leadId}/attachments`, null, { form: fd });
}

// ---------------------------------------------------------------- sign in
async function signIn() {
  const username = process.env.RC_USER || await ask('Owner username: ');
  const password = process.env.RC_PASS || await ask('Password: ', true);
  const r = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) { console.error('Sign-in failed: ' + (j.error || 'HTTP ' + r.status)); process.exit(1); }
  if (j.data.user.must_change_password) { console.error('Please sign in once in the browser and set a new password first.'); process.exit(1); }
  token = j.data.token;
  okLine(`signed in as ${j.data.user.name} (${j.data.user.role})`);
}

// ---------------------------------------------------------------- remove
async function remove() {
  step('Finding sample records');
  const custs = (await api('GET', '/customers?q=90000001&per=100'))?.rows.filter(c => /^9000000[1-9]\d\d$/.test(String(c.phone).replace(/\D/g, '').slice(-10))) || [];
  let photos = 0, leads = 0, people = 0;
  for (const c of custs) {
    const full = await api('GET', '/customers/' + c.id);
    for (const l of full?.leads || []) {
      const L = await api('GET', '/leads/' + l.id);
      if (!L || !String(L.notes || '').includes(TAG)) continue;
      for (const a of L.attachments) { if (await api('DELETE', '/attachments/' + a.id)) photos++; }
      if (await api('DELETE', '/leads/' + l.id)) leads++;
    }
    if (await api('DELETE', '/customers/' + c.id)) people++;
  }
  okLine(`${photos} photo(s) deleted, ${leads} lead(s) and ${people} customer(s) moved to Deleted Items`);
  const mats = ((await api('GET', '/materials'))?.rows || []).filter(m => m.sub_type === 'Sample');
  for (const m of mats) await api('DELETE', '/materials/' + m.id);
  okLine(`${mats.length} sample stock item(s) moved to Deleted Items`);
}

// ---------------------------------------------------------------- load
async function load() {
  const meta = await api('GET', '/meta');
  const already = ((await api('GET', '/materials'))?.rows || []).filter(m => m.sub_type === 'Sample');
  if (already.length) { console.log(`\nSample data is already loaded (${already.length} sample stock items). Run "remove" first to load it again.`); return; }
  const mcat = (kind, name) => meta.material_categories.find(c => c.kind === kind && c.name === name)?.id;
  const pcat = (coll, name) => meta.categories.find(c => +c.collection_id === (coll === 'kids' ? 2 : 1) && c.name === name)?.id
    ?? meta.categories.find(c => +c.collection_id === (coll === 'kids' ? 2 : 1) && /other/i.test(c.name))?.id;
  const F = Object.fromEntries(meta.fields.map(f => [f.code, f.id]));
  const M = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => F[k]).map(([k, v]) => [F[k], String(v)]));

  // ---- stock
  step('Stock: fabric and lace');
  const items = {};
  const add = async (key, kind, name, color, cat, unit, opening, min, rate, extra = {}) => {
    const m = await api('POST', '/materials', { kind, name, color, sub_type: 'Sample', category_id: mcat(kind, cat), unit, opening_qty: opening, min_qty: min, rate, notes: TAG, ...extra });
    if (m) items[key] = m;
  };
  await add('georgette', 'fabric', 'Georgette', 'Rani Pink', 'Georgette', 'metre', 40, 8, 180);
  await add('rawsilk', 'fabric', 'Raw Silk', 'Maroon', 'Silk', 'metre', 25, 6, 420);
  await add('crepe', 'fabric', 'Crepe Silk', 'Emerald', 'Crepe', 'metre', 18, 5, 320);
  await add('velvet', 'fabric', 'Velvet', 'Wine', 'Velvet', 'metre', 9, 8, 650);
  await add('cotton', 'fabric', 'Cotton', 'Ivory', 'Cotton', 'metre', 30, 6, 140);
  await add('lining', 'fabric', 'Shantoon Lining', 'Beige', 'Lining', 'metre', 50, 10, 90);
  await add('pashmina', 'fabric', 'Pashmina', 'Mustard', 'Pashmina', 'metre', 12, 4, 900);
  await add('gota', 'lace', 'Gota Patti', 'Gold', 'Gota', 'metre', 60, 10, 35);
  await add('zari', 'lace', 'Zari Border', 'Silver', 'Zari', 'metre', 35, 8, 60);
  await add('pearl', 'lace', 'Pearl Lace', 'Ivory', 'Embroidered', 'metre', 12, 10, 75);
  await add('cutwork', 'lace', 'Cutwork Lace', 'Mint', 'Cotton Lace', 'metre', 20, 5, 45);
  await add('latkan', 'lace', 'Latkan', 'Pink & Gold', 'Latkan / Tassel', 'piece', 40, 10, 25);
  await add('piping', 'lace', 'Piping', 'Maroon', 'Finishing Patti / Piping', 'metre', 80, 15, 12);
  okLine(`${Object.keys(items).length} stock items with opening stock`);
  const txn = (key, txn_type, qty, extra = {}) => items[key] && api('POST', '/stock/transactions', { material_id: items[key].id, txn_type, qty, ...extra });
  await txn('georgette', 'PURCHASE', 20, { supplier: 'Ludhiana Textile Mills', txn_date: day(-6) });
  await txn('rawsilk', 'PURCHASE', 15, { supplier: 'Surat Silk House', txn_date: day(-3) });
  await txn('gota', 'PURCHASE', 40, { supplier: 'Amritsar Lace Bazaar', txn_date: day(-2) });
  await txn('cotton', 'REMOVE', 2, { note: 'Damaged roll end (water stain)', txn_date: day(-1) });
  await txn('pearl', 'ADJUST_OUT', 1, { note: 'Physical count was 1 m less' });
  await txn('lining', 'PURCHASE', 25, { supplier: 'Ludhiana Textile Mills' });
  const noNote = await api('POST', '/stock/transactions', { material_id: items.gota?.id, txn_type: 'ADJUST_OUT', qty: 1 }, { expectFail: true });
  if (!noNote) okLine('purchases, damage removal and count adjustments recorded (adjustment without a note was refused, as it should be)');

  // ---- customers + leads
  step('Customers and leads');
  const doStages = async (L, upto, dates = {}) => {
    for (const [i, s] of L.stages.slice(0, upto).entries()) {
      const body = { status: 'done', date: dates[i + 1] || day(-1) };
      if (+s.has_tracking) Object.assign(body, { tracking_no: 'DTDC' + (7740000 + L.id), courier: 'DTDC' });
      L = await api('PUT', `/leads/${L.id}/stages/${s.stage_id}`, body) || L;
    }
    return L;
  };
  const leads = [];
  const lead = async (n, c, o) => {
    const L = await api('POST', '/leads', {
      customer: { name: c.name, phone: PHONE(n), city: c.city }, collection_id: o.kids ? 2 : 1, category_id: pcat(o.kids ? 'kids' : 'adult', o.cat), custom_type: o.type,
      package_items: o.pkg, enquiry_date: day(o.enq), order_date: o.ord === null ? null : day(o.ord), delivery_date: o.del === null ? null : day(o.del),
      shipping_city: c.city, description: o.desc, notes: TAG + ' — safe to delete', measurements: M(o.meas || {}), colors: o.colors || [], design: o.design || {},
      ...(o.amount ? { total_amount: o.amount } : {}),
    });
    if (L) leads.push(L);
    return L;
  };
  const shirt = (len, chest, waist, hip, sh) => ({ shirt_length: len, chest, kamar: waist, hip, shoulder: sh, arm_length: 21, armhole: 17, front_neck: 7, back_neck: 9, zip: 'yes', plates: 'no', shirt_lace: 'yes', shirt_patti: 'yes' });

  // 1 · delivered lehenga
  let L1 = await lead(1, { name: 'Aanya Sharma', city: 'Chandigarh' }, {
    cat: 'Lehenga', pkg: 'Lehenga + Choli + Dupatta', enq: -40, ord: -36, del: -4, amount: 38500,
    desc: 'Bridal lehenga for sangeet, heavy gota work on the border, can-can attached.',
    meas: { ...shirt(15, 34, 28, 38, 14), bottom_type: 'Heavy', bottom_length: 42, flair: 120, bottom_attachment: 'Nala', bottom_lace: 'yes', dupatta_length: 96, dupatta_lace: 'yes' },
    colors: [{ piece: 'shirt', color_name: 'Maroon', color_code: '#6B1028' }, { piece: 'bottom', color_name: 'Maroon', color_code: '#6B1028' }, { piece: 'dupatta', color_name: 'Rose Gold', description: 'Net, light' }],
    design: { outfit_description: 'Sweetheart choli with flared lehenga', neck_design: 'Sweetheart front, deep U back with latkan dori', sleeve_design: 'Elbow sleeves with gota border', embroidery_details: 'Hand gota patti work on the border and butti all over', lace_details: 'Gota Patti gold on lehenga hem, zari on dupatta', stitching_instructions: 'Can-can attached, double lining' },
  });
  if (L1) {
    await api('POST', `/leads/${L1.id}/materials`, { material_id: items.rawsilk?.id, qty: 6, purpose: 'fabric', piece: 'shirt', action: 'use', description: 'Choli + lehenga' });
    await api('POST', `/leads/${L1.id}/materials`, { material_id: items.gota?.id, qty: 14, purpose: 'lace', piece: 'bottom', action: 'use' });
    await api('POST', `/leads/${L1.id}/materials`, { material_id: items.lining?.id, qty: 5, purpose: 'lining', piece: 'bottom', action: 'use' });
    L1 = await doStages(L1, 7, { 1: day(-35), 2: day(-30), 3: day(-20), 4: day(-14), 5: day(-9), 6: day(-7), 7: day(-6) });
    L1 = await api('PUT', `/leads/${L1.id}/status`, { status: 'delivered' }) || L1;
    await upload(L1.id, 'design', 'Approved on WhatsApp', sketch('#6B1028', '#8E1838', 'lehenga'), 'aanya-design.png');
    await upload(L1.id, 'fabric', 'Raw silk maroon + gold gota', swatch('#6B1028', '#C9A24B', 'border'), 'aanya-fabric.png');
    await upload(L1.id, 'reference', 'Inspiration screenshot', swatch('#E7B4C3', '#C9A24B', 'butti'), 'aanya-ref.png');
  }

  // 2 · anarkali at stitching
  let L2 = await lead(2, { name: 'Simran Kaur', city: 'Ludhiana' }, {
    cat: 'Anarkali Suit', pkg: 'Anarkali + Churidar + Dupatta', enq: -18, ord: -15, del: 6, amount: 16500,
    desc: 'Floor-length anarkali for a cousin\'s wedding.',
    meas: { ...shirt(52, 36, 30, 40, 14.5), ghera: 160, bottom_type: 'Straight', bottom_length: 39, bottom_attachment: 'Elastic', dupatta_length: 90 },
    colors: [{ piece: 'shirt', color_name: 'Rani Pink', color_code: '#214' }, { piece: 'bottom', color_name: 'Rani Pink' }, { piece: 'dupatta', color_name: 'Baby Pink', description: 'Chiffon' }],
    design: { neck_design: 'Round neck with keyhole back', sleeve_design: 'Full sleeves, sheer', embroidery_details: 'Machine zari on yoke', lace_details: 'Pearl lace on dupatta border' },
  });
  if (L2) {
    await api('POST', `/leads/${L2.id}/materials`, { material_id: items.georgette?.id, qty: 9, purpose: 'fabric', piece: 'shirt', action: 'reserve' });
    await api('POST', `/leads/${L2.id}/materials`, { material_id: items.pearl?.id, qty: 5, purpose: 'lace', piece: 'dupatta', action: 'reserve' });
    L2 = await doStages(L2, 4, { 1: day(-14), 2: day(-11), 3: day(-6), 4: day(-2) });
    const st = L2.stages[4]; if (st) L2 = await api('PUT', `/leads/${L2.id}/stages/${st.stage_id}`, { status: 'in_progress', note: 'With Raju master' }) || L2;
    await upload(L2.id, 'design', 'Final sketch', sketch('#C2185B', '#C2185B', 'lehenga'), 'simran-design.png');
    await upload(L2.id, 'fabric', 'Georgette rani pink', swatch('#C2185B', '#E8D5A0', 'weave'), 'simran-fabric.png');
  }

  // 3 · sharara, dye in progress, due in 3 days (alert)
  let L3 = await lead(3, { name: 'Meher Gill', city: 'Mohali' }, {
    cat: 'Sharara Suit', pkg: 'Short kurti + Sharara + Dupatta', enq: -12, ord: -10, del: 3, amount: 12800,
    meas: { ...shirt(30, 33, 27, 37, 13.5), bottom_type: 'Sharara', bottom_length: 40, flair: 90, bottom_attachment: 'Nala' },
    colors: [{ piece: 'shirt', color_name: 'Emerald', color_code: '#0F6B4F' }, { piece: 'bottom', color_name: 'Emerald' }, { piece: 'dupatta', color_name: 'Mint', description: 'Dyed to match lace' }],
    design: { neck_design: 'V neck with piping', lace_details: 'Mint cutwork lace on sharara hem' },
  });
  if (L3) {
    await api('POST', `/leads/${L3.id}/materials`, { material_id: items.crepe?.id, qty: 7, purpose: 'fabric', piece: 'bottom', action: 'reserve' });
    await api('POST', `/leads/${L3.id}/materials`, { material_id: items.cutwork?.id, qty: 6, purpose: 'lace', piece: 'bottom', action: 'reserve' });
    L3 = await doStages(L3, 1, { 1: day(-8) });
    const st = L3.stages[1]; if (st) L3 = await api('PUT', `/leads/${L3.id}/stages/${st.stage_id}`, { status: 'in_progress', note: 'Dupatta sent for dye' }) || L3;
    await upload(L3.id, 'design', 'Customer picked this style', sketch('#0F6B4F', '#0F6B4F', 'sharara'), 'meher-design.png');
    await upload(L3.id, 'fabric', 'Crepe emerald + mint lace', swatch('#0F6B4F', '#B8E2D0', 'stripe'), 'meher-fabric.png');
  }

  // 4 · co-ord set just confirmed, fabric selection pending
  const L4 = await lead(4, { name: 'Riya Malhotra', city: 'New Delhi' }, {
    cat: 'Co-ord Set', pkg: 'Top + Pants', enq: -4, ord: -2, del: 14, amount: 7200,
    meas: { ...shirt(26, 32, 26, 36, 13.5), bottom_type: 'Pant Palazzo', bottom_length: 38, bottom_attachment: 'Elastic' },
    colors: [{ piece: 'shirt', color_name: 'Ivory' }, { piece: 'bottom', color_name: 'Ivory' }],
    design: { outfit_description: 'Relaxed co-ord with straight pants', embroidery_details: 'Thread work on cuffs' },
  });
  if (L4) {
    await api('POST', `/leads/${L4.id}/materials`, { material_id: items.cotton?.id, qty: 5, purpose: 'fabric', piece: 'shirt', action: 'reserve' });
    await upload(L4.id, 'fabric', 'Cotton ivory — customer approved swatch', swatch('#F4EBDD', '#C9A24B', 'weave'), 'riya-fabric.png');
  }

  // 5 · garara overdue at final check
  let L5 = await lead(5, { name: 'Navreet Sandhu', city: 'Patiala' }, {
    cat: 'Garara Suit', pkg: 'Kurti + Garara + Dupatta', enq: -30, ord: -27, del: -2, amount: 14900,
    meas: { ...shirt(34, 35, 29, 39, 14), bottom_type: 'Garara', garara_frills: 3, bottom_length: 41, bottom_attachment: 'Nala' },
    colors: [{ piece: 'shirt', color_name: 'Mustard' }, { piece: 'bottom', color_name: 'Mustard' }, { piece: 'dupatta', color_name: 'Maroon' }],
    design: { neck_design: 'Boat neck', sleeve_design: '3/4 with latkan', lace_details: 'Maroon piping all over' },
  });
  if (L5) {
    await api('POST', `/leads/${L5.id}/materials`, { material_id: items.pashmina?.id, qty: 3, purpose: 'fabric', piece: 'dupatta', action: 'use' });
    await api('POST', `/leads/${L5.id}/materials`, { material_id: items.piping?.id, qty: 12, purpose: 'lace', piece: 'shirt', action: 'use' });
    await api('POST', `/leads/${L5.id}/materials`, { material_id: items.latkan?.id, qty: 6, purpose: 'lace', piece: 'shirt', action: 'use' });
    await api('POST', `/leads/${L5.id}/materials`, { purpose: 'fabric', piece: 'shirt', description: "Customer's own mustard chanderi, 4 m" });
    L5 = await doStages(L5, 5, { 1: day(-25), 2: day(-20), 3: day(-14), 4: day(-9), 5: day(-4) });
    await upload(L5.id, 'design', 'Garara with latkan sleeves', sketch('#D4A017', '#D4A017', 'sharara'), 'navreet-design.png');
    await upload(L5.id, 'fabric', 'Customer\'s own chanderi', swatch('#D4A017', '#6B1028', 'butti'), 'navreet-fabric.png');
  }

  // 6 · enquiry only
  await lead(6, { name: 'Ishita Bansal', city: 'Jalandhar' }, {
    cat: 'Kurti', pkg: '2 Kurtis', enq: -1, ord: null, del: null,
    desc: 'Asked for office-wear kurtis, wants to see cotton options. Call back on Saturday.',
  });

  // 7 · kids lehenga
  const L7 = await lead(7, { name: 'Harleen Kaur (for Gurnoor)', city: 'Chandigarh' }, {
    kids: true, cat: 'Lehenga', pkg: 'Lehenga + Choli + Dupatta', enq: -6, ord: -5, del: 10, amount: 5400,
    meas: { shirt_length: 11, chest: 22, kamar: 20, bottom_length: 24, bottom_attachment: 'Elastic' },
    colors: [{ piece: 'shirt', color_name: 'Peach' }, { piece: 'bottom', color_name: 'Peach' }],
    design: { outfit_description: 'Age 5 — soft lining, no heavy work near the neck' },
  });
  if (L7) {
    await api('POST', `/leads/${L7.id}/materials`, { material_id: items.georgette?.id, qty: 3, purpose: 'fabric', piece: 'bottom', action: 'reserve' });
    await upload(L7.id, 'design', 'Mummy sent this photo', sketch('#F2A07B', '#F2A07B', 'lehenga'), 'gurnoor-design.png');
  }

  // 8 · cancelled custom item
  const L8 = await lead(8, { name: 'Tanvi Arora', city: 'Amritsar' }, {
    cat: 'Others', type: 'Shawl', pkg: 'Embroidered shawl', enq: -20, ord: -19, del: 5, desc: 'Velvet shawl with zari border.',
  });
  if (L8) {
    await api('POST', `/leads/${L8.id}/materials`, { material_id: items.velvet?.id, qty: 2.5, purpose: 'fabric', piece: 'other', action: 'reserve' });
    await api('PUT', `/leads/${L8.id}/status`, { status: 'cancelled' });
  }
  okLine(`${leads.length} leads for ${leads.length} customers`);

  // 9 · repeat order for Aanya using "Reuse"
  if (L1) {
    const re = await api('POST', `/leads/${L1.id}/reuse`);
    if (re) { await api('PUT', '/leads/' + re.id, { delivery_date: day(21), order_date: day(0), notes: TAG + ' — safe to delete', description: 'Reception suit, same measurements as the lehenga.' }); okLine(`repeat order ${re.lead_no} made with "Reuse" from ${L1.lead_no}`); }
  }

  // ---------------------------------------------------------------- checks
  step('Checking the results');
  const check = (label, cond, detail = '') => { if (cond) okLine(label + (detail ? ' — ' + detail : '')); else { failures++; console.log('  ✗ ' + label + (detail ? ' — ' + detail : '')); } };
  const lv = async (L) => L && api('GET', '/leads/' + L.id);
  const a1 = await lv(L1), a2 = await lv(L2), a5 = await lv(L5), a8 = await lv(L8);
  check('delivered order', a1?.status === 'delivered', a1 && `${a1.lead_no}, shipped with ${a1.stages.find(s => +s.has_tracking)?.tracking_no}`);
  check('final design + fabric photos saved with their type', a1?.attachments.filter(a => a.kind === 'design').length === 1 && a1?.attachments.filter(a => a.kind === 'fabric').length === 1, a1 && a1.attachments.map(a => a.kind).join(', '));
  if (a1?.attachments[0]) {
    const r = await fetch(BASE + '/attachments/' + a1.attachments[0].id, { headers: { Authorization: 'Bearer ' + token }, redirect: 'follow' });
    const bytes = (await r.arrayBuffer()).byteLength;
    check('photo opens for a signed-in user', r.ok && bytes > 1000, `${bytes} bytes`);
    const anon = await fetch(BASE + '/attachments/' + a1.attachments[0].id, { redirect: 'manual' });
    check('photo is private (refused without sign-in)', anon.status === 401, 'HTTP ' + anon.status);
    const ref = a1.attachments.find(a => a.kind === 'reference');
    if (ref) {
      const up = await api('PUT', '/attachments/' + ref.id, { kind: 'design', caption: 'Second look the customer liked' });
      check('photo type can be changed', up?.kind === 'design');
      await api('PUT', '/attachments/' + ref.id, { kind: 'reference', caption: 'Inspiration screenshot' });
      await api('PUT', '/attachments/' + ref.id, { kind: 'banana' }, { expectFail: true });
    }
  }
  check('reserved fabric turned into "used" when Fabric Selection was completed', a2?.materials.length && a2.materials.every(x => x.status === 'used'), a2 && `${a2.lead_no} now at ${a2.stage_name}`);
  const a4 = await lv(L4);
  check('new order holds its fabric as reserved', a4?.materials.every(x => x.status === 'reserved'), a4 && a4.lead_no);
  check('overdue order shows overdue', a5 && a5.days_to_delivery !== null && +a5.days_to_delivery < 0, a5 && `${a5.lead_no}: ${a5.days_to_delivery} days`);
  check('cancelled order released its reservation', a8?.status === 'cancelled' && a8.materials.every(x => x.status !== 'reserved'));
  const geo = items.georgette && await api('GET', '/materials/' + items.georgette.id);
  if (geo) check('stock maths: Georgette = 40 opening + 20 bought − 9 used, 3 reserved', +geo.available_stock === 51 && +geo.reserved_stock === 3 && +geo.free_stock === 48, `available ${geo.available_stock}, reserved ${geo.reserved_stock}, free ${geo.free_stock}`);
  const silk = items.rawsilk && await api('GET', '/materials/' + items.rawsilk.id);
  if (silk) check('stock maths: Raw Silk = 25 + 15 − 6 used', +silk.available_stock === 34, `available ${silk.available_stock}`);
  const vel = items.velvet && await api('GET', '/materials/' + items.velvet.id);
  if (vel) check('cancelled order gave its velvet back', +vel.reserved_stock === 0 && +vel.available_stock === 9, `available ${vel.available_stock}, reserved ${vel.reserved_stock}`);
  const pearl = items.pearl && await api('GET', '/materials/' + items.pearl.id);
  if (pearl) check('Pearl Lace shows as low stock', +pearl.available_stock <= +pearl.min_qty, `${pearl.available_stock} m left, alert at ${pearl.min_qty} m`);
  const dash = await api('GET', '/dashboard');
  check('dashboard', !!dash, dash && JSON.stringify(dash.counts));
  const daily = await api('GET', '/stock/daily?kind=fabric');
  check('daily stock report', daily?.rows?.length > 0, daily && `${daily.rows.length} rows, ${daily.entries.length} entries today`);
  const s = await api('GET', '/search?q=simran');
  check('search finds a customer', s?.customers?.length > 0 || s?.leads?.length > 0);
}

// ---------------------------------------------------------------- run
console.log(`Reejh Closet sample data — ${mode} → ${BASE}`);
if (!['load', 'remove'].includes(mode)) { console.log('Usage: node tools/sample-data.mjs load|remove <site url>'); process.exit(1); }
const h = await fetch(BASE + '/health').then(r => r.json()).catch(() => null);
if (!h?.data?.db || h.data.db !== 'connected') { console.error('The site is not reachable or its database is not connected: ' + BASE + '/health'); process.exit(1); }
okLine(`site is up (${h.data.driver}, files: ${h.data.storage?.files || 'unknown'})`);
await signIn();
if (mode === 'load') await load(); else await remove();
console.log(`\n${failures ? `✗ ${failures} problem(s)` : '✓ All done'} · ${calls} API calls`);
process.exit(failures ? 1 : 0);
