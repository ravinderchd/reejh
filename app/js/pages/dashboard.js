import { get } from '../api.js';
import { store, can } from '../store.js';
import { esc, fmt, deliveryChip, statusChip, sparkles, animate, stagger, skeleton, empty, $, $$ } from '../ui.js';
import { barChart, legend, shortMoney, SERIES } from '../charts.js';

export async function render(ctx) {
  ctx.title('Dashboard');
  ctx.view.innerHTML = skeleton(3) + skeleton(5);
  const d = await get('/dashboard');
  if (!ctx.alive()) return;
  const c = d.counts, stock = can('stock.view');
  const first = (store.user.name || '').split(' ')[0];

  const stat = (n, label, href, warn) =>
    `<a class="stat ${warn && n ? 'warn' : ''}" href="${href}"><b data-count="${n}">0</b><span>${label}</span></a>`;

  ctx.view.innerHTML = `
  <section class="band">
    <div class="eyebrow">${esc(fmt.longDate())}</div>
    <h1>${fmt.greeting()}, <em class="g">${esc(first)}</em></h1>
    <div class="stats">
      ${stat(c.due_today, 'Due today', '#/leads?delivery=today')}
      ${stat(c.due_week, 'Due this week', '#/leads?delivery=week')}
      ${stat(c.overdue, 'Overdue', '#/leads?delivery=overdue', true)}
      ${stat(c.open_leads, 'Open leads', '#/leads')}
      ${stock ? stat(d.low_stock_count, 'Low stock', '#/stock/fabric?low=1', true) : stat(c.enquiries, 'Enquiries', '#/leads?status=enquiry')}
    </div>
  </section>

  <section class="panel">
    <h3>Production pipeline <small>orders at each stage</small></h3>
    <div class="pipe">
      ${d.pipeline.map((s, i) => `<a href="#/leads?stage=${s.id}" style="background:${esc(s.color || '#B3204F')};${i === 0 ? 'color:#5E0B24' : ''};--d:${0.15 + i * 0.07}s">
        <b data-count="${s.n}">0</b>${esc(s.name)}</a>`).join('')}
    </div>
    ${c.enquiries ? `<p class="hint" style="margin-top:10px">${c.enquiries} enquir${c.enquiries === 1 ? 'y' : 'ies'} not yet confirmed · <a href="#/leads?status=enquiry">view</a></p>` : ''}
  </section>

  ${d.finance ? (() => { const F = d.finance, T = F.totals; return `<section class="panel dash-fin">
    <h3>Finance <small>owner only</small> <a class="link" href="#/finance/overview">Full report →</a></h3>
    <div class="stats light fin-stats">
      <div class="stat"><b>${fmt.money(F.month.received)}</b><span>Received in ${esc(F.month.label)}</span></div>
      <div class="stat"><b>${fmt.money(F.fy.received)}</b><span>Received in ${esc(F.fy.label)}</span></div>
      <div class="stat"><b>${fmt.money(T.received)}</b><span>Total received till now</span></div>
      <div class="stat due"><b>${fmt.money(T.due_open)}</b><span>Balance left (${T.due_n} order${T.due_n === 1 ? '' : 's'})</span></div>
    </div>
    <div class="grid2 charts">
      <div><h4 class="chart-h">Money received <small>last 6 months</small></h4>${legend([{ label: 'Cash', color: SERIES.ruby }, { label: 'Online', color: SERIES.gold }])}<div class="chart" id="dch-money"></div></div>
      <div><h4 class="chart-h">Orders completed <small>last 6 months</small></h4><div class="chart" id="dch-done"></div></div>
    </div></section>`; })() : ''}

  <section class="panel">
    <h3>Orders completed <small>shipped or delivered</small></h3>
    <div class="stats light fin-stats">
      <div class="stat"><b data-count="${d.done.week}">0</b><span>This week</span></div>
      <div class="stat"><b data-count="${d.done.month}">0</b><span>This month</span></div>
      <div class="stat"><b data-count="${d.done.year}">0</b><span>This year</span></div>
    </div>
  </section>

  <div class="${stock ? 'g2' : ''}">
    <section class="panel">
      <h3>Upcoming deliveries <a class="link" href="#/leads">View all →</a></h3>
      ${d.upcoming.length ? `<div class="tbl-wrap"><table>
        <thead><tr><th>LS no.</th><th>Customer</th><th class="hide-m">Category</th><th>Delivery</th><th class="hide-m">Stage</th></tr></thead>
        <tbody>${d.upcoming.map(l => `<tr class="click" data-href="#/leads/${l.id}">
          <td class="ls">${esc(l.lead_no)}</td>
          <td>${esc(l.customer_name)}${l.collection === 'kids' ? ' <span class="chip">Kids</span>' : ''}</td>
          <td class="hide-m">${esc(l.category)}</td>
          <td>${deliveryChip(l.delivery_date, l.status, +l.days_to_delivery)}</td>
          <td class="hide-m">${esc(l.stage_name || '')}</td></tr>`).join('')}</tbody></table></div>`
        : empty('No deliveries scheduled', ' Open orders with a delivery date show here.', can('leads.create') ? '<a class="btn" href="#/leads/new">＋ New lead</a>' : '')}
    </section>
    ${stock ? `<section class="panel">
      <h3>Low stock <a class="link" href="#/stock/fabric">Stock sheet →</a></h3>
      ${d.low_stock.length ? `<table><thead><tr><th>Item</th><th class="num">Left</th><th class="num">Min</th></tr></thead>
        <tbody>${d.low_stock.map(m => `<tr class="click" data-href="#/stock/${m.kind}?item=${m.id}">
          <td>${esc(m.name)}${m.color ? ' · ' + esc(m.color) : ''}<span class="sub-line">${m.kind === 'lace' ? 'Lace' : 'Fabric'}</span></td>
          <td class="num"><span class="chip ${+m.available_stock <= 0 ? 'red' : 'amber'}">${fmt.qty(m.available_stock, m.unit)}</span></td>
          <td class="num">${fmt.qty(m.min_qty, m.unit)}</td></tr>`).join('')}</tbody></table>`
        : empty('All stocked up', ' Nothing is below its minimum level.')}
      ${d.stock_today ? `<p class="hint" style="margin-top:12px">Today: <b style="color:var(--sage)">+${fmt.num(d.stock_today.qty_in)}</b> in · <b style="color:var(--ruby)">−${fmt.num(d.stock_today.qty_out)}</b> out</p>` : ''}
    </section>` : ''}
  </div>

  <section class="panel">
    <h3>Recently added <a class="link" href="#/leads?sort=newest&status=all">All leads →</a></h3>
    ${d.recent.length ? `<div class="tbl-wrap"><table><tbody>${d.recent.map(l => `<tr class="click" data-href="#/leads/${l.id}">
      <td class="ls">${esc(l.lead_no)}</td><td>${esc(l.customer_name)}</td><td class="hide-m">${esc(l.category)}</td>
      <td>${statusChip(l.status)}</td><td class="muted nowrap hide-m">${fmt.short(l.created_at)}</td></tr>`).join('')}</tbody></table></div>`
      : empty('No leads yet', ' Create your first lead to get started.', can('leads.create') ? '<a class="btn" href="#/leads/new">＋ Create first lead</a>' : '')}
  </section>`;

  if (d.finance) {
    const M = d.finance.months, labels = M.map(p => p.label.split(' ')[0]);
    barChart($('#dch-money'), { labels, height: 190, aria: 'Money received per month, cash and online', yFmt: shortMoney, vFmt: (v) => fmt.money(v), tipTitle: (i) => M[i].label,
      series: [{ label: 'Cash', color: SERIES.ruby, values: M.map(p => p.cash) }, { label: 'Online', color: SERIES.gold, values: M.map(p => p.online) }],
      onClick: (i) => ctx.go('#/finance?view=month&at=' + M[i].from) });
    barChart($('#dch-done'), { labels, height: 190, aria: 'Orders completed per month', yFmt: (v) => (Number.isInteger(v) ? String(v) : ''), vFmt: String, tipTitle: (i) => M[i].label,
      series: [{ label: 'Orders completed', color: SERIES.ruby, values: M.map(p => p.done_n) }],
      tipFmt: (i) => [['Value', fmt.money(M[i].done_value)], ['Left to collect', fmt.money(M[i].done_left)]] });
  }
  sparkles(ctx.view.querySelector('.band'), 6);
  stagger(ctx.view, '.panel, tbody tr');
  animate(ctx.view);
  $$('[data-href]', ctx.view).forEach(tr => tr.onclick = () => ctx.go(tr.dataset.href));
}
