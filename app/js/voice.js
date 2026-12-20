// Speak into any text field: a mic button appears on the focused field.
// Uses the browser's own speech recognition (Chrome, Edge, Safari, Android).
import { toast } from './ui.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const LANGS = [['en-IN', 'EN'], ['hi-IN', 'हि']];
const TYPES = new Set(['text', 'search', 'tel', 'number', 'email', 'url', '']);
const NUM_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

export const voiceSupported = !!SR;

function eligible(el) {
  if (!el || el.disabled || el.readOnly || el.dataset.novoice !== undefined) return false;
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && TYPES.has((el.getAttribute('type') || '').toLowerCase());
}

// "thirty two point five" → "32.5", "32 and a half" → "32.5"
function toNumber(t) {
  let s = t.toLowerCase().replace(/and a half|½/g, '.5').replace(/\bpoint\b|\bdot\b/g, '.');
  s = s.replace(/\b([a-z]+)[\s-]+([a-z]+)\b/g, (m, a, b) =>
    NUM_WORDS[a] >= 20 && NUM_WORDS[b] < 10 ? String(NUM_WORDS[a] + NUM_WORDS[b]) : m);
  s = s.replace(/\b[a-z]+\b/g, w => (w in NUM_WORDS ? String(NUM_WORDS[w]) : w));
  s = s.replace(/\s*\.\s*/g, '.').replace(/[^\d.\-]/g, '');
  const m = s.match(/-?\d+(\.\d+)?/);
  return m ? m[0] : '';
}

function insert(el, text) {
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (type === 'number') { const n = toNumber(text); if (n) el.value = n; }
  else if (type === 'tel') { const d = text.replace(/[^\d+]/g, ''); if (d) el.value = d; }
  else {
    if (type === 'email') text = text.toLowerCase().replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.').replace(/\s/g, '');
    let a = el.value.length, b = a;
    try { a = el.selectionStart ?? a; b = el.selectionEnd ?? b; } catch { /* email/number have no selection */ }
    const before = el.value.slice(0, a), after = el.value.slice(b);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    if (!before.trim() && el.tagName === 'TEXTAREA') text = text.charAt(0).toUpperCase() + text.slice(1);
    el.value = before + pad + text + (after && !/^\s/.test(after) ? ' ' : '') + after;
    const at = (before + pad + text).length;
    try { el.setSelectionRange(at, at); } catch { /* not supported */ }
  }
  if (el.maxLength > 0 && el.value.length > el.maxLength) el.value = el.value.slice(0, el.maxLength);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function initVoice() {
  if (!SR || document.querySelector('.vc')) return;
  let lang = localStorage.getItem('rc.voiceLang') || 'en-IN';
  let field = null, rec = null, listening = false;

  const box = document.createElement('div');
  box.className = 'vc hidden';
  box.innerHTML = `<button type="button" class="vc-lang" title="Language for speaking"></button>
    <button type="button" class="vc-mic" title="Speak to fill this field" aria-label="Speak to fill this field">
      <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
    <div class="vc-say hidden"></div>`;
  document.body.appendChild(box);
  const mic = box.querySelector('.vc-mic'), lb = box.querySelector('.vc-lang'), say = box.querySelector('.vc-say');
  const showLang = () => { lb.textContent = LANGS.find(l => l[0] === lang)?.[1] || 'EN'; };
  showLang();

  const place = () => {
    if (!field || !field.isConnected) return hide();
    const r = field.getBoundingClientRect();
    if (!r.width) return hide();
    const top = field.tagName === 'TEXTAREA' ? r.top + 6 : r.top + (r.height - 30) / 2;
    box.style.top = `${top}px`;
    box.style.left = `${r.right - 6}px`;
  };
  // follow the field while it moves (modal animations, scrolling, tabs)
  let looping = false;
  const follow = () => { if (!field) { looping = false; return; } place(); requestAnimationFrame(follow); };
  const hide = () => { stop(); box.classList.add('hidden'); field?.classList.remove('vc-on'); field = null; };
  const stop = () => { if (rec) { try { rec.abort(); } catch { /* already stopped */ } } rec = null; setListening(false); };
  const setListening = (on) => { listening = on; box.classList.toggle('live', on); say.classList.toggle('hidden', !on); if (on) say.textContent = 'Listening…'; };

  const start = () => {
    const el = field;
    if (!el) return;
    rec = new SR();
    rec.lang = lang; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.continuous = el.tagName === 'TEXTAREA';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) { if (t) insert(el, t); } else interim += t + ' ';
      }
      say.textContent = interim.trim() || 'Listening…';
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Allow microphone access for this site to speak into fields', 'err');
      else if (e.error === 'no-speech') toast('Didn’t hear anything — tap the mic and speak again');
      else if (e.error === 'network') toast('Speech needs an internet connection', 'err');
      else if (e.error !== 'aborted') toast(`Voice input stopped (${e.error})`, 'err');
    };
    rec.onend = () => { rec = null; setListening(false); };
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };

  // keep focus in the field while pressing the buttons
  box.addEventListener('mousedown', (e) => e.preventDefault());
  box.addEventListener('pointerdown', (e) => e.preventDefault());
  mic.addEventListener('click', () => (listening ? stop() : start()));
  lb.addEventListener('click', () => {
    const i = LANGS.findIndex(l => l[0] === lang);
    lang = LANGS[(i + 1) % LANGS.length][0];
    localStorage.setItem('rc.voiceLang', lang); showLang();
    toast(lang === 'hi-IN' ? 'Speaking in Hindi' : 'Speaking in English');
    if (listening) { stop(); start(); }
  });

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (box.contains(el)) return;
    if (!eligible(el)) { if (field && el !== field) hide(); return; }
    if (field !== el) { stop(); field?.classList.remove('vc-on'); }
    field = el; el.classList.add('vc-on');
    box.classList.remove('hidden'); place(); if (!looping) { looping = true; requestAnimationFrame(follow); }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => { const a = document.activeElement; if (field && a !== field && !box.contains(a)) hide(); }, 120);
  });
  window.addEventListener('hashchange', hide);
  document.addEventListener('keydown', (e) => {
    if (field && e.target === field && e.key === 'm' && (e.ctrlKey || e.metaKey) && e.shiftKey) { e.preventDefault(); listening ? stop() : start(); }
  });
}
