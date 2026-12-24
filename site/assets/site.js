// Reejh Closet website: menu, collections → creations filter, outfit viewer, enquiry form.
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ---- phone menu
  const menu = $('#menu'), drawer = $('#drawer');
  if (menu && drawer) {
    const set = (open) => { drawer.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); menu.textContent = open ? 'Close' : 'Menu'; };
    menu.addEventListener('click', () => set(!drawer.classList.contains('open')));
    drawer.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  }

  // ---- creations filter (chips, and the collection cards above)
  const chips = $$('.chip');
  const none = $('#none');
  const filter = (f) => {
    let shown = 0;
    $$('.work').forEach(w => {
      const ok = f === 'all'
        || (f === 'bridal' ? /bridal|lehenga|wedding/.test(w.dataset.cat.toLowerCase() + ' ' + w.dataset.t) && w.dataset.col === 'adult'
          : f.startsWith('cat:') ? w.dataset.cat === f.slice(4) : w.dataset.col === f);
      w.hidden = !ok;
      if (ok) shown++;
    });
    if (none) none.hidden = shown > 0;
    chips.forEach(c => { const on = c.dataset.f === f; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
  };
  chips.forEach(ch => ch.addEventListener('click', () => filter(ch.dataset.f)));
  $$('[data-go]').forEach(a => a.addEventListener('click', () => { if ($('.work')) filter(a.dataset.go); }));

  // ---- outfit viewer
  let works = [];
  try { works = JSON.parse($('#works')?.textContent || '[]'); } catch { works = []; }
  const view = $('#view'), track = $('#vtrack');
  let cur = null;
  const count = () => {
    if (!cur) return;
    const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    $('#vcount').textContent = cur.p.length > 1 ? `${i + 1} / ${cur.p.length}` : '';
    $('#vprev').hidden = $('#vnext').hidden = cur.p.length < 2;
  };
  const go = (d) => track.scrollTo({ left: track.scrollLeft + d * track.clientWidth, behavior: 'smooth' });
  const open = (n) => {
    cur = works[n];
    if (!cur || !view) return;
    track.replaceChildren(...cur.p.map(src => { const im = new Image(); im.src = src; im.alt = cur.t; im.decoding = 'async'; return im; }));
    $('#vtitle').textContent = cur.t;
    $('#vcat').textContent = (cur.k === 'kids' ? 'Kids · ' : '') + (cur.c || '');
    $('#vdesc').textContent = cur.d || '';
    if (typeof view.showModal === 'function') view.showModal(); else view.setAttribute('open', '');
    track.scrollLeft = 0;
    count();
  };
  const close = () => { if (view.open) view.close(); };
  $$('.work').forEach(w => w.addEventListener('click', () => open(+w.dataset.i)));
  $('#vclose')?.addEventListener('click', close);
  $('#vprev')?.addEventListener('click', () => go(-1));
  $('#vnext')?.addEventListener('click', () => go(1));
  track?.addEventListener('scroll', () => requestAnimationFrame(count));
  view?.addEventListener('click', (e) => { if (e.target === view) close(); });
  view?.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  $('#vask')?.addEventListener('click', () => {
    close();
    const col = $('#f-col');
    if (col && cur) { col.value = cur.k === 'kids' ? 'kids' : 'adult'; col.dispatchEvent(new Event('change')); }
    const msg = $('#f-msg');
    if (msg && cur && !msg.value) msg.value = `I liked “${cur.t}” in your creations. I would like something similar.`;
  });

  // ---- enquiry form → a lead in the CRM
  const form = $('#enq');
  if (form) {
    // the outfit list follows Women / Kids
    const col = $('#f-col'), cat = $('#f-cat');
    const sync = () => {
      $$('optgroup', cat).forEach(g => { const on = g.dataset.col === col.value; g.hidden = !on; g.disabled = !on; });
      if (cat.selectedOptions[0]?.parentElement?.disabled) cat.value = '';
    };
    col.addEventListener('change', sync); sync();

    const out = $('#enq-msg');
    const shown = Date.now();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      out.className = 'msg';
      if (!String(d.name || '').trim() || String(d.phone || '').replace(/\D/g, '').length < 10) {
        out.textContent = 'Please enter your name and a 10-digit phone number.';
        out.classList.add('err');
        return;
      }
      const btn = $('button[type=submit]', form);
      btn.disabled = true; out.textContent = 'Sending…';
      const done = () => { form.reset(); sync(); out.textContent = out.dataset.thanks; out.classList.add('ok'); };
      try {
        if (form.dataset.demo) { await new Promise(r => setTimeout(r, 600)); done(); return; }
        const r = await fetch(form.dataset.api + '/public/enquiry', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...d, ms: Date.now() - shown }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || 'Could not send. Please call or WhatsApp us.');
        done();
      } catch (err) {
        out.textContent = err.message || 'Could not send. Please call or WhatsApp us.';
        out.classList.add('err');
      } finally { btn.disabled = false; }
    });
  }
}
