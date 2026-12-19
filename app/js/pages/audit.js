import { get, qs } from '../api.js';
import { esc, fmt, stagger, skeleton, empty, pager, debounce, $ } from '../ui.js';

const ENTITIES = { '': 'Everything', lead: 'Orders', customer: 'Customers', material: 'Stock items', material_category: 'Stock categories', user: 'Users', role: 'Roles', settings: 'Settings', category: 'Categories', measurement_field: 'Fields', auth: 'Sign-ins' };
const ACT = { create: 'green', update: '', delete: 'red', restore: 'gold', login: '', void: 'amber' };

export async function render(ctx) {
  ctx.title('Audit log', 'Owner / Audit log');
  const q = ctx.query.get('q') || '', entity = ctx.query.get('entity') || '', page = +(ctx.query.get('page') || 1);
  ctx.view.innerHTML = skeleton(8);
  const d = await get('/audit' + qs({ q, entity, page }));
  if (!ctx.alive()) return;
  const go = (p) => ctx.go('#/audit' + qs({ q, entity, ...p }));
  const link = (r) => {
    if (r.entity === 'lead' && r.entity_id) return `<a href="#/leads/${r.entity_id}">${esc(r.lead_no || 'Order #' + r.entity_id)}</a>`;
    if (r.entity === 'customer' && r.entity_id) return `<a href="#/customers/${r.entity_id}">Customer #${r.entity_id}</a>`;
    return esc(ENTITIES[r.entity] || r.entity);
  };
  ctx.view.innerHTML = `<section class="panel">
    <div class="ph">Audit log <small>${d.total} event(s)</small><span class="spacer"></span>
      <div class="row"><input class="inp" placeholder="Search what happened…" value="${esc(q)}" data-q style="width:220px">
        <select class="inp" data-entity style="width:auto">${Object.entries(ENTITIES).map(([k, l]) => `<option value="${k}" ${k === entity ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    ${d.rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>What happened</th></tr></thead><tbody>
      ${d.rows.map(r => `<tr><td class="nowrap muted">${fmt.dt(r.created_at)}</td><td>${esc(r.user_name || 'System')}</td>
        <td><span class="chip ${ACT[r.action] ?? ''}">${esc(r.action)}</span></td><td class="nowrap">${link(r)}</td><td>${esc(r.summary || '')}</td></tr>`).join('')}
      </tbody></table></div>${pager(d.page, d.per, d.total, (p) => go({ page: p }))}` : empty('Nothing found', q || entity ? ' Try a different search.' : '')}
  </section>`;
  stagger(ctx.view, 'tbody tr');
  const qi = $('[data-q]');
  qi.oninput = debounce(() => go({ q: qi.value.trim(), page: '' }), 450);
  if (q) { qi.focus(); qi.setSelectionRange(q.length, q.length); }
  $('[data-entity]').onchange = (e) => go({ entity: e.target.value, page: '' });
}
