// Outfit visualiser: drape the customer's fabric and lace photos (or plain colours) on an outfit
// silhouette to preview the final product, then save the picture to the lead as a "Final design" photo.
import { esc, modal, toast, $, $$ } from './ui.js';

const W = 480, H = 640, SKIN = '#E8CBBB', INK = 'rgba(94,11,36,.45)';
const mx = (pts) => pts.map(([x, y]) => [W - x, y]);   // mirror left ↔ right
const poly = (pts) => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
const line = (pts) => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); return p; };
const svg = (d) => new Path2D(d);

const NECK = svg('M212,112 Q240,162 268,112');
const sleeve = (endY) => { const l = [[175, 138], [150, endY], [171, endY + 6], [194, 172]]; return { endY, l: poly(l), r: poly(mx(l)), cuff: [line([[150, endY], [171, endY + 6]]), line(mx([[150, endY], [171, endY + 6]]))] }; };
const legs = (top, bottom, inX, outTop, outBottom) => {
  const l = [[outTop, top], [inX, top + 2], [inX - 2, bottom], [outBottom, bottom]];
  return { paths: [poly(l), poly(mx(l))], hems: [line([[outBottom, bottom], [inX - 2, bottom]]), line(mx([[outBottom, bottom], [inX - 2, bottom]]))] };
};

/** Each style: the top piece, sleeves, bottom piece(s), and where the hem lace goes. */
const STYLES = {
  lehenga: {
    label: 'Lehenga', midriff: true,
    top: svg('M200,112 L280,112 L306,138 L298,248 L182,248 L174,138 Z'), sleeves: sleeve(232),
    bottom: [svg('M184,256 L296,256 C340,380 380,520 404,604 Q240,630 76,604 C100,520 140,380 184,256 Z')],
    hem: [{ clip: 'bottom', path: svg('M76,604 Q240,630 404,604') }], pleats: true,
  },
  anarkali: {
    label: 'Anarkali',
    top: svg('M200,112 L280,112 L306,138 L298,232 C350,380 395,520 410,598 Q240,622 70,598 C85,520 130,380 182,232 L174,138 Z'), sleeves: sleeve(300),
    bottom: legs(596, 626, 234, 214, 214).paths, waist: svg('M182,232 L298,232'),
    hem: [{ clip: 'top', path: svg('M70,598 Q240,622 410,598') }], pleats: true,
  },
  sharara: {
    label: 'Sharara / Garara',
    top: svg('M200,112 L280,112 L306,138 L300,250 L316,380 Q240,392 164,380 L180,250 L174,138 Z'), sleeves: sleeve(268),
    bottom: [poly([[186, 384], [238, 388], [244, 612], [190, 622], [128, 610]]), poly(mx([[186, 384], [238, 388], [244, 612], [190, 622], [128, 610]]))],
    hem: [{ clip: 'top', path: svg('M164,380 Q240,392 316,380') }, { clip: 'bottom', path: line([[128, 610], [190, 622], [244, 612]]) }, { clip: 'bottom', path: line(mx([[128, 610], [190, 622], [244, 612]])) }], pleats: true,
  },
  suit: {
    label: 'Suit / Palazzo',
    top: svg('M200,112 L280,112 L306,138 L304,250 L322,440 Q240,450 158,440 L176,250 L174,138 Z'), sleeves: sleeve(300),
    ...(() => { const g = legs(436, 612, 238, 182, 168); return { bottom: g.paths, hem: [{ clip: 'top', path: svg('M158,440 Q240,450 322,440') }, ...g.hems.map(p => ({ clip: 'bottom', path: p }))] }; })(),
  },
  kurti: {
    label: 'Kurti / Co-ord',
    top: svg('M200,112 L280,112 L306,138 L302,250 L310,340 Q240,348 170,340 L178,250 L174,138 Z'), sleeves: sleeve(250),
    ...(() => { const g = legs(336, 612, 238, 190, 192); return { bottom: g.paths, hem: [{ clip: 'top', path: svg('M170,340 Q240,348 310,340') }, ...g.hems.map(p => ({ clip: 'bottom', path: p }))] }; })(),
  },
};
const DUPATTA = [svg('M194,116 L228,112 C292,200 332,252 344,300 L316,314 C292,254 252,196 194,152 Z'), poly([[174, 128], [198, 118], [180, 474], [146, 466]])];

const SLOTS = [
  ['top', 'Top / kurti fabric', 'fabric'], ['bottom', 'Bottom fabric', 'fabric'], ['dupatta', 'Dupatta', 'fabric'],
  ['laceHem', 'Hem border lace', 'lace'], ['laceSleeve', 'Sleeve lace', 'lace'], ['laceNeck', 'Neck lace', 'lace'], ['laceDupatta', 'Dupatta border', 'lace'],
];

/** Pick a style from the lead's category name. */
export function styleFor(category = '') {
  const c = category.toLowerCase();
  if (c.includes('lehenga')) return 'lehenga';
  if (c.includes('anarkali')) return 'anarkali';
  if (c.includes('sharara') || c.includes('garara')) return 'sharara';
  if (c.includes('kurti') || c.includes('co-ord')) return 'kurti';
  return 'suit';
}

const toHex = (c) => { const g = document.createElement('canvas').getContext('2d'); g.fillStyle = '#d4587e'; g.fillStyle = c || '#d4587e'; return g.fillStyle; };
const loadImg = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });

function patternOf(g, img, size) {
  const k = size / Math.max(img.width, img.height);
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(4, Math.round(img.width * k)), height: Math.max(4, Math.round(img.height * k)) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return g.createPattern(c, 'repeat');
}

/** Draw the outfit. state = { style, kids, scale, slots: { key: {type:'img', key} | {type:'color', value} | {type:'none'} } } */
function draw(canvas, state, imgs, footer) {
  const g = canvas.getContext('2d'), S = canvas.width / W, st = STYLES[state.style];
  g.setTransform(S, 0, 0, S, 0, 0);
  g.fillStyle = '#FBF2F5'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(240, 300, 40, 240, 320, 360); glow.addColorStop(0, 'rgba(255,255,255,.9)'); glow.addColorStop(1, 'rgba(249,230,236,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  if (state.kids) { g.translate(240, 632); g.scale(0.8, 0.8); g.translate(-240, -632); }

  const fillOf = (slot, fallback) => {
    const v = state.slots[slot];
    if (v?.type === 'img' && imgs[v.key]) return patternOf(g, imgs[v.key], state.scale * (slot.startsWith('lace') ? 0.35 : 1));
    if (v?.type === 'color') return v.value;
    if (v?.type === 'none') return null;
    return fallback;
  };
  const fillPaths = (paths, style, { pleats = false, alpha = 1 } = {}) => {
    if (!style) return;
    for (const p of paths) {
      g.save(); g.globalAlpha = alpha; g.fillStyle = style; g.fill(p);
      g.clip(p);
      const sh = g.createLinearGradient(0, 100, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.10)'); sh.addColorStop(1, 'rgba(60,10,25,.16)');
      g.fillStyle = sh; g.fillRect(0, 0, W, H);
      if (pleats) {
        const pl = g.createLinearGradient(0, 0, 44, 0); pl.addColorStop(0, 'rgba(0,0,0,.10)'); pl.addColorStop(.5, 'rgba(255,255,255,.07)'); pl.addColorStop(1, 'rgba(0,0,0,.10)');
        for (let x = 40; x < 440; x += 44) { g.save(); g.translate(x, 0); g.fillStyle = pl; g.fillRect(0, 0, 44, H); g.restore(); }
      }
      g.restore();
      g.save(); g.strokeStyle = INK; g.lineWidth = 1.4; g.stroke(p); g.restore();
    }
  };
  const lace = (slot, edges, width) => {
    const v = state.slots[slot]; if (!v || v.type === 'none') return;
    const style = v.type === 'img' && imgs[v.key] ? patternOf(g, imgs[v.key], width * 1.6) : v.type === 'color' ? v.value : null;
    if (!style) return;
    for (const { clip, path } of edges) { g.save(); if (clip) g.clip(clip); g.strokeStyle = style; g.lineWidth = width * 2; g.lineJoin = 'round'; g.stroke(path); g.restore(); }
  };

  // figure
  g.fillStyle = SKIN;
  g.beginPath(); g.arc(240, 72, 29, 0, Math.PI * 2); g.fill();
  g.fillRect(228, 96, 24, 22);
  const hy = st.sleeves.endY + 18;
  g.beginPath(); g.ellipse(158, hy, 9, 13, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(322, hy, 9, 13, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5a2a2a'; g.beginPath(); g.arc(240, 64, 30, Math.PI * 1.02, Math.PI * 1.98); g.fill();     // hair
  g.beginPath(); g.ellipse(240, 44, 16, 11, 0, 0, Math.PI * 2); g.fill();
  if (st.midriff) { g.fillStyle = SKIN; g.fillRect(186, 246, 108, 14); }
  g.fillStyle = SKIN; g.fillRect(206, 612, 20, 14); g.fillRect(254, 612, 20, 14);

  const topFill = fillOf('top', '#C2577A'), bottomFill = fillOf('bottom', topFill || '#8E1838');
  const dupFill = fillOf('dupatta', null);
  if (dupFill) fillPaths([DUPATTA[1]], dupFill, { alpha: .85 });                    // back drape
  fillPaths(st.bottom, bottomFill, { pleats: st.pleats });
  fillPaths([st.sleeves.l, st.sleeves.r], topFill);
  fillPaths([st.top], topFill, { pleats: st.pleats && state.style === 'anarkali' });
  lace('laceHem', st.hem.map(h => ({ clip: h.clip === 'top' ? st.top : h.clip === 'bottom' ? st.bottom.reduce((a, p) => (a.addPath(p), a), new Path2D()) : null, path: h.path })), 13);
  lace('laceSleeve', st.sleeves.cuff.map((p, i) => ({ clip: i ? st.sleeves.r : st.sleeves.l, path: p })), 8);
  lace('laceNeck', [{ clip: st.top, path: NECK }], 6);
  if (st.waist) lace('laceNeck', [{ clip: st.top, path: st.waist }], 4);
  if (dupFill) {
    fillPaths([DUPATTA[0]], dupFill, { alpha: .85 });                                 // front drape
    lace('laceDupatta', DUPATTA.map(p => ({ clip: p, path: p })), 6);
  }
  g.setTransform(S, 0, 0, S, 0, 0);
  if (footer) { g.fillStyle = 'rgba(94,11,36,.75)'; g.font = '600 11px Poppins, Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText(footer, 240, 632); }
}

/**
 * Open the visualiser.
 * sources: [{ key, label, kind, url }] photos to choose from (blob/object URLs)
 * opts: { title, category, kids, colors: { top, bottom, dupatta }, storageKey, footer,
 *         addPhoto(file, slotKind) → Promise<source|null>   (upload a new photo, return it as a source)
 *         onSave(blob, styleLabel) → Promise }                 (store the finished picture)
 */
export async function openVisualiser(sources, opts = {}) {
  const imgs = {};
  await Promise.all(sources.map(async s => { imgs[s.key] = await loadImg(s.url); }));
  const firstOf = (...kinds) => sources.find(s => kinds.includes(s.kind) && imgs[s.key]);
  const fab = sources.filter(s => s.kind === 'fabric' && imgs[s.key]), lc = sources.filter(s => s.kind === 'lace' && imgs[s.key]);
  const c = opts.colors || {};
  const saved = (() => { try { return JSON.parse(localStorage.getItem(opts.storageKey) || 'null'); } catch { return null; } })();
  const state = saved && STYLES[saved.style] ? saved : {
    style: styleFor(opts.category), kids: !!opts.kids, scale: 120,
    slots: {
      top: fab[0] ? { type: 'img', key: fab[0].key } : { type: 'color', value: toHex(c.top || '#C2577A') },
      bottom: fab[1] ? { type: 'img', key: fab[1].key } : fab[0] ? { type: 'img', key: fab[0].key } : { type: 'color', value: toHex(c.bottom || c.top || '#8E1838') },
      dupatta: fab[2] ? { type: 'img', key: fab[2].key } : c.dupatta ? { type: 'color', value: toHex(c.dupatta) } : { type: 'none' },
      laceHem: lc[0] ? { type: 'img', key: lc[0].key } : { type: 'none' },
      laceSleeve: lc[1] ? { type: 'img', key: lc[1].key } : lc[0] ? { type: 'img', key: lc[0].key } : { type: 'none' },
      laceNeck: { type: 'none' },
      laceDupatta: lc[0] ? { type: 'img', key: lc[0].key } : { type: 'none' },
    },
  };
  for (const [k] of SLOTS) { const v = state.slots[k]; if (v?.type === 'img' && !imgs[v.key]) state.slots[k] = { type: 'none' }; }
  if (!firstOf('fabric', 'lace', 'design', 'reference') && !saved) toast('Tip: upload fabric and lace photos to see them on the outfit');

  const slotRow = ([k, label, kind]) => {
    const v = state.slots[k] || { type: 'none' };
    const list = [...sources.filter(s => imgs[s.key] && s.kind === kind), ...sources.filter(s => imgs[s.key] && s.kind !== kind)];
    return `<div class="vz-slot" data-slot="${k}"><div class="vz-lbl">${label}</div><div class="vz-opts">
      ${k !== 'top' && k !== 'bottom' ? `<button type="button" class="vz-o none ${v.type === 'none' ? 'on' : ''}" data-none title="None">∅</button>` : ''}
      <label class="vz-o col ${v.type === 'color' ? 'on' : ''}" title="Plain colour"><input type="color" value="${v.type === 'color' ? v.value : '#c2577a'}" data-color></label>
      ${list.map(s => `<button type="button" class="vz-o ${v.type === 'img' && v.key === s.key ? 'on' : ''}" data-key="${esc(s.key)}" title="${esc(s.label)}" style="background-image:url('${s.url}')"></button>`).join('')}
      ${opts.addPhoto ? `<label class="vz-o add" title="Upload a ${kind} photo">＋<input type="file" accept="image/*" hidden data-add="${kind}"></label>` : ''}
    </div></div>`;
  };

  return new Promise((resolve) => {
    modal({
      title: opts.title || 'Visualise the outfit', wide: true,
      body: `<div class="vz">
        <div class="vz-stage"><canvas width="960" height="1280" id="vzc"></canvas></div>
        <div class="vz-side">
          <div class="seg wrap" id="vzstyle">${Object.entries(STYLES).map(([k, s]) => `<button type="button" data-style="${k}" class="${state.style === k ? 'on' : ''}">${s.label}</button>`).join('')}</div>
          <div class="row" style="gap:14px;margin:10px 0 4px;flex-wrap:wrap">
            <label class="check"><input type="checkbox" id="vzkids" ${state.kids ? 'checked' : ''}> Kids size</label>
            <label class="hint" style="display:flex;align-items:center;gap:8px">Print size <input type="range" id="vzscale" min="40" max="260" value="${state.scale}"></label></div>
          <div id="vzslots">${SLOTS.map(slotRow).join('')}</div>
          <p class="hint" style="margin-top:8px">A quick preview to agree the look with the customer, not an exact render. Pick a photo for each part, or a plain colour.</p>
        </div></div>`,
      foot: `<button class="btn plain" data-close>Close</button><button class="btn ghost" data-dl>Download</button>${opts.onSave ? '<button class="btn" data-savevz>Save as final design</button>' : ''}`,
      onMount: (el, close) => {
        const cv = $('#vzc', el);
        const redraw = () => { draw(cv, state, imgs); try { localStorage.setItem(opts.storageKey, JSON.stringify(state)); } catch { /* full */ } };
        const bindSlots = () => {
          $$('.vz-slot', el).forEach(row => {
            const k = row.dataset.slot;
            const pick = (v) => { state.slots[k] = v; $$('.vz-o', row).forEach(o => o.classList.remove('on')); redraw(); };
            $$('[data-key]', row).forEach(b => b.onclick = () => { pick({ type: 'img', key: b.dataset.key }); b.classList.add('on'); });
            $('[data-none]', row)?.addEventListener('click', (e) => { pick({ type: 'none' }); e.currentTarget.classList.add('on'); });
            const ci = $('[data-color]', row); ci.oninput = () => { pick({ type: 'color', value: ci.value }); ci.parentElement.classList.add('on'); };
            ci.onclick = () => { pick({ type: 'color', value: ci.value }); ci.parentElement.classList.add('on'); };
            const ai = $('[data-add]', row);
            if (ai) ai.onchange = async () => {
              const f = ai.files[0]; if (!f) return;
              ai.parentElement.classList.add('busy');
              const s = await opts.addPhoto(f, ai.dataset.add);
              ai.parentElement.classList.remove('busy');
              if (!s) return;
              sources.push(s); imgs[s.key] = await loadImg(s.url);
              state.slots[k] = { type: 'img', key: s.key };
              $('#vzslots', el).innerHTML = SLOTS.map(slotRow).join(''); bindSlots(); redraw();
            };
          });
        };
        bindSlots();
        $$('#vzstyle button', el).forEach(b => b.onclick = () => { state.style = b.dataset.style; $$('#vzstyle button', el).forEach(x => x.classList.toggle('on', x === b)); redraw(); });
        $('#vzkids', el).onchange = (e) => { state.kids = e.target.checked; redraw(); };
        $('#vzscale', el).oninput = (e) => { state.scale = +e.target.value; redraw(); };
        const finalBlob = () => { const out = Object.assign(document.createElement('canvas'), { width: 960, height: 1280 }); draw(out, state, imgs, opts.footer); return new Promise(r => out.toBlob(r, 'image/png')); };
        $('[data-dl]', el).onclick = async () => {
          const b = await finalBlob(); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: (opts.footer || 'outfit').replace(/[^\w-]+/g, '-') + '.png' });
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        };
        $('[data-savevz]', el)?.addEventListener('click', async (e) => {
          const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Saving…';
          try { await opts.onSave(await finalBlob(), STYLES[state.style].label); close(); resolve(true); } catch { btn.disabled = false; btn.textContent = 'Save as final design'; }
        });
        redraw();
      },
    }).result.then(() => resolve(false));
  });
}
