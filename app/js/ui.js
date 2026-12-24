// UI helpers: escaping, formatting, icons, toasts, modals, animations.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------------------------------------------------------------- icons
const P = {
  dash: '<path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"/>',
  leads: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  cust: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/>',
  measure: '<path d="M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>',
  fabric: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  lace: '<path d="M3 7c2-3 4-3 6 0s4 3 6 0 4-3 6 0M3 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0M3 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/>',
  rupee: '<path d="M6 4h12M6 9h12M10 4c6 0 6 10 0 10H6l9 7"/>',
  reports: '<path d="M3 21V10M9 21V4M15 21v-8M21 21V7"/>',
  users: '<rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  audit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"/>',
  reuse: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
  wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.2-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
};
export const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}">${P[n] || ''}</svg>`;
export const mono = (print = false) => `<div class="mono"><svg viewBox="0 0 40 40"><use href="#${print ? 'rc-print' : 'rc'}"/></svg></div>`;

// ---------------------------------------------------------------- formatting
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parse = (d) => (d instanceof Date ? d : d ? new Date(String(d).replace(' ', 'T')) : null);
export const fmt = {
  date(d) { const x = parse(d); return x && !isNaN(x) ? `${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}` : '—'; },
  short(d) { const x = parse(d); return x && !isNaN(x) ? `${x.getDate()} ${MON[x.getMonth()]}` : '—'; },
  dt(d) { const x = parse(d); return x && !isNaN(x) ? `${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}, ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` : '—'; },
  num(n) { const v = +n || 0; return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, ''); },
  qty(n, unit) { return `${fmt.num(n)} ${unit === 'piece' ? 'pcs' : 'm'}`; },
  money(n) { return n == null || n === '' ? '—' : '₹' + (+n).toLocaleString('en-IN', { maximumFractionDigits: 2 }); },
  phone(p) { const d = String(p || ''); return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d; },
  today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; },
  longDate(d) { return (d ? parse(d) : new Date()).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); },
};

export const STATUS = {
  enquiry: ['Enquiry', ''], confirmed: ['Confirmed', 'gold'], in_production: ['In production', 'rose'],
  ready: ['Ready', 'green'], shipped: ['Shipped', 'green'], delivered: ['Delivered', 'green'], cancelled: ['Cancelled', 'red'],
};
export const statusChip = (s) => `<span class="chip ${STATUS[s]?.[1] || ''}">${esc(STATUS[s]?.[0] || s)}</span>`;

export function deliveryChip(date, status, days) {
  if (!date) return '<span class="muted">—</span>';
  const closed = ['shipped', 'delivered', 'cancelled'].includes(status);
  const d = days ?? Math.round((new Date(date) - new Date(fmt.today())) / 864e5);
  const alert = +(window.__rcAlertDays || 3);
  if (closed) return `<span class="chip">${fmt.short(date)}</span>`;
  if (d < 0) return `<span class="chip red">${fmt.short(date)} · ${-d}d late</span>`;
  if (d === 0) return `<span class="chip amber">Today</span>`;
  if (d <= alert) return `<span class="chip amber">${fmt.short(date)} · ${d}d</span>`;
  return `<span class="chip">${fmt.short(date)}</span>`;
}

export function stageDots(sort, total = 7, status) {
  const done = status === 'shipped' || status === 'delivered' ? total : Math.max(0, (+sort || 1) - 1);
  return `<span class="dots">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'd' : ''}"></i>`).join('')}</span>`;
}

// colour words → swatch colours (for fabric cards and colour chips)
const NAMED = {
  pink: '#E98AA8', rani: '#C2185B', 'baby pink': '#F4C2C2', red: '#C62828', maroon: '#7A1431', wine: '#5E0B24', magenta: '#C2185B',
  gold: '#C9A24B', golden: '#C9A24B', silver: '#B9BCC2', ivory: '#F3EBDD', cream: '#F2E6CF', white: '#F7F7F5', offwhite: '#F1EDE4',
  black: '#222', grey: '#8F8F8F', gray: '#8F8F8F', green: '#2E7D32', 'bottle green': '#1B5E20', mint: '#A8DCC5', olive: '#6B7A2E',
  blue: '#1E5AA8', navy: '#1A2A55', 'sky blue': '#8CC8EE', teal: '#11706E', yellow: '#F2C230', mustard: '#D4A017', orange: '#E8742A',
  peach: '#F6B99A', coral: '#F07A6A', purple: '#6A2C8E', lavender: '#B9A2D8', violet: '#7B3FA0', beige: '#D9C3A5', brown: '#7A4A2A',
  rust: '#A6481E', mauve: '#B07A8F', lilac: '#C8A2C8', turquoise: '#2BB3B1', skin: '#E8C0A0', nude: '#E3BFA4', champagne: '#EAD7B7',
};
export function colorFor(text) {
  const t = String(text || '').toLowerCase().trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(t)) return t;
  const exact = Object.keys(COLOURS).find(k => k.toLowerCase() === t);
  if (exact) return COLOURS[exact];
  const keys = Object.keys(NAMED).sort((a, b) => b.length - a.length);
  for (const k of keys) if (t.includes(k)) return NAMED[k];
  let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360;
  return t ? `hsl(${h} 45% 62%)` : '#E7DACD';
}
const THEME_TONES = ['#C2577A', '#D98AA3', '#B3204F', '#C9A24B', '#8E365B', '#E0B7A6', '#A8436A', '#D4A373'];
export function swatchBg(color, name) {
  let c;
  if (color) c = colorFor(color);
  else { let h = 0; for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; c = THEME_TONES[h % THEME_TONES.length]; }
  return `background:linear-gradient(135deg, ${c} 0%, color-mix(in srgb, ${c} 70%, #fff) 55%, ${c} 100%)`;
}

// ---------------------------------------------------------------- toasts
export function toast(msg, type = '') {
  const box = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, type === 'err' ? 4200 : 2600);
}
export const toastErr = (e) => toast(e?.message || String(e), 'err');

// ---------------------------------------------------------------- modal
export function modal({ title, body = '', wide = false, foot = '', onMount } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3>${esc(title)}</h3><button class="x" data-close aria-label="Close">×</button></div>
      <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
  document.body.appendChild(back);
  document.body.style.overflow = 'hidden';
  let done;
  const result = new Promise(r => (done = r));
  const close = (v) => { back.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); done(v); };
  const onKey = (e) => { if (e.key === 'Escape') close(null); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', e => { if (e.target === back) close(null); });
  back.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(null); });
  const el = back.querySelector('.modal');
  onMount?.(el, close);
  setTimeout(() => el.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea')?.focus(), 60);
  return { el, close, result };
}

export function confirmBox(message, { ok = 'Yes', danger = false, title = 'Please confirm' } = {}) {
  const m = modal({
    title, body: `<p style="font-size:14.5px">${esc(message)}</p>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-ok>${esc(ok)}</button>`,
    onMount: (el, close) => el.querySelector('[data-ok]').onclick = () => close(true),
  });
  return m.result.then(v => v === true);
}

/** Run an async action with a busy button; shows a toast on error. */
export async function busy(btn, fn) {
  if (btn) btn.classList.add('busy');
  try { return await fn(); }
  catch (e) { markErrors(btn?.closest('form, .modal, .panel'), e); toastErr(e); throw e; }
  finally { if (btn) btn.classList.remove('busy'); }
}
export function markErrors(root, e) {
  if (!root) return;
  $$('.err', root).forEach(x => x.classList.remove('err'));
  for (const f of e?.data?.fields || []) {
    const inp = root.querySelector(`[name="${f}"]`);
    if (inp) { inp.classList.add('err'); inp.focus?.(); }
  }
}

/** Read a form into an object. Yes/No toggles use data-yn="name". */
export function readForm(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked ? 1 : 0;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

// ---------------------------------------------------------------- effects
export function countUp(root = document) {
  $$('[data-count]', root).forEach(el => {
    const end = parseFloat(el.dataset.count) || 0;
    const suffix = el.dataset.suffix || '';
    const dec = (String(el.dataset.count).split('.')[1] || '').length;
    const t0 = performance.now(), dur = 1000;
    const step = (t) => {
      const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      el.textContent = (end * e).toFixed(dec) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
export function fillBars(root = document) {
  $$('.bar i[data-w]', root).forEach(b => setTimeout(() => (b.style.width = b.dataset.w + '%'), 150));
}
export function stagger(root, sel) {
  $$(sel, root).forEach((el, i) => { el.style.setProperty('--d', Math.min(i * 0.05, 0.6) + 's'); el.classList.add('rv'); });
}
export function sparkles(el, n = 6) {
  if (!el) return;
  for (let k = 0; k < n; k++) {
    const s = document.createElement('span');
    s.className = 'sparkle'; s.textContent = '✦';
    s.style.cssText = `left:${8 + Math.random() * 88}%;top:${8 + Math.random() * 80}%;font-size:${8 + Math.random() * 8}px;--d:${(Math.random() * 3).toFixed(2)}s`;
    el.appendChild(s);
  }
}
export function animate(root) { countUp(root); fillBars(root); }

// ripple on press (global)
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn,.pill,.side-item,.fchip,.app-tabs a,.seg button');
  if (!b) return;
  const r = b.getBoundingClientRect(), s = document.createElement('span');
  s.className = 'rip'; s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  b.style.overflow = 'hidden'; b.appendChild(s); setTimeout(() => s.remove(), 700);
});

// ---------------------------------------------------------------- misc
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export function downloadCsv(filename, rows) {
  const csv = rows.map(r => r.map(v => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const empty = (title, text = '', action = '') =>
  `<div class="empty-state"><span class="serif">${esc(title)}</span>${esc(text)}${action ? `<div style="margin-top:14px">${action}</div>` : ''}</div>`;

export const skeleton = (rows = 4) => `<div class="panel">${Array.from({ length: rows }, (_, i) =>
  `<div class="skel" style="height:${i ? 18 : 28}px;width:${i ? 60 + Math.random() * 40 : 35}%;margin:10px 0"></div>`).join('')}</div>`;

export function pager(page, per, total, onGo) {
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages <= 1) return '';
  setTimeout(() => {
    document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => onGo(+b.dataset.page));
  });
  return `<div class="pager">${(page - 1) * per + 1}–${Math.min(page * per, total)} of ${total}
    <button class="btn ghost sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Prev</button>
    <button class="btn ghost sm" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next ›</button></div>`;
}

// ---------------------------------------------------------------- colour names (suggested while typing)
export const COLOURS = {
  'Rani Pink': '#C2185B', 'Baby Pink': '#F4C2C2', 'Blush Pink': '#F3C6CF', 'Onion Pink': '#E7A6A1', 'Dusty Rose': '#C98B95', 'Hot Pink': '#E8368F',
  'Fuchsia': '#C71585', 'Magenta': '#B5146E', 'Peach': '#F6B99A', 'Coral': '#F07A6A', 'Salmon': '#F29A84', 'Red': '#C62828', 'Cherry Red': '#A3121E',
  'Maroon': '#7A1431', 'Burgundy': '#6B1028', 'Wine': '#5E0B24', 'Plum': '#6E2A4E', 'Mauve': '#B07A8F', 'Lilac': '#C8A2C8', 'Lavender': '#B9A2D8',
  'Purple': '#6A2C8E', 'Violet': '#7B3FA0', 'Navy Blue': '#1A2A55', 'Royal Blue': '#2648A8', 'Blue': '#1E5AA8', 'Powder Blue': '#AFCBE3',
  'Sky Blue': '#8CC8EE', 'Ice Blue': '#D6EAF5', 'Peacock Blue': '#0F6C80', 'Firozi': '#29A8AB', 'Turquoise': '#2BB3B1', 'Teal': '#11706E',
  'Sea Green': '#2E8B76', 'Mint': '#A8DCC5', 'Pista Green': '#B9D98A', 'Mehendi Green': '#7C8B2E', 'Parrot Green': '#4CB848', 'Emerald': '#0F6B4F',
  'Bottle Green': '#1B5E20', 'Olive': '#6B7A2E', 'Green': '#2E7D32', 'Lemon Yellow': '#F4E36A', 'Haldi Yellow': '#E8B10E', 'Yellow': '#F2C230',
  'Mustard': '#D4A017', 'Orange': '#E8742A', 'Tangerine': '#F08A24', 'Rust': '#A6481E', 'Brown': '#7A4A2A', 'Coffee': '#5A3A28', 'Beige': '#D9C3A5',
  'Nude': '#E3BFA4', 'Champagne': '#EAD7B7', 'Cream': '#F2E6CF', 'Ivory': '#F3EBDD', 'Off White': '#F1EDE4', 'White': '#F7F7F5',
  'Silver': '#B9BCC2', 'Grey': '#8F8F8F', 'Charcoal Grey': '#3F4145', 'Black': '#222222', 'Gold': '#C9A24B', 'Rose Gold': '#D8A48F', 'Copper': '#B5652E',
};
const usedColours = new Map();   // colours already used in this boutique (lower-case name → name)
/** Remember colours already in use (e.g. from stock items) so they are suggested too. */
export function rememberColours(names) {
  for (const n of names) { const t = String(n || '').trim(); if (t && !usedColours.has(t.toLowerCase())) usedColours.set(t.toLowerCase(), t); }
}
const colourHex = (name) => COLOURS[Object.keys(COLOURS).find(k => k.toLowerCase() === String(name).toLowerCase())] || colorFor(name);

/** Show colour suggestions under an input as the user types; picking one fills the input. */
export function colourSuggest(input, { onPick } = {}) {
  if (!input || input.dataset.cs) return;
  input.dataset.cs = '1'; input.setAttribute('autocomplete', 'off');
  const wrap = document.createElement('div'); wrap.className = 'cs-wrap';
  input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
  const box = document.createElement('div'); box.className = 'cs-list hidden'; wrap.appendChild(box);
  let items = [], sel = -1;
  const all = () => {
    const out = Object.entries(COLOURS).map(([name, hex]) => ({ name, hex }));
    for (const [k, name] of usedColours) if (!out.some(c => c.name.toLowerCase() === k)) out.push({ name, hex: colourHex(name), used: true });
    return out;
  };
  const hide = () => box.classList.add('hidden');
  const show = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) return hide();
    const score = (n) => { const l = n.toLowerCase(); return l === q ? -1 : l.startsWith(q) ? 0 : l.split(/\s+/).some(w => w.startsWith(q)) ? 1 : l.includes(q) ? 2 : 9; };
    items = all().map(c => ({ ...c, s: score(c.name) })).filter(c => c.s < 9)
      .sort((a, b) => a.s - b.s || (b.used ? 1 : 0) - (a.used ? 1 : 0) || a.name.localeCompare(b.name)).slice(0, 8);
    if (!items.length || (items.length === 1 && items[0].s === -1)) return hide();
    sel = -1;
    box.innerHTML = items.map((c, i) => `<div class="cs-o" data-i="${i}"><i style="background:${c.hex}"></i>${esc(c.name)}${c.used ? '<small>in use</small>' : ''}</div>`).join('');
    box.classList.remove('hidden');
  };
  let picking = false;
  const pick = (i) => {
    const c = items[i]; if (!c) return;
    picking = true; input.value = c.name;
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    picking = false; hide(); onPick?.(c);
  };
  const mark = () => box.querySelectorAll('.cs-o').forEach((o, i) => o.classList.toggle('on', i === sel));
  input.addEventListener('input', () => { if (!picking) show(); });
  input.addEventListener('focus', show);
  input.addEventListener('blur', () => setTimeout(hide, 150));
  input.addEventListener('keydown', (e) => {
    if (box.classList.contains('hidden')) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); pick(sel); }
    else if (e.key === 'Escape') hide();
  });
  box.addEventListener('mousedown', (e) => { const o = e.target.closest('.cs-o'); if (o) { e.preventDefault(); pick(+o.dataset.i); } });
}
