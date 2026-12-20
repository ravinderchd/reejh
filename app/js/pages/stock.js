import { get, post, put, del, qs, api, blobUrl } from '../api.js';
import { shrinkImage, maxUploadMb } from '../upload.js';

// photos of stock items: loaded with the sign-in token, cached for the session
const picCache = new Map();
const picUrl = (m) => { const k = m.id + ':' + m.image_v; if (!picCache.has(k)) picCache.set(k, blobUrl(`/materials/${m.id}/image?v=${m.image_v}`).catch(() => null)); return picCache.get(k); };
const showPic = async (el, m) => { if (!el || !m.image_v) return; const u = await picUrl(m); if (u) { el.style.backgroundImage = `url("${u}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; el.classList.add('has-pic'); } };
import { store, can } from '../store.js';
import { esc, fmt, icon, modal, busy, toast, toastErr, confirmBox, swatchBg, colourSuggest, rememberColours, sparkles, animate, stagger, skeleton, empty, downloadCsv, debounce, $, $$ } from '../ui.js';

const TXN = {
  OPENING: ['Opening stock', '+', 'stock.adjust'], PURCHASE: ['Purchase / received', '+', 'stock.add'], RETURN: ['Returned to stock', '+', 'stock.add'],
  USE: ['Used', '−', 'stock.use'], REMOVE: ['Removed (damaged / lost)', '−', 'stock.adjust'],
  ADJUST_IN: ['Adjustment (add)', '+', 'stock.adjust'], ADJUST_OUT: ['Adjustment (deduct)', '−', 'stock.adjust'],
  RESERVE: ['Reserved for order', '◔', null], UNRESERVE: ['Reservation released', '◑', null],
};

export async function render(ctx) {
  const kind = ctx.params[0];
  const K = kind === 'lace' ? 'Lace' : 'Fabric';
  ctx.title(K + ' stock', 'Inventory / ' + K);
  const cat = ctx.query.get('category') || '', low = ctx.query.get('low') === '1', q = ctx.query.get('q') || '';
  ctx.view.innerHTML = skeleton(2) + skeleton(6);
  const d = await get('/materials' + qs({ kind, category: cat, low: low ? 1 : '', q }));
  if (!ctx.alive()) return;
  const cats = store.meta.material_categories.filter(c => c.kind === kind && +c.is_active);
  const t = d.totals || { categories: 0, items: 0, available_metres: 0, available_pieces: 0, low_stock_items: 0 };
  const byCat = [];
  for (const m of d.rows) {
    const key = m.category || 'Uncategorised';
    let c = byCat.find(x => x.name === key);
    if (!c) byCat.push(c = { name: key, items: 0, m: 0, p: 0 });
    c.items++; c[m.unit === 'piece' ? 'p' : 'm'] += +m.available_stock;
  }
  const totalIn = (m) => +m.opening_stock + +m.stock_added + +m.stock_returned + Math.max(0, +m.stock_adjusted);
  const setQ = (p) => ctx.go(`#/stock/${kind}` + qs({ category: cat, low: low ? 1 : '', q, ...p }));

  ctx.view.innerHTML = `
  <section class="band" style="padding:20px 26px">
    <div class="row" style="position:relative"><div><div class="eyebrow">${K} stock</div><h1 style="font-size:32px">${K} <em class="g">collection</em></h1></div>
      <span class="spacer"></span>
      <div class="row">
        ${can('stock.export') ? `<button class="pill" style="background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.5)" data-export><span class="lbl">Export</span><span class="dot">⤓</span></button>
          <button class="pill" style="background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.5)" data-print><span class="lbl">Print</span><span class="dot">⎙</span></button>` : ''}
        ${can('stock.add') || can('stock.use') || can('stock.adjust') ? `<button class="pill solid" data-entry><span class="lbl">Stock entry</span><span class="dot">±</span></button>` : ''}
        ${can('materials.manage') ? `<button class="pill solid" data-additem><span class="lbl">New ${kind}</span><span class="dot">＋</span></button>` : ''}
      </div></div>
    <div class="stats" style="margin-top:16px">
      <div class="stat"><b data-count="${cats.length}">0</b><span>Categories</span></div>
      <div class="stat"><b data-count="${t.items || 0}">0</b><span>${kind === 'lace' ? 'Lace types' : 'Fabric types'}</span></div>
      <div class="stat"><b data-count="${fmt.num(t.available_metres)}" data-suffix=" m">0</b><span>Available</span></div>
      <div class="stat"><b data-count="${fmt.num(t.available_pieces)}" data-suffix=" pcs">0</b><span>Available</span></div>
      <div class="stat"><b data-count="${fmt.num(t.total_consumed)}">0</b><span>Total consumed</span></div>
      <div class="stat"><b>+${fmt.num(d.today?.qty_in)} / −${fmt.num(d.today?.qty_out)}</b><span>Today in / out</span></div>
      <a class="stat ${+t.low_stock_items ? 'warn' : ''}" href="#/stock/${kind}?low=1"><b data-count="${t.low_stock_items || 0}">0</b><span>Low stock</span></a>
    </div>
    <div class="formula"><b>Available</b> = Opening + Added + Returned − Used − Removed (± count adjustments)
      ${can('reports.stock') || can('reports.view') ? `<a href="#/reports?kind=${kind}">Daily stock report →</a>` : ''}</div>
  </section>

  <section class="panel stock-layout">
    <aside>
      <div class="eyebrow">Categories</div>
      <div class="filters" style="margin-top:8px">
        <button class="fchip ${!cat && !low ? 'on' : ''}" data-cat="">All</button>
        ${cats.map(c => `<button class="fchip ${+cat === +c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}
        <button class="fchip ${low ? 'on' : ''}" data-low>⚠ Low stock</button>
      </div>
      ${byCat.length ? `<div class="eyebrow" style="margin-top:18px">Quantity by category</div>
      <table class="bycat">${byCat.map(c => `<tr><td>${esc(c.name)}<span class="sub-line">${c.items} item${c.items === 1 ? '' : 's'}</span></td><td class="num">${c.m ? fmt.num(c.m) + ' m' : ''}${c.m && c.p ? '<br>' : ''}${c.p ? fmt.num(c.p) + ' pcs' : ''}${!c.m && !c.p ? '0' : ''}</td></tr>`).join('')}</table>` : ''}
    </aside>
    <div style="min-width:0">
      <div class="row" style="margin-bottom:14px"><input class="inp" style="max-width:300px" placeholder="Search ${kind}…" value="${esc(q)}" data-q>
        <span class="spacer"></span><span class="hint">${d.rows.length} item(s)</span></div>
      ${d.rows.length ? `
      <div class="swatches">${d.rows.map(m => {
        const avail = +m.available_stock, free = +m.free_stock, min = +m.min_qty;
        const isLow = min > 0 && avail <= min;
        const pct = Math.max(2, Math.min(100, (free / Math.max(avail, min * 3, 1)) * 100));
        return `<div class="sw" data-item="${m.id}"><div class="img" style="${swatchBg(m.color, m.name)}" data-pic="${m.id}">
            ${avail <= 0 ? '<span class="chip red">Out</span>' : isLow ? '<span class="chip amber">Low</span>' : ''}</div>
          <div class="t"><b>${esc(m.name)}${m.color ? ' · ' + esc(m.color) : ''}</b>
            <span>${fmt.qty(free, m.unit)} free${+m.reserved_stock ? ` · ${fmt.qty(m.reserved_stock, m.unit)} reserved` : ''}</span>
            <div class="bar ${isLow ? 'low' : ''}"><i data-w="${pct.toFixed(0)}"></i></div></div></div>`;
      }).join('')}</div>
      <div class="tbl-wrap" style="margin-top:20px" id="sheet"><table>
        <thead><tr><th>${K}</th><th>Category</th><th>Unit</th><th class="num">Opening</th><th class="num">Added</th><th class="num">Returned</th><th class="num">Total qty</th><th class="num">Used</th><th class="num">Removed</th>
          <th class="num">Remaining</th><th class="num">Reserved</th><th class="num">Free</th><th class="num">Min</th><th>Updated</th></tr></thead>
        <tbody>${d.rows.map(m => {
          const isLow = +m.min_qty > 0 && +m.available_stock <= +m.min_qty;
          return `<tr class="click" data-item="${m.id}">
            <td><b>${esc(m.name)}</b>${m.color ? ' · ' + esc(m.color) : ''}${m.sub_type ? `<span class="sub-line">${esc(m.sub_type)}</span>` : ''}</td>
            <td>${esc(m.category || '—')}</td><td>${m.unit === 'piece' ? 'pcs' : 'm'}</td>
            <td class="num">${fmt.num(m.opening_stock)}</td><td class="num">${fmt.num(m.stock_added)}</td><td class="num">${fmt.num(m.stock_returned)}</td>
            <td class="num">${fmt.num(totalIn(m))}</td><td class="num">${fmt.num(m.stock_used)}</td><td class="num">${+m.stock_removed ? fmt.num(m.stock_removed) : '—'}</td>
            <td class="num"><b>${fmt.num(m.available_stock)}</b></td><td class="num">${+m.reserved_stock ? fmt.num(m.reserved_stock) : '—'}</td>
            <td class="num">${isLow ? `<span class="chip ${+m.available_stock <= 0 ? 'red' : 'amber'}">${fmt.num(m.free_stock)}</span>` : fmt.num(m.free_stock)}</td>
            <td class="num muted">${+m.min_qty ? fmt.num(m.min_qty) : '—'}</td><td class="muted nowrap">${fmt.short(m.last_updated)}</td></tr>`;
        }).join('')}</tbody></table></div>`
      : empty(low ? 'Nothing is low ✦' : `No ${kind} items yet`, low ? '' : ` Add your ${kind} types to start tracking stock.`, can('materials.manage') && !low ? `<button class="btn" data-additem2>＋ Add ${kind}</button>` : '')}
    </div>
  </section>`;

  sparkles($('.band', ctx.view), 5);
  stagger(ctx.view, '.sw, tbody tr');
  for (const m of d.rows) if (m.image_v) showPic($(`[data-pic="${m.id}"]`, ctx.view), m);
  animate(ctx.view);

  $$('[data-cat]').forEach(b => b.onclick = () => ctx.go(`#/stock/${kind}` + qs({ category: b.dataset.cat })));
  $('[data-low]').onclick = () => ctx.go(`#/stock/${kind}` + qs({ low: low ? '' : 1 }));
  const qi = $('[data-q]'); qi.oninput = debounce(() => setQ({ q: qi.value.trim() }), 400);
  if (q) { qi.focus(); qi.setSelectionRange(q.length, q.length); }
  $$('[data-item]').forEach(el => el.onclick = () => itemModal(ctx, +el.dataset.item));
  $('[data-additem]')?.addEventListener('click', () => itemForm(ctx, kind));
  $('[data-additem2]')?.addEventListener('click', () => itemForm(ctx, kind));
  $('[data-entry]')?.addEventListener('click', () => entryForm(ctx, kind, null, d.rows));
  $('[data-export]')?.addEventListener('click', () => downloadCsv(`${kind}-stock-${fmt.today()}.csv`, [
    [K, 'Colour', 'Category', 'Unit', 'Opening', 'Added', 'Returned', 'Adjusted (net)', 'Total qty', 'Used', 'Removed', 'Remaining', 'Reserved', 'Free', 'Min', 'Last updated'],
    ...d.rows.map(m => [m.name, m.color, m.category, m.unit, m.opening_stock, m.stock_added, m.stock_returned, m.stock_adjusted, totalIn(m), m.stock_used, m.stock_removed,
      m.available_stock, m.reserved_stock, m.free_stock, m.min_qty, m.last_updated])]));
  $('[data-print]')?.addEventListener('click', () => printSheet(K, d.rows, totalIn));

  const open = ctx.query.get('item');
  if (open) itemModal(ctx, +open);
}

// ------------------------------------------------------------------ item detail + ledger
async function itemModal(ctx, id) {
  let m;
  try { m = await get('/materials/' + id); } catch (e) { return toastErr(e); }
  if (ctx.query.get('item')) history.replaceState(null, '', location.hash.replace(/([?&])item=\d+&?/, '$1').replace(/[?&]$/, ''));
  modal({
    title: m.name + (m.color ? ' · ' + m.color : ''), wide: true,
    body: `<div class="row item-head" style="gap:16px;margin-bottom:16px;align-items:flex-start">
        <div class="item-sw ${m.image_v ? 'zoom' : ''}" style="width:110px;height:110px;border-radius:14px;${swatchBg(m.color, m.name)};flex-shrink:0" data-mpic></div>
        <div class="kv" style="flex:1">
          <div><span>Available</span><b class="serif" style="font-size:26px">${fmt.qty(m.available_stock, m.unit)}</b></div>
          <div><span>Reserved</span><b class="serif" style="font-size:26px">${fmt.qty(m.reserved_stock, m.unit)}</b></div>
          <div><span>Free to use</span><b class="serif" style="font-size:26px;color:var(--ruby)">${fmt.qty(m.free_stock, m.unit)}</b></div>
          <div><span>Low-stock level</span><b>${+m.min_qty ? fmt.qty(m.min_qty, m.unit) : 'not set'}</b></div>
          <div><span>Category</span><b>${esc(m.category || '—')}</b></div>
          ${m.rate ? `<div><span>Rate</span><b>${fmt.money(m.rate)} / ${m.unit === 'piece' ? 'pc' : 'm'}</b></div>` : ''}
        </div></div>
      ${m.notes ? `<div class="spec" style="margin-bottom:14px">${esc(m.notes)}</div>` : ''}
      <div class="row" style="margin-bottom:14px">
        ${can('stock.add') ? '<button class="btn sm" data-e="PURCHASE">＋ Add stock</button>' : ''}
        ${can('stock.use') ? '<button class="btn ghost sm" data-e="USE">− Use</button>' : ''}
        ${can('stock.add') ? '<button class="btn ghost sm" data-e="RETURN">↩ Return</button>' : ''}
        ${can('stock.adjust') ? '<button class="btn ghost sm" data-e="ADJUST_IN">± Adjust</button><button class="btn ghost sm" data-e="REMOVE">Remove</button>' : ''}
        <span class="spacer"></span>
        ${can('materials.manage') ? `<button class="btn plain sm" data-edit>${icon('edit')} Edit</button><button class="btn plain sm" data-del style="color:var(--red)">${icon('trash')}</button>` : ''}
      </div>
      ${m.orders.length ? `<div class="eyebrow" style="margin-bottom:6px">Reserved for orders</div><div class="filters" style="margin-bottom:14px">${m.orders.map(o => `<a class="fchip" href="#/leads/${o.lead_id}">${esc(o.lead_no)} · ${esc(o.customer_name)} · ${fmt.qty(o.qty, m.unit)}</a>`).join('')}</div>` : ''}
      <div class="eyebrow" style="margin-bottom:6px">Stock history</div>
      <div class="tbl-wrap"><table class="ledger"><thead><tr><th>Date</th><th>Entry</th><th class="num">Qty</th><th>Order</th><th>Note</th><th>By</th><th></th></tr></thead><tbody>
      ${m.ledger.map(t => `<tr class="${t.voided_at ? 'void' : ''}">
        <td class="nowrap">${fmt.date(t.txn_date)}</td><td>${TXN[t.txn_type][0]}</td>
        <td class="num nowrap"><b style="color:${TXN[t.txn_type][1] === '+' ? 'var(--sage)' : TXN[t.txn_type][1] === '−' ? 'var(--ruby)' : 'var(--muted)'}">${TXN[t.txn_type][1]}${fmt.num(t.qty)}</b></td>
        <td>${t.lead_no ? `<a href="#/leads/${t.lead_id}">${esc(t.lead_no)}</a>` : ''}</td>
        <td>${esc(t.note || '')}${t.supplier ? ` <span class="muted">· ${esc(t.supplier)}</span>` : ''}${t.voided_at ? `<span class="sub-line" style="text-decoration:none">Void: ${esc(t.void_reason)}</span>` : ''}</td>
        <td class="muted nowrap">${esc(t.user_name || '')}<span class="sub-line">${fmt.dt(t.created_at)}</span></td>
        <td>${can('stock.adjust') && !t.voided_at && !['RESERVE', 'UNRESERVE'].includes(t.txn_type) ? `<button class="btn plain sm" data-void="${t.id}">Void</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No entries yet</td></tr>'}
      </tbody></table></div>`,
    onMount: (el, close) => {
      if (m.image_v) {
        const box = $('[data-mpic]', el);
        showPic(box, m);
        box.onclick = async () => { const u = await picUrl(m); if (!u) return; const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${u}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); };
      }
      $$('[data-e]', el).forEach(b => b.onclick = () => { close(); entryForm(ctx, m.kind, m, null, b.dataset.e); });
      $('[data-edit]', el)?.addEventListener('click', () => { close(); itemForm(ctx, m.kind, m); });
      $('[data-del]', el)?.addEventListener('click', async () => {
        if (!(await confirmBox(`Delete ${m.name}? Its history is kept and the Owner can restore it.`, { ok: 'Delete', danger: true }))) return;
        try { await del('/materials/' + m.id); close(); toast('Deleted'); reload(ctx); } catch (e) { toastErr(e); }
      });
      $$('[data-void]', el).forEach(b => b.onclick = () => modal({
        title: 'Void this entry?',
        body: `<p class="muted" style="margin-bottom:12px">The entry stays in the history, crossed out, and the stock balance is corrected.</p>
          <div class="fld"><label>Reason <span class="req">*</span></label><input class="inp" name="reason" id="vr"></div>`,
        foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-ok>Void entry</button>`,
        onMount: (vel, vclose) => {
          $('#vr', vel).focus();
          $('[data-ok]', vel).onclick = async (e) => {
            const reason = $('#vr', vel).value.trim();
            if (!reason) return toast('Please give a reason', 'err');
            try { await busy(e.currentTarget, () => post(`/stock/transactions/${b.dataset.void}/void`, { reason })); vclose(); close(); toast('Entry voided'); ctx.changed(); reload(ctx, id); } catch { /* shown */ }
          };
        },
      }));
    },
  });
}

// ------------------------------------------------------------------ stock entry
function groupOpts(rows) {
  const groups = new Map();
  for (const m of rows) { const k = m.category || 'Uncategorised'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
  return [...groups].map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(m => `<option value="${m.id}" data-unit="${m.unit}">${esc(m.name)}${m.color ? ' · ' + esc(m.color) : ''} — ${fmt.qty(m.available_stock ?? 0, m.unit)}</option>`).join('')}</optgroup>`).join('');
}

async function entryForm(ctx, kind, item, rows, preset) {
  if (!item && !rows) rows = (await get('/materials' + qs({ kind }))).rows;
  const types = Object.entries(TXN).filter(([, [, , perm]]) => perm && can(perm));
  modal({
    title: item ? `${item.name}${item.color ? ' · ' + item.color : ''}` : 'Stock entry',
    body: `<form class="form" id="ef">
      ${item ? `<input type="hidden" name="material_id" value="${item.id}">` : `<div class="fld"><label>${kind === 'lace' ? 'Lace' : 'Fabric'} <span class="req">*</span></label>
        <select class="inp" name="material_id"><option value="">${rows.length ? 'Choose…' : `No ${kind} items yet`}</option>${groupOpts(rows)}
          ${can('materials.manage') ? `<option value="__new">＋ Add a new ${kind} item…</option>` : ''}</select>
        ${rows.length ? '' : `<p class="hint">Categories (e.g. ${esc(store.meta.material_categories.filter(c => c.kind === kind && +c.is_active).slice(0, 3).map(c => c.name).join(', ') || '—')}) group your items. Add the actual ${kind} you hold — name, colour, unit and opening stock — then record entries here.</p>`}</div>`}
      <div class="fgrid">
        <div class="fld"><label>Entry type</label><select class="inp" name="txn_type">${types.map(([k, [l]]) => `<option value="${k}" ${k === (preset || 'PURCHASE') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="fld"><label>Quantity <span class="req">*</span></label><div class="inp-unit"><input class="inp" name="qty" type="number" step="0.01" min="0" inputmode="decimal"><span id="eu">${item?.unit === 'piece' ? 'pcs' : 'm'}</span></div></div>
        <div class="fld"><label>Date</label><input class="inp" type="date" name="txn_date" value="${fmt.today()}" max="${fmt.today()}"></div>
        <div class="fld" data-sup><label>Supplier</label><input class="inp" name="supplier"></div>
        <div class="fld hidden" data-lead><label>For order (LS no.)</label><input class="inp" name="lead_no" placeholder="LS-0001"></div>
      </div>
      <div class="fld"><label>Note <span class="req hidden" data-noteReq>*</span></label><input class="inp" name="note"></div>
      <p class="hint" data-explain></p></form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save entry</button>`,
    onMount: (el, close) => {
      const f = $('#ef', el);
      const sync = () => {
        const t = f.txn_type.value;
        $('[data-sup]', el).classList.toggle('hidden', t !== 'PURCHASE');
        $('[data-lead]', el).classList.toggle('hidden', t !== 'USE' && t !== 'RETURN');
        $('[data-noteReq]', el).classList.toggle('hidden', !['ADJUST_IN', 'ADJUST_OUT', 'REMOVE'].includes(t));
        $('[data-explain]', el).textContent = {
          PURCHASE: 'New stock received from a supplier.', USE: 'Fabric cut or lace used. To hold stock for an order, reserve it from the lead page instead.',
          RETURN: 'Unused fabric/lace put back into stock.', REMOVE: 'Damaged, lost or given away. Please add a note.',
          ADJUST_IN: 'Correction after a physical count (adds). Please add a note.', ADJUST_OUT: 'Correction after a physical count (deducts). Please add a note.',
          OPENING: 'Starting quantity when you begin tracking this item.',
        }[t] || '';
      };
      f.txn_type.onchange = sync; sync();
      let prev = '';
      if (f.material_id.tagName === 'SELECT') f.material_id.onchange = () => {
        if (f.material_id.value === '__new') {
          f.material_id.value = prev;
          itemForm(ctx, kind, null, (saved) => {
            rows.push(saved);
            f.material_id.innerHTML = `<option value="">Choose…</option>${groupOpts(rows)}<option value="__new">＋ Add a new ${kind} item…</option>`;
            f.material_id.value = String(saved.id); f.material_id.onchange();
          });
          return;
        }
        prev = f.material_id.value;
        const o = f.material_id.selectedOptions?.[0]; if (o) $('#eu', el).textContent = o.dataset.unit === 'piece' ? 'pcs' : 'm';
      };
      $('[data-save]', el).onclick = async (e) => {
        const v = Object.fromEntries(new FormData(f));
        if (!v.material_id) return toast('Please choose an item', 'err');
        try { await busy(e.currentTarget, () => post('/stock/transactions', v)); close(); toast('Stock updated ✦'); ctx.changed(); reload(ctx); } catch { /* shown */ }
      };
    },
  });
}

// ------------------------------------------------------------------ add / edit item
function itemForm(ctx, kind, m = null, onSaved = null) {
  const cats = store.meta.material_categories.filter(c => c.kind === kind && +c.is_active);
  get('/materials').then(r => rememberColours(r.rows.map(x => x.color))).catch(() => {});
  const defMin = (u) => store.meta.settings[u === 'piece' ? 'default_min_qty_piece' : 'default_min_qty_metre'] || 0;
  modal({
    title: m ? 'Edit ' + m.name : `New ${kind}`,
    body: `<form class="form" id="mf"><div class="fgrid">
      <div class="fld"><label>${kind === 'lace' ? 'Lace name' : 'Fabric type'} <span class="req">*</span></label><input class="inp" name="name" value="${esc(m?.name)}" placeholder="${kind === 'lace' ? 'e.g. Gota Patti' : 'e.g. Georgette'}"></div>
      <div class="fld"><label>Colour</label><input class="inp" name="color" value="${esc(m?.color)}" placeholder="e.g. Rani Pink"></div>
      <div class="fld"><label>Category</label><select class="inp" name="category_id"><option value="">—</option>${cats.map(c => `<option value="${c.id}" ${+m?.category_id === +c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="fld"><label>${kind === 'lace' ? 'Lace type' : 'Variant'}</label><input class="inp" name="sub_type" value="${esc(m?.sub_type)}"></div>
      <div class="fld"><label>Unit</label><select class="inp" name="unit" ${m ? 'disabled' : ''}><option value="metre" ${m?.unit !== 'piece' ? 'selected' : ''}>Metres</option><option value="piece" ${m?.unit === 'piece' ? 'selected' : ''}>Pieces / numbers</option></select></div>
      <div class="fld"><label>Low-stock alert at</label><input class="inp" name="min_qty" type="number" step="0.01" min="0" value="${esc(m ? fmt.num(m.min_qty) : defMin('metre'))}"></div>
      <div class="fld"><label>Rate (₹ per unit)</label><input class="inp" name="rate" type="number" step="0.01" min="0" value="${esc(m?.rate ?? '')}"></div>
      ${m ? '' : `<div class="fld"><label>Opening stock</label><input class="inp" name="opening_qty" type="number" step="0.01" min="0" placeholder="0"></div>`}
      <div class="fld wide"><label>Notes</label><textarea class="inp" name="notes" rows="2">${esc(m?.notes)}</textarea></div>
      <div class="fld wide"><label>Photo of the ${kind} <span class="hint">(optional)</span></label>
        <div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
          <div class="mat-pic" id="mpic" style="${swatchBg(m?.color, m?.name || kind)}"></div>
          <label class="btn ghost sm">${icon('upload')} <span id="mpl">${m?.image_v ? 'Change photo' : 'Choose photo'}</span><input type="file" accept="image/*" hidden id="mpf"></label>
          <button type="button" class="btn plain sm ${m?.image_v ? '' : 'hidden'}" id="mprm">Remove photo</button>
          <span class="hint">JPG, PNG or WEBP · large photos are resized</span></div></div></div></form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${m ? 'Save' : 'Add ' + kind}</button>`,
    onMount: (el, close) => {
      const f = $('#mf', el);
      f.unit.onchange = () => { if (!m) f.min_qty.value = defMin(f.unit.value); };
      colourSuggest(f.color);
      let pic = null, removePic = false;
      const prev = $('#mpic', el);
      if (m?.image_v) showPic(prev, m);
      $('#mpf', el).onchange = (e) => {
        const file = e.target.files[0]; if (!file) return;
        if (!file.type.startsWith('image/')) return toast('Please choose a photo', 'err');
        pic = file; removePic = false;
        prev.style.backgroundImage = `url("${URL.createObjectURL(file)}")`; prev.style.backgroundSize = 'cover'; prev.style.backgroundPosition = 'center';
        $('#mpl', el).textContent = 'Change photo'; $('#mprm', el).classList.remove('hidden');
      };
      $('#mprm', el).onclick = () => {
        pic = null; removePic = !!m?.image_v;
        prev.setAttribute('style', swatchBg(f.color.value, f.name.value || kind)); prev.classList.remove('has-pic');
        $('#mpl', el).textContent = 'Choose photo'; $('#mprm', el).classList.add('hidden');
      };
      const savePic = async (itemId) => {
        try {
          if (pic) {
            const file = await shrinkImage(pic);
            if (file.size > maxUploadMb() * 1024 * 1024) return toast(`Photo is too large (max ${maxUploadMb()} MB)`, 'err');
            const fd = new FormData(); fd.append('file', file, file.name);
            await api('POST', `/materials/${itemId}/image`, fd);
          } else if (removePic) await del(`/materials/${itemId}/image`);
        } catch (err) { toastErr(err); }
      };
      $('[data-save]', el).onclick = async (e) => {
        const v = Object.fromEntries(new FormData(f));
        if (!m) v.kind = kind;
        try { const saved = await busy(e.currentTarget, async () => { const r = await (m ? put('/materials/' + m.id, v) : post('/materials', v)); if (pic || removePic) await savePic(r.id); return r; }); close(); toast(m ? 'Saved' : `${saved.name} added ✦`); ctx.changed();
          if (onSaved) { const cat = cats.find(c => +c.id === +saved.category_id); onSaved({ ...saved, category: saved.category ?? cat?.name, available_stock: saved.available_stock ?? (+v.opening_qty || 0) }); } else reload(ctx); } catch { /* shown */ }
      };
    },
  });
}

function reload(ctx, openItem) {
  const p = ctx.reload();
  if (openItem) p.then(() => itemModal(ctx, openItem));
}

function printSheet(K, rows, totalIn) {
  const w = window.open('', '_blank');
  if (!w) return toast('Allow pop-ups to print', 'err');
  w.document.write(`<!doctype html><html><head><title>${K} stock sheet</title><style>
    body{font-family:Poppins,Segoe UI,sans-serif;font-size:12px;color:#222;margin:24px}h1{font-family:Georgia,serif;color:#8E1838;margin:0}
    .sub{color:#86727A;margin-bottom:14px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}
    th{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86727A}td.n,th.n{text-align:right}.low{color:#C0392B;font-weight:600}
  </style></head><body><h1>Reejh Closet · ${K} stock sheet</h1><div class="sub">${fmt.dt(new Date())} · ${rows.length} items · Remaining = Opening + Added + Returned − Used − Removed (± adjustments)</div>
  <table><thead><tr><th>${K}</th><th>Category</th><th>Unit</th><th class="n">Opening</th><th class="n">Added</th><th class="n">Returned</th><th class="n">Total qty</th><th class="n">Used</th><th class="n">Removed</th><th class="n">Remaining</th><th class="n">Reserved</th><th class="n">Free</th><th>Updated</th></tr></thead><tbody>
  ${rows.map(m => `<tr><td>${esc(m.name)}${m.color ? ' · ' + esc(m.color) : ''}</td><td>${esc(m.category || '')}</td><td>${m.unit === 'piece' ? 'pcs' : 'm'}</td>
    <td class="n">${fmt.num(m.opening_stock)}</td><td class="n">${fmt.num(m.stock_added)}</td><td class="n">${fmt.num(m.stock_returned)}</td>
    <td class="n">${fmt.num(totalIn(m))}</td><td class="n">${fmt.num(m.stock_used)}</td><td class="n">${fmt.num(m.stock_removed)}</td>
    <td class="n ${+m.min_qty && +m.available_stock <= +m.min_qty ? 'low' : ''}">${fmt.num(m.available_stock)}</td><td class="n">${fmt.num(m.reserved_stock)}</td><td class="n">${fmt.num(m.free_stock)}</td><td>${fmt.date(m.last_updated)}</td></tr>`).join('')}
  </tbody></table><script>onload=()=>print()<\/script></body></html>`);
  w.document.close();
}
