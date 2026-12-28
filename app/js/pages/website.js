import { BASE, get, post, put, del, api, blobUrl } from '../api.js';
import { esc, fmt, icon, modal, busy, toast, toastErr, confirmBox, empty, skeleton, $, $$ } from '../ui.js';
import { shrinkImage, maxUploadMb } from '../upload.js';

/** Website menu: gallery approvals, pictures, page text, contact info, enquiries. Owner (website.manage). */
const TABS = [
  ['gallery', 'Gallery'], ['categories', 'Categories'], ['pictures', 'Pictures'], ['texts', 'Page text'], ['contact', 'Contact info'], ['enquiries', 'Enquiries'],
];
export const WEBSITE_TABS = TABS;
const siteUrl = () => new URL('site/', document.baseURI).href;
const imgUrl = (id) => `${BASE}/public/img/${id}`;

// text fields per section: [key, label, long?]
const TEXT_GROUPS = [
  ['Top of the page', [['site_name', 'Boutique name'], ['announcement', 'Top strip message (empty = hidden)'],
    ['hero_kicker', 'Small line above the headline'], ['hero_title', 'Headline (last word shows in italics)'], ['hero_text', 'Intro text', 1], ['hero_cta', 'Main button']]],
  ['Shop sections', [['cats_title', 'Categories: small line'], ['coll_title', 'Occasions: title'], ['shop_title', 'Products: title'], ['shop_text', 'Products: text', 1], ['insta_title', 'Photo grid: title']]],
  ['How to order', [['how_title', 'Title'], ['how_text', 'Text'], ['how1_title', 'Step 1'], ['how1_text', 'Step 1 text', 1],
    ['how2_title', 'Step 2'], ['how2_text', 'Step 2 text', 1], ['how3_title', 'Step 3'], ['how3_text', 'Step 3 text', 1]]],
  ['Search engines & footer', [['seo_title', 'Page title (Google, browser tab)'], ['seo_description', 'Google description', 1], ['footer_text', 'Footer text', 1]]],
];
const CONTACT = [['phone', 'Phone', 'tel', '+91 98765 43210'], ['whatsapp', 'WhatsApp number (if different)', 'tel', 'Same as phone'],
  ['email', 'Email', 'email', 'hello@reejhcloset.com'], ['instagram', 'Instagram link', 'url', 'https://instagram.com/…'],
  ['facebook', 'Facebook link', 'url', 'https://facebook.com/…'], ['map_query', 'Map: address or place name on Google Maps', 'text', 'Reejh Closet, Sector 17, Chandigarh']];

export async function render(ctx) {
  const tab = TABS.find(t => t[0] === ctx.params[0]);
  if (!tab) return ctx.go('#/website/gallery');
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
    await ({ gallery, categories, pictures, texts, contact, enquiries })[tab[0]](ctx, body, data);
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
