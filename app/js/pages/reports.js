import { get, qs } from '../api.js';
import { can } from '../store.js';
import { esc, fmt, stagger, skeleton, empty, downloadCsv, toast, $ } from '../ui.js';

const LABEL = { OPENING: 'Opening', PURCHASE: 'Purchase', RETURN: 'Returned', USE: 'Used', REMOVE: 'Removed', ADJUST_IN: 'Adjust +', ADJUST_OUT: 'Adjust −' };

export async function render(ctx) {
  ctx.title('Daily stock report', 'Reports');
  const date = ctx.query.get('date') || fmt.today(), kind = ctx.query.get('kind') || '';
  ctx.view.innerHTML = skeleton(6);
  const d = await get('/stock/daily' + qs({ date, kind }));
  if (!ctx.alive()) return;
  const sum = (k) => d.rows.reduce((a, r) => a + (+r[k] || 0), 0);
  const moved = d.rows.filter(r => +r.qty_in || +r.qty_out);

  ctx.view.innerHTML = `
  <section class="panel">
    <div class="ph">Daily stock report <small>${fmt.longDate(date)}</small>
      <span class="spacer"></span>
      <div class="row">
        <input class="inp" type="date" value="${esc(date)}" max="${fmt.today()}" data-date style="width:auto">
        <div class="seg">${[['', 'All'], ['fabric', 'Fabric'], ['lace', 'Lace']].map(([k, l]) => `<button class="${kind === k ? 'on' : ''}" data-kind="${k}">${l}</button>`).join('')}</div>
        ${can('stock.export') ? `<button class="btn ghost sm" data-csv>⤓ CSV</button><button class="btn ghost sm" data-print>⎙ Print</button>` : ''}
      </div></div>
    <div class="stats light" style="margin:6px 0 18px">
      <div class="stat"><b>${d.rows.length}</b><span>Items</span></div>
      <div class="stat"><b>${moved.length}</b><span>Moved today</span></div>
      <div class="stat"><b>+${fmt.num(sum('qty_in'))}</b><span>Total in</span></div>
      <div class="stat"><b>−${fmt.num(sum('qty_out'))}</b><span>Total out</span></div>
    </div>
    ${d.rows.length ? `<div class="tbl-wrap" id="rep"><table>
      <thead><tr><th>Item</th><th>Kind</th><th>Unit</th><th class="num">Opening</th><th class="num">In</th><th class="num">Out</th><th class="num">Closing</th></tr></thead>
      <tbody>${d.rows.map(r => `<tr class="${+r.qty_in || +r.qty_out ? '' : 'muted'}">
        <td><b>${esc(r.name)}</b>${r.color ? ' · ' + esc(r.color) : ''}</td><td>${r.kind === 'lace' ? 'Lace' : 'Fabric'}</td><td>${r.unit === 'piece' ? 'pcs' : 'm'}</td>
        <td class="num">${fmt.num(r.opening)}</td><td class="num">${+r.qty_in ? '+' + fmt.num(r.qty_in) : '—'}</td>
        <td class="num">${+r.qty_out ? '−' + fmt.num(r.qty_out) : '—'}</td><td class="num"><b>${fmt.num(r.closing)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><th colspan="3">Total</th><th class="num">${fmt.num(sum('opening'))}</th><th class="num">+${fmt.num(sum('qty_in'))}</th><th class="num">−${fmt.num(sum('qty_out'))}</th><th class="num">${fmt.num(sum('closing'))}</th></tr></tfoot>
    </table></div>` : empty('No stock items', ' Add fabric or lace to see daily reports.')}
  </section>
  <section class="panel">
    <div class="ph">Entries on this day <small>${d.entries.length}</small></div>
    ${d.entries.length ? `<div class="tbl-wrap"><table><thead><tr><th>Time</th><th>Item</th><th>Entry</th><th class="num">Qty</th><th>Order</th><th>Note</th><th>By</th></tr></thead><tbody>
      ${d.entries.map(t => `<tr class="${t.voided_at ? 'void' : ''}"><td class="nowrap muted">${fmt.dt(t.created_at).split(', ')[1] || ''}</td>
        <td>${esc(t.name)}${t.color ? ' · ' + esc(t.color) : ''}</td><td>${LABEL[t.txn_type] || esc(t.txn_type)}</td>
        <td class="num">${fmt.num(t.qty)}</td><td>${t.lead_no ? `<a href="#/leads/${t.lead_id}">${esc(t.lead_no)}</a>` : ''}</td>
        <td>${esc(t.note || '')}</td><td class="muted">${esc(t.user_name || '')}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No stock entries on this day.</p>'}
  </section>`;
  stagger(ctx.view, 'tbody tr');

  const go = (p) => ctx.go('#/reports' + qs({ date, kind, ...p }));
  $('[data-date]').onchange = (e) => e.target.value && go({ date: e.target.value });
  ctx.view.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => go({ kind: b.dataset.kind }));
  $('[data-csv]')?.addEventListener('click', () => downloadCsv(`stock-report-${date}.csv`, [
    ['Date', 'Item', 'Colour', 'Kind', 'Unit', 'Opening', 'In', 'Out', 'Closing'],
    ...d.rows.map(r => [date, r.name, r.color, r.kind, r.unit, r.opening, r.qty_in, r.qty_out, r.closing])]));
  $('[data-print]')?.addEventListener('click', () => {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print', 'err');
    w.document.write(`<!doctype html><html><head><title>Stock report ${esc(date)}</title><style>
      body{font-family:Poppins,Segoe UI,sans-serif;font-size:12px;margin:24px;color:#222}h1{font-family:Georgia,serif;color:#8E1838;margin:0 0 4px}
      table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}td.n,th.n{text-align:right}
      th{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86727A}</style></head><body>
      <h1>Reejh Closet · Daily stock report</h1><div>${fmt.longDate(date)}${kind ? ' · ' + kind : ''}</div>
      ${$('#rep')?.innerHTML.replace(/class="num"/g, 'class="n"') || ''}<script>onload=()=>print()<\/script></body></html>`);
    w.document.close();
  });
}
