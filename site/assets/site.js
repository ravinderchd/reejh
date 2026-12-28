// Reejh Closet website: shop filters, hero slides, product view, order links (WhatsApp / Instagram).
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const D = JSON.parse($('#shopdata').textContent);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const catName = (k) => D.cats.find(c => c.key === k)?.name || '';
  const orderLink = (x) => D.wa
    ? 'https://wa.me/' + D.wa + '?text=' + encodeURIComponent(`Hello ${D.name}, I would like to order: ${x.n}${x.p ? ` (${rs(x.p)})` : ''}. Is it available?`)
    : (D.ig || '#contact');
  const tgt = (href) => /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '';   // footer link stays on the page
  const priceHtml = (x) => !x.p ? '<span class="ask">Price on request</span>' : `${rs(x.p)}${x.was ? ` <s>${rs(x.was)}</s> <small>${Math.round((1 - x.p / x.was) * 100)}% off</small>` : ''}`;

  // ---- menu
  const drawer = $('#drawer'), menuB = $('#menu');
  menuB.onclick = () => { const open = drawer.classList.toggle('open'); menuB.setAttribute('aria-expanded', open); };

  // ---- shop filters: main category tab → its subcategories; occasion chips
  let tab = 'all', col = 'all', sub = '';
  const grid = $('#grid');
  const draw = () => {
    const list = D.p.filter(x => (tab === 'all' || x.m === tab) && (col === 'all' || x.c === col) && (!sub || x.sub === sub));
    grid.innerHTML = list.map(x => `<article class="card">
      <button class="ph" type="button" data-i="${D.p.indexOf(x)}" aria-label="View ${esc(x.n)}">${x.b ? `<span class="badge">${esc(x.b)}</span>` : x.was ? '<span class="badge sale">Sale</span>' : ''}<img src="${esc(x.img)}" alt="${esc(x.n)}" loading="lazy" decoding="async"></button>
      <div class="meta"><span class="sub">${esc(x.sub || catName(x.m))} · ${esc(D.colls[x.c] || '')}</span><h3>${esc(x.n)}</h3><div class="price">${priceHtml(x)}</div></div>
      <div class="quick"><a class="w" href="${esc(orderLink(x))}"${tgt(orderLink(x))}>${icon(D.wa ? 'wa' : D.ig ? 'ig' : 'mail')} Order</a>${D.wa && D.ig ? `<a class="i" href="${esc(D.ig)}" target="_blank" rel="noopener" aria-label="Ask on Instagram">${icon('ig')}</a>` : ''}</div></article>`).join('');
    $('#none').style.display = list.length ? 'none' : 'block';
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
    $$('#chips button').forEach(b => b.classList.toggle('on', b.dataset.v === col));
    const subs = tab === 'all' ? [] : (D.cats.find(c => c.key === tab)?.subs || []);
    $('#subchips').innerHTML = subs.length ? `<button class="${sub ? '' : 'on'}" data-v="">All ${esc(catName(tab).toLowerCase())}</button>` + subs.map(s => `<button class="${s === sub ? 'on' : ''}" data-v="${esc(s)}">${esc(s)}</button>`).join('') : '';
  };
  draw();
  $('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.v; sub = ''; draw(); } };
  $('#chips').onclick = (e) => { const b = e.target.closest('button'); if (b) { col = b.dataset.v; draw(); } };
  $('#subchips').onclick = (e) => { const b = e.target.closest('button'); if (b) { sub = b.dataset.v; draw(); } };

  const qv = $('#qv');
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-tab],[data-col],[data-sub]');
    if (a && !a.closest('#tabs,#chips,#subchips')) {
      if (a.dataset.col) { col = a.dataset.col; tab = 'all'; sub = ''; }
      if (a.dataset.tab) { tab = a.dataset.tab; sub = a.dataset.sub || ''; col = 'all'; }
      draw();
      drawer.classList.remove('open'); menuB.setAttribute('aria-expanded', 'false');
      if (a.tagName === 'BUTTON') $('#shop').scrollIntoView({ behavior: 'smooth' });
    }
    const ph = e.target.closest('.card .ph');
    if (ph) {
      const x = D.p[+ph.dataset.i];
      $('#qimg').src = x.img; $('#qimg').alt = x.n;
      $('#qsub').textContent = [x.sub || catName(x.m), D.colls[x.c]].filter(Boolean).join(' · ');
      $('#qname').textContent = x.n; $('#qprice').innerHTML = priceHtml(x); $('#qdesc').textContent = x.d;
      const qo = $('#qorder'), href = orderLink(x);
      qo.href = href;
      if (/^https?:/.test(href)) { qo.target = '_blank'; qo.rel = 'noopener'; } else { qo.removeAttribute('target'); qo.onclick = () => qv.close(); }
      const th = $('#qthumbs'), imgs = x.imgs || [x.img];
      th.innerHTML = imgs.length > 1 ? imgs.map((u, i) => `<button type="button" class="${i ? '' : 'on'}" data-u="${esc(u)}"><img src="${esc(u)}" alt=""></button>`).join('') : '';
      qv.showModal();
    }
    const tb = e.target.closest('#qthumbs button');
    if (tb) { $('#qimg').src = tb.dataset.u; $$('#qthumbs button').forEach(b => b.classList.toggle('on', b === tb)); }
    if (e.target.closest('[data-x]') || e.target === qv) qv.close();
  });

  // ---- hero: slides change every 6 seconds
  const slides = $$('#hmedia .sl'), dots = $('#dots');
  if (slides.length > 1 && dots) {
    let cur = 0, timer;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    dots.innerHTML = slides.map((_, i) => `<button type="button" aria-label="Photo ${i + 1}"></button>`).join('');
    const show = (i) => {
      cur = (i + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle('on', k === cur));
      [...dots.children].forEach((d, k) => { d.classList.remove('on'); void d.offsetWidth; d.classList.toggle('on', k === cur); });
      const s = slides[cur].dataset, tag = $('#htag');
      if (tag) { tag.classList.toggle('hidden', !s.n); $('#tn').textContent = s.n; $('#ts').textContent = s.s; $('#tp').textContent = s.p; }
      $('#hcount').textContent = String(cur + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      clearTimeout(timer);
      if (!reduce) timer = setTimeout(() => show(cur + 1), 6000);
    };
    dots.onclick = (e) => { const b = e.target.closest('button'); if (b) show([...dots.children].indexOf(b)); };
    show(0);
  }

  // ---- gentle entrance
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .1 });
    $$('.rv').forEach(el => io.observe(el));
  } else $$('.rv').forEach(el => el.classList.add('in'));
}
