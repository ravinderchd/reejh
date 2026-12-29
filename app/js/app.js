import { session, get, post } from './api.js';
import { store, can, canAny } from './store.js';
import { esc, icon, mono, toast, fmt, debounce, statusChip, $, $$ } from './ui.js';
import { renderLogin, renderPassword } from './pages/login.js';
import { initVoice } from './voice.js';
// release number from index.html (js/app.js?v=…): page files are fetched fresh after each release
const APP_V = new URL(import.meta.url).searchParams.get('v') || '';

const root = document.getElementById('root');

// ====================================================================== navigation model
const NAV = [
  { g: 'Workspace' },
  { label: 'Dashboard', href: '#/', match: /^\/$/, icon: 'dash', perm: ['leads.view'] },
  { label: 'Leads', href: '#/leads', match: /^\/(leads|print)/, icon: 'leads', perm: ['leads.view'], badge: 'open' },
  { label: 'Customers', href: '#/customers', match: /^\/customers/, icon: 'cust', perm: ['customers.view'] },
  { g: 'Inventory' },
  { label: 'Fabric Stock', href: '#/stock/fabric', match: /^\/stock\/fabric/, icon: 'fabric', perm: ['stock.view'], ping: true },
  { label: 'Lace Stock', href: '#/stock/lace', match: /^\/stock\/lace/, icon: 'lace', perm: ['stock.view'] },
  { label: 'Reports', href: '#/reports', match: /^\/reports/, icon: 'reports', perm: ['reports.stock', 'reports.view'] },
  { g: 'Owner' },
  { label: 'Website', href: '#/website/products', match: /^\/website/, icon: 'globe', perm: ['website.manage'], badge: 'web',
    sub: [['Products', 'products'], ['Categories', 'categories'], ['Videos', 'videos'], ['Gallery', 'gallery'], ['Pictures', 'pictures'], ['Page text', 'texts'], ['Contact info', 'contact'], ['Enquiries', 'enquiries']] },
  { label: 'Payments & Finance', href: '#/finance/overview', match: /^\/finance/, icon: 'rupee', perm: ['finance.view'] },
  { label: 'Users & Access', href: '#/settings/users', match: /^\/settings\/(users|roles)/, icon: 'users', perm: ['users.manage'] },
  { label: 'Settings', href: '#/settings', match: /^\/settings(\/(categories|fields|materials|business|sample))?$/, icon: 'settings', perm: ['catalog.manage', 'settings.manage', 'materials.manage'] },
  { label: 'Audit Log', href: '#/audit', match: /^\/audit/, icon: 'audit', perm: ['audit.view'] },
  { label: 'Deleted Items', href: '#/trash', match: /^\/trash/, icon: 'trash', perm: ['records.restore'] },
];

let countsAt = 0;
const ROUTES = [
  [/^\/$/, 'dashboard'],
  [/^\/leads$/, 'leads'],
  [/^\/leads\/new$/, 'leadForm'],
  [/^\/leads\/(\d+)\/edit$/, 'leadForm'],
  [/^\/leads\/(\d+)$/, 'leadView'],
  [/^\/print\/lead\/(\d+)$/, 'print'],
  [/^\/customers$/, 'customers'],
  [/^\/customers\/(\d+)$/, 'customer'],
  [/^\/stock\/(fabric|lace)$/, 'stock'],
  [/^\/reports$/, 'reports'],
  [/^\/finance$/, 'finance'],
  [/^\/finance\/overview$/, 'financeOverview'],
  [/^\/settings(?:\/(\w+))?$/, 'settings'],
  [/^\/website(?:\/(\w+))?$/, 'website'],
  [/^\/audit$/, 'audit'],
  [/^\/trash$/, 'trash'],
  [/^\/password$/, 'password'],
];

// ====================================================================== boot
initVoice();

async function boot() {
  if (!session.token) return showLogin();
  try {
    store.user = await get('/me');
  } catch (e) {
    if (e.status === 401 || !session.token) return showLogin();
    return fatal(e);
  }
  if (store.user.must_change_password) return showPassword(true);
  try {
    store.meta = await get('/meta');
  } catch (e) { return fatal(e); }
  window.__rcAlertDays = store.meta.settings.delivery_alert_days || 3;
  renderShell();
  window.onhashchange = route;
  await route();
  hideSplash();
  refreshCounts();
}

function hideSplash() { const s = document.getElementById('splash'); if (s) { s.classList.add('out'); setTimeout(() => s.remove(), 600); } }
function fatal(e) {
  hideSplash();
  root.innerHTML = `<div class="login"><div class="lform"><h3>Can't connect</h3><p class="muted" style="margin:8px 0 16px">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
}

function showLogin() {
  window.onhashchange = null;
  document.body.className = '';
  hideSplash();
  renderLogin(root, () => boot());
}
function showPassword(forced) {
  window.onhashchange = null;
  hideSplash();
  renderPassword(root, forced, () => { location.hash = '#/'; boot(); });
}

window.addEventListener('rc:signed-out', () => { session.clear(); store.user = null; showLogin(); });
window.addEventListener('rc:password-required', () => showPassword(true));
window.addEventListener('rc:changed', debounce(() => refreshCounts(), 400));

export async function signOut() {
  try { await post('/auth/logout', { refresh: session.refresh }); } catch { /* ignore */ }
  session.clear(); store.user = null; location.hash = '#/'; showLogin();
}

// ====================================================================== shell
function visible(item) { return !item.perm || canAny(...item.perm); }

function renderShell() {
  const u = store.user;
  const items = [];
  for (let i = 0; i < NAV.length; i++) {
    const n = NAV[i];
    if (n.g) {
      // show a group label only if something in the group is visible
      let any = false;
      for (let j = i + 1; j < NAV.length && !NAV[j].g; j++) if (visible(NAV[j])) any = true;
      if (any) items.push(`<div class="side-group">${esc(n.g)}</div>`);
    } else if (visible(n)) {
      items.push(`<a class="side-item" href="${n.href}" title="${esc(n.label)}" data-match="${n.match.source}">
        ${icon(n.icon)}<span class="lbl">${esc(n.label)}</span>
        ${n.badge ? `<span class="badge${n.badge === 'open' ? '' : ' hidden'}" data-badge="${n.badge}">0</span>` : ''}${n.ping ? '<span class="ping hidden" data-ping></span>' : ''}${n.sub ? '<span class="caret" data-caret title="Show links">▾</span>' : ''}</a>`);
      if (n.sub) items.push(`<div class="side-sub" data-sub="${n.match.source}"><div class="side-sub-in">${n.sub.map(([l, k]) => `<a href="#/website/${k}" data-match="^/website/${k}$">${esc(l)}</a>`).join('')}</div></div>`);
    }
  }
  const tabs = [
    ['Home', 'dash', '#/', /^\/$/],
    ['Leads', 'leads', '#/leads', /^\/(leads(?!\/new)|print)/],
    ['+', '', '#/leads/new', null],
    can('stock.view') ? ['Stock', 'fabric', '#/stock/fabric', /^\/stock/] : ['Customers', 'cust', '#/customers', /^\/customers/],
    ['More', 'menu', '', null],
  ];
  if (localStorage.getItem('rc_collapsed') === '1') document.body.classList.add('collapsed');

  root.innerHTML = `
  <div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#/">${mono()}<div class="w"><i>Reejh</i><b>CLOSET</b></div></a>
      <nav class="side-nav"><div class="side-ind"></div>${items.join('')}</nav>
      <div class="side-foot">
        <div class="avatar">${esc((u.name || '?').trim()[0].toUpperCase())}</div>
        <div class="who"><b>${esc(u.name)}</b><small>${esc(u.role_name)} · <a href="#/password" style="color:inherit;text-decoration:underline">password</a></small></div>
        <button class="out" title="Sign out" data-signout>${icon('logout')}</button>
      </div>
    </aside>
    <div class="scrim"></div>
    <div class="main">
      <header class="topbar">
        <button class="burger" title="Menu" aria-label="Menu">${icon('menu')}</button>
        <div class="tb-title"><div class="eyebrow" id="crumb">Reejh Closet</div><h2 id="ptitle"></h2></div>
        <div class="right">
          <div class="search-wrap">${icon('search')}<input class="search" id="gsearch" placeholder="Search LS no. / name / phone" autocomplete="off"><div class="dropdown hidden" id="gsearch-dd"></div></div>
          <button class="icon-btn search-ic" title="Search" data-search-open>${icon('search')}</button>
          ${can('leads.create') ? `<a class="pill solid" href="#/leads/new"><span class="lbl">New lead</span><span class="dot">＋</span></a>` : ''}
          <div style="position:relative"><button class="icon-btn bell" title="Alerts" data-bell>${icon('bell')}<span class="count hidden" id="bell-count"></span></button>
            <div class="dropdown hidden" id="bell-dd" style="width:340px"></div></div>
        </div>
      </header>
      <main class="content" id="view"></main>
    </div>
    <nav class="app-tabs">${tabs.map(([l, ic, href, m]) => l === '+'
      ? (can('leads.create') ? `<a class="fab" href="${href}" aria-label="New lead">＋</a>` : '')
      : `<a href="${href || 'javascript:void 0'}" ${m ? `data-match="${m.source}"` : 'data-more'}>${icon(ic)}${l}</a>`).join('')}</nav>
  </div>`;

  // burger: collapse (desktop) · expand rail (laptop) · drawer (phone)
  $('.burger').onclick = () => {
    const w = innerWidth;
    if (w <= 760) document.body.classList.toggle('drawer');
    else if (w <= 1100) document.body.classList.toggle('expanded');
    else { document.body.classList.toggle('collapsed'); localStorage.setItem('rc_collapsed', document.body.classList.contains('collapsed') ? '1' : '0'); }
    setTimeout(placeInd, 520);
  };
  $('.scrim').onclick = () => document.body.classList.remove('drawer', 'expanded');
  $('[data-more]').onclick = () => document.body.classList.add('drawer');
  $('[data-signout]').onclick = signOut;
  $('.side-nav').addEventListener('click', (e) => {
    const caret = e.target.closest('[data-caret]');
    if (caret) {   // open / close the sub-links without leaving the page
      e.preventDefault();
      caret.closest('.side-item').nextElementSibling?.classList.toggle('open');
      setTimeout(placeInd, 320);
      return;
    }
    document.body.classList.remove('drawer', 'expanded');
  });
  setupSearch();
  setupBell();
  addEventListener('resize', debounce(placeInd, 150));
}

function placeInd() {
  const ind = $('.side-ind'), on = $('.side-item.on');
  if (!ind) return;
  if (!on) { ind.classList.remove('show'); return; }
  ind.style.top = on.offsetTop + 'px';
  ind.style.height = on.offsetHeight + 'px';
  ind.classList.add('show');
}

function setActive(path) {
  $$('.side-item[data-match], .app-tabs a[data-match], .side-sub a[data-match]').forEach(a => a.classList.toggle('on', new RegExp(a.dataset.match).test(path)));
  $$('.side-sub').forEach(d => { if (new RegExp(d.dataset.sub).test(path)) d.classList.add('open'); });
  requestAnimationFrame(placeInd);
}

// ====================================================================== router
let navToken = 0;
async function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, qstr] = hash.split('?');
  const query = new URLSearchParams(qstr || '');
  const token = ++navToken;
  if (Date.now() - countsAt > 60000) refreshCounts();   // keep badges & alerts fresh when others add orders
  const view = $('#view');
  if (!view) return;
  document.body.classList.remove('drawer', 'expanded', 'print-mode');
  closeDropdowns();

  const match = ROUTES.map(([re, page]) => [path.match(re), page]).find(([m]) => m);
  setActive(path);
  if (!match) { view.innerHTML = `<div class="panel page-in"><h3>Page not found</h3><a class="link" href="#/">Go to dashboard →</a></div>`; setTitle('Not found'); return; }
  const [m, page] = match;

  if (page === 'password') { setTitle('Change password', 'Account'); return renderPassword(view, false, () => { toast('Password changed'); location.hash = '#/'; }, true); }

  const ctx = {
    view, params: m.slice(1), query, path,
    alive: () => token === navToken,
    title: setTitle,
    go: (h) => { location.hash = h; },
    changed: () => window.dispatchEvent(new CustomEvent('rc:changed')),
    reload: () => route(),
  };
  view.innerHTML = '';
  view.classList.remove('page-in'); void view.offsetWidth; view.classList.add('page-in');
  window.scrollTo({ top: 0 });
  try {
    const mod = await import(`./pages/${page}.js${APP_V ? '?v=' + APP_V : ''}`);
    if (!ctx.alive()) return;
    await mod.render(ctx);
  } catch (e) {
    if (!ctx.alive()) return;
    console.error(e);
    if (e.status === 403) view.innerHTML = `<div class="panel page-in">${'<h3>No access</h3>'}<p class="muted">${esc(e.message)}</p></div>`;
    else if (e.status === 404) view.innerHTML = `<div class="panel page-in"><h3>Not found</h3><p class="muted">${esc(e.message)}</p><a class="link" href="#/">Go to dashboard →</a></div>`;
    else view.innerHTML = `<div class="panel page-in"><h3>Something went wrong</h3><p class="muted">${esc(e.message)}</p><button class="btn ghost" onclick="location.reload()">Reload</button></div>`;
  }
}

function setTitle(title, crumb) {
  const t = $('#ptitle'), c = $('#crumb');
  if (t) t.textContent = title;
  if (c) c.textContent = 'Reejh Closet / ' + (crumb || title);
  document.title = `${title} · Reejh Closet`;
}

// ====================================================================== global search
function setupSearch() {
  const inp = $('#gsearch'), dd = $('#gsearch-dd'), wrap = $('.search-wrap');
  let sel = -1, results = [];
  const close = () => { dd.classList.add('hidden'); sel = -1; };
  const draw = (r) => {
    results = [...r.leads.map(l => ({ href: `#/leads/${l.id}`, html: `<span class="ls">${esc(l.lead_no)}</span><span style="min-width:0;flex:1">${esc(l.customer_name)}<span class="sub-line">${esc(l.category)} · ${esc(l.stage_name || '')}</span></span>${statusChip(l.status)}` })),
      ...r.customers.map(c => ({ href: `#/customers/${c.id}`, html: `${icon('cust', 'ic')}<span style="flex:1">${esc(c.name)}<span class="sub-line">${esc(fmt.phone(c.phone))} · ${esc(c.city || '')} · ${c.orders} order(s)</span></span>` }))];
    dd.innerHTML = results.length
      ? (r.leads.length ? '<div class="dh">Leads</div>' : '') + results.slice(0, r.leads.length).map((x, i) => `<a href="${x.href}" data-i="${i}">${x.html}</a>`).join('')
        + (r.customers.length ? '<div class="dh">Customers</div>' : '') + results.slice(r.leads.length).map((x, i) => `<a href="${x.href}" data-i="${i + r.leads.length}">${x.html}</a>`).join('')
      : `<div class="empty">No match for “${esc(inp.value)}”</div>`;
    $$('svg.ic', dd).forEach(s => s.setAttribute('style', 'width:18px;height:18px;stroke:var(--ruby);fill:none;stroke-width:1.6;flex-shrink:0'));
    dd.classList.remove('hidden');
  };
  const run = debounce(async () => {
    const q = inp.value.trim();
    if (q.length < 2) return close();
    try { draw(await get('/search?q=' + encodeURIComponent(q))); } catch { /* ignore */ }
  }, 220);
  inp.addEventListener('input', run);
  inp.addEventListener('keydown', e => {
    const links = $$('a', dd);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = Math.max(0, Math.min(links.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1)));
      links.forEach((a, i) => a.classList.toggle('sel', i === sel));
    } else if (e.key === 'Enter') {
      const target = links[sel >= 0 ? sel : 0];
      if (target) location.hash = target.getAttribute('href');
      else if (inp.value.trim()) location.hash = '#/leads?status=all&q=' + encodeURIComponent(inp.value.trim());
      inp.value = ''; close(); inp.blur(); wrap.classList.remove('open');
    } else if (e.key === 'Escape') { close(); inp.blur(); wrap.classList.remove('open'); }
  });
  dd.addEventListener('click', () => { inp.value = ''; close(); wrap.classList.remove('open'); });
  inp.addEventListener('blur', () => setTimeout(() => { close(); wrap.classList.remove('open'); }, 200));
  $('[data-search-open]').onclick = () => { wrap.classList.add('open'); inp.focus(); };
  // "/" focuses search on desktop
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); wrap.classList.add('open'); inp.focus(); }
  });
}

// ====================================================================== badges & alerts
function setupBell() {
  const btn = $('[data-bell]'), dd = $('#bell-dd');
  btn.onclick = (e) => {
    e.stopPropagation();
    const open = dd.classList.contains('hidden');
    closeDropdowns();
    if (!open) return;
    const a = store.counts.alerts;
    dd.innerHTML = a.length ? '<div class="dh">Needs attention</div>' + a.map(x => `<a href="${x.href}">${x.html}</a>`).join('') : '<div class="empty">All caught up ✦</div>';
    dd.classList.remove('hidden');
  };
  document.addEventListener('click', e => { if (!e.target.closest('#bell-dd')) $('#bell-dd')?.classList.add('hidden'); });
}
function closeDropdowns() { $$('.dropdown').forEach(d => d.classList.add('hidden')); }

export async function refreshCounts() {
  if (!can('leads.view') || !$('.shell')) return;
  countsAt = Date.now();
  try {
    const d = await get('/dashboard');
    const alerts = [];
    for (const l of d.stuck || []) {
      const h = +l.hours, wait = h < 48 ? `${h} hours` : `${Math.floor(h / 24)} days`;
      alerts.push({ href: `#/leads/${l.id}`, html: `<span class="chip red" title="Not moved for ${d.stuck_hours}+ hours">⏱</span><span style="flex:1">${esc(l.lead_no)} · ${esc(l.customer_name)}<span class="sub-line">Waiting in <b>${esc(l.stage_name || '')}</b> for ${wait}${l.assigned_name ? ' · ' + esc(l.assigned_name) : ''}</span></span>` });
    }
    for (const l of d.upcoming) {
      const days = +l.days_to_delivery;
      if (days > d.alert_days) continue;
      alerts.push({ href: `#/leads/${l.id}`, html: `<span class="ls">${esc(l.lead_no)}</span><span style="flex:1">${esc(l.customer_name)}<span class="sub-line">${days < 0 ? `<b style="color:var(--red)">${-days} day(s) overdue</b>` : days === 0 ? 'Delivery today' : `Delivery in ${days} day(s)`} · ${esc(l.stage_name || '')}</span></span>` });
    }
    for (const m of d.low_stock || []) {
      alerts.push({ href: `#/stock/${m.kind}?item=${m.id}`, html: `<span class="chip amber">Low</span><span style="flex:1">${esc(m.name)}${m.color ? ' · ' + esc(m.color) : ''}<span class="sub-line">${fmt.qty(m.available_stock, m.unit)} left (min ${fmt.qty(m.min_qty, m.unit)})</span></span>` });
    }
    if (d.new_enquiries) alerts.unshift({ href: '#/website/enquiries', html: `<span class="chip rose">New</span><span style="flex:1">${d.new_enquiries} website enquir${d.new_enquiries === 1 ? 'y' : 'ies'}<span class="sub-line">Also under Leads → Enquiry</span></span>` });
    $$('[data-badge="web"]').forEach(b => { b.textContent = d.new_enquiries || 0; b.classList.toggle('hidden', !d.new_enquiries); });
    store.counts = { open_leads: d.counts.open_leads, low_stock: d.low_stock_count || 0, alerts };
    $$('[data-badge="open"]').forEach(b => (b.textContent = d.counts.open_leads));
    $$('[data-ping]').forEach(p => p.classList.toggle('hidden', !d.low_stock_count));
    const bc = $('#bell-count');
    if (bc) { bc.textContent = alerts.length; bc.classList.toggle('hidden', !alerts.length); }
  } catch { /* badges are best-effort */ }
}

// ====================================================================== go
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
boot();
