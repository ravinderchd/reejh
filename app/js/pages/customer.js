import { get, post, del } from '../api.js';
import { can, store } from '../store.js';
import { esc, fmt, icon, toast, toastErr, busy, confirmBox, statusChip, deliveryChip, stagger, skeleton, empty, colorFor, $, $$ } from '../ui.js';
import { customerModal } from './customers.js';

export async function render(ctx) {
  const id = +ctx.params[0];
  ctx.view.innerHTML = skeleton(3) + skeleton(5);
  let c = await get('/customers/' + id);
  if (!ctx.alive()) return;

  const draw = async () => {
    ctx.title(c.name, 'Customers / ' + c.name);
    const latest = c.leads[0] ? await get('/leads/' + c.leads[0].id).catch(() => null) : null;
    if (!ctx.alive()) return;
    const fieldsWithVal = latest ? store.meta.fields.filter(f => latest.measurements[f.id] !== undefined && f.input_type !== 'longtext').slice(0, 12) : [];

    ctx.view.innerHTML = `
    <section class="band">
      <div class="row cust-head" style="gap:18px;position:relative">
        <div class="avatar" style="width:64px;height:64px;font-size:30px">${esc(c.name[0]?.toUpperCase() || '?')}</div>
        <div class="cust-name" style="flex:1;min-width:0"><div class="eyebrow">Customer</div><h1 style="font-size:36px">${esc(c.name)}</h1>
          <div class="sub"><a href="tel:${esc(c.phone)}" style="color:#fff">${icon('phone', 'ic')} ${esc(fmt.phone(c.phone))}</a>
            · <a href="https://wa.me/91${esc(c.phone)}" target="_blank" rel="noopener" style="color:#fff">WhatsApp</a>
            ${c.alt_phone ? ' · ' + esc(fmt.phone(c.alt_phone)) : ''}${c.city ? ' · ' + esc(c.city) : ''}${c.email ? ' · ' + esc(c.email) : ''}</div></div>
        <div class="row cust-acts">
          ${can('leads.create') ? `<a class="pill solid" href="#/leads/new?customer=${c.id}"><span class="lbl">New lead</span><span class="dot">＋</span></a>` : ''}
          ${can('customers.update') ? `<button class="pill" style="background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.5)" data-edit><span class="lbl">Edit</span><span class="dot">✎</span></button>` : ''}
        </div>
      </div>
      <div class="stats">
        <div class="stat"><b data-count="${c.leads.length}">0</b><span>Orders</span></div>
        <div class="stat"><b data-count="${c.leads.filter(l => !['shipped', 'delivered', 'cancelled'].includes(l.status)).length}">0</b><span>Open</span></div>
        <div class="stat"><b style="font-size:22px;padding-top:6px">${c.leads.length ? fmt.date(c.leads[c.leads.length - 1].created_at) : '—'}</b><span>Customer since</span></div>
      </div>
    </section>
    ${c.deleted_at ? `<div class="panel" style="background:#fbe9e7"><b style="color:var(--red)">This customer was deleted.</b> ${can('records.restore') ? '<button class="btn sm" data-restore>Restore</button>' : ''}</div>` : ''}

    <div class="g2">
      <section class="panel"><h3>Order history <small>${c.leads.length} order(s)</small></h3>
        ${c.leads.length ? `<div class="tbl-wrap"><table><thead><tr><th>LS no.</th><th>Category</th><th>Delivery</th><th>Status</th><th></th></tr></thead><tbody>
          ${c.leads.map(l => `<tr class="click" data-href="#/leads/${l.id}">
            <td class="ls">${esc(l.lead_no)}</td><td>${l.collection === 'kids' ? '<span class="chip">Kids</span> ' : ''}${esc(l.category)}${l.custom_type ? ' · ' + esc(l.custom_type) : ''}<span class="sub-line">${fmt.date(l.created_at)}</span></td>
            <td>${deliveryChip(l.delivery_date, l.status)}</td><td>${statusChip(l.status)}</td>
            <td style="text-align:right">${can('leads.reuse') ? `<button class="btn ghost sm" data-reuse="${l.id}" title="Create a new lead from this order">↺ Reuse</button>` : ''}</td></tr>`).join('')}
          </tbody></table></div>` : empty('No orders yet', '', can('leads.create') ? `<a class="btn" href="#/leads/new?customer=${c.id}">＋ Create lead</a>` : '')}
      </section>
      <section class="panel"><h3>Latest measurements ${latest ? `<a class="link" href="#/leads/${latest.id}?tab=meas">${esc(latest.lead_no)} →</a>` : ''}</h3>
        ${fieldsWithVal.length ? `<div class="mgrid" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">${fieldsWithVal.map(f => `<div class="mf"><label>${esc(f.label)}</label>
          <b style="font-size:18px">${f.input_type === 'yesno' ? (latest.measurements[f.id] === 'yes' ? '✓' : '✕') : esc(latest.measurements[f.id])}</b></div>`).join('')}</div>` : '<p class="muted">No measurements recorded yet.</p>'}
        ${latest?.colors?.length ? `<div class="colors" style="margin-top:14px">${latest.colors.map(x => `<div class="col"><i style="background:${colorFor(x.color_code?.startsWith('#') && x.color_code.length > 3 ? x.color_code : x.color_name)}"></i>${esc(x.color_name || x.description || '')}</div>`).join('')}</div>` : ''}
        ${c.address || c.notes ? `<div style="margin-top:16px">${c.address ? `<div class="eyebrow">Address</div><div class="spec" style="margin:4px 0 10px">${esc(c.address)}</div>` : ''}${c.notes ? `<div class="eyebrow">Notes</div><div class="spec" style="margin-top:4px">${esc(c.notes)}</div>` : ''}</div>` : ''}
        ${can('customers.delete') && !c.deleted_at ? '<div style="margin-top:18px;text-align:right"><button class="btn danger sm" data-delete>Delete customer</button></div>' : ''}
      </section>
    </div>`;
    $$('.sub .ic').forEach(s => s.setAttribute('style', 'width:14px;height:14px;stroke:#fff;fill:none;stroke-width:1.8;vertical-align:-2px'));
    stagger(ctx.view, '.panel, tbody tr, .mf');
    import('../ui.js').then(u => u.animate(ctx.view));
    $$('[data-href]').forEach(tr => tr.onclick = (e) => { if (!e.target.closest('[data-reuse]')) ctx.go(tr.dataset.href); });
    $('[data-edit]')?.addEventListener('click', () => customerModal(ctx, c, (saved) => { c = saved; draw(); }));
    $$('[data-reuse]').forEach(b => b.onclick = async (e) => {
      e.stopPropagation();
      try { const n = await busy(b, () => post(`/leads/${b.dataset.reuse}/reuse`)); toast(`${n.lead_no} created`); ctx.changed(); ctx.go(`#/leads/${n.id}/edit`); } catch { /* shown */ }
    });
    $('[data-delete]')?.addEventListener('click', async () => {
      if (!(await confirmBox(`Delete ${c.name}? The Owner can restore it from Deleted Items.`, { ok: 'Delete', danger: true }))) return;
      try { await del('/customers/' + c.id); toast('Customer deleted'); ctx.go('#/customers'); } catch (e) { toastErr(e); }
    });
    $('[data-restore]')?.addEventListener('click', async () => { try { c = await post(`/customers/${c.id}/restore`); toast('Restored'); draw(); } catch (e) { toastErr(e); } });
  };
  await draw();
}
