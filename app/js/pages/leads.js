import { get, qs } from '../api.js';
import { store, can } from '../store.js';
import { esc, fmt, deliveryChip, statusChip, stageDots, stagger, skeleton, empty, pager, debounce, downloadCsv, $, $$, toastErr } from '../ui.js';

const STATUSES = [['open', 'All open'], ['enquiry', 'Enquiry'], ['confirmed', 'Confirmed'], ['in_production', 'In production'],
  ['ready', 'Ready'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['all', 'Everything']];
const DELIVERY = [['', 'Any date'], ['today', 'Today'], ['week', 'This week'], ['soon', 'Due soon'], ['overdue', 'Overdue']];

export async function render(ctx) {
  ctx.title('Leads');
  const m = store.meta;
  const f = Object.fromEntries(['status', 'collection', 'delivery', 'stage', 'category', 'assigned', 'q', 'sort', 'page'].map(k => [k, ctx.query.get(k) || '']));
  if (!f.status) f.status = 'open';
  const money = can('leads.view_amount');
  const chips = [...STATUSES, ...(money ? [['due', 'Payment due'], ['closed', 'Closed ✓']] : [])];

  const setQ = (patch) => {
    const n = { ...f, ...patch };
    if (!('page' in patch)) n.page = '';
    if (n.status === 'open') n.status = '';
    ctx.go('#/leads' + qs(n));
  };

  ctx.view.innerHTML = `
  <section class="panel">
    <div class="ph">Leads <small id="lcount">…</small>
      <span class="row">
        <button class="btn ghost sm" data-export>Export</button>
        ${can('leads.create') ? '<a class="btn sm" href="#/leads/new">＋ New lead</a>' : ''}
      </span></div>
    <div class="filters status-chips" style="margin-bottom:10px">${chips.map(([v, l]) => `<button class="fchip ${f.status === v ? 'on' : ''} ${v === 'due' || v === 'closed' ? 'owner' : ''}" data-status="${v}">${l} <small class="fcount" data-n="${v}"></small></button>`).join('')}</div>
    <div class="filters" style="margin-bottom:14px">
      <div class="seg">${[['', 'All'], ['adult', 'Adult'], ['kids', 'Kids']].map(([v, l]) => `<button class="${f.collection === v ? 'on' : ''}" data-coll="${v}">${l}</button>`).join('')}</div>
      <select class="inp" style="width:auto" data-f="delivery">${DELIVERY.map(([v, l]) => `<option value="${v}" ${f.delivery === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="inp" style="width:auto" data-f="stage"><option value="">Any stage</option>${m.stages.map(s => `<option value="${s.id}" ${+f.stage === +s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <select class="inp" style="width:auto" data-f="category"><option value="">Any category</option>${m.collections.map(co => `<optgroup label="${esc(co.name)}">${m.categories.filter(c => +c.collection_id === +co.id).map(c => `<option value="${c.id}" ${+f.category === +c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select>
      <select class="inp" style="width:auto" data-f="assigned"><option value="">Anyone</option><option value="none" ${f.assigned === 'none' ? 'selected' : ''}>Not assigned</option>${m.assignees.map(u => `<option value="${u.id}" ${+f.assigned === +u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
      <input class="inp" style="width:220px" placeholder="Filter by LS, name, phone…" value="${esc(f.q)}" data-q>
      <select class="inp" style="width:auto" data-f="sort">${[['', 'By delivery date'], ['newest', 'Newest first'], ['lead', 'By LS number']].map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div id="lt">${skeleton(5)}</div>
  </section>`;

  $$('[data-status]', ctx.view).forEach(b => b.onclick = () => setQ({ status: b.dataset.status }));
  $$('[data-coll]', ctx.view).forEach(b => b.onclick = () => setQ({ collection: b.dataset.coll }));
  $$('[data-f]', ctx.view).forEach(s => s.onchange = () => setQ({ [s.dataset.f]: s.value }));
  $('[data-q]', ctx.view).oninput = debounce(e => setQ({ q: e.target.value.trim() }), 450);
  if (f.q) { const qi = $('[data-q]', ctx.view); qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }

  const params = { ...f, status: f.status, per: 25 };
  const d = await get('/leads' + qs(params));
  if (!ctx.alive()) return;
  $('#lcount').textContent = `${d.total} found`;
  for (const [k, n] of Object.entries(d.counts || {})) { const el = $(`[data-n="${k}"]`, ctx.view); if (el) el.textContent = n; }
  const bal = (l) => l.balance == null ? '<span class="muted">—</span>'
    : +l.balance > 0 ? `<b style="color:var(--red)">${fmt.money(l.balance)}</b>${l.closed_at ? ' <span class="chip">closed</span>' : ''}`
    : '<span class="chip green">Paid ✓</span>';
  const lt = $('#lt');

  if (!d.rows.length) {
    lt.innerHTML = empty('No leads here', ' Try another filter.', can('leads.create') ? '<a class="btn" href="#/leads/new">＋ New lead</a>' : '');
    return;
  }
  lt.innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>LS no.</th><th>Customer</th><th>Category</th><th>Delivery</th><th>Stage</th><th class="hide-m">Status</th>${money ? '<th class="num">Balance</th>' : ''}<th class="hide-m">Assigned</th></tr></thead>
    <tbody>${d.rows.map(l => `<tr class="click" data-href="#/leads/${l.id}">
      <td class="ls">${esc(l.lead_no)}</td>
      <td>${esc(l.customer_name)}${l.collection === 'kids' ? ' <span class="chip">Kids</span>' : ''}<span class="sub-line">${esc(fmt.phone(l.customer_phone))}${l.customer_city ? ' · ' + esc(l.customer_city) : ''}</span></td>
      <td>${esc(l.category)}${l.custom_type ? ` · <i>${esc(l.custom_type)}</i>` : ''}</td>
      <td>${deliveryChip(l.delivery_date, l.status, l.days_to_delivery === null ? null : +l.days_to_delivery)}</td>
      <td class="nowrap">${stageDots(l.stage_sort, m.stages.length, l.status)}${['shipped', 'delivered'].includes(l.status) ? 'Done' : esc(l.stage_name || '')}</td>
      <td class="hide-m">${statusChip(l.status)}${l.closed_at ? ' <span class="chip green" title="Payments closed">Closed ✓</span>' : ''}</td>
      ${money ? `<td class="num nowrap">${bal(l)}</td>` : ''}
      <td class="hide-m">${esc(l.assigned_name || '—')}</td></tr>`).join('')}</tbody></table></div>
    ${pager(d.page, d.per, d.total, (p) => setQ({ page: p }))}`;
  stagger(lt, 'tbody tr');
  $$('[data-href]', lt).forEach(tr => tr.onclick = () => ctx.go(tr.dataset.href));

  $('[data-export]', ctx.view).onclick = async () => {
    try {
      const all = await get('/leads' + qs({ ...params, per: 200, page: 1 }));
      downloadCsv(`leads-${fmt.today()}.csv`, [
        ['LS no', 'Customer', 'Phone', 'City', 'Collection', 'Category', 'Type', 'Order date', 'Delivery', 'Stage', 'Status', 'Assigned', ...(money ? ['Price', 'Paid', 'Balance', 'Closed'] : [])],
        ...all.rows.map(l => [l.lead_no, l.customer_name, l.customer_phone, l.customer_city, l.collection, l.category, l.custom_type,
          l.order_date, l.delivery_date, l.stage_name, l.status, l.assigned_name,
          ...(money ? [l.total_amount ?? '', l.paid ?? '', l.balance ?? '', l.closed_at ? 'yes' : ''] : [])]),
      ]);
    } catch (e) { toastErr(e); }
  };
}
