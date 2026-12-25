import { get, post, put, qs } from '../api.js';
import { store, can, meta } from '../store.js';
import { esc, fmt, toast, busy, modal, confirmBox, debounce, colorFor, statusChip, skeleton, icon, colourSuggest, rememberColours, $, $$ } from '../ui.js';
import { PHOTO_KINDS, uploadPhotos, maxUploadMb } from '../upload.js';

const SECTIONS = [['shirt', 'Shirt'], ['bottom', 'Bottom'], ['dupatta', 'Dupatta'], ['other', 'Other']];
const PIECES = [['shirt', 'Shirt / Kameez'], ['bottom', 'Bottom'], ['dupatta', 'Dupatta'], ['contrast', 'Contrast']];
const DESIGN = [['outfit_description', 'Outfit design description'], ['neck_design', 'Neck design'], ['sleeve_design', 'Sleeve design'],
  ['bottom_style', 'Bottom style'], ['dupatta_details', 'Dupatta details'], ['embroidery_details', 'Embroidery / hand & machine work'],
  ['lace_details', 'Lace details'], ['fabric_specs', 'Fabric specifications'], ['stitching_instructions', 'Stitching instructions'],
  ['additional_customization', 'Additional customisation']];
const BIG_METRES = 5;   // asks to confirm above this
const LM_STATUS = { planned: ['Planned', ''], reserved: ['Reserved', 'gold'], used: ['Used', 'rose'], returned: ['Returned', 'green'], cancelled: ['Released', ''] };
const PIECE_L = { overall: 'Overall', shirt: 'Shirt', bottom: 'Bottom', dupatta: 'Dupatta', other: 'Other' };

export async function render(ctx) {
  const id = ctx.params[0] ? +ctx.params[0] : null;
  ctx.title(id ? 'Edit lead' : 'New lead', 'Leads');
  ctx.view.innerHTML = skeleton(4) + skeleton(6);

  let lead = null, customer = null;
  if (id) {
    lead = await get('/leads/' + id);
    customer = { id: lead.customer_id, name: lead.customer_name, phone: lead.customer_phone, city: lead.customer_city };
    ctx.title('Edit ' + lead.lead_no, 'Leads / ' + lead.lead_no);
  } else if (ctx.query.get('customer')) {
    const c = await get('/customers/' + ctx.query.get('customer'));
    customer = { id: c.id, name: c.name, phone: c.phone, city: c.city };
  }
  if (!ctx.alive()) return;

  const L = lead || {};
  let collectionId = +(L.collection_id || 1);
  const m = store.meta;

  ctx.view.innerHTML = `
  <form id="lf" class="form" novalidate autocomplete="off">
    <section class="panel">
      <div class="ph">${id ? `<span><span class="ls" style="font-size:26px">${esc(L.lead_no)}</span> ${statusChip(L.status)}</span>` : 'New lead <small>LS number is created automatically</small>'}
        <span class="row"><button type="button" class="btn ghost sm assign-btn" id="aschip" title="Who works on this order"></button><button type="button" class="btn ghost sm" data-copy>↺ Copy from previous order</button></span></div>
      <div id="cust"></div>
    </section>

    <section class="panel">
      <div class="tabs jump-tabs" id="ftabs">
        <span class="tab on" data-tab="order">Order</span><span class="tab" data-tab="fabric">Fabric</span><span class="tab" data-tab="meas">Measurements</span>
        <span class="tab" data-tab="colors">Colours</span><span class="tab" data-tab="design">Design</span></div>

      <div data-pane="order" class="form">
        <div class="row">
          <div class="seg" id="coll">${m.collections.map(c => `<button type="button" data-coll="${c.id}" class="${+c.id === collectionId ? 'on' : ''}">${esc(c.name.replace(' Collection', ''))}</button>`).join('')}</div>
        </div>
        <div class="fgrid">
          <div class="fld"><label>Category <span class="req">*</span></label><select class="inp" name="category_id" id="cat"></select></div>
          <div class="fld" id="ctype-wrap"><label>Type <span class="req">*</span></label><input class="inp" name="custom_type" value="${esc(L.custom_type)}" placeholder="e.g. Shawl, Shirt, Gown"></div>
          <div class="fld"><label>Package items</label><input class="inp" name="package_items" value="${esc(L.package_items)}" placeholder="e.g. Suit + Dupatta + 2 Pants"></div>
          <div class="fld"><label>Enquiry date</label><input class="inp" type="date" name="enquiry_date" value="${esc(L.enquiry_date || (id ? '' : fmt.today()))}"></div>
          <div class="fld"><label>Order confirmed on</label><input class="inp" type="date" name="order_date" value="${esc(L.order_date)}"></div>
          <div class="fld"><label>Delivery date</label><input class="inp" type="date" name="delivery_date" value="${esc(L.delivery_date)}"></div>
          <div class="fld"><label>Order status</label><div class="inp status-box" id="stbox"></div></div>
          <div class="fld"><label>Location / shipping city</label><input class="inp" name="shipping_city" value="${esc(L.shipping_city ?? customer?.city ?? '')}"></div>
          <div class="fld"><label>Assigned to ${can('leads.assign') ? '<small class="muted">— only they (and Owner / Managers) see this order</small>' : ''}</label><select class="inp" name="assigned_to" ${can('leads.assign') ? '' : 'disabled title="Only the Owner or a Manager can change this"'}><option value="">— Not assigned</option>${m.assignees.map(u => `<option value="${u.id}" ${+L.assigned_to === +u.id || (!id && +u.id === +store.user.id && store.user.role === 'manager') ? 'selected' : ''}>${esc(u.name)}${u.role_name ? ' · ' + esc(u.role_name) : ''}</option>`).join('')}</select></div>
        </div>
        ${can('leads.view_amount') ? `<section class="paybox">
          <h4 class="ghead">Payment <small>only the Owner sees this</small></h4>
          <div class="paygrid">
            <div class="fld"><label>Total price (₹)</label><input class="inp" type="number" step="0.01" min="0" name="total_amount" value="${esc(L.total_amount ?? '')}" placeholder="Full price of the order"></div>
            <div class="fld"><label>Advance paid (₹)</label><input class="inp" type="number" step="0.01" min="0" name="advance" value="${+L.advance ? esc(L.advance) : ''}" ${L.closed_at ? 'disabled' : ''} placeholder="0"></div>
            <div class="fld"><label>Advance paid by</label><div class="seg pay-seg" id="advm">${[['cash', 'Cash'], ['online', 'Online']].map(([k, l]) => `<button type="button" data-m="${k}" class="${(L.advance_method || 'cash') === k ? 'on' : ''}" ${L.closed_at ? 'disabled' : ''}>${l}</button>`).join('')}</div>
              <input type="hidden" name="advance_method" value="${esc(L.advance_method || 'cash')}"></div>
            <div class="baltile" id="balbox"></div>
          </div>
          <div class="paybar"><i id="paybar"></i></div>
          <p class="hint" id="payhint"></p>
        </section>` : ''}
        <div class="fgrid">
          <div class="fld wide"><label>Order description</label><textarea class="inp" name="description" rows="3">${esc(L.description)}</textarea></div>
          <div class="fld wide"><label>Notes</label><textarea class="inp" name="notes" rows="2">${esc(L.notes)}</textarea></div>
        </div>
      </div>

      <div data-pane="fabric" class="lf-sec">
        <h3 class="lf-h">Fabric &amp; lace</h3>
        <p class="hint" style="margin:-6px 0 14px">Choose the fabric type from stock and how much is needed (metres and centimetres). Stock is updated when you save.</p>
        <div id="mat-have"></div>
        <div id="mat-rows" class="mat-rows"></div>
        <button type="button" class="btn ghost sm" data-addrow>＋ Add another fabric / lining / lace</button>
      </div>

      <div data-pane="meas" class="lf-sec">
        <h3 class="lf-h">Measurements</h3>
        <div class="row" style="justify-content:space-between;margin-bottom:12px">
          <div class="filters" id="msec">${SECTIONS.map(([k, l], i) => `<button type="button" class="fchip ${i ? '' : 'on'}" data-sec="${k}">${l}</button>`).join('')}</div>
          <span class="hint">All measurements in inches</span></div>
        <div id="mpanes"></div>
      </div>

      <div data-pane="colors" class="form lf-sec">
        <h3 class="lf-h">Colours</h3>
        ${PIECES.map(([k, l]) => {
          const c = (L.colors || []).find(x => x.piece === k) || {};
          return `<div class="color-row">
            <div class="fld"><span class="lb">${l}</span><span class="hint">${k === 'contrast' ? 'optional' : 'piece'}</span></div>
            <div class="fld"><label>Colour name</label><input class="inp" name="c_${k}_name" value="${esc(c.color_name)}" placeholder="e.g. Rani Pink"></div>
            <div class="fld"><label>Code / ref no.</label><input class="inp" name="c_${k}_code" value="${esc(c.color_code)}" placeholder="#214"></div>
            <div class="fld"><label>Description</label><input class="inp" name="c_${k}_desc" value="${esc(c.description)}"></div>
            <div class="swatch" data-sw="${k}"></div></div>`;
        }).join('')}
        <div class="fld"><label>Other colour notes</label><input class="inp" name="c_other_desc" value="${esc((L.colors || []).find(x => x.piece === 'other')?.description)}"></div>
      </div>

      <div data-pane="design" class="lf-sec">
        <h3 class="lf-h">Design</h3>
        <div class="final-box" style="margin-bottom:16px">
          <div class="eyebrow">Finalised by the customer</div>
          <div class="final-grid">${['design', 'fabric', 'lace'].map(k => {
            const have = (L.attachments || []).filter(a => a.kind === k).length;
            return `<div class="final-col"><h4>${PHOTO_KINDS[k].label} photos ${have ? `<small>${have} already saved</small>` : ''}</h4>
              <div class="gallery sm" id="pick-${k}"><label class="gadd">${icon('upload')}<span>Add ${k} photo</span><input type="file" accept="image/*,application/pdf" multiple hidden data-pick="${k}"></label></div>
              <span class="hint">${PHOTO_KINDS[k].hint}. Uploaded when you save · up to ${maxUploadMb()} MB each</span></div>`;
          }).join('')}</div>
        </div>
        <div class="fgrid">
        ${DESIGN.map(([k, l]) => `<div class="fld"><label>${l}</label><textarea class="inp" name="d_${k}" rows="3">${esc(L.design?.[k])}</textarea></div>`).join('')}
      </div></div>
    </section>

    <div class="form-actions">
      <a class="btn plain" href="${id ? '#/leads/' + id : '#/leads'}">Cancel</a>
      <button class="btn" type="submit">${id ? 'Save changes' : 'Create lead'}</button>
    </div>
  </form>`;

  const form = $('#lf');

  // ---------------- customer picker ----------------
  const custBox = $('#cust');
  const drawCustomer = () => {
    if (customer) {
      custBox.innerHTML = `<div class="row" style="gap:14px">
        <div class="avatar" style="width:44px;height:44px">${esc(customer.name[0]?.toUpperCase() || '?')}</div>
        <div style="flex:1;min-width:0"><b style="font-size:16px">${esc(customer.name)}</b>
          <span class="sub-line">${esc(fmt.phone(customer.phone))}${customer.city ? ' · ' + esc(customer.city) : ''}${customer.id ? '' : ' · <b style="color:var(--ruby)">new customer</b>'}</span></div>
        <button type="button" class="btn ghost sm" data-change>Change</button></div>`;
      $('[data-change]', custBox).onclick = () => { customer = null; drawCustomer(); };
      $('[data-copy]').classList.toggle('hidden', !customer.id);
    } else {
      $('[data-copy]').classList.add('hidden');
      custBox.innerHTML = `<div class="fgrid">
        <div class="fld" style="position:relative;grid-column:span 2"><label>Customer <span class="req">*</span></label>
          <input class="inp" name="customer" id="csearch" placeholder="Search by name or phone, or type a new phone number">
          <div class="dropdown hidden" id="cdd" style="left:0;right:auto;width:100%"></div></div>
        <div class="fld" style="align-self:end"><button type="button" class="btn ghost" data-newc>＋ New customer</button></div></div>
        <div id="newc" class="fgrid hidden" style="margin-top:12px">
          <div class="fld"><label>Name <span class="req">*</span></label><input class="inp" name="nc_name"></div>
          <div class="fld"><label>Phone <span class="req">*</span></label><input class="inp" name="nc_phone" inputmode="tel"></div>
          <div class="fld"><label>City</label><input class="inp" name="nc_city"></div>
          <div class="fld"><label>Alternate phone</label><input class="inp" name="nc_alt_phone" inputmode="tel"></div></div>`;
      const s = $('#csearch'), dd = $('#cdd');
      const showNew = (prefill) => {
        $('#newc').classList.remove('hidden');
        if (prefill) { const digits = prefill.replace(/\D/g, ''); if (digits.length >= 6) form.nc_phone.value = prefill; else form.nc_name.value = prefill; }
        dd.classList.add('hidden');
        (form.nc_name.value ? form.nc_phone : form.nc_name).focus();
      };
      $('[data-newc]', custBox).onclick = () => showNew(s.value.trim());
      s.oninput = debounce(async () => {
        const q = s.value.trim();
        if (q.length < 2) return dd.classList.add('hidden');
        const r = await get('/customers' + qs({ q, per: 8 }));
        dd.innerHTML = r.rows.map(c => `<div class="di" data-c='${esc(JSON.stringify({ id: c.id, name: c.name, phone: c.phone, city: c.city }))}'>
            <span style="flex:1">${esc(c.name)}<span class="sub-line">${esc(fmt.phone(c.phone))} · ${esc(c.city || '')} · ${c.orders} order(s)</span></span></div>`).join('')
          + `<div class="di" data-new><b style="color:var(--ruby)">＋ Add “${esc(q)}” as a new customer</b></div>`;
        dd.classList.remove('hidden');
        $$('[data-c]', dd).forEach(x => x.onclick = () => {
          customer = JSON.parse(x.dataset.c); drawCustomer();
          if (!form.shipping_city.value && customer.city) form.shipping_city.value = customer.city;
        });
        $('[data-new]', dd).onclick = () => showNew(q);
      }, 250);
      s.onblur = () => setTimeout(() => dd.classList.add('hidden'), 200);
    }
  };
  drawCustomer();

  // ---------------- tabs ----------------
  // photos the customer finalised: picked here, uploaded after the lead is saved
  const pending = { design: [], fabric: [], lace: [] };
  const drawPicks = (k) => {
    const box = $('#pick-' + k);
    $$('.gimg', box).forEach(g => { URL.revokeObjectURL(g.dataset.url); g.remove(); });
    pending[k].forEach((f, i) => {
      const url = f.type.startsWith('image/') ? URL.createObjectURL(f) : '';
      const g = Object.assign(document.createElement('div'), { className: 'gimg' });
      g.dataset.url = url;
      g.innerHTML = `${url ? `<img src="${url}" alt="">` : `<div style="display:flex;align-items:center;justify-content:center;height:100%" class="hint">${esc(f.name)}</div>`}
        <span class="chip kchip ${PHOTO_KINDS[k].chip}">New</span><button type="button" class="del" title="Remove">✕</button>`;
      $('.del', g).onclick = () => { pending[k].splice(i, 1); drawPicks(k); };
      box.insertBefore(g, box.lastElementChild);
    });
  };
  $$('[data-pick]', form).forEach(inp => inp.onchange = () => {
    const k = inp.dataset.pick;
    pending[k].push(...[...inp.files].filter(f => f.type.startsWith('image/') || f.type === 'application/pdf'));
    inp.value = '';
    drawPicks(k);
  });

  // all sections are on the page; the tab row jumps to one and follows the scroll
  const tabsEl = $('#ftabs');
  const offset = () => (document.querySelector('.topbar')?.offsetHeight || 0) + tabsEl.offsetHeight;
  const markTab = (k) => $$('#ftabs .tab').forEach(x => x.classList.toggle('on', x.dataset.tab === k));
  $$('#ftabs .tab').forEach(t => t.onclick = () => {
    const pane = $('[data-pane="' + t.dataset.tab + '"]', form);
    const top = pane.getBoundingClientRect().top + scrollY - offset() - (t.dataset.tab === 'order' ? 50 : 10);
    scrollTo({ top, behavior: 'smooth' });
    markTab(t.dataset.tab);
  });
  const spy = () => {
    if (!form.isConnected) { window.removeEventListener('scroll', spy); return; }
    let cur = 'order';
    $$('[data-pane]', form).forEach(p => { if (p.getBoundingClientRect().top <= offset() + 40) cur = p.dataset.pane; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = 'design';
    markTab(cur);
  };
  window.addEventListener('scroll', spy, { passive: true });

  // ---------------- collection → categories + measurement fields ----------------
  const drawCategories = () => {
    const cats = m.categories.filter(c => +c.collection_id === collectionId && (+c.is_active || +c.id === +L.category_id));
    const collName = (m.collections.find(c => +c.id === collectionId)?.name || '').replace(' Collection', '');
    $('#cat').innerHTML = `<option value="">${cats.length ? 'Choose…' : `No ${esc(collName)} categories yet`}</option>`
      + cats.map(c => `<option value="${c.id}" data-custom="${c.has_custom_type}" ${+c.id === +L.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')
      + (can('catalog.manage') ? `<option value="__new">＋ Add a new ${esc(collName)} category…</option>` : '');
    toggleType();
  };
  const addCategory = () => {
    const collName = (m.collections.find(c => +c.id === collectionId)?.name || '').replace(' Collection', '');
    let saved = null;
    const md = modal({
      title: `New ${collName} category`,
      body: `<form class="form" id="ncf"><div class="fld"><label>Name <span class="req">*</span></label><input class="inp" name="name" placeholder="e.g. Frock, Lehenga Choli"></div>
        <label class="check"><input type="checkbox" name="has_custom_type"><span>Ask staff to type what the item is (like "Others")</span></label>
        <p class="hint">Added to the ${esc(collName)} list. Rename or hide categories later in Settings → Product categories.</p></form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Add category</button>`,
      onMount: (el, close) => {
        const f = $('#ncf', el);
        f.onsubmit = (e) => { e.preventDefault(); $('[data-save]', el).click(); };
        $('[data-save]', el).onclick = async (e) => {
          try {
            saved = await busy(e.currentTarget, () => post('/categories', { collection_id: collectionId, name: f.name.value.trim(), has_custom_type: f.has_custom_type.checked ? 1 : 0 }));
            store.meta = await get('/meta');
            m.categories = store.meta.categories;
            close(); toast(`${saved.name} added to ${collName} ✦`);
          } catch { /* shown */ }
        };
      },
    });
    md.result.then(() => { L.category_id = saved ? saved.id : L.category_id; drawCategories(); });
  };
  const toggleType = () => {
    const opt = $('#cat').selectedOptions[0];
    $('#ctype-wrap').classList.toggle('hidden', !(opt && opt.dataset.custom === '1'));
  };
  $('#cat').onchange = () => { if ($('#cat').value === '__new') return addCategory(); L.category_id = $('#cat').value || null; toggleType(); };

  const values = { ...(L.measurements || {}) };
  const readMeas = () => $$('[data-mf]', form).forEach(i => (values[i.dataset.mf] = i.value));
  let currentSec = 'shirt';
  const drawMeasurements = () => {
    $('#mpanes').innerHTML = SECTIONS.map(([sec]) => {
      const fields = meta.fields(sec, collectionId);
      const shortF = fields.filter(f => f.input_type !== 'longtext'), longF = fields.filter(f => f.input_type === 'longtext');
      return `<div data-msec="${sec}" class="${sec === currentSec ? '' : 'hidden'}">
        <div class="mgrid">${shortF.map(f => fieldInput(f, values[f.id])).join('') || '<p class="muted">No fields in this section.</p>'}</div>
        ${longF.map(f => `<div class="fld" style="margin-top:14px"><label>${esc(f.label)}</label><textarea class="inp" rows="4" data-mf="${f.id}" placeholder="Detailed instructions for the tailor…">${esc(values[f.id])}</textarea></div>`).join('')}
      </div>`;
    }).join('');
    $$('.yn button', form).forEach(b => b.onclick = () => {
      const wrap = b.closest('.mfi'), inp = $('input[type=hidden]', wrap);
      const was = inp.value === b.dataset.v;
      inp.value = was ? '' : b.dataset.v;
      $$('.yn button', wrap).forEach(x => x.classList.toggle('on', x.dataset.v === inp.value));
    });
    // Enter jumps to the next measurement
    $$('.mfi input:not([type=hidden])', form).forEach((inp, i, all) => inp.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); (all[i + 1] || inp).focus(); all[i + 1]?.select?.(); }
    });
  };
  $$('#msec .fchip').forEach(b => b.onclick = () => {
    currentSec = b.dataset.sec;
    $$('#msec .fchip').forEach(x => x.classList.toggle('on', x === b));
    $$('[data-msec]', form).forEach(p => p.classList.toggle('hidden', p.dataset.msec !== currentSec));
  });
  $$('#coll button').forEach(b => b.onclick = () => {
    readMeas();
    collectionId = +b.dataset.coll;
    $$('#coll button').forEach(x => x.classList.toggle('on', x === b));
    L.category_id = null;
    drawCategories(); drawMeasurements();
  });
  drawCategories(); drawMeasurements();

  // Order status: set automatically (Enquiry → Confirmed when a confirmation date is entered, then by the stages)
  const drawStatus = () => {
    const open = !L.status || L.status === 'enquiry' || L.status === 'confirmed';
    const st = open ? (form.order_date.value ? 'confirmed' : 'enquiry') : L.status;
    const hint = st === 'enquiry' ? 'Confirmed once a confirmation date is set'
      : st === 'confirmed' ? 'moves on as stages are done'
      : st === 'cancelled' || st === 'delivered' ? 'change it from the order page' : 'updated by the production stages';
    $("#stbox").innerHTML = `${statusChip(st)} <span class="hint" title="${hint}">${hint}</span>`;
  };
  form.order_date.addEventListener('input', drawStatus);
  // advance / balance (owner)
  if (form.advance) {
    const others = (+L.paid || 0) - (+L.advance || 0);   // part payments recorded on the lead page
    const drawBal = () => {
      const total = form.total_amount.value === '' ? null : +form.total_amount.value;
      const bal = total === null ? null : Math.round((total - others - (+form.advance.value || 0)) * 100) / 100;
      const paid = others + (+form.advance.value || 0);
      const box = $('#balbox');
      box.className = 'baltile ' + (total === null ? '' : bal > 0 ? 'due' : bal === 0 ? 'ok' : 'over');
      box.innerHTML = '<span>Balance left</span>' + (total === null ? '<em>Enter the total price</em>'
        : bal > 0 ? `<b>${fmt.money(bal)}</b>` : bal === 0 ? '<b>Paid ✓</b>' : `<b>${fmt.money(-bal)} extra</b>`);
      $('#paybar').style.width = total ? Math.min(100, Math.round(paid / total * 100)) + '%' : '0';
      $('#payhint').textContent = total === null ? 'Enter the total price to see what is left to collect.'
        : bal < 0 ? 'Received is more than the total price — please check the amounts.'
        : `Received ${fmt.money(paid)} of ${fmt.money(total)}${others ? ` (incl. ${fmt.money(others)} paid later)` : ''}.`
          + (bal > 0 ? ' Shipping is held until the balance is cleared.' : ' Payment is clear for shipping.');
    };
    form.total_amount.addEventListener('input', drawBal);
    form.advance.addEventListener('input', drawBal);
    $$('#advm button').forEach(b => b.onclick = () => { $$('#advm button').forEach(x => x.classList.toggle('on', x === b)); form.advance_method.value = b.dataset.m; });
    if (L.closed_at) $('#payhint').insertAdjacentHTML('afterend', '<p class="hint">Payments are closed for this lead</p>');
    drawBal();
  }
  form.order_date.addEventListener('change', drawStatus);
  drawStatus();

  // ---------------- colour suggestions while typing ----------------
  for (const [k] of PIECES) colourSuggest(form[`c_${k}_name`]);

  // ---------------- colour swatches ----------------
  const paintSwatches = () => PIECES.forEach(([k]) => {
    const sw = $(`[data-sw="${k}"]`); if (!sw) return;
    const txt = form[`c_${k}_code`].value || form[`c_${k}_name`].value;
    sw.style.background = txt ? colorFor(/^#/.test(form[`c_${k}_code`].value) && form[`c_${k}_code`].value.length > 3 ? form[`c_${k}_code`].value : form[`c_${k}_name`].value || txt) : '#fff';
  });
  form.addEventListener('input', e => { if (/^c_/.test(e.target.name)) paintSwatches(); });
  paintSwatches();

  // ---------------- copy from previous order ----------------
  // header chip: who the order is assigned to (kept in step with the Assigned to field)
  const asSel = $('[name=assigned_to]'), asChip = $('#aschip');
  const showAssigned = () => {
    const o = asSel.selectedOptions[0];
    const name = asSel.value ? o.textContent.split(' · ')[0] : '';
    asChip.innerHTML = '👤 ' + (name ? 'Assigned to <b>' + esc(name) + '</b>' : 'Not assigned');
    asChip.classList.toggle('none', !name);
  };
  showAssigned();
  asSel.addEventListener('change', showAssigned);
  asChip.onclick = () => { asSel.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (!asSel.disabled) setTimeout(() => asSel.focus(), 350); };

  $('[data-copy]').onclick = async () => {
    if (!customer?.id) return;
    const c = await get('/customers/' + customer.id);
    const prev = c.leads.filter(x => +x.id !== +id);
    const md = modal({
      title: 'Copy from a previous order',
      body: prev.length ? `<p class="hint" style="margin-bottom:10px">Measurements, colours and design will be copied in. You can edit everything before saving.</p>
        <table><tbody>${prev.map(p => `<tr class="click" data-pick="${p.id}"><td class="ls">${esc(p.lead_no)}</td><td>${esc(p.category)}${p.custom_type ? ' · ' + esc(p.custom_type) : ''}</td><td>${statusChip(p.status)}</td><td class="muted">${fmt.short(p.created_at)}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">This customer has no previous orders.</p>',
      onMount: (el, close) => $$('[data-pick]', el).forEach(tr => tr.onclick = () => close(+tr.dataset.pick)),
    });
    const pick = await md.result;
    if (!pick) return;
    const src = await get('/leads/' + pick);
    Object.assign(values, src.measurements);
    if (+src.collection_id !== collectionId) { collectionId = +src.collection_id; $$('#coll button').forEach(x => x.classList.toggle('on', +x.dataset.coll === collectionId)); }
    if (!form.category_id.value) { L.category_id = src.category_id; drawCategories(); if (src.custom_type) form.custom_type.value = src.custom_type; }
    drawMeasurements();
    for (const [k] of PIECES) { const c = src.colors.find(x => x.piece === k) || {}; form[`c_${k}_name`].value = c.color_name || ''; form[`c_${k}_code`].value = c.color_code || ''; form[`c_${k}_desc`].value = c.description || ''; }
    for (const [k] of DESIGN) form[`d_${k}`].value = src.design?.[k] || '';
    paintSwatches();
    toast(`Copied from ${src.lead_no}`);
  };

  // ---------------- fabric & lace ----------------
  const stockOn = can('stock.view'), useOn = can('stock.use');
  let items = [];
  const itemOf = (v) => items.find(i => +i.id === +v);
  const have = L.materials || [];
  $('#mat-have').innerHTML = have.length ? `<div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Already on this order</th><th>For</th><th class="num">Qty</th><th>Status</th></tr></thead><tbody>
    ${have.map(x => `<tr><td><b>${esc(x.material_name || x.description)}</b>${x.material_color ? ' · ' + esc(x.material_color) : ''}</td><td>${PIECE_L[x.piece] || esc(x.piece)} · ${esc(x.purpose)}</td>
      <td class="num">${+x.qty ? fmt.qty(x.qty, x.unit) : '—'}</td><td><span class="chip ${LM_STATUS[x.status]?.[1] || ''}">${LM_STATUS[x.status]?.[0] || esc(x.status)}</span></td></tr>`).join('')}
    </tbody></table><p class="hint" style="margin-top:6px">Reserve, mark used, release or return these on the order page → Fabric &amp; Lace.</p></div>` : '';
  const stockOpts = (kind) => items.filter(i => i.kind === kind && (+i.is_active !== 0)).map(i => `<option value="${i.id}">${esc(i.name)}${i.color ? ' · ' + esc(i.color) : ''} — ${fmt.qty(i.free_stock, i.unit)} free</option>`).join('');
  const rowsBox = $('#mat-rows');
  const addRow = () => {
    const r = document.createElement('div');
    r.className = 'mat-row';
    r.innerHTML = `
      <div class="fld"><label>For</label><select class="inp" data-k="purpose"><option value="fabric">Fabric</option><option value="lining">Lining</option><option value="lace">Lace</option></select></div>
      <div class="fld"><label>Piece</label><select class="inp" data-k="piece"><option value="overall">Overall (whole outfit)</option><option value="shirt">Shirt</option><option value="bottom">Bottom</option><option value="dupatta">Dupatta</option><option value="other">Other</option></select></div>
      <div class="fld mat-type"><label>Fabric type</label>${stockOn ? `<select class="inp" data-k="material_id"><option value="">Choose from stock…</option>
          <optgroup label="Fabric">${stockOpts('fabric')}</optgroup><optgroup label="Lace">${stockOpts('lace')}</optgroup><option value="__own">Not from stock (customer's own / outside)</option></select>` : ''}
        <input class="inp ${stockOn ? 'hidden' : ''}" data-k="description" placeholder="Describe the fabric, e.g. Customer's own pure silk" style="${stockOn ? 'margin-top:8px' : ''}"></div>
      <div class="fld mat-qty"><label>Quantity needed</label><div class="qty2">
        <div class="inp-unit"><input class="inp" data-k="m" type="number" min="0" step="1" inputmode="numeric" placeholder="0"><span data-u>m</span></div>
        <div class="inp-unit" data-cmwrap><input class="inp" data-k="cm" type="number" min="0" max="99" step="1" inputmode="numeric" placeholder="0"><span>cm</span></div></div></div>
      ${useOn && stockOn ? `<div class="fld"><label>Stock</label><select class="inp" data-k="action"><option value="reserve">Reserve for this order</option><option value="use">Already cut (used)</option><option value="plan">Just note it</option></select></div>` : ''}
      <button type="button" class="btn plain sm mat-del" title="Remove this row">✕</button>
      <p class="hint mat-msg" data-msg></p>`;
    rowsBox.appendChild(r);
    const g = (k) => $(`[data-k="${k}"]`, r);
    const sel = g('material_id');
    sel?.addEventListener('change', () => {
      g('description').classList.toggle('hidden', sel.value !== '__own');
      const it = itemOf(sel.value);
      const piece = it?.unit === 'piece';
      $('[data-u]', r).textContent = piece ? 'pcs' : 'm';
      $('[data-cmwrap]', r).classList.toggle('hidden', piece);
      if (it && it.kind === 'lace' && g('purpose').value === 'fabric') g('purpose').value = 'lace';
      check(r, false);
    });
    g('cm').addEventListener('input', () => { const c = g('cm'); if (+c.value > 99) { g('m').value = (+g('m').value || 0) + Math.floor(+c.value / 100); c.value = +c.value % 100; } check(r, false); });
    g('m').addEventListener('input', () => check(r, false));
    // the big-amount question comes when the person leaves the quantity, then they carry on as normal
    for (const k of ['m', 'cm']) {
      // ask when leaving the quantity box; after "Yes" carry on into the field they were going to
      g(k).addEventListener('focusout', (e) => {
        const next = e.relatedTarget;
        if (next && (next === g('m') || next === g('cm'))) return;   // still inside the quantity
        check(r, true, next);
      });
      g(k).addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (k === 'm' && !$('[data-cmwrap]', r).classList.contains('hidden')) return g('cm').focus();
        const all = $$('input:not([type=hidden]):not(.hidden), select, textarea', form).filter(x => !x.disabled && x.offsetParent);
        all[all.indexOf(g(k)) + 1]?.focus();
      });
    }
    $('.mat-del', r).onclick = () => { r.remove(); if (!rowsBox.children.length) addRow(); };
    return r;
  };
  const qtyOf = (r) => {
    const it = itemOf($('[data-k="material_id"]', r)?.value);
    const mm = +$('[data-k="m"]', r).value || 0, cm = +$('[data-k="cm"]', r).value || 0;
    return it?.unit === 'piece' ? mm : Math.round((mm + cm / 100) * 100) / 100;
  };
  const check = async (r, ask, next) => {
    const it = itemOf($('[data-k="material_id"]', r)?.value);
    const q = qtyOf(r), msg = $('[data-msg]', r), unit = it?.unit || 'metre';
    r.classList.remove('short', 'big');
    msg.textContent = '';
    if (!q) { if (it) msg.textContent = `${fmt.qty(it.free_stock, it.unit)} free in stock`; return; }
    const free = it ? +it.free_stock : null;
    if (it && q > free) {
      r.classList.add('short');
      msg.textContent = `⚠ Only ${fmt.qty(free, unit)} of ${it.name} is free in stock — ${fmt.qty(Math.round((q - free) * 100) / 100, unit)} short.`;
    } else if (it) msg.textContent = `${fmt.qty(free, unit)} free · ${fmt.qty(Math.round((free - q) * 100) / 100, unit)} left after this order`;
    if (unit === 'metre' && q > BIG_METRES) {
      r.classList.add('big');
      if (ask && r.dataset.okQty !== String(q)) {
        const ok = await confirmBox(`You entered ${fmt.qty(q, 'metre')}${it ? ` of ${it.name}` : ''} — that is more than ${BIG_METRES} m. Is this correct?`, { ok: 'Yes, it is correct', title: 'Large quantity' });
        if (ok) { r.dataset.okQty = String(q); next?.focus?.(); }
        else { const m = $('[data-k="m"]', r); m.focus(); m.select(); }
      }
    }
  };
  addRow();
  $('[data-addrow]').onclick = () => $('[data-k="purpose"]', addRow()).focus();
  if (stockOn) get('/materials').then(r => {
    items = r.rows;
    rememberColours(items.map(x => x.color));
    $$('[data-k="material_id"]', rowsBox).forEach(sel => {
      const keep = sel.value;
      sel.innerHTML = `<option value="">Choose from stock…</option><optgroup label="Fabric">${stockOpts('fabric')}</optgroup><optgroup label="Lace">${stockOpts('lace')}</optgroup><option value="__own">Not from stock (customer's own / outside)</option>`;
      sel.value = keep;
    });
  }).catch(() => {});

  // rows to add after the lead is saved; asks first if stock is short or a quantity is large
  const collectMaterials = async () => {
    const out = [];
    for (const r of $$('.mat-row', rowsBox)) {
      const v = (k) => $(`[data-k="${k}"]`, r)?.value ?? '';
      const mid = v('material_id'), it = itemOf(mid), q = qtyOf(r);
      const own = !stockOn || mid === '__own';
      const desc = v('description').trim();
      if (!it && !(own && desc)) { if (q) { toast('Choose the fabric type for each quantity you entered', 'err'); ($('[data-k="material_id"]', r) || $('[data-k="description"]', r)).focus(); return null; } continue; }
      if (it && !q) { toast(`Enter how much ${it.name} is needed`, 'err'); $('[data-k="m"]', r).focus(); return null; }
      let action = v('action') || 'plan';
      if (it && q > +it.free_stock && action !== 'plan') {
        const ok = await confirmBox(`Only ${fmt.qty(it.free_stock, it.unit)} of ${it.name} is free, but ${fmt.qty(q, it.unit)} is needed. Add it as a note only (no stock change) and order more fabric?`, { ok: 'Add as a note', title: 'Not enough in stock' });
        if (!ok) { $('[data-k="m"]', r).focus(); return null; }
        action = 'plan';
      }
      if ((it?.unit || 'metre') === 'metre' && q > BIG_METRES && r.dataset.okQty !== String(q)) {
        const ok = await confirmBox(`${fmt.qty(q, 'metre')}${it ? ` of ${it.name}` : ''} is more than ${BIG_METRES} m. Is this correct?`, { ok: 'Yes, it is correct', title: 'Large quantity' });
        if (!ok) { $('[data-k="m"]', r).focus(); return null; }
        r.dataset.okQty = String(q);
      }
      const row = { purpose: v('purpose'), piece: v('piece'), qty: q, action: it && useOn ? action : 'plan' };
      if (it) row.material_id = it.id;
      if (desc && own) row.description = desc;
      out.push(row);
    }
    return out;
  };

  // ---------------- save ----------------
  form.onsubmit = async (e) => {
    e.preventDefault();
    readMeas();
    const v = Object.fromEntries(new FormData(form));
    const body = {
      collection_id: collectionId, category_id: v.category_id, custom_type: $('#ctype-wrap').classList.contains('hidden') ? '' : v.custom_type,
      package_items: v.package_items, enquiry_date: v.enquiry_date, order_date: v.order_date, delivery_date: v.delivery_date,
      shipping_city: v.shipping_city, assigned_to: v.assigned_to, description: v.description, notes: v.notes,
      measurements: values,
      colors: [...PIECES.map(([k]) => ({ piece: k, color_name: v[`c_${k}_name`], color_code: v[`c_${k}_code`], description: v[`c_${k}_desc`] })),
        { piece: 'other', description: v.c_other_desc }],
      design: Object.fromEntries(DESIGN.map(([k]) => [k, v[`d_${k}`]])),
    };
    if ('total_amount' in v) body.total_amount = v.total_amount;
    if ('advance' in v && !L.closed_at) { body.advance = v.advance; body.advance_method = v.advance_method; }
    if (customer?.id) body.customer_id = customer.id;
    else if (!id) {
      if (!v.nc_name && !v.nc_phone) { toast('Please choose a customer or add a new one', 'err'); $('#csearch')?.focus(); return; }
      body.customer = { name: v.nc_name, phone: v.nc_phone, city: v.nc_city, alt_phone: v.nc_alt_phone };
    } else if (!customer) {
      if (!v.nc_name && !v.nc_phone) { toast('Please choose a customer', 'err'); return; }
      body.customer = { name: v.nc_name, phone: v.nc_phone, city: v.nc_city, alt_phone: v.nc_alt_phone };
    }
    const mats = await collectMaterials();
    if (mats === null) return;
    // jump to the tab holding an invalid field
    const btn = form.querySelector('button[type=submit]');
    try {
      const saved = await busy(btn, () => id ? put('/leads/' + id, body) : post('/leads', body));
      let matFail = 0;
      for (const mt of mats) { try { await post(`/leads/${saved.id}/materials`, mt); } catch { matFail++; } }
      if (matFail) toast(`${matFail} fabric row${matFail === 1 ? '' : 's'} could not be added — see the message above`, 'err');
      const waiting = pending.design.length + pending.fabric.length + pending.lace.length;
      let up = 0;
      if (waiting) {
        btn.disabled = true; btn.textContent = 'Uploading photos…';
        for (const k of ['design', 'fabric', 'lace']) up += await uploadPhotos(saved.id, pending[k], k);
      }
      toast((id ? 'Saved' : `Lead ${saved.lead_no} created ✦`) + (waiting ? ` · ${up} of ${waiting} photo${waiting === 1 ? '' : 's'} uploaded` : ''));
      ctx.changed();
      ctx.go('#/leads/' + saved.id);
    } catch (err) {
      const f = err.data?.fields?.[0];
      if (f) {
        const inp = form.querySelector(`[name="${f}"], [name="nc_${f}"]`);
        const pane = inp?.closest('[data-pane]');
        if (pane) $(`#ftabs [data-tab="${pane.dataset.pane}"]`).click();
        inp?.classList.add('err'); inp?.focus();
      }
    }
  };
}

function fieldInput(f, val) {
  const v = val ?? '';
  const id = f.id;
  if (f.input_type === 'yesno') {
    return `<div class="mfi"><label>${esc(f.label)}</label><input type="hidden" data-mf="${id}" value="${esc(v)}">
      <div class="yn"><button type="button" data-v="yes" class="${v === 'yes' ? 'on' : ''}">Yes</button><button type="button" data-v="no" class="no ${v === 'no' ? 'on' : ''}">No</button></div></div>`;
  }
  if (f.input_type === 'select') {
    return `<div class="mfi"><label>${esc(f.label)}</label><select data-mf="${id}"><option value="">—</option>${(f.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  }
  if (f.input_type === 'text') {
    return `<div class="mfi textf" style="grid-column:span 2"><label>${esc(f.label)}</label><input data-mf="${id}" value="${esc(v)}"></div>`;
  }
  return `<div class="mfi"><label>${esc(f.label)}${f.unit ? ` <span style="text-transform:none">(${esc(f.unit)})</span>` : ''}</label><input data-mf="${id}" value="${esc(v)}" inputmode="decimal" placeholder="—"></div>`;
}
