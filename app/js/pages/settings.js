import { BASE, get, post, put, del, api } from '../api.js';
import { store, can } from '../store.js';
import { esc, fmt, icon, modal, busy, toast, stagger, skeleton, empty, confirmBox, $, $$ } from '../ui.js';

const TABS = [
  ['users', 'Users', 'users.manage'], ['roles', 'Roles & permissions', 'users.manage'],
  ['categories', 'Product categories', 'catalog.manage'], ['fields', 'Measurement fields', 'catalog.manage'],
  ['materials', 'Stock categories', 'materials.manage'], ['business', 'Business & rules', 'settings.manage'],
  ['sample', 'Sample data', 'settings.manage'],
];
const SECTIONS = { shirt: 'Shirt / Top', bottom: 'Bottom', dupatta: 'Dupatta', other: 'Other' };
const TYPES = { number: 'Number (inches)', yesno: 'Yes / No', select: 'Dropdown', text: 'Short text', longtext: 'Long text' };

async function refreshMeta() { store.meta = await get('/meta'); }

export async function render(ctx) {
  const allowed = TABS.filter(t => can(t[2]));
  if (!allowed.length) { ctx.title('Settings'); ctx.view.innerHTML = `<div class="panel">${empty('No access', ' Your role cannot change settings.')}</div>`; return; }
  const tab = allowed.find(t => t[0] === ctx.params[0]) || (ctx.params[0] ? null : allowed.find(t => t[2] !== 'users.manage') || allowed[0]);
  if (!tab) return ctx.go('#/settings/' + allowed[0][0]);
  const isAccess = tab[2] === 'users.manage';
  const group = allowed.filter(t => (t[2] === 'users.manage') === isAccess);
  ctx.title(isAccess ? 'Users & access' : 'Settings', (isAccess ? 'Users & access / ' : 'Settings / ') + tab[1]);

  ctx.view.innerHTML = `<section class="panel">
    <div class="tabs" style="margin-bottom:18px">${group.map(t => `<a href="#/settings/${t[0]}" class="tab ${t === tab ? 'on' : ''}">${t[1]}</a>`).join('')}</div>
    <div id="tabbody">${skeleton(5)}</div></section>`;
  const body = $('#tabbody', ctx.view);
  const fn = { users, roles, categories, fields, materials, business, sample }[tab[0]];
  try { await fn(ctx, body); } catch (e) { if (ctx.alive()) body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  stagger(body, 'tbody tr, .perm-mod');
}

// ------------------------------------------------------------------ users
async function users(ctx, body) {
  const [list, r] = await Promise.all([get('/users'), get('/roles')]);
  if (!ctx.alive()) return;
  body.innerHTML = `<div class="row" style="margin-bottom:12px"><p class="muted">People who can sign in. New users must change their password on first login.</p>
      <span class="spacer"></span><button class="btn sm" data-add>＋ Add user</button></div>
    <div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Phone</th><th>Last login</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(u => `<tr><td><b>${esc(u.name)}</b>${+u.id === +store.user.id ? ' <span class="chip">You</span>' : ''}</td><td>${esc(u.username)}</td>
      <td><span class="chip ${u.role === 'owner' ? 'gold' : ''}">${esc(u.role_name)}</span></td><td>${esc(fmt.phone(u.phone) || '—')}</td>
      <td class="muted nowrap">${u.last_login_at ? fmt.dt(u.last_login_at) : 'Never'}</td>
      <td>${+u.is_active ? (+u.must_change_password ? '<span class="chip amber">Must change password</span>' : '<span class="chip green">Active</span>') : '<span class="chip red">Disabled</span>'}</td>
      <td class="nowrap"><button class="btn plain sm" data-edit="${u.id}">${icon('edit')} Edit</button><button class="btn plain sm" data-pw="${u.id}">Reset password</button></td></tr>`).join('')}
    </tbody></table></div>`;
  $('[data-add]', body).onclick = () => userForm(ctx, r.roles);
  $$('[data-edit]', body).forEach(b => b.onclick = () => userForm(ctx, r.roles, list.find(u => +u.id === +b.dataset.edit)));
  $$('[data-pw]', body).forEach(b => b.onclick = () => {
    const u = list.find(x => +x.id === +b.dataset.pw);
    modal({
      title: 'Reset password · ' + u.name,
      body: `<form class="form" id="pf"><div class="fld"><label>New password (min 8 characters)</label><input class="inp" name="password" type="text" autocomplete="new-password"></div>
        <p class="hint">${esc(u.name)} will be asked to choose their own password at next sign-in. They are signed out everywhere now.</p></form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Reset</button>`,
      onMount: (el, close) => $('[data-save]', el).onclick = async (e) => {
        try { await busy(e.currentTarget, () => post(`/users/${u.id}/password`, { password: $('#pf', el).password.value })); close(); toast('Password reset'); ctx.reload(); } catch { /* shown */ }
      },
    });
  });
}

function userForm(ctx, roles, u = null) {
  modal({
    title: u ? 'Edit ' + u.name : 'Add user',
    body: `<form class="form" id="uf"><div class="fgrid">
      <div class="fld"><label>Full name <span class="req">*</span></label><input class="inp" name="name" value="${esc(u?.name)}"></div>
      <div class="fld"><label>Username <span class="req">*</span></label><input class="inp" name="username" value="${esc(u?.username)}" ${u ? 'disabled' : ''} autocapitalize="none"></div>
      <div class="fld"><label>Role</label><select class="inp" name="role_id">${roles.map(r => `<option value="${r.id}" ${+u?.role_id === +r.id || (!u && r.code === 'staff') ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
      <div class="fld"><label>Phone</label><input class="inp" name="phone" inputmode="tel" value="${esc(u?.phone)}"></div>
      <div class="fld"><label>Email</label><input class="inp" name="email" type="email" value="${esc(u?.email)}"></div>
      ${u ? `<div class="fld"><label>Status</label><select class="inp" name="is_active"><option value="1" ${+u.is_active ? 'selected' : ''}>Active</option><option value="0" ${+u.is_active ? '' : 'selected'}>Disabled (cannot sign in)</option></select></div>`
          : `<div class="fld"><label>Temporary password <span class="req">*</span></label><input class="inp" name="password" type="text" autocomplete="new-password" placeholder="min 8 characters"></div>`}
      </div></form>`,
    foot: `${u && +u.id !== +store.user.id ? '<button class="btn danger" data-del style="margin-right:auto">Delete user</button>' : ''}<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${u ? 'Save' : 'Add user'}</button>`,
    onMount: (el, close) => {
      $('[data-save]', el).onclick = async (e) => {
        const v = Object.fromEntries(new FormData($('#uf', el)));
        try { await busy(e.currentTarget, () => u ? put('/users/' + u.id, v) : post('/users', v)); close(); toast(u ? 'Saved' : 'User added ✦'); ctx.reload(); } catch { /* shown */ }
      };
      $('[data-del]', el)?.addEventListener('click', async (e) => {
        if (!(await confirmBox(`Delete ${u.name} (${u.username})? They can no longer sign in. Their name stays in the order history, and their open orders become unassigned. To only stop them signing in for a while, set Status to Disabled instead.`, { ok: 'Delete user', danger: true, title: 'Delete user' }))) return;
        try {
          const r = await busy(e.currentTarget, () => del('/users/' + u.id));
          close(); toast(`${u.name} deleted${r.unassigned ? ` · ${r.unassigned} open order(s) now unassigned` : ''}`); ctx.reload();
        } catch { /* shown */ }
      });
    },
  });
}

// ------------------------------------------------------------------ roles
async function roles(ctx, body) {
  const r = await get('/roles');
  if (!ctx.alive()) return;
  const mods = [...new Set(r.permissions.map(p => p.module))];
  let roleId = +(sessionStorage.getItem('rc_role_tab') || r.roles.find(x => x.code !== 'owner')?.id || r.roles[0].id);
  const draw = () => {
    const role = r.roles.find(x => +x.id === roleId) || r.roles[0];
    const locked = role.code === 'owner';
    body.innerHTML = `<div class="row" style="margin-bottom:10px;gap:10px;flex-wrap:wrap"><div class="seg wrap role-seg">${r.roles.map(x => `<button class="${+x.id === +role.id ? 'on' : ''}" data-role="${x.id}">${esc(x.name)} <small>${+x.users}</small></button>`).join('')}</div>
        <button class="btn ghost sm" data-newrole>＋ New role</button></div>
      <div class="row" style="margin-bottom:14px;gap:8px;flex-wrap:wrap">
        ${locked ? '<span class="chip gold">Owner always has every permission</span>' : ''}
        <span class="muted" style="font-size:12.5px">${+role.users} user${+role.users === 1 ? '' : 's'} · ${+role.is_system ? 'built-in role' : 'added here'}</span>
        <span class="spacer"></span>
        ${!locked || store.user.role === 'owner' ? '<button class="btn plain sm" data-rename>✎ Rename</button>' : ''}
        ${+role.is_system ? '' : '<button class="btn plain sm" data-delrole style="color:var(--red)">Delete role</button>'}
        ${locked ? '' : '<button class="btn sm" data-save>Save permissions</button>'}</div>
      ${role.description ? `<p class="muted" style="margin-bottom:14px">${esc(role.description)}</p>` : ''}
      <div class="perm-grid">${mods.map(m => `<div class="perm-mod"><div class="eyebrow">${esc(m)}</div>
        ${r.permissions.filter(p => p.module === m).map(p => `<label class="check"><input type="checkbox" value="${p.code}" ${role.permissions.includes(p.code) ? 'checked' : ''} ${locked ? 'disabled' : ''}>
          <span>${esc(p.name)}</span></label>`).join('')}</div>`).join('')}</div>`;
    $$('[data-role]', body).forEach(b => b.onclick = () => { roleId = +b.dataset.role; sessionStorage.setItem('rc_role_tab', roleId); draw(); });
    const roleForm = (x) => modal({
      title: x ? 'Rename ' + x.name : 'New role',
      body: `<form class="form" id="rf"><div class="fld"><label>Role name <span class="req">*</span></label><input class="inp" name="name" value="${esc(x?.name)}" placeholder="e.g. Tailor, Accountant, Front desk"></div>
        <div class="fld"><label>What this role is for</label><input class="inp" name="description" value="${esc(x?.description)}" placeholder="optional"></div>
        ${x ? '' : `<div class="fld"><label>Start with the permissions of</label><select class="inp" name="copy_from"><option value="">Nothing — I will tick them</option>${r.roles.filter(y => y.code !== 'owner').map(y => `<option value="${y.id}">${esc(y.name)}</option>`).join('')}</select></div>
        <p class="hint">You can tick or untick permissions after it is created.</p>`}</form>`,
      foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>${x ? 'Save' : 'Create role'}</button>`,
      onMount: (el, close) => {
        const f = $('#rf', el);
        f.onsubmit = (e) => { e.preventDefault(); $('[data-save]', el).click(); };
        $('[data-save]', el).onclick = async (e) => {
          const v = Object.fromEntries(new FormData(f));
          try {
            const next = await busy(e.currentTarget, () => x ? put('/roles/' + x.id, v) : post('/roles', v));
            r.roles = next.roles;
            if (next.created_id) { roleId = +next.created_id; sessionStorage.setItem('rc_role_tab', roleId); }
            close(); toast(x ? 'Role renamed' : `Role “${v.name}” created ✦ — tick its permissions and save`); draw();
          } catch { /* shown */ }
        };
      },
    });
    $('[data-newrole]', body).onclick = () => roleForm(null);
    $('[data-rename]', body)?.addEventListener('click', () => roleForm(role));
    $('[data-delrole]', body)?.addEventListener('click', async (e) => {
      if (+role.users) return toast(`Move the ${role.users} user(s) with “${role.name}” to another role first (Users tab → Edit)`, 'err');
      if (!(await confirmBox(`Delete the role “${role.name}”?`, { ok: 'Delete role', danger: true }))) return;
      try { const next = await busy(e.currentTarget, () => del('/roles/' + role.id)); r.roles = next.roles; roleId = r.roles.find(y => y.code !== 'owner')?.id; sessionStorage.removeItem('rc_role_tab'); toast('Role deleted'); draw(); } catch { /* shown */ }
    });
    $('[data-save]', body)?.addEventListener('click', async (e) => {
      const permissions = $$('.perm-grid input:checked', body).map(i => i.value);
      try { await busy(e.currentTarget, () => put(`/roles/${role.id}/permissions`, { permissions })); role.permissions = permissions; toast(role.name + ' permissions saved ✦'); } catch { /* shown */ }
    });
  };
  draw();
}

// ------------------------------------------------------------------ product categories
async function categories(ctx, body) {
  await refreshMeta();
  if (!ctx.alive()) return;
  const { collections, categories: cats } = store.meta;
  body.innerHTML = `<p class="muted" style="margin-bottom:12px">What customers can order. Hidden categories stay on old orders but cannot be picked for new ones.</p>
    <div class="grid2">${collections.map(c => `<div><div class="row" style="margin-bottom:8px"><h3 class="serif" style="font-size:22px">${esc(c.name)}</h3><span class="spacer"></span>
        <button class="btn ghost sm" data-add="${c.id}">＋ Add</button></div>
      <div class="tbl-wrap"><table><tbody>${cats.filter(x => +x.collection_id === +c.id).map(x => `<tr class="${+x.is_active ? '' : 'muted'}">
        <td><b>${esc(x.name)}</b>${+x.has_custom_type ? ' <span class="chip">asks for type</span>' : ''}${+x.is_active ? '' : ' <span class="chip">Hidden</span>'}</td>
        <td class="num"><button class="btn plain sm" data-edit="${x.id}">${icon('edit')}</button></td></tr>`).join('')}</tbody></table></div></div>`).join('')}</div>`;
  const form = (x, collection_id) => modal({
    title: x ? 'Edit ' + x.name : 'New category',
    body: `<form class="form" id="cf"><div class="fld"><label>Name <span class="req">*</span></label><input class="inp" name="name" value="${esc(x?.name)}"></div>
      <label class="check"><input type="checkbox" name="has_custom_type" ${+x?.has_custom_type ? 'checked' : ''}><span>Ask staff to type what the item is (like "Others")</span></label>
      ${x ? `<label class="check"><input type="checkbox" name="is_active" ${+x.is_active ? 'checked' : ''}><span>Available for new orders</span></label>` : ''}</form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
    onMount: (el, close) => $('[data-save]', el).onclick = async (e) => {
      const f = $('#cf', el);
      const v = { name: f.name.value, has_custom_type: f.has_custom_type.checked ? 1 : 0 };
      if (x) v.is_active = f.is_active.checked ? 1 : 0; else v.collection_id = collection_id;
      try { await busy(e.currentTarget, () => x ? put('/categories/' + x.id, v) : post('/categories', v)); close(); toast('Saved'); ctx.reload(); } catch { /* shown */ }
    },
  });
  $$('[data-add]', body).forEach(b => b.onclick = () => form(null, +b.dataset.add));
  $$('[data-edit]', body).forEach(b => b.onclick = () => form(cats.find(x => +x.id === +b.dataset.edit)));
}

// ------------------------------------------------------------------ measurement fields
async function fields(ctx, body) {
  await refreshMeta();
  if (!ctx.alive()) return;
  const list = store.meta.fields, colls = store.meta.collections;
  const sec = ctx.query.get('section') || 'shirt';
  body.innerHTML = `<div class="row" style="margin-bottom:12px"><div class="seg">${Object.entries(SECTIONS).map(([k, l]) => `<button class="${k === sec ? 'on' : ''}" data-sec="${k}">${l}</button>`).join('')}</div>
      <span class="spacer"></span><button class="btn sm" data-add>＋ Add field</button></div>
    <p class="muted" style="margin-bottom:12px">Fields shown on the measurement form. Built-in fields can be renamed or hidden but not removed.</p>
    <div class="tbl-wrap"><table><thead><tr><th>#</th><th>Label</th><th>Type</th><th>For</th><th>Options</th><th></th></tr></thead><tbody>
    ${list.filter(f => f.section === sec).map(f => `<tr class="${+f.is_active ? '' : 'muted'}"><td class="muted">${f.sort}</td>
      <td><b>${esc(f.label)}</b>${+f.is_active ? '' : ' <span class="chip">Hidden</span>'}${+f.is_system ? '' : ' <span class="chip gold">Custom</span>'}</td>
      <td>${TYPES[f.input_type]}${f.unit ? ` <span class="muted">(${esc(f.unit)})</span>` : ''}</td>
      <td>${f.collection_id ? esc(colls.find(c => +c.id === +f.collection_id)?.name) : 'All'}</td>
      <td class="muted">${esc((f.options || []).join(', '))}</td>
      <td class="num"><button class="btn plain sm" data-edit="${f.id}">${icon('edit')}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No fields</td></tr>'}
    </tbody></table></div>`;
  $$('[data-sec]', body).forEach(b => b.onclick = () => ctx.go('#/settings/fields?section=' + b.dataset.sec));
  const form = (f) => modal({
    title: f ? 'Edit ' + f.label : 'New measurement field',
    body: `<form class="form" id="ff"><div class="fgrid">
      <div class="fld"><label>Label <span class="req">*</span></label><input class="inp" name="label" value="${esc(f?.label)}"></div>
      <div class="fld"><label>Section</label><select class="inp" name="section" ${+f?.is_system ? 'disabled' : ''}>${Object.entries(SECTIONS).map(([k, l]) => `<option value="${k}" ${(f?.section || sec) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld"><label>Type</label><select class="inp" name="input_type" ${+f?.is_system ? 'disabled' : ''}>${Object.entries(TYPES).map(([k, l]) => `<option value="${k}" ${(f?.input_type || 'number') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld"><label>Show for</label><select class="inp" name="collection_id"><option value="">All collections</option>${colls.map(c => `<option value="${c.id}" ${+f?.collection_id === +c.id ? 'selected' : ''}>${esc(c.name)} only</option>`).join('')}</select></div>
      <div class="fld wide" data-opts><label>Dropdown options (comma separated)</label><input class="inp" name="options" value="${esc((f?.options || []).join(', '))}"></div>
      <div class="fld"><label>Order</label><input class="inp" name="sort" type="number" value="${esc(f?.sort ?? '')}" placeholder="last"></div>
      ${f ? `<div class="fld"><label>Status</label><select class="inp" name="is_active"><option value="1" ${+f.is_active ? 'selected' : ''}>Shown</option><option value="0" ${+f.is_active ? '' : 'selected'}>Hidden</option></select></div>` : ''}
    </div></form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
    onMount: (el, close) => {
      const fm = $('#ff', el), sync = () => $('[data-opts]', el).classList.toggle('hidden', fm.input_type.value !== 'select');
      fm.input_type.onchange = sync; sync();
      $('[data-save]', el).onclick = async (e) => {
        const v = Object.fromEntries(new FormData(fm));
        if (v.sort === '') delete v.sort;
        if (v.input_type && v.input_type !== 'select') v.options = '';
        try { await busy(e.currentTarget, () => f ? put('/measurement-fields/' + f.id, v) : post('/measurement-fields', v)); close(); toast('Saved'); ctx.reload(); } catch { /* shown */ }
      };
    },
  });
  $('[data-add]', body).onclick = () => form(null);
  $$('[data-edit]', body).forEach(b => b.onclick = () => form(list.find(x => +x.id === +b.dataset.edit)));
}

// ------------------------------------------------------------------ stock categories
async function materials(ctx, body) {
  await refreshMeta();
  if (!ctx.alive()) return;
  const cats = store.meta.material_categories;
  body.innerHTML = `<p class="muted" style="margin-bottom:12px">Groups for fabric and lace on the stock pages.</p>
    <div class="grid2">${['fabric', 'lace'].map(k => `<div><div class="row" style="margin-bottom:8px"><h3 class="serif" style="font-size:22px">${k === 'fabric' ? 'Fabric' : 'Lace'}</h3><span class="spacer"></span>
      <button class="btn ghost sm" data-add="${k}">＋ Add</button></div>
      <div class="tbl-wrap"><table><tbody>${cats.filter(c => c.kind === k).map(c => `<tr class="${+c.is_active ? '' : 'muted'}"><td><b>${esc(c.name)}</b>${+c.is_active ? '' : ' <span class="chip">Hidden</span>'}</td>
        <td class="num"><button class="btn plain sm" data-edit="${c.id}">${icon('edit')}</button></td></tr>`).join('') || '<tr><td class="muted">None yet</td></tr>'}</tbody></table></div></div>`).join('')}</div>`;
  const form = (c, kind) => modal({
    title: c ? 'Edit ' + c.name : `New ${kind} category`,
    body: `<form class="form" id="mf"><div class="fld"><label>Name <span class="req">*</span></label><input class="inp" name="name" value="${esc(c?.name)}"></div>
      ${c ? `<label class="check"><input type="checkbox" name="is_active" ${+c.is_active ? 'checked' : ''}><span>Shown on stock pages</span></label>` : ''}</form>`,
    foot: `<button class="btn plain" data-close>Cancel</button><button class="btn" data-save>Save</button>`,
    onMount: (el, close) => $('[data-save]', el).onclick = async (e) => {
      const f = $('#mf', el), v = { name: f.name.value };
      if (c) v.is_active = f.is_active.checked ? 1 : 0; else v.kind = kind;
      try { await busy(e.currentTarget, () => c ? put('/material-categories/' + c.id, v) : post('/material-categories', v)); close(); toast('Saved'); ctx.reload(); } catch { /* shown */ }
    },
  });
  $$('[data-add]', body).forEach(b => b.onclick = () => form(null, b.dataset.add));
  $$('[data-edit]', body).forEach(b => b.onclick = () => form(cats.find(x => +x.id === +b.dataset.edit)));
}

// ------------------------------------------------------------------ business settings
async function business(ctx, body) {
  const rows = await get('/settings');
  if (!ctx.alive()) return;
  const v = Object.fromEntries(rows.map(r => [r.key, r.value]));
  const stages = store.meta.stages;
  const inp = (k, label, extra = '') => `<div class="fld"><label>${label}</label><input class="inp" name="${k}" value="${esc(v[k])}" ${extra}></div>`;
  body.innerHTML = `<form class="form settings-form" id="sf">
    <div class="eyebrow">Business</div>
    <div class="fgrid">${inp('business_name', 'Business name')}${inp('business_phone', 'Phone (on printouts)', 'inputmode="tel"')}
      <div class="fld wide"><label>Address (on printouts)</label><textarea class="inp" name="business_address" rows="2">${esc(v.business_address)}</textarea></div></div>
    <div class="eyebrow" style="margin-top:10px">Orders</div>
    <div class="fgrid">${inp('delivery_alert_days', 'Delivery alert (days before)', 'type="number" min="0" max="60"')}
      <div class="fld"><label>Hide phone on workshop copy</label><select class="inp" name="print_hide_phone"><option value="1" ${v.print_hide_phone === '1' ? 'selected' : ''}>Yes</option><option value="0" ${v.print_hide_phone === '1' ? '' : 'selected'}>No</option></select></div></div>
    <div class="eyebrow" style="margin-top:10px">Step alerts</div>
    <div class="fgrid">${inp('stage_alert_hours', 'Step alert after (hours)', 'type="number" min="1" max="720" placeholder="24"')}
      <div class="fld" style="grid-column:span 2"><label>Also email alerts to</label><input class="inp" name="alert_emails" value="${esc(v.alert_emails)}" placeholder="name@example.com, another@example.com"></div>
      <div class="fld wide"><label>Test the email</label><div class="row" style="gap:10px;flex-wrap:wrap"><input class="inp" id="testto" type="email" value="${esc(store.user.email || '')}" placeholder="Your email" style="flex:1;min-width:220px;max-width:420px"><button class="btn ghost" type="button" data-testmail style="white-space:nowrap">Send test email</button></div></div></div>
    <p class="hint" style="margin:-4px 0 8px">Shown in the 🔔 bell for everyone. Emailed every morning at 9:00 to the Owner (email in Users &amp; Access) and the addresses above; staff get the orders assigned to them. Email needs RESEND_API_KEY and CRON_SECRET on Vercel.</p>
    <div class="eyebrow" style="margin-top:10px">Stock</div>
    <div class="fgrid">${inp('default_min_qty_metre', 'Low-stock alert (metres)', 'type="number" step="0.5" min="0"')}${inp('default_min_qty_piece', 'Low-stock alert (pieces)', 'type="number" min="0"')}
      <div class="fld"><label>Reserved stock used at stage</label><select class="inp" name="reserve_converts_at">${stages.map(s => `<option value="${s.code}" ${v.reserve_converts_at === s.code ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
      <div class="fld"><label>Allow stock below zero</label><select class="inp" name="allow_negative_stock"><option value="0" ${v.allow_negative_stock === '1' ? '' : 'selected'}>No (recommended)</option><option value="1" ${v.allow_negative_stock === '1' ? 'selected' : ''}>Yes, for people who can adjust stock</option></select></div></div>
    <div class="row" style="margin-top:8px"><span class="spacer"></span><button class="btn" type="button" data-save>Save settings</button></div></form>`;
  $('[data-testmail]', body).onclick = async (e) => {
    try { const r = await busy(e.currentTarget, () => post('/alerts/test', { to: $('#testto', body).value.trim() })); toast(`Test email sent to ${r.sent_to} ✦ (${r.stuck} order${r.stuck === 1 ? '' : 's'} waiting)`); } catch { /* shown */ }
  };
  $('[data-save]', body).onclick = async (e) => {
    const data = Object.fromEntries(new FormData($('#sf', body)));
    try { await busy(e.currentTarget, () => put('/settings', data)); await refreshMeta(); window.__rcAlertDays = +store.meta.settings.delivery_alert_days || 3; toast('Settings saved ✦'); } catch { /* shown */ }
  };
}

// ---------------------------------------------------------------- sample data (owner only)
async function sample(ctx, body) {
  if (store.user.role !== 'owner') { body.innerHTML = empty('Owner only', ' Only the owner can load or remove sample data.'); return; }
  const { runSample } = await import('../sample.js');
  body.innerHTML = `<div class="g2e" style="align-items:start">
      <div>
        <h3 class="serif" style="margin:0 0 6px;color:var(--crimson);font-size:24px">Try the system with sample data</h3>
        <p class="muted" style="margin:0 0 12px">Loads 13 fabric &amp; lace items, 8 customers and 9 orders at every stage (delivered, stitching, due soon, overdue, enquiry, kids, cancelled, repeat order) with design and fabric photos, then checks that stock, stages, photos and reports all work.</p>
        <p class="hint" style="margin:0 0 14px">Everything is marked: stock variant <b>Sample</b>, phone numbers <b>90000 001xx</b>, note <b>SAMPLE DATA</b>. <b>Remove</b> deletes the sample photos and moves the sample records to Deleted Items. Your own records are never touched.</p>
        <div class="row" style="gap:10px"><button class="btn" data-run="load">Load sample data</button><button class="btn ghost" data-run="remove">Remove sample data</button></div>
      </div>
      <div class="run-log" id="runlog"><p class="hint">Progress and checks will appear here.</p></div></div>`;
  const out = $('#runlog', body);
  const env = {
    async call(method, path, b, form) {
      try { return { ok: true, data: await api(method, path, form ?? (b ?? undefined)) }; } catch (e) { return { ok: false, error: e.message }; }
    },
    async raw(path, signedIn) {
      try {
        const r = signedIn ? await api('GET', path, undefined, { raw: true }) : await fetch(BASE + path, { redirect: 'manual', cache: 'no-store' });
        return { ok: r.ok, status: r.status, bytes: r.ok ? (await r.arrayBuffer()).byteLength : 0 };
      } catch (e) { return { ok: false, status: e.status || 0, bytes: 0 }; }
    },
    async image({ w, h, paint }) {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = c.getContext('2d'), img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, gg, b] = paint(x, y), o = (y * w + x) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255; }
      g.putImageData(img, 0, 0);
      return new Promise(res => c.toBlob(res, 'image/png'));
    },
    log(type, text) {
      const p = document.createElement('div');
      p.className = 'rl ' + type;
      p.textContent = (type === 'ok' || type === 'done' ? '✓ ' : type === 'fail' ? '✗ ' : '') + text;
      out.appendChild(p); out.scrollTop = out.scrollHeight;
    },
  };
  $$('[data-run]', body).forEach(b => b.onclick = async () => {
    const mode = b.dataset.run;
    if (mode === 'remove' && !(await confirmBox('Remove all sample data? Sample photos are deleted; sample leads, customers and stock items go to Deleted Items.', { ok: 'Remove', danger: true }))) return;
    out.innerHTML = '';
    $$('[data-run]', body).forEach(x => x.disabled = true);
    try {
      const r = await busy(b, () => runSample(mode, env));
      env.log(r.failures ? 'fail' : 'done', r.failures ? `${r.failures} problem(s) — see the red lines above` : `All done · ${r.calls} steps`);
      ctx.changed(); await refreshMeta();
      toast(r.failures ? 'Finished with problems' : mode === 'load' ? 'Sample data loaded ✦' : 'Sample data removed');
    } catch (e) { env.log('fail', e.message); }
    $$('[data-run]', body).forEach(x => x.disabled = false);
  });
}
