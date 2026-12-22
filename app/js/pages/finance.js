// Payments & Finance (owner): money received by day / month / year / financial year, balances to collect, print & CSV.
import { get, qs } from '../api.js';
import { esc, fmt, stagger, skeleton, empty, downloadCsv, toast, statusChip, $, $$ } from '../ui.js';
import { financeTabs } from './financeOverview.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const KIND = { advance: ['Advance', 'gold'], part: ['Part', ''], final: ['Final', 'green'] };
const VIEWS = [['day', 'Day'], ['month', 'Month'], ['year', 'Year'], ['fy', 'Financial year']];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const money = (n) => fmt.money(Math.round((+n || 0) * 100) / 100);

/** from / to / label for a view anchored on a date */
function range(view, at) {
  const d = parse(at), y = d.getFullYear(), m = d.getMonth();
  if (view === 'day') return { from: at, to: at, label: fmt.longDate(at) };
  if (view === 'month') return { from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)), label: `${MONTH[m]} ${y}` };
  if (view === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, label: `Year ${y} (Jan – Dec)` };
  const fy = m >= 3 ? y : y - 1;   // India: 1 April – 31 March
  return { from: `${fy}-04-01`, to: `${fy + 1}-03-31`, label: `Financial year ${fy}-${String(fy + 1).slice(2)} (1 Apr ${fy} – 31 Mar ${fy + 1})` };
}
function shift(view, at, dir) {
  const d = parse(at);
  if (view === 'day') d.setDate(d.getDate() + dir);
  else if (view === 'month') { d.setDate(1); d.setMonth(d.getMonth() + dir); }
  else d.setFullYear(d.getFullYear() + dir);
  return ymd(d);
}

export async function render(ctx) {
  ctx.title('Payments & Finance', 'Owner');
  const view = VIEWS.some(v => v[0] === ctx.query.get('view')) ? ctx.query.get('view') : 'month';
  const at = /^\d{4}-\d\d-\d\d$/.test(ctx.query.get('at') || '') ? ctx.query.get('at') : fmt.today();
  const R = range(view, at);
  ctx.view.innerHTML = skeleton(3) + skeleton(6);
  const d = await get('/finance' + qs({ from: R.from, to: R.to }));
  if (!ctx.alive()) return;

  const P = d.payments;
  const sum = (rows, f = () => true) => rows.filter(f).reduce((a, p) => a + (+p.amount || 0), 0);
  const total = sum(P), cash = sum(P, p => p.mode === 'cash'), online = total - cash;
  const dueTotal = d.dues.reduce((a, x) => a + (+x.balance || 0), 0);

  // breakdown rows: by day inside a month, by month inside a year
  let groups = [];
  if (view === 'month') {
    const byDay = new Map();
    P.forEach(p => { const g = byDay.get(p.paid_on) || []; g.push(p); byDay.set(p.paid_on, g); });
    groups = [...byDay].map(([k, rows]) => ({ key: k, label: fmt.date(k), go: { view: 'day', at: k }, rows }));
  } else if (view === 'year' || view === 'fy') {
    const start = parse(R.from);
    for (let i = 0; i < 12; i++) {
      const m = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const key = `${m.getFullYear()}-${pad(m.getMonth() + 1)}`;
      groups.push({ key, label: `${MONTH[m.getMonth()]} ${m.getFullYear()}`, go: { view: 'month', at: key + '-01' },
        rows: P.filter(p => p.paid_on.startsWith(key)), booked: d.booked_rows.filter(b => b.order_date.startsWith(key)).reduce((a, b) => a + (+b.total_amount || 0), 0) });
    }
  }
  const maxG = Math.max(1, ...groups.map(g => sum(g.rows)));
  const yearly = view === 'year' || view === 'fy';

  const first = d.first_date ? +d.first_date.slice(0, 4) : new Date().getFullYear();
  const years = []; for (let y = new Date().getFullYear(); y >= Math.min(first, new Date().getFullYear()) - 1; y--) years.push(y);
  const picker = view === 'day' ? `<input class="inp" type="date" value="${at}" data-at style="width:auto">`
    : view === 'month' ? `<input class="inp" type="month" value="${at.slice(0, 7)}" data-month style="width:auto">`
    : `<select class="inp" data-year style="width:auto">${years.map(y => {
        const v = view === 'fy' ? `${y}-04-01` : `${y}-01-01`, on = range(view, v).from === R.from;
        return `<option value="${v}" ${on ? 'selected' : ''}>${view === 'fy' ? `FY ${y}-${String(y + 1).slice(2)}` : y}</option>`; }).join('')}</select>`;

  const groupTable = groups.length ? `<div class="tbl-wrap"><table class="fin-tbl" id="fin-groups">
      <thead><tr><th>${yearly ? 'Month' : 'Date'}</th>${yearly ? '<th class="num">Orders booked</th>' : ''}<th class="num">Payments</th><th class="num">Cash</th><th class="num">Online</th><th class="num">Received</th><th class="bar-col"></th></tr></thead>
      <tbody>${groups.map(g => { const t = sum(g.rows), c = sum(g.rows, p => p.mode === 'cash');
        return `<tr class="${g.rows.length ? 'click' : 'muted'}" data-go='${JSON.stringify(g.go)}'><td><b>${esc(g.label)}</b></td>${yearly ? `<td class="num">${g.booked ? money(g.booked) : '—'}</td>` : ''}
          <td class="num">${g.rows.length || '—'}</td><td class="num">${c ? money(c) : '—'}</td><td class="num">${t - c ? money(t - c) : '—'}</td>
          <td class="num"><b>${t ? money(t) : '—'}</b></td><td class="bar-col"><span class="fin-bar"><i style="width:${(t / maxG) * 100}%"></i></span></td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th>Total</th>${yearly ? `<th class="num">${money(d.booked.total)}</th>` : ''}<th class="num">${P.length}</th><th class="num">${money(cash)}</th><th class="num">${money(online)}</th><th class="num">${money(total)}</th><th class="bar-col"></th></tr></tfoot>
    </table></div>` : '';

  const payTable = P.length ? `<div class="tbl-wrap"><table class="fin-tbl" id="fin-pays"><thead><tr><th>Date</th><th>Lead</th><th>Customer</th><th>Type</th><th>Paid by</th><th>Reference / note</th><th class="num">Amount</th></tr></thead>
      <tbody>${P.map(p => `<tr><td class="nowrap">${fmt.date(p.paid_on)}</td><td><a href="#/leads/${p.lead_id}">${esc(p.lead_no)}</a></td><td>${esc(p.customer_name)}</td>
        <td><span class="chip ${KIND[p.kind]?.[1] || ''}">${KIND[p.kind]?.[0] || esc(p.kind)}</span></td><td>${p.mode === 'cash' ? 'Cash' : 'Online'}</td>
        <td>${esc([p.reference, p.note].filter(Boolean).join(' · '))}</td><td class="num"><b>${money(p.amount)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><th colspan="6">Total received</th><th class="num">${money(total)}</th></tr></tfoot></table></div>`
    : empty('No payments in this period', 'Payments are added on each lead: the advance on the lead form, the rest in the Payment panel.');

  ctx.view.innerHTML = `
  <section class="panel">
    <div class="ph">Earnings <small>${esc(R.label)}</small>
      <span class="spacer"></span>
      <div class="row">
        ${financeTabs('dates')}
        <div class="seg">${VIEWS.map(([k, l]) => `<button class="${view === k ? 'on' : ''}" data-view="${k}">${l}</button>`).join('')}</div>
        <button class="btn ghost sm" data-shift="-1" title="Previous">‹</button>${picker}<button class="btn ghost sm" data-shift="1" title="Next">›</button>
        <button class="btn ghost sm" data-csv>⤓ CSV</button><button class="btn ghost sm" data-print>⎙ Print</button>
      </div></div>
    <div class="stats light fin-stats" style="margin:6px 0 18px">
      <div class="stat"><b>${money(total)}</b><span>Received</span></div>
      <div class="stat"><b>${money(cash)}</b><span>Cash</span></div>
      <div class="stat"><b>${money(online)}</b><span>Online</span></div>
      <div class="stat"><b>${P.length}</b><span>Payments</span></div>
      <div class="stat"><b>${money(d.booked.total)}</b><span>Orders booked (${+d.booked.n})</span></div>
    </div>
    ${groupTable}
  </section>
  <section class="panel"><div class="ph">Payments received <small>${P.length}</small></div>${payTable}</section>
  <section class="panel"><div class="ph">Balance to collect <small>all open orders · ${money(dueTotal)}</small></div>
    ${d.dues.length ? `<div class="tbl-wrap"><table class="fin-tbl" id="fin-dues"><thead><tr><th>Lead</th><th>Customer</th><th>Status</th><th>Delivery</th><th class="num">Price</th><th class="num">Received</th><th class="num">Balance</th></tr></thead>
      <tbody>${d.dues.map(x => `<tr><td><a href="#/leads/${x.id}">${esc(x.lead_no)}</a></td><td>${esc(x.customer_name)}</td><td>${statusChip(x.status)}</td>
        <td class="nowrap">${x.delivery_date ? fmt.date(x.delivery_date) : '—'}</td><td class="num">${money(x.total_amount)}</td><td class="num">${money(x.paid)}</td><td class="num"><b style="color:var(--red)">${money(x.balance)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><th colspan="6">Total to collect</th><th class="num">${money(dueTotal)}</th></tr></tfoot></table></div>`
      : '<p class="muted">Nothing to collect — every order with an amount is fully paid ✓</p>'}
  </section>`;
  stagger(ctx.view, 'tbody tr');

  // ---------------------------------------------------------------- navigation
  const go = (p) => ctx.go('#/finance' + qs({ view, at, ...p }));
  $$('[data-view]').forEach(b => b.onclick = () => go({ view: b.dataset.view }));
  $$('[data-shift]').forEach(b => b.onclick = () => go({ at: shift(view, at, +b.dataset.shift) }));
  $('[data-at]')?.addEventListener('change', e => e.target.value && go({ at: e.target.value }));
  $('[data-month]')?.addEventListener('change', e => e.target.value && go({ at: e.target.value + '-01' }));
  $('[data-year]')?.addEventListener('change', e => go({ at: e.target.value }));
  $$('#fin-groups tr.click').forEach(tr => tr.onclick = () => go(JSON.parse(tr.dataset.go)));

  // ---------------------------------------------------------------- CSV
  $('[data-csv]').onclick = () => downloadCsv(`payments-${R.from}-to-${R.to}.csv`, [
    ['Date', 'Lead', 'Customer', 'Type', 'Paid by', 'Method', 'Reference', 'Note', 'Amount'],
    ...P.map(p => [p.paid_on, p.lead_no, p.customer_name, KIND[p.kind]?.[0] || p.kind, p.mode === 'cash' ? 'Cash' : 'Online', p.method, p.reference || '', p.note || '', (+p.amount).toFixed(2)]),
    [], ['', '', '', '', '', '', '', 'Cash', cash.toFixed(2)], ['', '', '', '', '', '', '', 'Online', online.toFixed(2)], ['', '', '', '', '', '', '', 'Total received', total.toFixed(2)]]);

  // ---------------------------------------------------------------- print
  $('[data-print]').onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print', 'err');
    const clean = (id) => { const t = $(id)?.cloneNode(true); if (!t) return ''; $$('.bar-col', t).forEach(c => c.remove()); $$('a', t).forEach(a => a.replaceWith(a.textContent)); return t.outerHTML.replace(/class="num"/g, 'class="n"'); };
    w.document.write(`<!doctype html><html><head><title>${esc(d.business)} · Payments ${esc(R.label)}</title><style>
      body{font-family:Poppins,Segoe UI,sans-serif;font-size:12px;margin:24px;color:#222}h1{font-family:Georgia,serif;color:#8E1838;margin:0 0 2px;font-size:22px}
      h2{font-size:13px;text-transform:uppercase;letter-spacing:1.5px;color:#8E1838;margin:22px 0 4px}.sub{color:#666;margin-bottom:12px}
      .sum{display:flex;gap:0;border:1px solid #ddd;border-radius:8px;overflow:hidden;margin:10px 0}.sum div{flex:1;padding:8px 12px;border-right:1px solid #ddd}.sum div:last-child{border:0}
      .sum span{display:block;font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86727A}.sum b{font-size:16px}
      table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border-bottom:1px solid #ddd;padding:5px 8px;text-align:left}td.n,th.n{text-align:right}
      th{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86727A}tfoot th{color:#222;font-size:11px;border-top:2px solid #999}
      .chip{font-size:11px}tr.muted td{color:#aaa}.foot{margin-top:24px;color:#999;font-size:10px}</style></head><body>
      <h1>${esc(d.business)} · Payments &amp; Finance</h1>
      <div class="sub">${esc(R.label)} · ${fmt.date(R.from)} to ${fmt.date(R.to)}</div>
      <div class="sum"><div><span>Received</span><b>${money(total)}</b></div><div><span>Cash</span><b>${money(cash)}</b></div><div><span>Online</span><b>${money(online)}</b></div>
        <div><span>Payments</span><b>${P.length}</b></div><div><span>Orders booked</span><b>${money(d.booked.total)}</b></div></div>
      ${groups.length ? `<h2>${yearly ? 'Month by month' : 'Day by day'}</h2>${clean('#fin-groups')}` : ''}
      <h2>Payments received</h2>${P.length ? clean('#fin-pays') : '<p>No payments in this period.</p>'}
      ${d.dues.length ? `<h2>Balance to collect (all open orders, as of ${fmt.date(fmt.today())})</h2>${clean('#fin-dues')}` : ''}
      <div class="foot">Printed ${fmt.dt(new Date())} · amounts in ₹ · received = money collected on the payment date</div>
      <script>onload=()=>print()<\/script></body></html>`);
    w.document.close();
  };
}
