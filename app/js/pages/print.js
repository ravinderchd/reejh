import { get, blobUrl } from '../api.js';
import { store, meta } from '../store.js';
import { esc, fmt, mono, colorFor, $ } from '../ui.js';

const SECTIONS = [['shirt', 'Shirt'], ['bottom', 'Bottom'], ['dupatta', 'Dupatta'], ['other', 'Other']];
const PIECE = { overall: 'Overall', shirt: 'Shirt', bottom: 'Bottom', dupatta: 'Dupatta', contrast: 'Contrast', other: 'Other' };
const DESIGN = { outfit_description: 'Outfit design', neck_design: 'Neck', sleeve_design: 'Sleeves', bottom_style: 'Bottom style',
  dupatta_details: 'Dupatta', embroidery_details: 'Embroidery / work', lace_details: 'Lace', fabric_specs: 'Fabric',
  stitching_instructions: 'Stitching instructions', additional_customization: 'Additional' };

export async function render(ctx) {
  const L = await get('/leads/' + ctx.params[0]);
  if (!ctx.alive()) return;
  ctx.title('Print ' + L.lead_no, 'Leads / ' + L.lead_no + ' / Print');
  let workshop = meta.setting('print_hide_phone') === '1';
  let showPhotos = true;
  const finals = (L.attachments || []).filter(a => ['design', 'fabric', 'lace'].includes(a.kind) && a.mime?.startsWith('image/'));
  const urls = new Map();
  const loading = Promise.all(finals.map(a => blobUrl('/attachments/' + a.id).then(u => urls.set(+a.id, u)).catch(() => {})));

  const draw = () => {
    const val = (f) => L.measurements[f.id];
    const fmtVal = (f) => f.input_type === 'yesno' ? (val(f) === 'yes' ? '✓' : '✗') : esc(val(f)) + (f.input_type === 'number' && f.unit ? '"' : '');
    const cols = SECTIONS.map(([sec, label]) => {
      const fields = store.meta.fields.filter(f => f.section === sec && val(f) !== undefined);
      const shortF = fields.filter(f => f.input_type !== 'longtext');
      const longF = fields.filter(f => f.input_type === 'longtext');
      return { sec, label, shortF, longF };
    }).filter(c => c.shortF.length || c.longF.length);
    const design = Object.entries(DESIGN).filter(([k]) => L.design?.[k]);
    const ship = L.stages.find(s => +s.has_tracking);

    ctx.view.innerHTML = `
    <div class="print-bar no-print">
      <a class="btn plain" href="#/leads/${L.id}">‹ Back to ${esc(L.lead_no)}</a>
      <label class="check"><input type="checkbox" ${workshop ? 'checked' : ''} data-ws> Workshop copy (hide phone &amp; amount)</label>
      ${finals.length ? `<label class="check"><input type="checkbox" ${showPhotos ? 'checked' : ''} data-ph> Final design, fabric &amp; lace photos</label>` : ''}
      <button class="btn" data-print>Print / Save as PDF</button>
    </div>
    <article class="sheet page-in">
      <div class="sh">
        ${mono(true)}
        <div class="bn"><i>Reejh</i><b>CLOSET</b>${meta.setting('business_phone') || meta.setting('business_address') ? `<small>${esc([meta.setting('business_phone'), meta.setting('business_address')].filter(Boolean).join(' · '))}</small>` : ''}</div>
        <div style="margin-left:auto;display:flex;gap:14px;align-items:center">
          <div style="text-align:right"><div class="eyebrow">Lead</div><div class="serif" style="font-size:30px;font-weight:700;color:var(--crimson);line-height:1">${esc(L.lead_no)}</div>
            <div class="hint">${workshop ? 'Workshop copy' : 'Order sheet'}</div></div>
        </div>
      </div>
      <div class="kv">
        <div><span>Customer</span><b>${esc(L.customer_name)}</b></div>
        <div><span>Delivery</span><b>${L.delivery_date ? fmt.date(L.delivery_date) : '—'}</b></div>
        <div><span>Category</span><b>${L.collection === 'kids' ? 'Kids' : 'Adult'} · ${esc(L.category)}${L.custom_type ? ' · ' + esc(L.custom_type) : ''}</b></div>
        ${workshop ? '' : `<div><span>Phone</span><b>${esc(fmt.phone(L.customer_phone))}</b></div>`}
        <div><span>Order date</span><b>${L.order_date ? fmt.date(L.order_date) : '—'}</b></div>
        <div><span>Package</span><b>${esc(L.package_items || '—')}</b></div>
        ${L.shipping_city ? `<div><span>Ship to</span><b>${esc(L.shipping_city)}</b></div>` : ''}
        ${!workshop && 'total_amount' in L && L.total_amount ? `<div><span>Amount</span><b>${fmt.money(L.total_amount)}</b></div>` : ''}
        ${ship?.tracking_no ? `<div><span>Tracking</span><b>${esc(ship.courier || '')} ${esc(ship.tracking_no)}</b></div>` : ''}
      </div>

      ${cols.length ? `<div class="cols3" style="grid-template-columns:repeat(${Math.min(cols.length, 3)},1fr)">${cols.slice(0, 3).map(c => `<div>
        <h4>${c.label} <span class="hint" style="font-family:var(--sans)">inches</span></h4>
        <div class="mlist">${c.shortF.map(f => `${esc(f.label)}: <b>${fmtVal(f)}</b>`).join('<br>')}</div></div>`).join('')}</div>
        ${cols[3] ? `<h4>Other measurements</h4><div class="mlist">${cols[3].shortF.map(f => `${esc(f.label)}: <b>${fmtVal(f)}</b>`).join(' · ')}</div>` : ''}`
        : '<h4>Measurements</h4><p class="hint">No measurements recorded.</p>'}

      ${L.colors.length ? `<h4>Colours</h4><div class="mlist">${L.colors.map(c => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:14px">
        <i style="width:12px;height:12px;border-radius:50%;display:inline-block;border:1px solid #ccc;background:${colorFor(/^#[0-9a-f]{3,6}$/i.test(c.color_code || '') ? c.color_code : c.color_name)}"></i>
        <b>${PIECE[c.piece]}:</b> ${esc(c.color_name || '')} ${esc(c.color_code || '')} ${c.description ? '— ' + esc(c.description) : ''}</span>`).join('')}</div>` : ''}

      ${L.materials.length ? `<h4>Fabric, lining &amp; lace</h4><div class="mlist">${L.materials.filter(x => x.status !== 'cancelled').map(x =>
        `<b>${PIECE[x.piece]} ${x.purpose}:</b> ${esc(x.material_name || x.description)}${x.material_color ? ' ' + esc(x.material_color) : ''}${+x.qty ? ' · ' + fmt.qty(x.qty, x.unit) : ''}`).join('<br>')}</div>` : ''}

      ${cols.flatMap(c => c.longF).length ? `<h4>Specifications</h4>${cols.flatMap(c => c.longF.map(f => `<div class="mlist" style="margin-bottom:6px"><b>${esc(f.label)}:</b> ${esc(val(f))}</div>`)).join('')}` : ''}
      ${design.length ? `<h4>Design &amp; customisation</h4>${design.map(([k, l]) => `<div class="mlist" style="margin-bottom:4px"><b>${l}:</b> ${esc(L.design[k])}</div>`).join('')}` : ''}
      ${showPhotos && finals.length ? `<h4>Finalised by the customer</h4><div class="pphotos">${finals.slice(0, 6).map(a => `<figure>
        ${urls.has(+a.id) ? `<img src="${urls.get(+a.id)}" alt="">` : '<div class="ph-wait"></div>'}<figcaption><b>${{ design: 'Design', fabric: 'Fabric', lace: 'Lace' }[a.kind]}</b>${a.caption ? ' · ' + esc(a.caption) : ''}</figcaption></figure>`).join('')}</div>` : ''}
      ${L.description ? `<h4>Order description</h4><div class="mlist">${esc(L.description)}</div>` : ''}

      <div class="foot"><span>Printed ${fmt.dt(new Date())} · by ${esc(store.user.name)}</span><span>${esc(meta.setting('business_name', 'Reejh Closet'))}</span></div>
    </article>`;
    $('[data-print]').onclick = async () => { await loading; window.print(); };
    $('[data-ph]')?.addEventListener('change', (e) => { showPhotos = e.target.checked; draw(); });
    $('[data-ws]').onchange = (e) => { workshop = e.target.checked; draw(); };
  };
  draw();
  if (finals.length) loading.then(() => ctx.alive() && draw());
}
