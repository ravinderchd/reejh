import { get, post } from '../api.js';
import { esc, fmt, busy, toast, stagger, skeleton, empty, $$ } from '../ui.js';

export async function render(ctx) {
  ctx.title('Deleted items', 'Owner / Deleted items');
  ctx.view.innerHTML = skeleton(6);
  const d = await get('/trash');
  if (!ctx.alive()) return;
  const block = (title, type, rows, cell) => `<section class="panel"><div class="ph">${title} <small>${rows.length}</small></div>
    ${rows.length ? `<div class="tbl-wrap"><table><tbody>${rows.map(r => `<tr class="trash-row"><td>${cell(r)}</td>
      <td class="muted nowrap">Deleted ${fmt.dt(r.deleted_at)}</td>
      <td><button class="btn ghost sm" data-restore="${type}/${r.id}">↺ Restore</button></td></tr>`).join('')}</tbody></table></div>`
      : `<p class="muted">Nothing deleted.</p>`}</section>`;
  const total = d.leads.length + d.customers.length + d.materials.length;
  ctx.view.innerHTML = total ? `
    ${block('Orders', 'leads', d.leads, r => `<b>${esc(r.lead_no)}</b> · ${esc(r.customer_name)}`)}
    ${block('Customers', 'customers', d.customers, r => `<b>${esc(r.name)}</b> <span class="muted">${esc(fmt.phone(r.phone) || '')}</span>`)}
    ${block('Stock items', 'materials', d.materials, r => `<b>${esc(r.name)}</b>${r.color ? ' · ' + esc(r.color) : ''} <span class="chip">${r.kind === 'lace' ? 'Lace' : 'Fabric'}</span>`)}`
    : `<section class="panel">${empty('Nothing has been deleted', ' Deleted orders, customers and stock items appear here and can be restored.')}</section>`;
  stagger(ctx.view, 'tbody tr');
  $$('[data-restore]', ctx.view).forEach(b => b.onclick = async () => {
    try { await busy(b, () => post(`/${b.dataset.restore}/restore`)); toast('Restored ✦'); ctx.changed(); ctx.reload(); } catch { /* shown */ }
  });
}
