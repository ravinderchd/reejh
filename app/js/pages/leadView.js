import { get, post, put, del, api, blobUrl } from '../api.js';
import { store, can, meta } from '../store.js';
import { esc, fmt, icon, toast, toastErr, busy, modal, confirmBox, deliveryChip, statusChip, colorFor, skeleton, empty, stagger, $, $$ } from '../ui.js';
import { PHOTO_KINDS, uploadPhotos, maxUploadMb } from '../upload.js';

const SECTIONS = [['shirt', 'Shirt'], ['bottom', 'Bottom'], ['dupatta', 'Dupatta'], ['other', 'Other']];
const PIECE = { overall: 'Overall', shirt: 'Shirt', bottom: 'Bottom', dupatta: 'Dupatta', contrast: 'Contrast', other: 'Other' };
const DESIGN = { outfit_description: 'Outfit design', neck_design: 'Neck design', sleeve_design: 'Sleeve design', bottom_style: 'Bottom style',
  dupatta_details: 'Dupatta details', embroidery_details: 'Embroidery / work', lace_details: 'Lace details', fabric_specs: 'Fabric specifications',
  stitching_instructions: 'Stitching instructions', additional_customization: 'Additional customisation' };
const LM_STATUS = { planned: ['Planned', ''], reserved: ['Reserved', 'gold'], used: ['Used', 'rose'], returned: ['Returned', 'green'], cancelled: ['Released', ''] };

let tab = 'order';
let upKind = 'design';
const urls = new Map();   // attachment id → blob URL, kept while the app is open

export async function render(ctx) {
  const id = +ctx.params[0];
  ctx.view.innerHTML = skeleton(3) + skeleton(6);
  let L = await get('/leads/' + id);
  if (!ctx.alive()) return;
  tab = ctx.query.get('tab') || tab;

  const draw = () => {
    ctx.title(L.lead_no, 'Leads / ' + L.lead_no);
    const closed = ['cancelled', 'delivered'].includes(L.status);
    const cur = L.stages.find(s => !['done', 'skipped'].includes(s.status));
    const lastDone = [...L.stages].reverse().find(s => ['done', 'skipped'].includes(s.status));
    const canUndo = can('leads.undo_stage') && L.can.update && !L.deleted_at;
    const stitched = L.stages.find(s => /stitch/i.test(s.code || s.name));
    const finishedDue = L.can.update && !L.deleted_at && L.status !== 'cancelled' && (['shipped', 'delivered'].includes(L.status) || (stitched && ['done', 'skipped'].includes(stitched.status)));
    const hasFinished = L.attachments.some(a => a.kind === 'finished');
    const counts = { meas: Object.keys(L.measurements).length, colors: L.colors.length, materials: L.materials.length, photos: L.attachments.length, final: L.attachments.filter(a => ['design', 'fabric', 'lace', 'finished'].includes(a.kind)).length };

    ctx.view.innerHTML = `
    ${L.deleted_at ? `<div class="panel" style="background:#fbe9e7;border-color:#f3c2bb"><b style="color:var(--red)">This lead was deleted on ${fmt.dt(L.deleted_at)}.</b> ${can('records.restore') ? '<button class="btn sm" data-restore>Restore</button>' : ''}</div>` : ''}
    <section class="panel">
      <div class="lead-head">
        <div><div class="eyebrow">Lead</div><div class="no">${esc(L.lead_no)}</div></div>
        <div class="who"><b><a href="#/customers/${L.customer_id}" style="color:inherit">${esc(L.customer_name)}</a></b>
          <span><a href="tel:${esc(L.customer_phone)}">${esc(fmt.phone(L.customer_phone))}</a>${L.customer_city ? ' · ' + esc(L.customer_city) : ''}
          · ${L.collection === 'kids' ? 'Kids' : 'Adult'} · ${esc(L.category)}${L.custom_type ? ' · <i>' + esc(L.custom_type) + '</i>' : ''}</span></div>
        <div><div class="eyebrow">Delivery</div>${deliveryChip(L.delivery_date, L.status, L.days_to_delivery === null ? null : +L.days_to_delivery)}</div>
        <div><div class="eyebrow">Status</div>${statusChip(L.status)}${L.closed_at ? ' <span class="chip green" title="Closed after the final payment">Closed ✓</span>' : ''}${waitingChip()}</div>
        <div class="r">
          ${!L.can.assign && L.assigned_name ? `<span class="chip" title="Assigned to">👤 ${esc(L.assigned_name)}</span>` : ''}
          ${L.can.assign && !L.deleted_at ? `<button class="btn ghost sm assign-btn ${L.assigned_to ? '' : 'none'}" data-assign title="Who works on this order">👤 ${L.assigned_to ? esc(L.assigned_name) : 'Assign'}</button>` : ''}
          ${L.can.reuse && !L.deleted_at ? `<button class="btn ghost sm" data-reuse>${icon('reuse')} Reuse</button>` : ''}
          ${L.can.print ? `<a class="btn ghost sm" href="#/print/lead/${L.id}">${icon('print')} Print</a>` : ''}
          ${L.can.update && !L.deleted_at ? `<a class="btn sm" href="#/leads/${L.id}/edit">${icon('edit')} Edit</a>` : ''}
          ${L.can.update && !L.deleted_at ? `<button class="btn plain sm" data-more title="More">${icon('more')}</button>` : ''}
        </div>
      </div>
      ${L.copied_from_lead_no ? `<p class="hint" style="margin-top:8px">Copied from <a href="#/leads/${L.copied_from_lead_id}">${esc(L.copied_from_lead_no)}</a></p>` : ''}
    </section>

    <section class="panel">
      <h3>Production <small>${closed ? esc(L.status) : 'tap a stage to update'}</small> ${ckSummary()}</h3>
      <div class="tracker">${L.stages.map((s, i) => `
        <div class="st ${s.status === 'done' ? 'done' : s.status === 'skipped' ? 'skipped' : ''} ${cur && +cur.stage_id === +s.stage_id && !closed ? 'now' : ''} ${s.status === 'in_progress' ? 'prog' : ''}" data-stage="${s.stage_id}">
          <div class="c">${s.status === 'done' ? '✓' : s.status === 'skipped' ? '–' : i + 1}</div>${esc(s.name)}
          <small>${s.status === 'done' ? fmt.short(s.completed_at) : s.status === 'in_progress' ? 'in progress' : s.status === 'skipped' ? 'skipped' : ''}${s.tracking_no ? '<br>' + esc(s.tracking_no) : ''}</small></div>`).join('')}
        ${'payments' in L ? `<div class="st pay ${L.closed_at ? 'done' : ''} ${!L.closed_at && !cur && L.status !== 'cancelled' ? 'now' : ''}" data-paystep title="Payment">
          <div class="c">${L.closed_at ? '✓' : '₹'}</div>Payment
          <small>${L.closed_at ? 'closed' : L.balance > 0 ? fmt.money(L.balance) + ' due' : L.total_amount != null && +L.paid ? 'paid' : ''}</small></div>` : ''}
      </div>
      ${L.can.update && !closed && !L.deleted_at ? `<div style="text-align:center;margin-top:10px" class="row" >
        <span class="spacer"></span>
        ${cur ? `<button class="btn gold" data-next="${cur.stage_id}">Mark “${esc(cur.name)}” done ✓</button>` : ''}
        ${!cur && L.status === 'shipped' ? `<button class="btn gold" data-delivered>Mark delivered ✓</button>` : ''}
        ${canUndo && lastDone ? `<button class="btn ghost" data-undo="${lastDone.stage_id}" title="Clicked by mistake? Take this stage back">↶ Undo “${esc(lastDone.name)}”</button>` : ''}
        ${L.status === 'enquiry' ? `<button class="btn ghost" data-confirm>Confirm order</button>` : ''}
        ${finishedDue ? `<label class="btn ghost" data-finup>${icon('upload')} ${hasFinished ? 'Add another finished look' : 'Upload finished look'}<input type="file" accept="image/*" multiple hidden></label>` : ''}
        <span class="spacer"></span></div>` : ''}
      ${L.status === 'cancelled' && L.can.update ? `<div style="text-align:center;margin-top:10px"><button class="btn ghost" data-reopen>Reopen order</button></div>` : ''}
      ${closed && finishedDue ? `<div style="text-align:center;margin-top:10px"><label class="btn ghost" data-finup>${icon('upload')} ${hasFinished ? 'Add another finished look' : 'Upload finished look'}<input type="file" accept="image/*" multiple hidden></label></div>` : ''}
    </section>
    ${payPanel()}

    <section class="panel">
      <div class="tabs" id="vtabs">
        ${[['order', 'Order'], ['meas', 'Measurements', counts.meas], ['colors', 'Colours', counts.colors], ['materials', 'Fabric & Lace', counts.materials],
           ['design', 'Design', counts.final], ['photos', 'Photos', counts.photos], ['history', 'History']]
          .map(([k, l, n]) => `<span class="tab ${tab === k ? 'on' : ''}" data-tab="${k}">${l}${n ? `<span class="n">${n}</span>` : ''}</span>`).join('')}
      </div>
      <div id="tabbody"></div>
    </section>`;

    $$('#vtabs .tab').forEach(t => t.onclick = () => { tab = t.dataset.tab; $$('#vtabs .tab').forEach(x => x.classList.toggle('on', x === t)); drawTab(); });
    drawTab();
    bind();
  };

  // "stuck" marker: no step moved for N hours (same rule as the bell and the email)
  const waitingChip = () => {
    if (!['confirmed', 'in_production', 'ready'].includes(L.status) || L.deleted_at) return '';
    const t = (s) => (s ? new Date(String(s).replace(' ', 'T')).getTime() : 0);
    const moves = L.stages.filter(s => s.status !== 'pending').map(s => t(s.completed_at || s.started_at || s.updated_at));
    const since = moves.length ? Math.max(...moves) : Math.max(t(L.created_at), t(L.order_date));
    const h = Math.floor((Date.now() - since) / 3600000), lim = +meta.setting('stage_alert_hours', '24') || 24;
    if (!since || h < lim) return '';
    const cur = L.stages.find(s => !['done', 'skipped'].includes(s.status));
    return ` <span class="chip red" title="No step has moved for ${lim}+ hours">⏱ ${cur ? esc(cur.name) + ' · ' : ''}waiting ${h < 48 ? h + ' h' : Math.floor(h / 24) + ' days'}</span>`;
  };
  const refresh = (next, msg) => { L = next; if (msg) toast(msg); ctx.changed(); draw(); };

  // ---------------------------------------------------------------- payment (owner)
  const PAY_KIND = { advance: ['Advance', 'gold'], part: ['Part payment', ''], final: ['Final payment', 'green'] };
  const payBy = (m) => (m === 'cash' ? 'Cash' : m === 'online' ? 'Online' : 'Online · ' + ({ upi: 'UPI', card: 'Card', bank: 'Bank' }[m] || m));
  const payPanel = () => {
    if (!('payments' in L)) return '';
    const total = L.total_amount == null ? null : +L.total_amount;
    const bal = L.balance == null ? null : +L.balance;
    const editable = !L.deleted_at && !L.closed_at && L.status !== 'cancelled';
    return `<section class="panel pay-panel" id="paypanel">
      <h3>₹ Payment <small>${L.closed_at ? `closed on ${fmt.date(L.closed_at)}${L.closed_by_name ? ' · ' + esc(L.closed_by_name) : ''}` : 'visible to the owner only'}</small></h3>
      <div class="pay-sum">
        <div><span>Price</span><b>${fmt.money(total)}</b></div>
        <div><span>Advance</span><b>${fmt.money(+L.advance || 0)}</b></div>
        <div><span>Received</span><b>${fmt.money(+L.paid || 0)}</b></div>
        <div class="bal ${bal > 0 ? 'due' : bal === null ? '' : 'ok'}"><span>Balance</span><b>${bal === null ? '—' : bal > 0 ? fmt.money(bal) : bal === 0 ? 'Paid ✓' : fmt.money(bal)}</b></div>
      </div>
      ${total === null ? `<p class="hint" style="margin:-4px 0 10px">Add the order amount (Edit → Order) to see the balance.</p>` : ''}
      ${L.payments.length ? `<div class="tbl-wrap"><table class="pay-tbl"><thead><tr><th>Date</th><th>Type</th><th>Paid by</th><th>Note</th><th class="num">Amount</th>${editable ? '<th></th>' : ''}</tr></thead><tbody>
        ${L.payments.map(p => `<tr><td class="nowrap">${fmt.date(p.paid_on)}</td><td><span class="chip ${PAY_KIND[p.kind]?.[1] || ''}">${PAY_KIND[p.kind]?.[0] || esc(p.kind)}</span></td>
          <td>${payBy(p.method)}${p.reference ? `<span class="sub-line">${esc(p.reference)}</span>` : ''}</td><td>${esc(p.note || '')}</td>
          <td class="num"><b>${fmt.money(p.amount)}</b></td>${editable ? `<td style="text-align:right"><button class="btn plain sm" data-paydel="${p.id}" title="Remove this payment">✕</button></td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No payment recorded yet.</p>'}
      <div class="row" style="margin-top:12px">
        <span class="spacer"></span>
        ${editable ? `<button class="btn ${bal > 0 ? 'gold' : 'ghost'}" data-payadd>＋ ${bal > 0 ? 'Add final / part payment' : 'Add payment'}</button>
          <button class="btn ${bal !== null && bal <= 0 ? 'gold' : 'ghost'}" data-payclose>Close lead ✓</button>` : ''}
        ${L.closed_at && !L.deleted_at ? `<button class="btn ghost" data-payopen>Reopen payments</button>` : ''}
      </div>
    </section>`;
  };

  const addPayment = () => {
    const bal = L.balance == null ? null : +L.balance;
    const md = modal({
      title: 'Payment received · ' + L.lead_no,
      body: `<form class="form" id="payf">
        <div class="pay-sum sm"><div><span>Price</span><b>${fmt.money(L.total_amount)}</b></div><div><span>Received</span><b>${fmt.money(+L.paid || 0)}</b></div>
          <div class="bal ${bal > 0 ? 'due' : 'ok'}"><span>Balance</span><b>${bal === null ? '—' : fmt.money(bal)}</b></div></div>
        <div class="fgrid">
          <div class="fld"><label>Amount received (₹) <span class="req">*</span></label><input class="inp" type="number" step="0.01" min="0" name="amount" inputmode="decimal" value="${bal > 0 ? bal : ''}"></div>
          <div class="fld"><label>Date</label><input class="inp" type="date" name="paid_on" value="${fmt.today()}" max="${fmt.today()}"></div>
          <div class="fld"><label>Paid by</label><div class="seg pay-seg" id="paym"><button type="button" data-m="cash" class="on">Cash</button><button type="button" data-m="online">Online</button></div></div>
          <div class="fld"><label>Reference <small class="muted">(UPI / txn no., optional)</small></label><input class="inp" name="reference" maxlength="100"></div>
        </div>
        <div class="fld"><label>Note</label><input class="inp" name="note" maxlength="255" placeholder="optional"></div>
        <p class="hint" id="payafter"></p>
        <label class="check"><input type="checkbox" name="close"> Final payment — close this lead${L.status !== 'delivered' ? ' and mark it delivered' : ''}</label>
        ${!['shipped', 'delivered'].includes(L.status) ? '<p class="hint">The order is still in production — leave this unticked to keep working on it.</p>' : ''}
      </form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save payment</button>`,
      onMount: (el, close) => {
        const f = $('#payf', el);
        let method = 'cash';
        $$('#paym button', el).forEach(b => b.onclick = () => { method = b.dataset.m; $$('#paym button', el).forEach(x => x.classList.toggle('on', x === b)); });
        const upd = () => {
          const a = +f.amount.value || 0;
          if (bal === null) { $('#payafter', el).textContent = ''; return; }
          const left = Math.round((bal - a) * 100) / 100;
          $('#payafter', el).innerHTML = a ? (left > 0 ? `Balance after this: <b>${fmt.money(left)}</b>` : left === 0 ? '<b style="color:var(--sage)">This clears the balance ✓</b>' : `<b style="color:var(--red)">${fmt.money(-left)} more than the balance</b>`) : '';
          // only offer to close automatically once the outfit has gone out; a customer paying in full early keeps the order open
          f.close.checked = a > 0 && left <= 0 && ['shipped', 'delivered'].includes(L.status);
        };
        f.amount.addEventListener('input', upd); upd();
        $('[data-save]', el).onclick = async (e) => {
          const v = Object.fromEntries(new FormData(f));
          const a = +v.amount || 0;
          const closing = f.close.checked;
          const body = { amount: v.amount, paid_on: v.paid_on, method, reference: v.reference, note: v.note, close: closing,
            kind: bal !== null && a >= bal ? 'final' : closing ? 'final' : 'part' };
          try { const next = await busy(e.currentTarget, () => post(`/leads/${L.id}/payments`, body)); close(); refresh(next, closing ? `Payment saved · ${L.lead_no} closed ✦` : 'Payment saved ✦'); } catch { /* shown */ }
        };
      },
    });
  };

  const closeLead = async (btn) => {
    const bal = L.balance == null ? 0 : +L.balance;
    const msg = `Close ${L.lead_no}? Received ${fmt.money(+L.paid || 0)}${bal > 0 ? ` — ${fmt.money(bal)} is still unpaid and will be left as not collected` : ' — fully paid'}.${L.status !== 'delivered' ? ' The order will also be marked delivered.' : ''}`;
    if (!(await confirmBox(msg, { ok: 'Close lead', danger: bal > 0 }))) return;
    try { refresh(await busy(btn, () => post(`/leads/${L.id}/close`, { closed: true })), `${L.lead_no} closed ✦`); } catch { /* shown */ }
  };

  // ---------------------------------------------------------------- tab bodies
  // ---------------------------------------------------------------- "Checked" ticks on notes, measurements and colours
  const checks = () => L.checks || [];
  const ckFor = (ref) => checks().find(c => (c.refs || []).includes(ref));
  const canTick = () => L.can.update && !L.deleted_at && L.status !== 'cancelled';
  const tick = (ref) => {
    const c = ckFor(ref);
    if (!c) return '';
    const who = c.checked ? `${c.by ? esc(c.by) + ' · ' : ''}${fmt.short(c.at)}` : `needed before ${esc(c.stage || 'the next stage')}`;
    return `<label class="ck-tick ${c.checked ? 'on' : ''}" title="${c.checked ? 'Checked by ' + esc(c.by || '—') + ' on ' + fmt.dt(c.at) : 'Tick after you have read this carefully'}">
      <input type="checkbox" data-ck="${esc(c.key)}" ${c.checked ? 'checked' : ''} ${canTick() ? '' : 'disabled'}>
      <span>${c.checked ? 'Checked' : 'Mark checked'}</span><small>${who}</small></label>`;
  };
  const ckSummary = () => {
    const all = checks(), n = all.filter(c => c.checked).length;
    if (!all.length) return '';
    return `<span class="ck-sum ${n === all.length ? 'ok' : ''}" id="cksum">☑ ${n} of ${all.length} notes checked</span>`;
  };
  const wireTicks = (box) => $$('[data-ck]', box).forEach(inp => inp.onchange = async () => {
    const on = inp.checked;
    inp.disabled = true;
    try {
      const r = await put(`/leads/${L.id}/checks`, { keys: [inp.dataset.ck], checked: on });
      L.checks = r.checks;
      drawTab();
      const sum = $('#cksum'); if (sum) sum.outerHTML = ckSummary();
    } catch (e) { inp.checked = !on; inp.disabled = false; }
  });

  const drawTab = () => {
    const box = $('#tabbody');
    if (tab === 'order') {
      const kv = (k, v) => `<div><span>${k}</span><b>${v || '—'}</b></div>`;
      box.innerHTML = `<div class="kv">
        ${kv('Customer', `<a href="#/customers/${L.customer_id}">${esc(L.customer_name)}</a>`)}
        ${kv('Phone', `<a href="tel:${esc(L.customer_phone)}">${esc(fmt.phone(L.customer_phone))}</a>${L.customer_alt_phone ? ' / ' + esc(fmt.phone(L.customer_alt_phone)) : ''}`)}
        ${kv('Collection', L.collection === 'kids' ? 'Kids' : 'Adult')}
        ${kv('Category', esc(L.category) + (L.custom_type ? ' · ' + esc(L.custom_type) : ''))}
        ${kv('Package items', esc(L.package_items))}
        ${kv('Enquiry date', L.enquiry_date ? fmt.date(L.enquiry_date) : '')}
        ${kv('Order confirmed', L.order_date ? fmt.date(L.order_date) : '')}
        ${kv('Delivery date', L.delivery_date ? fmt.date(L.delivery_date) : '')}
        ${kv('Shipping city', esc(L.shipping_city))}
        ${kv('Assigned to', esc(L.assigned_name))}
        ${'total_amount' in L ? kv('Order amount', fmt.money(L.total_amount)) : ''}
        ${'payments' in L ? kv('Advance', +L.advance ? `${fmt.money(L.advance)} · ${L.advance_method === 'online' ? 'Online' : 'Cash'}` : '') + kv('Received so far', fmt.money(L.paid)) + kv('Balance', L.balance == null ? '' : +L.balance > 0 ? `<span style="color:var(--red)">${fmt.money(L.balance)}</span>` : 'Paid ✓') : ''}
        ${kv('Created', `${fmt.dt(L.created_at)}${L.created_by_name ? ' · ' + esc(L.created_by_name) : ''}`)}
      </div>
      ${L.description ? `<div style="margin-top:16px"><div class="ck-head"><div class="eyebrow">Order description</div>${tick('order.description')}</div><div class="spec">${esc(L.description)}</div></div>` : ''}
      ${L.notes ? `<div style="margin-top:12px"><div class="ck-head"><div class="eyebrow">Notes</div>${tick('order.notes')}</div><div class="spec">${esc(L.notes)}</div></div>` : ''}`;
    }
    if (tab === 'meas') {
      const any = Object.keys(L.measurements).length;
      box.innerHTML = !any ? empty('No measurements yet', '', L.can.update ? `<a class="btn" href="#/leads/${L.id}/edit">Add measurements</a>` : '') :
        SECTIONS.map(([sec, label]) => {
          const fields = store.meta.fields.filter(f => f.section === sec && L.measurements[f.id] !== undefined);
          if (!fields.length) return '';
          const shortF = fields.filter(f => f.input_type !== 'longtext'), longF = fields.filter(f => f.input_type === 'longtext');
          return `<div class="ck-head" style="margin:6px 0 10px"><h4 class="serif" style="font-size:20px;color:var(--crimson);margin:0">${label}</h4>${shortF.length ? tick('meas.' + sec) : ''}</div>
            <div class="mgrid">${shortF.map(f => mCard(f, L.measurements[f.id])).join('')}</div>
            ${longF.map(f => `<div style="margin-top:12px"><div class="ck-head"><div class="eyebrow">${esc(f.label)}</div>${tick('mf.' + f.id)}</div><div class="spec">${esc(L.measurements[f.id])}</div></div>`).join('')}
            <div style="height:16px"></div>`;
        }).join('');
      stagger(box, '.mf');
    }
    if (tab === 'colors') {
      box.innerHTML = L.colors.length ? `<div class="colors">${L.colors.map((c, ci) => `<div class="col ck-col"><i style="background:${colorFor(/^#[0-9a-f]{3,6}$/i.test(c.color_code || '') ? c.color_code : c.color_name || c.description)}"></i>
          <span><b>${PIECE[c.piece]}</b> · ${esc(c.color_name || '')} ${c.color_code ? '<span class="muted">' + esc(c.color_code) + '</span>' : ''}${c.description ? `<span class="sub-line">${esc(c.description)}</span>` : ''}</span>${tick('colour.' + ci)}</div>`).join('')}</div>`
        : empty('No colours recorded', '', L.can.update ? `<a class="btn" href="#/leads/${L.id}/edit">Add colours</a>` : '');
    }
    if (tab === 'design') {
      const entries = Object.entries(DESIGN).filter(([k]) => L.design?.[k]);
      const edit = L.can.update && !L.deleted_at;
      const done = L.attachments.filter(a => a.kind === 'finished');
      box.innerHTML = `<div class="final-box finished-box">
          <div class="eyebrow">Finished look</div>
          <h4 class="serif" style="margin:4px 0 10px;color:var(--crimson);font-size:18px">The completed, stitched outfit</h4>
          <div class="gallery">${done.map(card).join('')}
            ${edit ? `<label class="gadd" data-addk="finished">${icon('upload')}<span>Upload finished look</span><input type="file" accept="image/*" multiple hidden></label>` : ''}</div>
          ${!done.length && !edit ? '<p class="hint">No photo of the finished outfit yet</p>' : ''}
        </div>
        <div class="final-box" style="margin-top:16px">
          <div class="eyebrow">Finalised by the customer</div>
          <div class="final-grid">${['design', 'fabric', 'lace'].map(k => {
            const list = L.attachments.filter(a => a.kind === k);
            return `<div class="final-col"><h4>${PHOTO_KINDS[k].label} <small>${list.length || ''}</small></h4>
              <div class="gallery sm">${list.map(card).join('')}
                ${edit ? `<label class="gadd" data-addk="${k}">${icon('upload')}<span>Add ${k} photo</span><input type="file" accept="image/*,application/pdf" multiple hidden></label>` : ''}</div>
              ${!list.length && !edit ? '<p class="hint">No photo yet</p>' : ''}</div>`;
          }).join('')}</div>
        </div>
        ${entries.length ? `<div class="g2e" style="margin-top:18px">${entries.map(([k, l]) => `<div><div class="ck-head"><div class="eyebrow">${l}</div>${tick('design.' + k)}</div><div class="spec">${esc(L.design[k])}</div></div>`).join('')}</div>`
        : empty('No design notes yet', '', edit ? `<a class="btn" href="#/leads/${L.id}/edit">Add design notes</a>` : '')}`;
      wireGallery(box);
      $$('[data-addk]', box).forEach(lbl => {
        const inp = $('input', lbl);
        inp.onchange = () => inp.files.length && doUpload([...inp.files], lbl.dataset.addk, lbl);
      });
    }
    if (tab === 'materials') drawMaterials(box);
    if (tab === 'photos') drawPhotos(box);
    wireTicks(box);
    if (tab === 'history') {
      box.innerHTML = L.history.length ? `<div class="timeline">${L.history.map(h => `<div class="tl"><b>${esc(h.summary || h.action)}</b><small>${fmt.dt(h.created_at)} · ${esc(h.user_name || 'System')}</small></div>`).join('')}</div>` : empty('No history yet');
      stagger(box, '.tl');
    }
  };

  // ---------------------------------------------------------------- fabric & lace on the order
  const drawMaterials = (box) => {
    const canStock = can('stock.view');
    box.innerHTML = `
      ${L.materials.length ? `<div class="tbl-wrap"><table><thead><tr><th>Item</th><th>For</th><th class="num">Qty</th><th>Status</th><th></th></tr></thead><tbody>
        ${L.materials.map(x => `<tr>
          <td><b>${esc(x.material_name || x.description)}</b>${x.material_color ? ' · ' + esc(x.material_color) : ''}${x.material_id ? '' : ' <span class="chip">not from stock</span>'}
            ${x.material_name && x.description ? `<span class="sub-line">${esc(x.description)}</span>` : ''}</td>
          <td>${PIECE[x.piece] || x.piece} · ${x.purpose}</td>
          <td class="num">${+x.qty ? fmt.qty(x.qty, x.unit) : '—'}</td>
          <td><span class="chip ${LM_STATUS[x.status][1]}">${LM_STATUS[x.status][0]}</span></td>
          <td class="nowrap" style="text-align:right">${matActions(x)}</td></tr>`).join('')}
      </tbody></table></div>` : `<p class="muted" style="margin-bottom:12px">No fabric, lining or lace added to this order yet.</p>`}
      ${L.can.update && !L.deleted_at ? `<div style="margin-top:14px"><button class="btn" data-addmat>＋ Add fabric / lining / lace</button>
        ${canStock ? '<span class="hint" style="margin-left:10px">Reserve now to hold the metres for this order. Reserved stock is marked as used when “' + esc(meta.stage(store.meta.stages.find(s => s.code === meta.setting('reserve_converts_at', 'fabric_selection'))?.id)?.name || 'Fabric Selection') + '” is completed.</span>' : ''}</div>` : ''}`;
    $('[data-addmat]', box)?.addEventListener('click', addMaterial);
    $$('[data-mact]', box).forEach(b => b.onclick = async () => {
      const [lm, action] = b.dataset.mact.split(':');
      let body = {};
      if (action === 'return') {
        const x = L.materials.find(r => +r.id === +lm);
        const q = prompt(`How much to return to stock? (max ${fmt.num(x.qty)})`, fmt.num(x.qty));
        if (q === null) return;
        body = { qty: +q };
      }
      if (action === 'remove' && !(await confirmBox('Remove this item from the order?', { ok: 'Remove', danger: true }))) return;
      try { refresh(await busy(b, () => post(`/leads/${L.id}/materials/${lm}/${action}`, body)), 'Updated'); } catch { /* shown */ }
    });
  };
  const matActions = (x) => {
    const a = [];
    const st = can('stock.use') && x.material_id;
    if (st && x.status === 'planned') a.push(['reserve', 'Reserve'], ['use', 'Mark used']);
    if (st && x.status === 'reserved') a.push(['use', 'Mark used'], ['release', 'Release']);
    if (can('stock.add') && x.material_id && x.status === 'used') a.push(['return', 'Return']);
    if (L.can.update && ['planned', 'returned', 'cancelled'].includes(x.status)) a.push(['remove', '✕']);
    return a.map(([k, l]) => `<button class="btn ${k === 'remove' ? 'plain' : 'ghost'} sm" data-mact="${x.id}:${k}">${l}</button>`).join(' ');
  };

  const addMaterial = async () => {
    let items = [];
    if (can('stock.view')) items = (await get('/materials')).rows;
    const opts = (kind) => items.filter(i => i.kind === kind).map(i => `<option value="${i.id}" data-unit="${i.unit}" data-free="${i.free_stock}">${esc(i.name)}${i.color ? ' · ' + esc(i.color) : ''} — ${fmt.qty(i.free_stock, i.unit)} free</option>`).join('');
    const md = modal({
      title: 'Add to order',
      body: `<form class="form" id="amf">
        <div class="fgrid">
          <div class="fld"><label>Purpose</label><select class="inp" name="purpose"><option value="fabric">Fabric</option><option value="lining">Lining</option><option value="lace">Lace</option></select></div>
          <div class="fld"><label>For piece</label><select class="inp" name="piece"><option value="overall">Overall (whole outfit)</option><option value="shirt">Shirt</option><option value="bottom">Bottom</option><option value="dupatta">Dupatta</option><option value="other">Other</option></select></div>
        </div>
        ${items.length ? `<div class="fld"><label>From stock</label><select class="inp" name="material_id"><option value="">— Not from stock (customer's own / outside) —</option>
          <optgroup label="Fabric">${opts('fabric')}</optgroup><optgroup label="Lace">${opts('lace')}</optgroup></select>
          <span class="hint" id="freehint"></span></div>` : ''}
        <div class="fld"><label>Description</label><input class="inp" name="description" placeholder="e.g. Customer's own silk, 3 m"></div>
        <div class="fgrid">
          <div class="fld"><label>Quantity</label><div class="inp-unit"><input class="inp" name="qty" type="number" step="0.01" min="0" inputmode="decimal"><span id="unitlbl">m</span></div></div>
          ${can('stock.use') && items.length ? `<div class="fld"><label>Stock action</label><select class="inp" name="action">
            <option value="reserve">Reserve now (hold for this order)</option><option value="use">Already cut — mark used</option><option value="plan">Just note it (no stock change)</option></select></div>` : ''}
        </div></form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Add</button>`,
      onMount: (el, close) => {
        const f = $('#amf', el), sel = f.material_id;
        sel?.addEventListener('change', () => {
          const o = sel.selectedOptions[0];
          $('#unitlbl', el).textContent = o?.dataset.unit === 'piece' ? 'pcs' : 'm';
          $('#freehint', el).textContent = o?.value ? `${fmt.qty(o.dataset.free, o.dataset.unit)} free in stock` : '';
          if (o?.value && f.purpose.value === 'fabric' && /lace/i.test(o.parentElement.label)) f.purpose.value = 'lace';
        });
        $('[data-save]', el).onclick = async (e) => {
          const v = Object.fromEntries(new FormData(f));
          if (!v.material_id) delete v.material_id;
          try { const next = await busy(e.currentTarget, () => post(`/leads/${L.id}/materials`, v)); close(); refresh(next, 'Added to order'); } catch { /* shown */ }
        };
      },
    });
  };

  // ---------------------------------------------------------------- photos
  const card = (a) => `<div class="gimg" data-att="${a.id}" data-mime="${esc(a.mime)}">
      ${a.mime.startsWith('image/') ? (urls.has(+a.id) ? `<img src="${urls.get(+a.id)}" alt="">` : '<div class="skel" style="width:100%;height:100%"></div>')
        : `<div style="display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column;gap:6px">${icon('box')}<span class="hint">${esc(a.original_name)}</span></div>`}
      <span class="chip kchip ${PHOTO_KINDS[a.kind]?.chip || ''}">${PHOTO_KINDS[a.kind]?.label || 'Reference'}</span>
      ${a.caption ? `<div class="cap">${esc(a.caption)}</div>` : ''}
      ${L.can.update && !L.deleted_at ? `<button class="edit" data-editatt="${a.id}" title="Change type or caption">✎</button><button class="del" data-delatt="${a.id}" title="Remove">✕</button>` : ''}</div>`;

  const wireGallery = (box) => {
    for (const g of $$('[data-att]', box)) {
      const id = +g.dataset.att;
      if (!g.dataset.mime.startsWith('image/')) { g.onclick = async (e) => { if (e.target.closest('button')) return; window.open(await blobUrl('/attachments/' + id), '_blank'); }; continue; }
      const show = (url) => {
        g.querySelector('.skel')?.replaceWith(Object.assign(document.createElement('img'), { src: url, alt: '' }));
        g.onclick = (e) => {
          if (e.target.closest('button')) return;
          const a = L.attachments.find(x => +x.id === id);
          const lb = document.createElement('div'); lb.className = 'lightbox';
          lb.innerHTML = `<img src="${url}" alt="">${a ? `<div class="lb-cap">${PHOTO_KINDS[a.kind]?.label || ''}${a.caption ? ' · ' + esc(a.caption) : ''}</div>` : ''}`;
          lb.onclick = () => lb.remove(); document.body.appendChild(lb);
        };
      };
      if (urls.has(id)) show(urls.get(id));
      else blobUrl('/attachments/' + id).then(url => { urls.set(id, url); show(url); }).catch(() => {});
    }
    $$('[data-delatt]', box).forEach(b => b.onclick = async (e) => {
      e.stopPropagation();
      if (!(await confirmBox('Remove this photo?', { ok: 'Remove', danger: true }))) return;
      try { await del('/attachments/' + b.dataset.delatt); refresh(await get('/leads/' + L.id), 'Removed'); } catch (err) { toastErr(err); }
    });
    $$('[data-editatt]', box).forEach(b => b.onclick = (e) => { e.stopPropagation(); editPhoto(+b.dataset.editatt); });
  };

  const editPhoto = (id) => {
    const a = L.attachments.find(x => +x.id === id);
    let kind = a.kind || 'reference';
    modal({
      title: a.original_name || 'Photo',
      body: `<form class="form" id="phf">
        <div class="fld"><span class="lb">This photo is</span><div class="seg wrap" id="kseg">${Object.entries(PHOTO_KINDS).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${v.label}</button>`).join('')}</div>
          <span class="hint" id="khint">${PHOTO_KINDS[kind].hint}</span></div>
        <div class="fld"><label>Caption</label><input class="inp" name="caption" value="${esc(a.caption)}" placeholder="e.g. Approved on WhatsApp, 12 Dec"></div></form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
      onMount: (el, close) => {
        $$('#kseg button', el).forEach(btn => btn.onclick = () => { kind = btn.dataset.k; $$('#kseg button', el).forEach(x => x.classList.toggle('on', x === btn)); $('#khint', el).textContent = PHOTO_KINDS[kind].hint; });
        $('#phf', el).onsubmit = (e) => { e.preventDefault(); $('[data-save]', el).click(); };
        $('[data-save]', el).onclick = async (e) => {
          try { await busy(e.currentTarget, () => put('/attachments/' + id, { kind, caption: $('#phf', el).caption.value })); close(); refresh(await get('/leads/' + L.id), 'Photo updated'); } catch { /* shown */ }
        };
      },
    });
  };

  const doUpload = async (files, kind, zone) => {
    zone?.classList.add('busy');
    const ok = await uploadPhotos(L.id, files, kind);
    zone?.classList.remove('busy');
    if (ok) refresh(await get('/leads/' + L.id), `${ok} ${PHOTO_KINDS[kind].label.toLowerCase()} photo${ok === 1 ? '' : 's'} uploaded ✦`);
  };

  const drawPhotos = (box) => {
    const edit = L.can.update && !L.deleted_at;
    const groups = Object.keys(PHOTO_KINDS).map(k => [k, L.attachments.filter(a => (a.kind || 'reference') === k)]).filter(([, list]) => list.length);
    box.innerHTML = `${edit ? `<div class="row" style="margin-bottom:10px;gap:10px;flex-wrap:wrap"><span class="lb">Upload as</span>
        <div class="seg wrap" id="ukseg">${Object.entries(PHOTO_KINDS).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === upKind ? 'on' : ''}">${v.label}</button>`).join('')}</div>
        <span class="hint" id="ukhint">${PHOTO_KINDS[upKind].hint}</span></div>
      <label class="drop" id="drop">${icon('upload')}<div>Drop photos here or <b style="color:var(--ruby)">browse</b> — JPG, PNG, WEBP or PDF up to ${maxUploadMb()} MB. Large photos are resized automatically</div>
        <input type="file" accept="image/*,application/pdf" multiple hidden id="fileinp"></label>` : ''}
      ${groups.map(([k, list]) => `<h4 class="ghead">${PHOTO_KINDS[k].label} <small>${list.length}</small></h4><div class="gallery">${list.map(card).join('')}</div>`).join('')}
      ${!L.attachments.length && !edit ? empty('No photos') : ''}`;
    $$('#drop svg', box).forEach(s => s.setAttribute('style', 'width:26px;height:26px;stroke:var(--rose);fill:none;stroke-width:1.6;margin:0 auto 6px;display:block'));
    wireGallery(box);
    $$('#ukseg button', box).forEach(b => b.onclick = () => { upKind = b.dataset.k; $$('#ukseg button', box).forEach(x => x.classList.toggle('on', x === b)); $('#ukhint', box).textContent = PHOTO_KINDS[upKind].hint; });
    const inp = $('#fileinp', box), drop = $('#drop', box);
    if (inp) {
      inp.onchange = () => inp.files.length && doUpload([...inp.files], upKind, drop);
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files.length && doUpload([...e.dataTransfer.files], upKind, drop); };
    }
  };

  // ---------------------------------------------------------------- payment check before shipping / delivery
  // Owner: asked first (add payment / go ahead anyway). Others: the server refuses and says to ask the Owner.
  const dueNow = () => (can('leads.view_amount') && L.balance != null && +L.balance > 0 ? +L.balance : 0);
  const wouldShip = (stageId, status) => ['done', 'skipped'].includes(status) && !['shipped', 'delivered'].includes(L.status)
    && L.stages.every(x => +x.stage_id === +stageId || ['done', 'skipped'].includes(x.status));
  const payGate = async (what) => {
    const due = dueNow();
    if (!due) return {};
    const md = modal({
      title: 'Payment not clear',
      body: `<div class="pay-sum sm"><div><span>Total price</span><b>${fmt.money(+L.total_amount)}</b></div><div><span>Received</span><b>${fmt.money(+L.paid || 0)}</b></div><div class="bal due"><span>Still due</span><b>${fmt.money(due)}</b></div></div>
        <p style="font-size:14.5px">${esc(L.customer_name || 'The customer')} still has to pay <b>${fmt.money(due)}</b>. Record the payment before you ${what}, or go ahead if you have agreed to collect it later.</p>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn ghost" data-r="anyway">${what === 'ship it' ? 'Ship' : 'Deliver'} anyway</button><button class="btn" data-r="pay">Add payment</button>`,
      onMount: (el, close) => $$('[data-r]', el).forEach(b => b.onclick = () => close(b.dataset.r)),
    });
    const r = await md.result;
    if (r === 'pay') { addPayment(); return null; }
    return r === 'anyway' ? { allow_due: true } : null;
  };

  // ---------------------------------------------------------------- stage updates & actions
  const stageModal = (stageId, quickDone = false) => {
    const s = L.stages.find(x => +x.stage_id === +stageId);
    if (!L.can.update || L.deleted_at || ['cancelled', 'delivered'].includes(L.status)) return;
    const isClosed = ['done', 'skipped'].includes(s.status);
    const md = modal({
      title: s.name,
      body: `<form class="form" id="stf">
        <div class="fld"><span class="lb">Status</span><div class="seg" id="stseg">${[['pending', 'Pending'], ['in_progress', 'In progress'], ['done', 'Done'], ['skipped', 'Skip']]
          .filter(([v]) => !isClosed || can('leads.undo_stage') || ['done', 'skipped'].includes(v))
          .map(([v, l]) => `<button type="button" data-v="${v}" class="${(quickDone ? 'done' : s.status) === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="fgrid">
          <div class="fld"><label>Date</label><input class="inp" type="date" name="date" value="${s.completed_at ? s.completed_at.slice(0, 10) : fmt.today()}" max="${fmt.today()}"></div>
          ${+s.has_tracking ? `<div class="fld"><label>Tracking no. <span class="req">*</span></label><input class="inp" name="tracking_no" value="${esc(s.tracking_no)}"></div>
            <div class="fld"><label>Courier</label><input class="inp" name="courier" value="${esc(s.courier)}" placeholder="DTDC, Delhivery, By hand…"></div>` : ''}
        </div>
        ${wouldShip(stageId, 'done') && can('leads.view_amount') && L.balance != null ? (dueNow()
          ? `<div class="pay-check due">⚠ Payment not clear — <b>${fmt.money(dueNow())}</b> still due <button type="button" class="btn sm" data-gopay style="margin-left:auto">Add payment</button></div>`
          : '<div class="pay-check ok">✓ Payment clear — ready to ship</div>') : ''}
        <div id="ckbox"></div>
        <div class="fld"><label>Note</label><textarea class="inp" name="note" rows="2">${esc(s.note)}</textarea></div>
        ${s.verified_at ? `<p class="hint">✓ Notes verified ${fmt.dt(s.verified_at)}${s.verified_by_name ? ' by ' + esc(s.verified_by_name) : ''}</p>` : ''}
        ${s.completed_at ? `<p class="hint">Last updated ${fmt.dt(s.updated_at)} by ${esc(s.updated_by_name || '—')}</p>` : ''}
      </form>`,
      foot: `${isClosed && can('leads.undo_stage') && !quickDone ? '<button class="btn danger" data-undo-this style="margin-right:auto">↶ Undo this stage</button>' : ''}<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
      onMount: (el, close) => {
        let status = quickDone ? 'done' : s.status;
        $('[data-undo-this]', el)?.addEventListener('click', async (e) => { if (await undoStage(stageId, e.currentTarget)) close(); });
        $('[data-gopay]', el)?.addEventListener('click', () => { close(); addPayment(); });
        // moving forward (done / skip) needs the ticks; Final Check needs every note and one more tick
        const isFinal = s.code === 'final_check';
        const ticked = new Set();
        const need = () => (status === 'done' ? checks().filter(c => !c.checked && (isFinal || +c.sort <= +s.sort)) : []);
        const drawChecks = () => {
          const box = $('#ckbox', el);
          const forward = ['done', 'skipped'].includes(status) && !isClosed;
          if (!forward) { box.innerHTML = ''; return; }
          const list = need();
          const mine = checks().filter(c => isFinal || +c.sort <= +s.sort);
          box.innerHTML = `<div class="ck-panel">
            ${status === 'done' && mine.length ? `<div class="eyebrow">${isFinal ? 'Every note on this order' : 'Notes this stage needs'} · ${mine.length - list.length} of ${mine.length} checked</div>` : ''}
            ${list.map(c => `<label class="ck-item"><input type="checkbox" data-need="${esc(c.key)}" ${ticked.has(c.key) ? 'checked' : ''}>
              <span><b>${esc(c.label)}</b><small>${esc(c.text)}</small></span></label>`).join('')}
            <label class="ck-item must"><input type="checkbox" data-verify ${box.dataset.v ? 'checked' : ''}><span><b>I have verified and checked all the comments / notes</b></span></label>
            ${isFinal && status === 'done' ? `<label class="ck-item must"><input type="checkbox" data-final ${box.dataset.f ? 'checked' : ''}><span><b>I have carefully checked every detail</b><small>Measurements, colours, design, fabric, lace and finishing — against what the customer asked for</small></span></label>` : ''}
          </div>`;
          $$('[data-need]', box).forEach(i => i.onchange = () => { i.checked ? ticked.add(i.dataset.need) : ticked.delete(i.dataset.need); gate(); });
          $('[data-verify]', box).onchange = (e) => { box.dataset.v = e.target.checked ? '1' : ''; gate(); };
          $('[data-final]', box)?.addEventListener('change', (e) => { box.dataset.f = e.target.checked ? '1' : ''; gate(); });
          gate();
        };
        const gate = () => {
          const box = $('#ckbox', el), btn = $('[data-save]', el);
          const forward = ['done', 'skipped'].includes(status) && !isClosed;
          const ok = !forward || (need().every(c => ticked.has(c.key)) && box.dataset.v && (!(isFinal && status === 'done') || box.dataset.f));
          btn.disabled = !ok;
          btn.title = ok ? '' : 'Tick every box above first';
        };
        $$('#stseg button', el).forEach(b => b.onclick = () => { status = b.dataset.v; $$('#stseg button', el).forEach(x => x.classList.toggle('on', x === b)); drawChecks(); });
        drawChecks();
        $('[data-save]', el).onclick = async (e) => {
          const v = Object.fromEntries(new FormData($('#stf', el)));
          const box = $('#ckbox', el);
          const extra = ['done', 'skipped'].includes(status) && !isClosed
            ? { verified: !!box.dataset.v, final_verified: !!box.dataset.f, checks: [...ticked] } : {};
          if (await saveStage(stageId, { ...v, status, ...extra }, e.currentTarget)) close();
        };
      },
    });
  };
  const undoStage = async (stageId, btn) => {
    const s = L.stages.find(x => +x.stage_id === +stageId);
    const later = L.stages.filter(x => +x.sort > +s.sort && ['done', 'skipped'].includes(x.status));
    const stockStage = s.code === meta.setting('reserve_converts_at', 'fabric_selection') && L.materials.some(m => m.status === 'used');
    const msg = `Undo “${s.name}”? It goes back to not done${s.completed_at ? ` (it was completed on ${fmt.date(s.completed_at)})` : ''}.`
      + (later.length ? ` Later stages already done (${later.map(x => x.name).join(', ')}) stay as they are — undo them too if needed.` : '')
      + (stockStage ? ' Fabric already marked “used” stays used — return it in the Fabric & Lace tab if it was not cut.' : '');
    if (!(await confirmBox(msg, { ok: 'Undo stage', title: 'Undo stage' }))) return false;
    try { refresh(await busy(btn, () => put(`/leads/${L.id}/stages/${stageId}`, { status: 'undo' })), `“${s.name}” undone ↶`); return true; } catch { return false; }
  };
  const saveStage = async (stageId, body, btn) => {
    if (wouldShip(stageId, body.status)) { const ok = await payGate('ship it'); if (!ok) return false; body = { ...body, ...ok }; }
    try {
      const next = await busy(btn, () => put(`/leads/${L.id}/stages/${stageId}`, body));
      const s = L.stages.find(x => +x.stage_id === +stageId);
      refresh(next, body.status === 'done' ? `“${s.name}” completed ✦` : 'Stage updated');
      $(`.st[data-stage="${stageId}"]`)?.classList.add('pop');
      return true;
    } catch { return false; }
  };

  const setStatus = async (status, msg, btn) => {
    let extra = {};
    if (status === 'delivered') { extra = await payGate('mark it delivered'); if (!extra) return; }
    try { refresh(await busy(btn, () => put(`/leads/${L.id}/status`, { status, ...extra })), msg); } catch { /* shown */ }
  };

  const bind = () => {
    $$('.st[data-stage]').forEach(s => s.onclick = () => stageModal(s.dataset.stage));
    $('[data-paystep]')?.addEventListener('click', () => { const p = $('#paypanel'); p.scrollIntoView({ behavior: 'smooth', block: 'center' }); p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); });
    $('[data-payadd]')?.addEventListener('click', addPayment);
    $('[data-payclose]')?.addEventListener('click', e => closeLead(e.currentTarget));
    $('[data-payopen]')?.addEventListener('click', async e => {
      if (!(await confirmBox(`Reopen payments for ${L.lead_no}? You can then add or remove payments again.`, { ok: 'Reopen' }))) return;
      try { refresh(await busy(e.currentTarget, () => post(`/leads/${L.id}/close`, { closed: false })), 'Payments reopened'); } catch { /* shown */ }
    });
    $$('[data-paydel]').forEach(b => b.onclick = async () => {
      const p = L.payments.find(x => +x.id === +b.dataset.paydel);
      if (!(await confirmBox(`Remove the ${fmt.money(p.amount)} payment of ${fmt.date(p.paid_on)}?`, { ok: 'Remove', danger: true }))) return;
      try { refresh(await busy(b, () => del('/payments/' + p.id)), 'Payment removed'); } catch { /* shown */ }
    });
    $('[data-next]')?.addEventListener('click', e => stageModal(e.currentTarget.dataset.next, true));
    $('[data-undo]')?.addEventListener('click', e => undoStage(e.currentTarget.dataset.undo, e.currentTarget));
    const fin = $('[data-finup]');
    if (fin) { const inp = $('input', fin); inp.onchange = () => inp.files.length && doUpload([...inp.files], 'finished', fin); }
    $('[data-delivered]')?.addEventListener('click', e => setStatus('delivered', 'Marked delivered ✦', e.currentTarget));
    $('[data-confirm]')?.addEventListener('click', e => setStatus('confirmed', 'Order confirmed', e.currentTarget));
    $('[data-reopen]')?.addEventListener('click', e => setStatus('reopen', 'Order reopened', e.currentTarget));
    $('[data-restore]')?.addEventListener('click', async e => { try { refresh(await busy(e.currentTarget, () => post(`/leads/${L.id}/restore`)), 'Restored'); } catch { /* shown */ } });
    $('[data-assign]')?.addEventListener('click', () => {
      const people = store.meta.assignees || [];
      const md = modal({
        title: 'Assign ' + L.lead_no,
        body: `<form class="form" id="asf">
          <div class="fld"><label>Tailor / staff member</label><select class="inp" name="assigned_to"><option value="">— Not assigned</option>
            ${people.map(u => `<option value="${u.id}" ${+L.assigned_to === +u.id ? 'selected' : ''}>${esc(u.name)}${u.role_name ? ' · ' + esc(u.role_name) : ''}</option>`).join('')}</select></div>
          <p class="hint">Only the person you choose (and the Owner / Managers) can see this order and its customer.</p></form>`,
        foot: '<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Assign</button>',
        onMount: (el, close) => {
          $('[data-save]', el).onclick = async (e) => {
            const v = $('[name=assigned_to]', el).value;
            try {
              const next = await busy(e.currentTarget, () => put(`/leads/${L.id}/assign`, { assigned_to: v || null }));
              close();
              refresh(next, next.assigned_to ? `Assigned to ${next.assigned_name}` : 'Not assigned to anyone');
            } catch { /* shown */ }
          };
        },
      });
    });
    $('[data-reuse]')?.addEventListener('click', async e => {
      if (!(await confirmBox(`Create a new lead for ${L.customer_name} using the measurements, colours and design from ${L.lead_no}?`, { ok: 'Create new lead' }))) return;
      try { const n = await busy(e.currentTarget, () => post(`/leads/${L.id}/reuse`)); toast(`${n.lead_no} created from ${L.lead_no}`); ctx.changed(); ctx.go(`#/leads/${n.id}/edit`); } catch { /* shown */ }
    });
    $('[data-more]')?.addEventListener('click', async () => {
      const items = [];
      if (L.status !== 'delivered' && L.status !== 'cancelled') items.push(['delivered', 'Mark as delivered']);
      if (L.status === 'delivered') items.push(['reopen', 'Reopen order']);
      if (can('leads.delete') && L.status !== 'cancelled') items.push(['cancelled', 'Cancel order']);
      if (can('leads.delete')) items.push(['delete', 'Delete lead']);
      const md = modal({
        title: L.lead_no,
        body: `<div class="form">${items.map(([k, l]) => `<button class="btn ${k === 'delete' || k === 'cancelled' ? 'danger' : 'ghost'}" data-act="${k}" style="width:100%">${l}</button>`).join('')}</div>`,
        onMount: (el, close) => $$('[data-act]', el).forEach(b => b.onclick = () => close(b.dataset.act)),
      });
      const act = await md.result;
      if (!act) return;
      if (act === 'delete') {
        if (!(await confirmBox(`Delete ${L.lead_no}? Reserved stock will be released. The Owner can restore it from Deleted Items.`, { ok: 'Delete', danger: true }))) return;
        try { await del('/leads/' + L.id); toast('Lead deleted'); ctx.changed(); ctx.go('#/leads'); } catch (e) { toastErr(e); }
      } else if (act === 'cancelled') {
        if (!(await confirmBox(`Cancel ${L.lead_no}? Any reserved fabric and lace goes back to free stock.`, { ok: 'Cancel order', danger: true }))) return;
        setStatus('cancelled', 'Order cancelled');
      } else setStatus(act, act === 'delivered' ? 'Marked delivered ✦' : 'Order reopened');
    });
  };

  draw();
}

function mCard(f, v) {
  if (f.input_type === 'yesno') return `<div class="mf"><label>${esc(f.label)}</label><span class="${v === 'yes' ? 'y' : 'n'}">${v === 'yes' ? '✓ Yes' : '✕ No'}</span></div>`;
  if (f.input_type === 'text' || f.input_type === 'select') return `<div class="mf text"><label>${esc(f.label)}</label><b>${esc(v)}</b></div>`;
  return `<div class="mf"><label>${esc(f.label)}</label><b>${esc(v)} ${f.unit ? `<small>${esc(f.unit)}</small>` : ''}</b></div>`;
}
