import { BASE, get, post, put, del, api, blobUrl, session } from '../api.js';
import { esc, fmt, icon, modal, busy, toast, toastErr, confirmBox, empty, skeleton, $, $$ } from '../ui.js';
import { shrinkImage, maxUploadMb } from '../upload.js';

/** Website menu: products, categories, videos, gallery approvals, pictures, page text, contact info, enquiries. Owner (website.manage). */
const TABS = [
  ['products', 'Products'], ['categories', 'Categories'], ['videos', 'Videos'], ['gallery', 'Gallery'], ['pictures', 'Pictures'], ['texts', 'Page text'], ['contact', 'Contact info'], ['enquiries', 'Enquiries'],
];
export const WEBSITE_TABS = TABS;
const siteUrl = () => new URL('site/', document.baseURI).href;
const imgUrl = (id) => `${BASE}/public/img/${id}`;

// text fields per section: [key, label, long?]
const TEXT_GROUPS = [
  ['Top of the page', [['site_name', 'Boutique name'], ['announcement', 'Top strip message (empty = hidden)'],
    ['hero_kicker', 'Small line above the headline'], ['hero_title', 'Headline (last word shows in italics)'], ['hero_text', 'Intro text', 1], ['hero_cta', 'Main button']]],
  ['Shop sections', [['cats_title', 'Categories: small line'], ['coll_title', 'Occasions: title'], ['shop_title', 'Products: title'], ['shop_text', 'Products: text', 1], ['insta_title', 'Photo grid: title']]],
  ['Videos', [['reels_cap', 'Reels: small line'], ['reels_title', 'Reels: title'], ['reels_text', 'Reels: text', 1], ['film_cap', 'Full-length video: small line'], ['film_title', 'Full-length video: title'], ['film_text', 'Full-length video: text', 1]]],
  ['How to order', [['how_title', 'Title'], ['how_text', 'Text'], ['how1_title', 'Step 1'], ['how1_text', 'Step 1 text', 1],
    ['how2_title', 'Step 2'], ['how2_text', 'Step 2 text', 1], ['how3_title', 'Step 3'], ['how3_text', 'Step 3 text', 1]]],
  ['Search engines & footer', [['seo_title', 'Page title (Google, browser tab)'], ['seo_description', 'Google description', 1], ['footer_text', 'Footer text', 1]]],
];
const CONTACT = [['phone', 'Phone', 'tel', '+91 98765 43210'], ['whatsapp', 'WhatsApp number (if different)', 'tel', 'Same as phone'],
  ['email', 'Email', 'email', 'hello@reejhcloset.com'], ['instagram', 'Instagram link', 'url', 'https://instagram.com/…'],
  ['facebook', 'Facebook link', 'url', 'https://facebook.com/…'], ['map_query', 'Map: address or place name on Google Maps', 'text', 'Reejh Closet, Sector 17, Chandigarh']];

export async function render(ctx) {
  const tab = TABS.find(t => t[0] === ctx.params[0]);
  if (!tab) return ctx.go('#/website/products');
  ctx.title('Website · ' + tab[1], 'Website / ' + tab[1]);
  ctx.view.innerHTML = `<section class="panel">
    <div class="row" style="margin-bottom:6px"><p class="muted" style="margin:0">Changes show on the website straight away.</p><span class="spacer"></span>
      <a class="btn ghost sm" href="${esc(siteUrl())}" target="_blank" rel="noopener">Open website ↗</a></div>
    <div class="tabs" style="margin:10px 0 18px">${TABS.map(t => `<a href="#/website/${t[0]}" class="tab ${t === tab ? 'on' : ''}">${t[1]}<span class="n hidden" data-n="${t[0]}"></span></a>`).join('')}</div>
    <div id="wbody">${skeleton(5)}</div></section>`;
  const body = $('#wbody', ctx.view);
  try {
    const data = await get('/website');
    if (!ctx.alive()) return;
    const n = $('[data-n="enquiries"]', ctx.view);
    if (data.new_enquiries) { n.textContent = data.new_enquiries; n.classList.remove('hidden'); }
    await ({ products, gallery, categories, videos, pictures, texts, contact, enquiries })[tab[0]](ctx, body, data);
  } catch (e) { if (ctx.alive()) body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

// ------------------------------------------------------------------ pictures (one per place on the page)
async function pictures(ctx, body, data) {
  body.innerHTML = `<p class="hint" style="margin:0 0 14px">Every picture on the website. Upload your own photos to replace them. Places marked <b>Starting photo</b> still show the free stand-in photo the site came with. Photos are resized before upload (max ${maxUploadMb()} MB).</p>
    <div class="ws-slots">${data.slots.map(s => `<div class="ws-slot" data-slot="${s.key}">
      <div class="ws-pic">${s.image_id ? `<img src="${imgUrl(s.image_id)}" alt="" loading="lazy">` : s.default_url ? `<img src="${esc(s.default_url)}" alt="" loading="lazy"><em>Starting photo</em>` : '<span>No photo yet</span>'}</div>
      <div class="ws-meta"><b>${esc(s.label)}</b><small>${esc(s.where)}</small><small class="hint">${esc(s.hint)}</small>
        <div class="row" style="gap:6px;margin-top:8px"><label class="btn sm">${icon('upload')} ${s.image_id ? 'Replace' : 'Upload'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
        ${s.image_id ? '<button class="btn plain sm" data-clear>Remove</button>' : ''}</div></div></div>`).join('')}</div>`;
  $$('.ws-slot', body).forEach(el => {
    const slot = el.dataset.slot;
    $('input[type=file]', el).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const btn = e.target.closest('label');
      try { await busy(btn, () => uploadSiteImage(f, slot)); toast('Picture updated ✦'); ctx.reload(); } catch { /* shown */ }
    };
    const clr = $('[data-clear]', el);
    if (clr) clr.onclick = async () => {
      if (!await confirmBox('Remove this picture from the website?', { ok: 'Remove', danger: true })) return;
      try { await busy(clr, () => del('/website/slot/' + slot)); toast('Picture removed'); ctx.reload(); } catch { /* shown */ }
    };
  });
}

async function uploadSiteImage(file, slot = '') {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please choose a JPG, PNG or WEBP photo');
  const small = await shrinkImage(file);
  if (small.size > maxUploadMb() * 1024 * 1024) throw new Error(`Photo is too large (max ${maxUploadMb()} MB)`);
  const fd = new FormData();
  fd.append('file', small, small.name);
  if (slot) fd.append('slot', slot);
  return api('POST', '/website/images', fd);
}

// ------------------------------------------------------------------ texts
function textForm(data, groups) {
  const v = data.texts, d = data.defaults;
  return groups.map(([title, fields]) => `<div class="eyebrow" style="margin:14px 0 8px">${esc(title)}</div><div class="fgrid">
    ${fields.map(([k, label, long]) => `<div class="fld ${long ? 'wide' : ''}"><label>${esc(label)}</label>${long
      ? `<textarea class="inp" name="${k}" rows="${long === 2 ? 6 : 2}" placeholder="${esc(d[k])}">${esc(v[k])}</textarea>`
      : `<input class="inp" name="${k}" value="${esc(v[k])}" placeholder="${esc(d[k])}">`}</div>`).join('')}</div>`).join('');
}

async function texts(ctx, body, data) {
  body.innerHTML = `<form class="form" id="wt">${textForm(data, TEXT_GROUPS)}
    <div class="row" style="margin-top:14px"><p class="hint" style="margin:0">An empty box uses the grey example text.</p><span class="spacer"></span><button class="btn" type="button" data-save>Save page text</button></div></form>`;
  wireSave(body, data);
}

async function contact(ctx, body, data) {
  const v = data.texts;
  body.innerHTML = `<form class="form" id="wt">
    <div class="eyebrow" style="margin:4px 0 8px">How customers reach you</div>
    <div class="fgrid">${CONTACT.map(([k, label, type, ph]) => `<div class="fld"><label>${esc(label)}</label><input class="inp" name="${k}" type="${type}" value="${esc(v[k])}" placeholder="${esc(ph)}"></div>`).join('')}
      <div class="fld wide"><label>Studio address</label><textarea class="inp" name="address" rows="2" placeholder="Shop no., street, city">${esc(v.address)}</textarea></div>
      <div class="fld wide"><label>Opening hours</label><textarea class="inp" name="hours" rows="2">${esc(v.hours)}</textarea></div></div>
    <div class="eyebrow" style="margin:14px 0 8px">Enquiry form</div>
    <div class="fgrid"><div class="fld"><label>Show the enquiry form</label><select class="inp" name="enquiry_on"><option value="1" ${v.enquiry_on !== '0' ? 'selected' : ''}>Yes: enquiries become leads</option><option value="0" ${v.enquiry_on === '0' ? 'selected' : ''}>No: hide the form</option></select></div></div>
    <p class="hint">Each enquiry adds the customer (if new) and a lead at <b>Enquiry</b>, so it shows under Leads. If email is set up, the Owner also gets an email.</p>
    <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn" type="button" data-save>Save contact info</button></div></form>`;
  wireSave(body, data);
}

function wireSave(body) {
  $('[data-save]', body).onclick = async (e) => {
    const d = Object.fromEntries(new FormData($('#wt', body)));
    try { await busy(e.currentTarget, () => put('/website/texts', d)); toast('Saved ✦ The website is updated'); } catch { /* shown */ }
  };
}

// ------------------------------------------------------------------ gallery
async function gallery(ctx, body, data) {
  const cand = await get('/website/candidates');
  if (!ctx.alive()) return;
  const live = data.gallery;
  body.innerHTML = `
    <div class="row" style="margin-bottom:8px"><h3 class="serif ws-h">Waiting for approval <small>${cand.length}</small></h3><span class="spacer"></span></div>
    <p class="hint" style="margin:0 0 12px">Finished orders (ready, shipped, delivered, closed, or with a <b>Finished look</b> photo). Nothing shows on the website until you approve it. Customer names are never shown.</p>
    ${cand.length ? `<div class="ws-grid">${cand.map(c => `<div class="ws-card" data-cand="${c.id}">
      <div class="ws-thumbs">${c.photos.slice(0, 3).map(p => `<span class="ws-th" data-att="${p.id}"></span>`).join('') || '<span class="ws-none">No photos</span>'}</div>
      <div class="ws-cb"><b>${esc(c.category)}</b><small>${esc(c.lead_no)} · ${c.collection === 'kids' ? 'Kids' : 'Women'} · ${c.photos.length} photo${c.photos.length === 1 ? '' : 's'}</small>
      <button class="btn sm" data-approve ${c.photos.length ? '' : 'disabled title="Add a finished-look photo to the order first"'}>${icon('check')} Approve for website</button></div></div>`).join('')}</div>`
      : empty('Nothing waiting', ' Finished orders with photos will appear here.')}
    <div class="row" style="margin:26px 0 8px"><h3 class="serif ws-h">On the website <small>${live.filter(g => g.is_live).length} shown</small></h3><span class="spacer"></span>
      <button class="btn ghost sm" data-manual>＋ Add a creation with your own photos</button></div>
    ${live.length ? `<div class="ws-grid">${live.map(g => `<div class="ws-card ${g.is_live ? '' : 'off'}" data-g="${g.id}">
      <div class="ws-thumbs one">${g.photos[0] ? `<span class="ws-th" data-tok="${g.photos[0]}"></span>` : ''}</div>
      <div class="ws-cb"><b>${esc(g.title)}</b><small>${esc([g.collection === 'kids' ? 'Kids' : 'Women', g.category, g.lead_no].filter(Boolean).join(' · '))} · ${g.photos.length} photo${g.photos.length === 1 ? '' : 's'}</small>
      <div class="row" style="gap:6px"><span class="chip ${g.is_live ? 'green' : ''}">${g.is_live ? 'Shown' : 'Hidden'}</span><span class="spacer"></span>
        <button class="btn plain sm" data-edit>${icon('edit')} Edit</button><button class="btn plain sm" data-live>${g.is_live ? 'Hide' : 'Show'}</button><button class="btn plain sm" data-del title="Remove from website">${icon('trash')}</button></div></div></div>`).join('')}</div>`
      : `<div class="ws-starter">${empty('No creations yet', ` Until you add one, the website shows ${data.starter_count} starting creations (free stand-in photos). They all disappear as soon as you approve an order or add your own.`)}</div>`}`;

  loadThumbs(body);
  $$('[data-approve]', body).forEach(b => b.onclick = () => {
    const c = cand.find(x => +x.id === +b.closest('[data-cand]').dataset.cand);
    galleryForm(ctx, data, { lead: c });
  });
  $('[data-manual]', body).onclick = () => galleryForm(ctx, data, {});
  $$('[data-g]', body).forEach(card => {
    const g = live.find(x => +x.id === +card.dataset.g);
    $('[data-edit]', card).onclick = () => galleryForm(ctx, data, { item: g });
    $('[data-live]', card).onclick = async (e) => { try { await busy(e.currentTarget, () => put('/website/gallery/' + g.id, { is_live: g.is_live ? 0 : 1 })); ctx.reload(); } catch { /* shown */ } };
    $('[data-del]', card).onclick = async (e) => {
      if (!await confirmBox(`Remove “${g.title}” from the website? The order and its photos stay in the CRM.`, { ok: 'Remove', danger: true })) return;
      try { await busy(e.currentTarget, () => del('/website/gallery/' + g.id)); toast('Removed from the website'); ctx.reload(); } catch { /* shown */ }
    };
  });
}

/** Thumbnails: order photos need sign-in (blob), website pictures are public. */
const blobCache = new Map();
function loadThumbs(root) {
  $$('.ws-th', root).forEach(el => {
    const tok = el.dataset.tok || (el.dataset.att ? 'a' + el.dataset.att : '');
    if (!tok) return;
    const set = (u) => { el.style.backgroundImage = `url("${u}")`; };
    if (tok[0] === 's') return set(imgUrl(tok.slice(1)));
    const id = tok.slice(1);
    if (blobCache.has(id)) return set(blobCache.get(id));
    blobUrl('/attachments/' + id).then(u => { blobCache.set(id, u); set(u); }).catch(() => {});
  });
}

const KIND = { finished: 'Finished look', design: 'Final design', fabric: 'Fabric', lace: 'Lace', reference: 'Reference' };

/** Approve an order / edit a gallery item / add one by hand. */
function galleryForm(ctx, data, { lead, item }) {
  const cats = data.categories;
  const leadPhotos = lead ? lead.photos : (item?.lead_photos || []);
  const leadId = lead ? lead.id : item?.lead_id;
  let chosen = item ? [...item.photos] : leadPhotos.filter(p => p.kind === 'finished').map(p => 'a' + p.id);
  if (!item && !chosen.length && leadPhotos[0]) chosen = ['a' + leadPhotos[0].id];
  const extra = item ? item.photos.filter(t => t[0] === 's') : [];
  const col0 = item?.collection || lead?.collection || 'adult';
  const title0 = item?.title || (lead ? (lead.collection === 'kids' ? 'Kids ' : '') + lead.category : '');
  const pool = () => [...leadPhotos.map(p => ({ tok: 'a' + p.id, label: KIND[p.kind] || 'Photo' })), ...extra.map(t => ({ tok: t, label: 'Your upload' }))];
  const catOpts = (col) => `<option value="">—</option>` + cats.filter(c => c.collection === col).map(c => `<option ${c.name === (item?.category ?? lead?.category) ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  modal({
    title: item ? 'Edit creation' : lead ? `Approve ${lead.lead_no} for the website` : 'Add a creation',
    wide: true,
    body: `<form class="form" id="gf">
      <div class="fgrid">
        <div class="fld wide"><label>Title on the website <span class="req">*</span></label><input class="inp" name="title" value="${esc(title0)}" maxlength="150" placeholder="e.g. Blush bridal lehenga"></div>
        <div class="fld"><label>For</label><select class="inp" name="collection"><option value="adult" ${col0 === 'adult' ? 'selected' : ''}>Women</option><option value="kids" ${col0 === 'kids' ? 'selected' : ''}>Kids</option></select></div>
        <div class="fld"><label>Category</label><select class="inp" name="category">${catOpts(col0)}</select></div>
        ${item ? `<div class="fld"><label>Order on the page</label><input class="inp" name="sort" type="number" value="${+item.sort || 0}" title="Lower numbers show first"></div>` : ''}
        <div class="fld wide"><label>Description (no customer names)</label><textarea class="inp" name="description" rows="3" maxlength="1500" placeholder="Fabric, colours, hand work…">${esc(item?.description || '')}</textarea></div>
      </div>
      <div class="eyebrow" style="margin:14px 0 6px">Photos: tick the ones to show. The first ticked photo is the cover.</div>
      <div class="ws-pick" id="pick"></div>
      <label class="btn ghost sm" style="margin-top:10px">${icon('upload')} Upload more photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden id="more"></label>
    </form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${item ? 'Save' : 'Show on website'}</button>`,
    onMount: (el, close) => {
      const pick = $('#pick', el);
      const draw = () => {
        const all = pool();
        // ticked first, in ticked order
        const order = [...chosen.filter(t => all.some(p => p.tok === t)), ...all.map(p => p.tok).filter(t => !chosen.includes(t))];
        pick.innerHTML = order.length ? order.map(t => { const p = all.find(x => x.tok === t); const i = chosen.indexOf(t);
          return `<label class="ws-p ${i >= 0 ? 'on' : ''}"><input type="checkbox" value="${t}" ${i >= 0 ? 'checked' : ''}><span class="ws-th" data-tok="${t}"></span>
            <small>${i === 0 ? '★ Cover' : esc(p.label)}</small></label>`; }).join('') : '<p class="hint">No photos yet: upload some.</p>';
        loadThumbs(pick);
        $$('input', pick).forEach(cb => cb.onchange = () => {
          chosen = cb.checked ? [...chosen, cb.value] : chosen.filter(t => t !== cb.value);
          draw();
        });
      };
      draw();
      const colSel = $('[name=collection]', el);
      colSel.onchange = () => { $('[name=category]', el).innerHTML = catOpts(colSel.value); };
      $('#more', el).onchange = async (e) => {
        const lbl = e.target.closest('label');
        for (const f of [...e.target.files]) {
          try { const r = await busy(lbl, () => uploadSiteImage(f)); extra.push('s' + r.id); chosen.push('s' + r.id); draw(); } catch { /* shown */ }
        }
        e.target.value = '';
      };
      $('[data-save]', el).onclick = async (e) => {
        const f = Object.fromEntries(new FormData($('#gf', el)));
        const payload = { title: f.title, description: f.description, collection: f.collection, category: f.category, photos: chosen };
        if (item) payload.sort = +f.sort || 0;
        if (!payload.title.trim()) return toastErr(new Error('Please give it a title'));
        if (!chosen.length) return toastErr(new Error('Please tick at least one photo'));
        try {
          await busy(e.currentTarget, () => item ? put('/website/gallery/' + item.id, payload) : post('/website/gallery', { ...payload, lead_id: leadId || null }));
          close(); toast(item ? 'Saved ✦' : 'Now showing on the website ✦'); ctx.reload();
        } catch { /* shown */ }
      };
    },
  });
}

// ------------------------------------------------------------------ products with prices
const rupee = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

async function products(ctx, body) {
  let data = await get('/website/products');
  if (!ctx.alive()) return;
  let filter = '', q = '';
  const occName = (k) => data.occasions.find(o => o.key === k)?.name || '';
  const draw = () => {
    const list = data.products.filter(p => (!filter || String(p.category_id) === filter) && (!q || p.name.toLowerCase().includes(q)));
    const priced = data.products.filter(p => p.price > 0).length;
    body.innerHTML = `
      <div class="row wp-top">
        <p class="hint" style="margin:0;max-width:62ch">Everything in the shop on the website. Change a <b>price</b> right here in the list: it saves when you leave the box. A price of 0 shows “Price on request”. Fill <b>Before sale</b> to show a sale with the old price struck through.</p>
        <span class="spacer"></span><button class="btn" data-add>＋ Add product</button></div>
      ${data.products.length ? `<div class="row wp-filters">
        <select class="inp" data-filter><option value="">All categories (${data.products.length})</option>${data.categories.map(c => `<option value="${c.id}" ${String(c.id) === filter ? 'selected' : ''}>${esc(c.name)} (${data.products.filter(p => p.category_id === c.id).length})</option>`).join('')}</select>
        <input class="inp" data-q placeholder="Search products…" value="${esc(q)}">
        <span class="muted wp-count">${priced} of ${data.products.length} have a price · ${data.products.filter(p => p.is_live).length} shown</span></div>
      <div class="wp-list">${list.map(p => `<div class="wp-row ${p.is_live ? '' : 'off'}" data-id="${p.id}">
          <span class="wp-th">${p.photos[0] ? `<img src="${imgUrl(p.photos[0])}" alt="" loading="lazy">` : ''}${p.photos.length > 1 ? `<i>${p.photos.length}</i>` : ''}</span>
          <div class="wp-name"><b>${esc(p.name)}</b>${p.badge ? ` <span class="chip gold">${esc(p.badge)}</span>` : ''}${p.is_live ? '' : ' <span class="chip">Hidden</span>'}
            <small>${esc([p.category ? p.category + (p.sub ? ' › ' + p.sub : '') : 'No category', occName(p.occasion)].filter(Boolean).join(' · '))}</small></div>
          <label class="wp-price"><span>Price</span><span class="inp-unit"><input class="inp" data-price="price" inputmode="decimal" value="${p.price ? +p.price : ''}" placeholder="0"><span>₹</span></span></label>
          <label class="wp-price"><span>Before sale</span><span class="inp-unit"><input class="inp" data-price="was_price" inputmode="decimal" value="${p.was_price ? +p.was_price : ''}" placeholder="—"><span>₹</span></span></label>
          <div class="wp-act"><button class="btn plain sm" data-edit>${icon('edit')} Edit</button><button class="btn plain sm" data-live>${p.is_live ? 'Hide' : 'Show'}</button><button class="btn plain sm" data-del title="Delete">${icon('trash')}</button></div>
        </div>`).join('') || '<p class="muted">No products match.</p>'}</div>`
      : `<div class="wp-empty">${empty('No products yet', ` The website is showing ${data.starter_count} sample products. Copy them in to edit their names, prices and photos, or add your own.`)}
          <div class="row" style="justify-content:center;gap:10px"><button class="btn" data-starter>Copy the ${data.starter_count} sample products in</button><button class="btn ghost" data-add2>＋ Add my own product</button></div></div>`}`;
    wire();
  };
  const call = async (el, fn, msg) => { try { data = await busy(el, fn); draw(); if (msg) toast(msg); return true; } catch { return false; } };
  const wire = () => {
    $('[data-add]', body).onclick = () => productForm(null);
    const a2 = $('[data-add2]', body); if (a2) a2.onclick = () => productForm(null);
    const st = $('[data-starter]', body);
    if (st) st.onclick = () => call(st, () => post('/website/products/starter', {}), 'Sample products added ✦ Now set your own prices');
    const fs = $('[data-filter]', body); if (fs) fs.onchange = () => { filter = fs.value; draw(); };
    const qs = $('[data-q]', body); if (qs) qs.oninput = () => { q = qs.value.trim().toLowerCase(); const pos = qs.selectionStart; draw(); const n = $('[data-q]', body); n.focus(); n.setSelectionRange(pos, pos); };
    $$('.wp-row', body).forEach(row => {
      const p = data.products.find(x => x.id === +row.dataset.id);
      $$('[data-price]', row).forEach(inp => {
        inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
        inp.onchange = async () => {
          const k = inp.dataset.price, v = inp.value.trim().replace(/[₹,\s]/g, '');
          if (v !== '' && !/^\d+(\.\d{1,2})?$/.test(v)) { toastErr(new Error('Please type the price in rupees, e.g. 4850')); inp.value = p[k] || ''; return; }
          const ok = await call(inp, () => put('/website/products/' + p.id, { [k]: v }),
            k === 'price' ? (+v ? `${p.name}: ${rupee(v)} ✓` : `${p.name}: price on request`) : (+v ? `${p.name}: on sale (was ${rupee(v)})` : `${p.name}: sale removed`));
          if (!ok) inp.value = p[k] || '';
        };
      });
      $('[data-edit]', row).onclick = () => productForm(p);
      $('[data-live]', row).onclick = (e) => call(e.currentTarget, () => put('/website/products/' + p.id, { is_live: p.is_live ? 0 : 1 }), p.is_live ? `${p.name} hidden from the website` : `${p.name} shown on the website`);
      $('[data-del]', row).onclick = async (e) => {
        if (!await confirmBox(`Delete “${p.name}” from the website? Its photos are deleted too.`, { ok: 'Delete', danger: true })) return;
        call(e.currentTarget, () => del('/website/products/' + p.id), `${p.name} deleted`);
      };
    });
  };

  const productForm = (p) => {
    let photos = p ? [...p.photos] : [];
    const subOpts = (cid, sel) => {
      const c = data.categories.find(x => x.id === +cid);
      return `<option value="">${c?.subs.length ? '— Choose —' : '—'}</option>` + (c?.subs || []).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}${s.is_active ? '' : ' (hidden)'}</option>`).join('');
    };
    modal({
      title: p ? `Edit ${p.name}` : 'Add a product',
      wide: true,
      body: `<form class="form" id="wpf">
        <div class="fgrid">
          <div class="fld wide"><label>Product name <span class="req">*</span></label><input class="inp" name="name" maxlength="150" value="${esc(p?.name || '')}" placeholder="e.g. Bandhani Anarkali Suit"></div>
          <div class="fld"><label>Category</label><select class="inp" name="category_id"><option value="">— Choose —</option>${data.categories.map(c => `<option value="${c.id}" ${c.id === p?.category_id ? 'selected' : ''}>${esc(c.name)}${c.is_active ? '' : ' (hidden)'}</option>`).join('')}</select></div>
          <div class="fld"><label>Subcategory</label><select class="inp" name="sub_id">${subOpts(p?.category_id, p?.sub_id)}</select></div>
          <div class="fld"><label>Occasion</label><select class="inp" name="occasion"><option value="">—</option>${data.occasions.map(o => `<option value="${o.key}" ${o.key === p?.occasion ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>
          <div class="fld"><label>Price (₹)</label><div class="inp-unit"><input class="inp" name="price" inputmode="decimal" value="${p?.price ? +p.price : ''}" placeholder="0 = price on request"><span>₹</span></div></div>
          <div class="fld"><label>Before sale (₹) <small class="muted">optional</small></label><div class="inp-unit"><input class="inp" name="was_price" inputmode="decimal" value="${p?.was_price ? +p.was_price : ''}" placeholder="Old price, shown struck through"><span>₹</span></div></div>
          <div class="fld"><label>Badge <small class="muted">optional</small></label><input class="inp" name="badge" maxlength="30" list="wp-badges" value="${esc(p?.badge || '')}" placeholder="e.g. New, Bestseller"><datalist id="wp-badges"><option>New</option><option>Bestseller</option><option>Limited</option><option>Made to order</option></datalist></div>
          <div class="fld wide"><label>Description</label><textarea class="inp" name="description" rows="3" maxlength="2000" placeholder="Fabric, work, what is included…">${esc(p?.description || '')}</textarea></div>
        </div>
        <div class="eyebrow" style="margin:14px 0 6px">Photos: the first one is the cover. Up to 12.</div>
        <div class="wp-photos" id="wpp"></div>
        <label class="btn ghost sm" style="margin-top:10px">${icon('upload')} Upload photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden id="wpup"></label>
        <span class="hint" style="margin-left:8px">Photos are made smaller before upload (max ${maxUploadMb()} MB).</span>
      </form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${p ? 'Save' : 'Add to website'}</button>`,
      onMount: (el, close) => {
        const f = $('#wpf', el), box = $('#wpp', el);
        const drawPhotos = () => {
          box.innerHTML = photos.length ? photos.map((id, i) => `<div class="wp-ph"><img src="${imgUrl(id)}" alt=""><small>${i ? i + 1 : '★ Cover'}</small>
            <span><button type="button" data-l="${i}" ${i ? '' : 'disabled'} title="Move left">‹</button><button type="button" data-r="${i}" ${i < photos.length - 1 ? '' : 'disabled'} title="Move right">›</button><button type="button" data-x="${i}" title="Remove">✕</button></span></div>`).join('')
            : '<p class="hint">No photos yet. A product shows on the website once it has a photo.</p>';
          $$('[data-l]', box).forEach(b => b.onclick = () => { const i = +b.dataset.l; [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; drawPhotos(); });
          $$('[data-r]', box).forEach(b => b.onclick = () => { const i = +b.dataset.r; [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]]; drawPhotos(); });
          $$('[data-x]', box).forEach(b => b.onclick = () => { photos.splice(+b.dataset.x, 1); drawPhotos(); });
        };
        drawPhotos();
        f.category_id.onchange = () => { f.sub_id.innerHTML = subOpts(f.category_id.value, null); };
        $('#wpup', el).onchange = async (e) => {
          const lbl = e.target.closest('label');
          for (const file of [...e.target.files]) {
            if (photos.length >= 12) { toastErr(new Error('Up to 12 photos per product')); break; }
            try { const r = await busy(lbl, () => uploadSiteImage(file)); photos.push(r.id); drawPhotos(); } catch { /* shown */ }
          }
          e.target.value = '';
        };
        setTimeout(() => f.name.focus(), 50);
        $('[data-save]', el).onclick = async (e) => {
          const v = Object.fromEntries(new FormData(f));
          if (!v.name.trim()) { toastErr(new Error('Please enter the product name')); return f.name.focus(); }
          if (!photos.length && !await confirmBox('This product has no photo, so it will not show on the website until you add one. Save anyway?', { ok: 'Save' })) return;
          try {
            data = await busy(e.currentTarget, () => p ? put('/website/products/' + p.id, { ...v, photos }) : post('/website/products', { ...v, photos }));
            close(); draw(); toast(p ? 'Saved ✦' : `${v.name} added to the website ✦`);
          } catch { /* shown */ }
        };
      },
    });
  };
  draw();
}

// ------------------------------------------------------------------ videos: top of the page, reels, full-length
const VKIND = { upload: 'Video file', instagram: 'Instagram', youtube: 'YouTube' };
const VPLACE_HINT = {
  hero: 'Plays silently at the top of the page, then the photos carry on. Upload a short clip (5–20 seconds, landscape or square).',
  reel: 'Vertical videos in a row, like Instagram reels. They play silently on the page; customers tap to watch with sound.',
  film: 'A large player for a longer video: your boutique story, a bridal film, a making-of. For long videos, YouTube works best.',
};

async function videos(ctx, body) {
  let data = await get('/website/videos');
  if (!ctx.alive()) return;
  const thumb = (v) => v.poster_id ? `<img src="${imgUrl(v.poster_id)}" alt="" loading="lazy">`
    : v.youtube ? `<img src="https://i.ytimg.com/vi/${esc(v.youtube)}/hqdefault.jpg" alt="" loading="lazy">`
    : v.kind === 'upload' && v.is_live ? `<video src="${BASE}/public/video/${v.id}#t=1" muted preload="metadata"></video>`
    : `<span class="wv-blank">${v.kind === 'instagram' ? 'IG' : '▶'}</span>`;
  const mb = (b) => b ? (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB' : '';
  const draw = () => {
    const groups = Object.entries(data.places).map(([k, label]) => {
      const list = data.videos.filter(v => v.placement === k);
      return `<div class="wv-group"><div class="wv-gh"><h3>${esc(label)} <small class="muted">${list.length || ''}</small></h3><p class="hint">${esc(VPLACE_HINT[k])}</p>
          <button class="btn ghost sm" data-add="${k}">＋ Add</button></div>
        <div class="wv-list ${k}">${list.map((v, i) => `<div class="wv-card ${v.is_live ? '' : 'off'}" data-id="${v.id}">
            <div class="wv-th ${k}">${thumb(v)}<span class="wv-k k-${v.kind}">${VKIND[v.kind]}</span>${v.is_live ? '' : '<span class="wv-hid">Hidden</span>'}</div>
            <div class="wv-meta"><b>${esc(v.title || '(no title)')}</b>
              <small>${esc([v.kind === 'upload' ? mb(v.size) : v.url?.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42), v.product ? 'Shop: ' + v.product : ''].filter(Boolean).join(' · '))}</small></div>
            <div class="wv-act"><button class="btn plain sm" data-up ${i ? '' : 'disabled'} title="Move earlier">↑</button><button class="btn plain sm" data-down ${i < list.length - 1 ? '' : 'disabled'} title="Move later">↓</button>
              <button class="btn plain sm" data-edit title="Edit">${icon('edit')}</button><button class="btn plain sm" data-live>${v.is_live ? 'Hide' : 'Show'}</button><button class="btn plain sm" data-del title="Delete">${icon('trash')}</button></div>
          </div>`).join('') || '<p class="muted wv-none">Nothing here yet.</p>'}</div></div>`;
    }).join('');
    body.innerHTML = `<div class="row wp-top"><p class="hint" style="margin:0;max-width:70ch">Videos on the website. <b>Upload</b> a video from your phone (MP4 or MOV, up to ${data.max_mb} MB), or paste the link of an <b>Instagram</b> reel or a <b>YouTube</b> video: nothing to upload, and it plays right on the website.</p></div>
      ${data.samples ? `<div class="wv-sample"><div><b>The website is showing ${data.samples} sample videos</b><span class="hint">Free stock clips, until you add your own. Copy them in to keep, reorder or hide them; adding your own first video replaces all of them.</span></div>
        <button class="btn" data-starter>Copy the ${data.samples} sample videos in</button></div>` : ''}
      ${groups}`;
    wire();
  };
  const call = async (el, fn, msg) => { try { data = await busy(el, fn); draw(); if (msg) toast(msg); return true; } catch { return false; } };
  const wire = () => {
    $$('[data-add]', body).forEach(b => b.onclick = () => videoForm(null, b.dataset.add));
    const st = $('[data-starter]', body);
    if (st) st.onclick = () => call(st, () => post('/website/videos/starter', {}), 'Sample videos copied in ✦');
    $$('.wv-card', body).forEach(card => {
      const v = data.videos.find(x => x.id === +card.dataset.id);
      $('[data-edit]', card).onclick = () => videoForm(v, v.placement);
      $('[data-up]', card).onclick = (e) => call(e.currentTarget, () => post(`/website/videos/${v.id}/up`, {}));
      $('[data-down]', card).onclick = (e) => call(e.currentTarget, () => post(`/website/videos/${v.id}/down`, {}));
      $('[data-live]', card).onclick = (e) => call(e.currentTarget, () => put('/website/videos/' + v.id, { is_live: v.is_live ? 0 : 1 }), v.is_live ? 'Video hidden from the website' : 'Video shown on the website');
      $('[data-del]', card).onclick = async (e) => {
        if (!await confirmBox(`Delete the video “${v.title || VKIND[v.kind]}” from the website?${v.kind === 'upload' ? ' The uploaded file is deleted too.' : ''}`, { ok: 'Delete', danger: true })) return;
        call(e.currentTarget, () => del('/website/videos/' + v.id), 'Video deleted');
      };
    });
  };

  const videoForm = (v, place) => {
    let kind = v?.kind || (place === 'film' ? 'youtube' : 'upload'), file = null, poster = v?.poster_id || null, autoPoster = null;
    modal({
      title: v ? 'Edit video' : 'Add a video',
      wide: true,
      body: `<form class="form" id="wvf">
        <div class="eyebrow" style="margin:0 0 6px">Where on the website</div>
        <div class="wv-places">${Object.entries(data.places).map(([k, label]) => `<label class="wv-place"><input type="radio" name="placement" value="${k}" ${k === place ? 'checked' : ''}><span><b>${esc(label)}</b><small>${esc(VPLACE_HINT[k])}</small></span></label>`).join('')}</div>
        ${v ? '' : `<div class="eyebrow" style="margin:16px 0 6px">The video</div>
        <div class="wv-kinds">${Object.entries(VKIND).map(([k, label]) => `<button type="button" class="wv-kind" data-kind="${k}">${k === 'upload' ? icon('upload') + ' Upload a video' : k === 'instagram' ? 'Instagram link' : 'YouTube link'}</button>`).join('')}</div>`}
        <div class="fgrid" style="margin-top:12px">
          <div class="fld wide" data-for="upload"><label>Video file <span class="req">*</span></label>
            ${v ? `<p class="hint" style="margin:0">Uploaded video${v.size ? ' · ' + mb(v.size) : ''}. To change the file, delete this video and upload the new one.</p>`
              : `<label class="wv-drop"><input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" hidden id="wvfile"><span id="wvfname">${icon('upload')} Choose a video from your phone or computer</span></label>
              <small class="hint">MP4 or MOV, up to ${data.max_mb} MB. On iPhone, choose “Most compatible” in Settings → Camera → Formats for videos that play everywhere.</small>`}</div>
          <div class="fld wide" data-for="instagram"><label>Instagram reel or post link <span class="req">*</span></label><input class="inp" name="url_instagram" value="${esc(v?.kind === 'instagram' ? v.url : '')}" placeholder="https://www.instagram.com/reel/…">
            <small class="hint">On Instagram: open the reel → ⋯ or the paper plane → Copy link. The account must be public.</small></div>
          <div class="fld wide" data-for="youtube"><label>YouTube link <span class="req">*</span></label><input class="inp" name="url_youtube" value="${esc(v?.kind === 'youtube' ? v.url : '')}" placeholder="https://www.youtube.com/watch?v=… or https://youtu.be/…">
            <small class="hint">Any YouTube video or Short. On YouTube: Share → Copy.</small></div>
          <div class="fld wide"><label>Title <small class="muted">optional, shows on the video</small></label><input class="inp" name="title" maxlength="150" value="${esc(v?.title || '')}" placeholder="e.g. Rani pink suit, in motion"></div>
          <div class="fld wide" data-place="reel"><label>Shop this look <small class="muted">optional: a product from the shop shown under the video</small></label>
            <select class="inp" name="product_id"><option value="">— None —</option>${data.products.map(p => `<option value="${p.id}" ${p.id === v?.product_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
            ${data.products.length ? '' : '<small class="hint">Add products under Website → Products to link them here.</small>'}</div>
        </div>
        <div class="eyebrow" style="margin:14px 0 6px">Cover photo <small class="muted" style="text-transform:none;letter-spacing:0">optional: shows before the video plays</small></div>
        <div class="row" style="gap:12px;align-items:center"><div class="wv-cover" id="wvcov"></div>
          <div><label class="btn ghost sm">${icon('upload')} Upload a cover photo<input type="file" accept="image/jpeg,image/png,image/webp" hidden id="wvpost"></label>
          <button type="button" class="btn plain sm hidden" id="wvnopost">Remove</button>
          <p class="hint" id="wvauto" style="margin:6px 0 0"></p></div></div>
      </form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${v ? 'Save' : 'Add to website'}</button>`,
      onMount: (el, close) => {
        const f = $('#wvf', el), cov = $('#wvcov', el);
        const drawCover = () => {
          cov.innerHTML = poster ? `<img src="${imgUrl(poster)}" alt="">` : autoPoster ? `<img src="${autoPoster.url}" alt="">` : kind === 'youtube' && ytId(f.url_youtube.value) ? `<img src="https://i.ytimg.com/vi/${ytId(f.url_youtube.value)}/hqdefault.jpg" alt="">` : '<span>No cover</span>';
          $('#wvnopost', el).classList.toggle('hidden', !poster);
          $('#wvauto', el).textContent = !poster && autoPoster ? 'A frame from the video will be used. Upload a photo to use that instead.' : !poster && kind === 'youtube' ? 'YouTube’s own picture is used.' : '';
        };
        const sync = () => {
          const p = f.placement.value;
          if (p === 'hero' && kind !== 'upload' && !v) kind = 'upload';
          $$('.wv-kind', el).forEach(b => { b.classList.toggle('on', b.dataset.kind === kind); b.disabled = p === 'hero' && b.dataset.kind !== 'upload'; });
          $$('[data-for]', el).forEach(d => d.classList.toggle('hidden', d.dataset.for !== kind));
          $$('[data-place]', el).forEach(d => d.classList.toggle('hidden', d.dataset.place !== p));
          $$('input[name=placement]', el).forEach(r => { r.disabled = !!v && v.kind !== 'upload' && r.value === 'hero'; });
          drawCover();
        };
        $$('.wv-kind', el).forEach(b => b.onclick = () => { kind = b.dataset.kind; sync(); });
        $$('input[name=placement]', el).forEach(r => r.onchange = sync);
        f.url_youtube.oninput = drawCover;
        const fin = $('#wvfile', el);
        if (fin) fin.onchange = async () => {
          file = fin.files[0] || null;
          $('#wvfname', el).innerHTML = file ? `${esc(file.name)} <small class="muted">${mb(file.size)}</small>` : `${icon('upload')} Choose a video`;
          if (file && file.size > data.max_mb * 1048576) toastErr(new Error(`This video is ${mb(file.size)}; the most the server takes is ${data.max_mb} MB. Shorten it, or upload it to YouTube and paste the link.`));
          if (file && !f.title.value) f.title.value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/^(IMG|VID|MOV)\s*\d+$/i, '').trim();
          autoPoster = file ? await videoFrame(file) : null;
          drawCover();
        };
        $('#wvpost', el).onchange = async (e) => {
          const pf = e.target.files[0]; if (!pf) return;
          try { const r = await busy(e.target.closest('label'), () => uploadSiteImage(pf)); poster = r.id; drawCover(); } catch { /* shown */ }
          e.target.value = '';
        };
        $('#wvnopost', el).onclick = () => { poster = null; drawCover(); };
        sync();
        $('[data-save]', el).onclick = async (e) => {
          const b = e.currentTarget;
          const fv = Object.fromEntries(new FormData(f));
          const payload = { placement: f.placement.value, title: fv.title.trim(), product_id: f.placement.value === 'reel' ? fv.product_id : '' };
          try {
            if (!v && kind === 'upload') {
              if (!file) { toastErr(new Error('Please choose the video file')); return; }
              if (file.size > data.max_mb * 1048576) { toastErr(new Error(`This video is too large (max ${data.max_mb} MB). For long videos, use a YouTube link.`)); return; }
            }
            if (!poster && autoPoster && !v) { const r = await busy(b, () => uploadSiteImage(autoPoster.file)); poster = r.id; }
            payload.poster_id = poster || '';
            if (v) {
              if (v.kind !== 'upload') payload.url = fv['url_' + v.kind];
              data = await busy(b, () => put('/website/videos/' + v.id, payload));
            } else if (kind === 'upload') {
              const fd = new FormData();
              Object.entries({ ...payload, kind }).forEach(([k, x]) => fd.append(k, x ?? ''));
              fd.append('file', file, file.name);
              data = await busy(b, () => sendWithProgress('/website/videos', fd, (p) => { b.textContent = `Uploading… ${p}%`; }));
            } else data = await busy(b, () => post('/website/videos', { ...payload, kind, url: fv['url_' + kind] }));
            close(); draw(); toast(v ? 'Saved ✦' : 'Video added to the website ✦');
          } catch { b.textContent = v ? 'Save' : 'Add to website'; /* shown */ }
        };
      },
    });
  };
  draw();
}

const ytId = (u) => (String(u).match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/) || [])[1] || null;

/** A still from the chosen video file, to use as its cover (null if the browser cannot read it). */
function videoFrame(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file), v = document.createElement('video');
    const done = (r) => { URL.revokeObjectURL(url); resolve(r); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    setTimeout(() => done(null), 15000);
    v.onloadedmetadata = () => { v.currentTime = Math.min(1.5, (v.duration || 2) / 3); };
    v.onerror = () => done(null);
    v.onseeked = () => {
      const s = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
      if (!c.width) return done(null);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((blob) => blob ? done({ file: new File([blob], 'video-cover.jpg', { type: 'image/jpeg' }), url: c.toDataURL('image/jpeg', .7) }) : done(null), 'image/jpeg', .85);
    };
  });
}

/** POST a form with an upload progress callback (videos are large). */
async function sendWithProgress(path, fd, onProgress) {
  await api('GET', '/me');                     // refreshes the sign-in first if it has expired
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', BASE + path);
    if (session.token) x.setRequestHeader('Authorization', 'Bearer ' + session.token);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
    x.onerror = () => reject(new Error('No connection. Please check the internet and try again.'));
    x.onload = () => {
      let j; try { j = JSON.parse(x.responseText); } catch { j = { ok: false, error: x.status === 413 ? 'This video is larger than the server allows. Shorten it, or use a YouTube link.' : 'Unexpected server response (' + x.status + ')' }; }
      if (j.ok) resolve(j.data); else reject(new Error(j.error || 'Upload failed'));
    };
    x.send(fd);
  });
}

// ------------------------------------------------------------------ shop categories (main → subcategories)
async function categories(ctx, body) {
  let tree = await get('/website/categories');
  if (!ctx.alive()) return;
  const draw = () => {
    body.innerHTML = `<div class="row" style="margin-bottom:12px"><p class="hint" style="margin:0;max-width:70ch">The shop menu on the website. <b>Main categories</b> (like Suits, Jutti, Accessories) show as big photo tiles; their <b>subcategories</b> show as filters under them. Hidden ones stay here but are not shown on the website.</p>
      <span class="spacer"></span><button class="btn" data-addmain>＋ Add main category</button></div>
      ${tree.length ? `<div class="wc-list">${tree.map((m, i) => `<section class="wc-main ${m.is_active ? '' : 'off'}" data-id="${m.id}">
        <div class="wc-pic">${m.image_id ? `<img src="${imgUrl(m.image_id)}" alt="" loading="lazy">` : `<span>${icon('upload')}<br>Tile photo</span>`}
          <label class="btn sm wc-up">${m.image_id ? 'Replace' : 'Upload'} photo<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-img></label>
          ${m.image_id ? '<button class="btn plain sm wc-rm" data-noimg title="Remove photo">✕</button>' : ''}</div>
        <div class="wc-body">
          <div class="wc-head"><h3 class="serif">${esc(m.name)}</h3>${m.is_active ? '' : '<span class="chip">Hidden</span>'}<span class="spacer"></span>
            <button class="btn plain sm" data-mv="up" ${i ? '' : 'disabled'} title="Move up">↑</button><button class="btn plain sm" data-mv="down" ${i < tree.length - 1 ? '' : 'disabled'} title="Move down">↓</button>
            <button class="btn plain sm" data-edit>${icon('edit')} Edit</button><button class="btn plain sm" data-live>${m.is_active ? 'Hide' : 'Show'}</button><button class="btn plain sm" data-del title="Delete">${icon('trash')}</button></div>
          ${m.description ? `<p class="muted wc-desc">${esc(m.description)}</p>` : ''}
          <div class="eyebrow" style="margin:10px 0 8px">Subcategories <small class="muted">${m.subs.length}</small></div>
          <div class="wc-subs">${m.subs.map((s, k) => `<span class="wc-sub ${s.is_active ? '' : 'off'}" data-id="${s.id}">
              <button class="wc-sn" data-edit title="Rename">${esc(s.name)}</button>
              <button data-mv="up" ${k ? '' : 'disabled'} title="Move left">‹</button><button data-mv="down" ${k < m.subs.length - 1 ? '' : 'disabled'} title="Move right">›</button>
              <button data-live title="${s.is_active ? 'Hide' : 'Show'}">${s.is_active ? '◉' : '○'}</button><button data-del title="Delete">✕</button></span>`).join('')}
            <form class="wc-add" data-addsub="${m.id}"><input class="inp" name="name" placeholder="Add a subcategory…" maxlength="80"><button class="btn ghost sm">Add</button></form></div>
        </div></section>`).join('')}</div>` : empty('No categories yet', ' Add Suits, Jutti and Accessories to start.')}`;
    wire();
  };
  const call = async (el, fn, msg) => { try { tree = await busy(el, fn); draw(); if (msg) toast(msg); } catch { /* shown */ } };
  const find = (id) => tree.flatMap(m => [m, ...m.subs]).find(c => c.id === +id);
  const form = (c, parent) => modal({
    title: c ? `Edit ${c.name}` : parent ? `New subcategory of ${parent.name}` : 'New main category',
    body: `<form class="form" id="wcf"><div class="fld"><label>Name <span class="req">*</span></label><input class="inp" name="name" maxlength="80" value="${esc(c?.name || '')}" placeholder="${parent || c?.parent_id ? 'e.g. Anarkali' : 'e.g. Suits'}"></div>
      ${parent || c?.parent_id ? '' : `<div class="fld"><label>Short line on the tile (optional)</label><input class="inp" name="description" maxlength="255" value="${esc(c?.description || '')}" placeholder="e.g. Handmade Punjabi juttis"></div>`}</form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${c ? 'Save' : 'Add'}</button>`,
    onMount: (el, close) => {
      const f = $('#wcf', el);
      setTimeout(() => f.name.focus(), 50);
      f.onsubmit = (e) => { e.preventDefault(); $('[data-save]', el).click(); };
      $('[data-save]', el).onclick = async (e) => {
        const v = Object.fromEntries(new FormData(f));
        try {
          tree = await busy(e.currentTarget, () => c ? put('/website/categories/' + c.id, v) : post('/website/categories', { ...v, parent_id: parent?.id || null }));
          close(); draw(); toast(c ? 'Saved ✦' : `${v.name} added ✦`);
        } catch { /* shown */ }
      };
    },
  });
  const wire = () => {
    $('[data-addmain]', body).onclick = () => form(null, null);
    $$('[data-mv],[data-edit],[data-live],[data-del],[data-noimg]', body).forEach(b => b.onclick = async (e) => {
      e.preventDefault();
      const c = find(b.closest('[data-id]').dataset.id);
      if (b.dataset.mv) return call(b, () => post(`/website/categories/${c.id}/${b.dataset.mv}`, {}));
      if (b.hasAttribute('data-edit')) return form(c, null);
      if (b.hasAttribute('data-live')) return call(b, () => put('/website/categories/' + c.id, { is_active: c.is_active ? 0 : 1 }), c.is_active ? `${c.name} hidden from the website` : `${c.name} shown on the website`);
      if (b.hasAttribute('data-noimg')) { if (!await confirmBox(`Remove the tile photo of ${c.name}?`, { ok: 'Remove', danger: true })) return; return call(b, () => post(`/website/categories/${c.id}/noimage`, {}), 'Photo removed'); }
      if (b.hasAttribute('data-del')) {
        if (!await confirmBox(`Delete “${c.name}”?${c.subs?.length ? ' Its subcategories must be deleted first.' : ''}`, { ok: 'Delete', danger: true })) return;
        return call(b, () => del('/website/categories/' + c.id), `${c.name} deleted`);
      }
    });
    $$('[data-img]', body).forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const c = find(inp.closest('[data-id]').dataset.id), lbl = inp.closest('label');
      try {
        if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error('Please choose a JPG, PNG or WEBP photo');
        const small = await shrinkImage(f);
        const fd = new FormData(); fd.append('file', small, small.name);
        await call(lbl, () => api('POST', `/website/categories/${c.id}/image`, fd), 'Photo updated ✦');
      } catch (e) { toastErr(e); }
    });
    $$('[data-addsub]', body).forEach(f => f.onsubmit = (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      if (!name) return f.name.focus();
      const id = f.dataset.addsub;
      call($('button', f), () => post('/website/categories', { name, parent_id: +id }), `${name} added ✦`).then(() => $(`[data-addsub="${id}"] input`, body)?.focus());
    });
  };
  draw();
}

// ------------------------------------------------------------------ enquiries
async function enquiries(ctx, body) {
  const rows = await get('/website/enquiries');
  if (!ctx.alive()) return;
  body.innerHTML = rows.length ? `<p class="hint" style="margin:0 0 12px">Every enquiry is also a lead at <b>Enquiry</b>. Open the lead to follow up.</p>
    <div class="tbl-wrap"><table><thead><tr><th>When</th><th>Name</th><th>Phone</th><th>Looking for</th><th>Needed by</th><th>Message</th><th>Lead</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.status === 'new' ? 'ws-new' : ''}"><td class="nowrap muted">${fmt.dt(r.created_at)}</td><td><b>${esc(r.name)}</b>${r.email ? `<br><small class="muted">${esc(r.email)}</small>` : ''}</td>
      <td class="nowrap"><a href="tel:${esc(r.phone)}">${esc(fmt.phone(r.phone))}</a></td>
      <td>${esc((r.collection === 'kids' ? 'Kids · ' : '') + (r.category || 'Not sure yet'))}</td><td class="nowrap">${r.needed_by ? fmt.date(r.needed_by) : '—'}</td>
      <td style="max-width:320px">${esc(r.message || '—')}</td>
      <td class="nowrap">${r.lead_id ? `<a class="link" href="#/leads/${r.lead_id}">${esc(r.lead_no || 'Open')}</a>` : '—'}</td>
      <td>${r.status === 'new' ? `<button class="btn plain sm" data-seen="${r.id}">Mark seen</button>` : '<span class="chip">Seen</span>'}</td></tr>`).join('')}
    </tbody></table></div>` : empty('No enquiries yet', ' Enquiries from the website form show here and under Leads.');
  $$('[data-seen]', body).forEach(b => b.onclick = async () => {
    try { await busy(b, () => put('/website/enquiries/' + b.dataset.seen, { status: 'seen' })); ctx.reload(); } catch { /* shown */ }
  });
}
