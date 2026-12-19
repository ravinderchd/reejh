import { post, session } from '../api.js';
import { store } from '../store.js';
import { esc, mono, busy, readForm, sparkles } from '../ui.js';

const seal = `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="cir" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"/></defs>
  <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(230,203,139,.5)"/>
  <text class="ring-text" font-size="8.5" letter-spacing="3" fill="#E6CB8B"><textPath href="#cir">HANDCRAFTED · MADE TO MEASURE ·</textPath></text>
  <circle cx="50" cy="50" r="20" fill="#C9A24B"/><text x="50" y="57" text-anchor="middle" font-family="Cormorant Garamond,serif" font-size="22" font-weight="700" fill="#5E0B24">R</text></svg>`;

const frame = (inner) => `<div class="login">
  <div class="ring" style="width:720px;height:720px;left:-220px;top:-280px"></div>
  <div class="ring r2" style="width:520px;height:520px;right:-170px;bottom:-210px"></div>
  ${seal}
  <div class="lband">${mono()}<i>Reejh</i><b>CLOSET</b></div>
  ${inner}
  <div class="tagline">Every stitch, <em class="g">beautifully</em> tracked.</div>
</div>`;

export function renderLogin(root, onDone) {
  document.title = 'Sign in · Reejh Closet';
  root.innerHTML = frame(`
    <form class="lform" autocomplete="on">
      <h3>Welcome back</h3>
      <p class="muted" style="font-size:12.5px;margin-bottom:14px">Sign in to manage orders and stock</p>
      <div class="err-slot"></div>
      <div class="form">
        <div class="fld"><label for="u">Username</label><input class="inp" id="u" name="username" autocomplete="username" autocapitalize="none" required></div>
        <div class="fld"><label for="p">Password</label><input class="inp" id="p" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn" style="width:100%;margin-top:4px" type="submit">Sign in</button>
      </div>
    </form>`);
  sparkles(root.querySelector('.lband'), 7);
  const form = root.querySelector('form');
  form.querySelector('#u').focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const slot = form.querySelector('.err-slot');
    slot.innerHTML = '';
    try {
      const d = await busy(form.querySelector('button'), () => post('/auth/login', readForm(form)));
      session.set(d.token, d.refresh);
      store.user = d.user;
      onDone();
    } catch (err) {
      slot.innerHTML = `<div class="err-msg">${esc(err.message)}</div>`;
      form.querySelector('#p').select();
    }
  };
}

/** forced = first sign-in; inShell = shown inside the app as a normal page. */
export function renderPassword(root, forced, onDone, inShell = false) {
  const inner = `
    <form class="lform" ${inShell ? 'style="margin:0 auto;box-shadow:none;border:1px solid var(--line)"' : ''}>
      <h3>${forced ? 'Set your password' : 'Change password'}</h3>
      <p class="muted" style="font-size:12.5px;margin-bottom:14px">${forced
        ? `Welcome${store.user ? ', ' + esc(store.user.name) : ''}! Please choose a new password before you continue.`
        : 'Use at least 8 characters.'}</p>
      <div class="err-slot"></div>
      <div class="form">
        <div class="fld"><label>Current password</label><input class="inp" name="current" type="password" autocomplete="current-password" required></div>
        <div class="fld"><label>New password</label><input class="inp" name="new" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="fld"><label>Repeat new password</label><input class="inp" name="repeat" type="password" autocomplete="new-password" required></div>
        <button class="btn" style="width:100%;margin-top:4px" type="submit">Save password</button>
        ${forced ? '<button class="btn plain" type="button" data-out style="width:100%">Sign out</button>' : ''}
      </div>
    </form>`;
  root.innerHTML = inShell ? `<div class="page-in" style="padding:20px 0">${inner}</div>` : frame(inner);
  const form = root.querySelector('form');
  form.querySelector('input').focus();
  form.querySelector('[data-out]')?.addEventListener('click', () => window.dispatchEvent(new CustomEvent('rc:signed-out')));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = readForm(form), slot = form.querySelector('.err-slot');
    slot.innerHTML = '';
    if (v.new !== v.repeat) { slot.innerHTML = '<div class="err-msg">The new passwords do not match</div>'; return; }
    try {
      store.user = await busy(form.querySelector('button[type=submit]'), () => post('/auth/change-password', { current: v.current, new: v.new }));
      onDone();
    } catch (err) {
      slot.innerHTML = `<div class="err-msg">${esc(err.message)}</div>`;
    }
  };
}
