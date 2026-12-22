// Small bar charts (plain SVG, no library): single or stacked series, hover tooltip, redraws on resize.
// Marks: thin bars, 4px rounded top on the top segment only, 2px surface gap between stacked segments,
// recessive grid and axis, values formatted by the caller. A table view is always shown next to the chart.
import { esc } from './ui.js';

export const SERIES = { ruby: '#B3204F', gold: '#C9A24B' };   // validated pair on the paper surface (gold needs the table/labels)

const niceStep = (max, ticks = 4) => {
  const raw = max / ticks, mag = 10 ** Math.floor(Math.log10(raw || 1)), n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
};
/** ₹ short form for axis labels: ₹950 · ₹12k · ₹1.2L · ₹3.4Cr (Indian units) */
export const shortMoney = (v) => {
  const a = Math.abs(v);
  if (a >= 1e7) return '₹' + +(v / 1e7).toFixed(1) + 'Cr';
  if (a >= 1e5) return '₹' + +(v / 1e5).toFixed(1) + 'L';
  if (a >= 1e3) return '₹' + +(v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
  return '₹' + Math.round(v);
};

/**
 * barChart(el, { labels, series: [{ label, color, values }], yFmt, tipFmt, height, onClick })
 * Series are stacked bottom-up in the order given. tipFmt(i) returns extra tooltip rows [[name, value], …].
 */
export function barChart(el, opt) {
  const draw = () => {
    const W = Math.max(260, el.clientWidth), H = opt.height || 220;
    const pad = { l: 52, r: 8, t: 12, b: 28 };
    const n = opt.labels.length;
    const totals = opt.labels.map((_, i) => opt.series.reduce((a, s) => a + (+s.values[i] || 0), 0));
    const max = Math.max(1, ...totals);
    const step = niceStep(max), top = Math.ceil(max / step) * step;
    const ih = H - pad.t - pad.b, iw = W - pad.l - pad.r;
    const y = (v) => pad.t + ih - (v / top) * ih;
    const slot = iw / n, bw = Math.max(6, Math.min(44, slot * 0.62));
    const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(iw / (opt.labelW || 58)))));   // thin out x labels when crowded
    let g = '';
    for (let v = 0; v <= top + 1e-9; v += step) {
      g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#CDBFB3' : '#EFE6DC'}" stroke-width="1"/>`
        + `<text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(opt.yFmt ? opt.yFmt(v) : String(v))}</text>`;
    }
    let bars = '';
    opt.labels.forEach((lab, i) => {
      const cx = pad.l + slot * i + slot / 2, x = cx - bw / 2;
      let base = 0;
      const segs = opt.series.map(s => ({ s, v: +s.values[i] || 0 })).filter(x => x.v > 0);
      segs.forEach((sg, k) => {
        const y0 = y(base), y1 = y(base + sg.v);
        const gap = k > 0 ? 2 : 0;                       // surface gap between stacked segments
        const h = Math.max(1, y0 - y1 - gap), yt = y0 - gap - h;
        const r = k === segs.length - 1 ? Math.min(4, h, bw / 2) : 0;   // round only the top end
        bars += `<path fill="${sg.s.color}" d="M${x},${yt + h} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${yt + h} Z"/>`;
        base += sg.v;
      });
      if ((n - 1 - i) % every === 0) bars += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${esc(lab)}</text>`;
      bars += `<rect class="hit" data-i="${i}" x="${pad.l + slot * i}" y="${pad.t}" width="${slot}" height="${ih}" fill="transparent"/>`;
    });
    el.innerHTML = `<svg class="chart-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.aria || 'Bar chart')}">${g}${bars}</svg><div class="chart-tip hidden"></div>`;
    const tip = el.querySelector('.chart-tip');
    el.querySelectorAll('.hit').forEach(h => {
      const i = +h.dataset.i;
      h.onmouseenter = () => {
        el.querySelectorAll('.hit').forEach(x => x.classList.toggle('on', x === h));
        const rows = opt.series.map(s => [s.label, s.values[i], s.color]);
        const extra = opt.tipFmt ? opt.tipFmt(i) : [];
        tip.innerHTML = `<b>${esc(opt.tipTitle ? opt.tipTitle(i) : opt.labels[i])}</b>`
          + rows.map(([l, v, c]) => `<div><i style="background:${c}"></i>${esc(l)}<span>${esc(opt.vFmt ? opt.vFmt(v) : String(v))}</span></div>`).join('')
          + (opt.series.length > 1 ? `<div class="t">Total<span>${esc(opt.vFmt ? opt.vFmt(totals[i]) : String(totals[i]))}</span></div>` : '')
          + extra.map(([l, v]) => `<div class="x">${esc(l)}<span>${esc(v)}</span></div>`).join('');
        tip.classList.remove('hidden');
        const cx = pad.l + slot * i + slot / 2, tw = tip.offsetWidth;
        tip.style.left = Math.max(0, Math.min(W - tw, cx - tw / 2)) + 'px';
        tip.style.top = Math.max(0, y(totals[i]) - tip.offsetHeight - 10) + 'px';
      };
      h.onmouseleave = () => { tip.classList.add('hidden'); h.classList.remove('on'); };
      if (opt.onClick) { h.style.cursor = 'pointer'; h.onclick = () => opt.onClick(i); }
    });
  };
  draw();
  let last = el.clientWidth;
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();          // page changed
    if (Math.abs(el.clientWidth - last) > 4) { last = el.clientWidth; draw(); }
  });
  ro.observe(el);
  return { redraw: draw, stop: () => ro.disconnect() };
}

export const legend = (series) => `<div class="chart-legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>`;
