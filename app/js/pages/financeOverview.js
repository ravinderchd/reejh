// Business overview (owner): orders completed and money, week / month / year / financial year — charts, table, print, CSV.
import { get, qs } from '../api.js';
import { esc, fmt, stagger, skeleton, downloadCsv, toast, $, $$ } from '../ui.js';
import { barChart, legend, shortMoney, SERIES } from '../charts.js';

const GROUPS = [['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly'], ['fy', 'Financial year']];
const UNIT = { week: 'Week', month: 'Month', year: 'Year', fy: 'Financial year' };
const money = (n) => fmt.money(Math.round((+n || 0) * 100) / 100);

export const financeTabs = (on) => `<div class="seg fin-tabs"><a class="${on === 'overview' ? 'on' : ''}" href="#/finance/overview">Overview</a><a class="${on === 'dates' ? 'on' : ''}" href="#/finance">Payments by date</a></div>`;

export async function render(ctx) {
  ctx.title('Payments & Finance', 'Owner');
  const group = GROUPS.some(g => g[0] === ctx.query.get('group')) ? ctx.query.get('group') : 'month';
  ctx.view.innerHTML = skeleton(2) + skeleton(5);
  const d = await get('/finance/overview' + qs({ group }));
  if (!ctx.alive()) return;
  const P = d.periods, T = d.totals;
  const sum = (k) => P.reduce((a, p) => a + (+p[k] || 0), 0);
  const collectedPct = T.received + T.due_open > 0 ? Math.round((T.received / (T.received + T.due_open)) * 100) : 100;
  const range = P.length ? `${P[0].label} → ${P[P.length - 1].label}` : '';
  const drill = (p) => group === 'week' ? null : `#/finance?${new URLSearchParams({ view: group === 'month' ? 'month' : group, at: p.from })}`;

  ctx.view.innerHTML = `
  <section class="panel">
    <div class="ph">Business overview <small>all time · as of ${esc(fmt.date(fmt.today()))}</small><span class="spacer"></span>
      <div class="row">${financeTabs('overview')}<button class="btn ghost sm" data-csv>⤓ CSV</button><button class="btn ghost sm" data-print>⎙ Print</button></div></div>
    <div class="stats light fin-stats" style="margin:6px 0 14px">
      <div class="stat"><b>${T.done_n}</b><span>Orders completed</span></div>
      <div class="stat"><b>${money(T.done_value)}</b><span>Completed value</span></div>
      <div class="stat"><b>${money(T.received)}</b><span>Total received</span></div>
      <div class="stat due"><b>${money(T.due_open)}</b><span>Balance left · ${T.due_n} order${T.due_n === 1 ? '' : 's'}</span></div>
      <div class="stat"><b>${T.in_work_n}</b><span>In production</span></div>
    </div>
    <div class="collect">
      <div class="collect-bar" role="img" aria-label="Collected ${collectedPct}%"><i style="width:${collectedPct}%"></i></div>
      <p class="hint">Collected <b>${collectedPct}%</b> — ${money(T.received)} received, ${money(T.due_open)} still to collect from customers${T.done_left > 0 ? ` (${money(T.done_left)} of it on orders already completed)` : ''}.${T.done_unpriced ? ` ${T.done_unpriced} completed order(s) have no price entered.` : ''}</p>
    </div>
  </section>

  <section class="panel">
    <div class="ph">${esc(GROUPS.find(g => g[0] === group)[1])} report <small>${esc(range)}</small><span class="spacer"></span>
      <div class="seg">${GROUPS.map(([k, l]) => `<button class="${group === k ? 'on' : ''}" data-group="${k}">${l}</button>`).join('')}</div></div>
    <div class="grid2 charts">
      <div><h4 class="chart-h">Orders completed <small>${sum('done_n')} in this report · ${money(sum('done_value'))}</small></h4><div class="chart" id="ch-done"></div></div>
      <div><h4 class="chart-h">Money received <small>${money(sum('received'))}</small></h4>${legend([{ label: 'Cash', color: SERIES.ruby }, { label: 'Online', color: SERIES.gold }])}<div class="chart" id="ch-money"></div></div>
    </div>
    <div class="tbl-wrap" style="margin-top:14px"><table class="fin-tbl" id="ov-tbl">
      <thead><tr><th>${UNIT[group]}</th><th class="num">Orders completed</th><th class="num">Value</th><th class="num">Paid on them</th><th class="num">Left on them</th>
        <th class="num">Orders booked</th><th class="num">Booked value</th><th class="num">Cash</th><th class="num">Online</th><th class="num">Received</th></tr></thead>
      <tbody>${P.slice().reverse().map(p => { const go = drill(p); return `<tr class="${go ? 'click' : ''} ${p.done_n || p.received || p.booked_n ? '' : 'muted'}" ${go ? `data-href="${go}"` : ''}>
        <td><b>${esc(p.label)}</b></td><td class="num">${p.done_n || '—'}</td><td class="num">${p.done_value ? money(p.done_value) : '—'}</td>
        <td class="num">${p.done_paid ? money(p.done_paid) : '—'}</td><td class="num">${p.done_left ? `<b style="color:var(--red)">${money(p.done_left)}</b>` : '—'}</td>
        <td class="num">${p.booked_n || '—'}</td><td class="num">${p.booked_value ? money(p.booked_value) : '—'}</td>
        <td class="num">${p.cash ? money(p.cash) : '—'}</td><td class="num">${p.online ? money(p.online) : '—'}</td><td class="num"><b>${p.received ? money(p.received) : '—'}</b></td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th>Total</th><th class="num">${sum('done_n')}</th><th class="num">${money(sum('done_value'))}</th><th class="num">${money(sum('done_paid'))}</th><th class="num">${money(sum('done_left'))}</th>
        <th class="num">${sum('booked_n')}</th><th class="num">${money(sum('booked_value'))}</th><th class="num">${money(sum('cash'))}</th><th class="num">${money(sum('online'))}</th><th class="num">${money(sum('received'))}</th></tr></tfoot>
    </table></div>
    <p class="hint" style="margin-top:8px">Completed = shipped or delivered, counted on the day the last step was done. "Paid on them" is everything those orders have paid so far. Received = money that came in during the ${UNIT[group].toLowerCase()}, from any order. ${group === 'week' ? '' : 'Tap a row for the payments in it.'}</p>
  </section>`;
  stagger(ctx.view, 'tbody tr');

  const labels = P.map(p => group === 'week' ? p.label.split(' – ')[0] : group === 'month' ? p.label.replace(/ (\d\d)(\d\d)$/, (m, a, b) => p.from.slice(5, 7) === '01' ? ` '${b}` : '') : group === 'fy' ? p.label.replace('FY ', '') : p.label);
  [
    barChart($('#ch-done'), { labels, aria: 'Orders completed per ' + UNIT[group].toLowerCase(), series: [{ label: 'Orders completed', color: SERIES.ruby, values: P.map(p => p.done_n) }],
      yFmt: (v) => (Number.isInteger(v) ? String(v) : ''), vFmt: (v) => String(v), tipTitle: (i) => P[i].label,
      tipFmt: (i) => [['Value', money(P[i].done_value)], ['Paid', money(P[i].done_paid)], ['Left', money(P[i].done_left)]],
      onClick: (i) => drill(P[i]) && ctx.go(drill(P[i])) }),
    barChart($('#ch-money'), { labels, aria: 'Money received per ' + UNIT[group].toLowerCase() + ', cash and online',
      series: [{ label: 'Cash', color: SERIES.ruby, values: P.map(p => p.cash) }, { label: 'Online', color: SERIES.gold, values: P.map(p => p.online) }],
      yFmt: shortMoney, vFmt: money, tipTitle: (i) => P[i].label, tipFmt: (i) => [['Payments', String(P[i].payments)]],
      onClick: (i) => drill(P[i]) && ctx.go(drill(P[i])) }),
  ];

  $$('[data-group]').forEach(b => b.onclick = () => ctx.go('#/finance/overview' + qs({ group: b.dataset.group })));
  $$('#ov-tbl tr[data-href]').forEach(tr => tr.onclick = () => ctx.go(tr.dataset.href));

  $('[data-csv]').onclick = () => downloadCsv(`overview-${group}-${fmt.today()}.csv`, [
    [UNIT[group], 'From', 'To', 'Orders completed', 'Value', 'Paid on them', 'Left on them', 'Orders booked', 'Booked value', 'Cash', 'Online', 'Received'],
    ...P.map(p => [p.label, p.from, p.to, p.done_n, p.done_value.toFixed(2), p.done_paid.toFixed(2), p.done_left.toFixed(2), p.booked_n, p.booked_value.toFixed(2), p.cash.toFixed(2), p.online.toFixed(2), p.received.toFixed(2)]),
    [], ['All time', '', '', T.done_n, T.done_value.toFixed(2), T.done_paid.toFixed(2), T.done_left.toFixed(2), '', '', T.cash.toFixed(2), T.online.toFixed(2), T.received.toFixed(2)],
    ['Balance left from customers (open orders)', '', '', '', '', '', T.due_open.toFixed(2)]]);

  $('[data-print]').onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print', 'err');
    const tbl = $('#ov-tbl').cloneNode(true);
    $$('[style]', tbl).forEach(x => x.removeAttribute('style'));
    const svg = (id) => $(id + ' svg')?.outerHTML || '';
    w.document.write(`<!doctype html><html><head><title>${esc(d.business)} · Business overview</title><style>
      body{font-family:Poppins,Segoe UI,sans-serif;font-size:12px;margin:24px;color:#222}h1{font-family:Georgia,serif;color:#8E1838;margin:0 0 2px;font-size:22px}
      h2{font-size:13px;text-transform:uppercase;letter-spacing:1.5px;color:#8E1838;margin:20px 0 6px}.sub{color:#666;margin-bottom:12px}
      .sum{display:flex;border:1px solid #ddd;border-radius:8px;overflow:hidden;margin:10px 0}.sum div{flex:1;padding:8px 12px;border-right:1px solid #ddd}.sum div:last-child{border:0}
      .sum span{display:block;font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86727A}.sum b{font-size:15px}
      .charts{display:flex;gap:18px}.charts>div{flex:1}.charts svg{width:100%;height:auto}.ax{font-size:10px;fill:#86727A}
      .lg span{margin-right:12px}.lg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
      table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left}.num{text-align:right}
      th{font-size:9.5px;text-transform:uppercase;letter-spacing:.8px;color:#86727A}tfoot th{color:#222;font-size:11px;border-top:2px solid #999}tr.muted td{color:#aaa}
      .foot{margin-top:20px;color:#999;font-size:10px}@media print{.charts{break-inside:avoid}}</style></head><body>
      <h1>${esc(d.business)} · Business overview</h1>
      <div class="sub">${esc(GROUPS.find(g => g[0] === group)[1])} report · ${esc(range)}</div>
      <div class="sum"><div><span>Orders completed</span><b>${T.done_n}</b></div><div><span>Value of completed</span><b>${money(T.done_value)}</b></div>
        <div><span>Total received</span><b>${money(T.received)}</b></div><div><span>Cash / Online</span><b>${money(T.cash)} / ${money(T.online)}</b></div>
        <div><span>Balance left</span><b>${money(T.due_open)}</b></div></div>
      <div class="charts"><div><h2>Orders completed</h2>${svg('#ch-done')}</div>
        <div><h2>Money received</h2><div class="lg"><span><i style="background:${SERIES.ruby}"></i>Cash</span><span><i style="background:${SERIES.gold}"></i>Online</span></div>${svg('#ch-money')}</div></div>
      <h2>${esc(UNIT[group])} by ${esc(UNIT[group].toLowerCase())}</h2>${tbl.outerHTML}
      <div class="foot">Printed ${fmt.dt(new Date())} · amounts in ₹ · completed = shipped or delivered</div>
      <script>onload=()=>print()<\/script></body></html>`);
    w.document.close();
  };
}
