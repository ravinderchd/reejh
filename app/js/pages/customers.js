import { get, post, put, qs } from '../api.js';
import { can } from '../store.js';
import { esc, fmt, modal, busy, toast, stagger, skeleton, empty, pager, debounce, $, $$ } from '../ui.js';

export async function render(ctx) {
  ctx.title('Customers');
  const q = ctx.query.get('q') || '', page = +(ctx.query.get('page') || 1);
  ctx.view.innerHTML = `<section class="panel">
    <div class="ph">Customers <small id="ccount">…</small>
      ${can('customers.create') ? '<button class="btn sm" data-new>＋ New customer</button>' : ''}</div>
    <input class="inp" style="max-width:360px;margin-bottom:14px" placeholder="Search name, phone or city…" value="${esc(q)}" data-q>
    <div id="ct">${skeleton(5)}</div></section>`;
  const qi = $('[data-q]');
  qi.oninput = debounce(() => ctx.go('#/customers' + qs({ q: qi.value.trim() })), 400);
  if (q) { qi.focus(); qi.setSelectionRange(q.length, q.length); }
  $('[data-new]')?.addEventListener('click', () => customerModal(ctx));

  const d = await get('/customers' + qs({ q, page, per: 30 }));
  if (!ctx.alive()) return;
  $('#ccount').textContent = `${d.total} customer${d.total === 1 ? '' : 's'}`;
  $('#ct').innerHTML = d.rows.length ? `<div class="tbl-wrap"><table>
    <thead><tr><th>Name</th><th>Phone</th><th class="hide-m">City</th><th class="num">Orders</th><th class="hide-m">Last order</th></tr></thead>
    <tbody>${d.rows.map(c => `<tr class="click" data-href="#/customers/${c.id}">
      <td><b>${esc(c.name)}</b>${+c.open_orders ? ` <span class="chip rose">${c.open_orders} open</span>` : ''}</td>
      <td class="nowrap">${esc(fmt.phone(c.phone))}</td><td class="hide-m">${esc(c.city || '—')}</td>
      <td class="num">${c.orders}</td><td class="hide-m muted">${c.last_order ? fmt.date(c.last_order) : '—'}</td></tr>`).join('')}</tbody></table></div>
    ${pager(d.page, d.per, d.total, p => ctx.go('#/customers' + qs({ q, page: p })))}`
    : empty(q ? 'No customers match' : 'No customers yet', q ? ' Try a different name or number.' : ' Customers are added when you create a lead.');
  stagger(ctx.view, 'tbody tr');
  $$('[data-href]', ctx.view).forEach(tr => tr.onclick = () => ctx.go(tr.dataset.href));
}

export function customerModal(ctx, c = null, onSaved) {
  const F = [['name', 'Name', true], ['phone', 'Phone', true, 'tel'], ['alt_phone', 'Alternate phone', false, 'tel'], ['email', 'Email', false, 'email'], ['city', 'City']];
  modal({
    title: c ? 'Edit customer' : 'New customer',
    body: `<form class="form" id="cf"><div class="fgrid">${F.map(([k, l, req, type]) => `<div class="fld"><label>${l}${req ? ' <span class="req">*</span>' : ''}</label>
        <input class="inp" name="${k}" ${type ? `type="${type}" inputmode="${type}"` : ''} value="${esc(c?.[k] ?? '')}"></div>`).join('')}</div>
      <div class="fld"><label>Address</label><textarea class="inp" name="address" rows="2">${esc(c?.address ?? '')}</textarea></div>
      <div class="fld"><label>Notes</label><textarea class="inp" name="notes" rows="2">${esc(c?.notes ?? '')}</textarea></div>
      ${c?.leads?.length ? `<div class="cust-orders"><span class="lb">Measurements, colours &amp; design are saved on each order — edit them there</span>
        ${c.leads.map(l => `<a class="cust-order" href="#/leads/${l.id}/edit" data-close-go><b>${esc(l.lead_no)}</b><span>${esc(l.category || '')}${l.status ? ' · ' + esc(String(l.status).replace('_', ' ')) : ''}</span><em>Edit all details ✎</em></a>`).join('')}</div>` : ''}</form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
    onMount: (el, close) => {
      $$('[data-close-go]', el).forEach(a => a.addEventListener('click', () => close()));
      $('[data-save]', el).onclick = async (e) => {
        const body = Object.fromEntries(new FormData($('#cf', el)));
        try {
          const saved = await busy(e.currentTarget, () => c ? put('/customers/' + c.id, body) : post('/customers', body));
          close(); toast('Customer saved');
          if (onSaved) onSaved(saved); else ctx.go('#/customers/' + saved.id);
        } catch (err) {
          if (err.data?.customer_id) {
            const go = document.createElement('a'); go.href = '#/customers/' + err.data.customer_id; go.textContent = ' Open existing customer →'; go.className = 'link';
            $('#cf', el).prepend(go); go.onclick = () => close();
          }
        }
      };
    },
  });
}
