/* Elementos, cache das consultas e navegação entre telas. */
const PATHS = {
  save: 'M12,4v11M7,10.5l5,5l5,-5M5,20h14', lock: 'M6,11h12v9h-12zM8.5,11V8a3.5,3.5 0 0 1 7,0v3', unlock: 'M6,11h12v9h-12zM8.5,11V8a3.5,3.5 0 0 1 6.8,-1.2',
  star: 'M12,3l2.7,5.6l6.1,.8l-4.5,4.2l1.1,6.1L12,16.8l-5.4,2.9l1.1,-6.1L3.2,9.4l6.1,-.8z', plus: 'M12,5v14M5,12h14', back: 'M15,5L8,12L15,19', next: 'M9,5L16,12L9,19', search: 'M10.5,4a6.5,6.5 0 1 0 .01,0zM15.3,15.3L20.5,20.5', play: 'M8,5v14l11,-7z',
  heart: 'M12,20.3L10.6,19C5.4,14.4 2.5,11.7 2.5,8.4C2.5,5.7 4.6,3.6 7.3,3.6C9,3.6 10.9,4.5 12,5.9C13.1,4.5 15,3.6 16.7,3.6C19.4,3.6 21.5,5.7 21.5,8.4C21.5,11.7 18.6,14.4 13.4,19z',
  check: 'M5,12.5L10,17.5L19.5,7', close: 'M6,6L18,18M18,6L6,18', film: 'M4,5h16v14h-16zM8,5v14M16,5v14M4,9.5h4M4,14.5h4M16,9.5h4M16,14.5h4',
  down: 'M7,10l5,5l5,-5', clock: 'M12,3.5a8.5,8.5 0 1 0 .01,0zM12,7.5V12L15,14', screen: 'M3.5,5h17v11.5h-17zM9,20h6M12,16.5V20',
  loud: 'M4,9.5v5h3.5L12,18.5v-13L7.5,9.5zM15.5,9a4.2,4.2 0 0 1 0,6M18,6.5a7.8,7.8 0 0 1 0,11', quiet: 'M4,9.5v5h3.5L12,18.5v-13L7.5,9.5zM16,9.5l5,5M21,9.5l-5,5',
  full: 'M4,9V4h5M20,9V4h-5M4,15v5h5M20,15v5h-5', skip: 'M6,5v14l9,-7zM18.5,5v14', list: 'M9,6h11M9,12h11M9,18h11M4.5,6h.01M4.5,12h.01M4.5,18h.01'
};
function icon(name, fill) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  if (fill) s.setAttribute('class', 'fill');
  p.setAttribute('d', PATHS[name]);
  s.append(p);
  return s;
}
/** h('div.classe', {propriedades}, ...filhos). Filhos vazios são ignorados. */
function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k in props) if (k in e) e[k] = props[k]; else e.setAttribute(k, props[k]);
  e.append(...kids.flat(Infinity).filter(k => k || k === 0));
  return e;
}
/** Imagem que só carrega perto da tela e aparece suavemente. */
function img(size, path, spec) {
  if (!path) return null;
  const i = h(spec || 'img', { alt: '', draggable: false, decoding: 'async', loading: 'lazy' });
  i.onload = () => i.classList.add('ok');
  i.src = 'https://image.tmdb.org/t/p/' + size + path;
  return i;
}
function toast(text) {
  const t = h('div.toast', { role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

/* ---- Menus flutuantes: um por vez; fecham ao clicar fora, com Esc ou ao trocar de tela ---- */
let popup = null;
function closePopup() {
  if (!popup) return;
  const p = popup;
  popup = null;
  p.el.remove();
  p.anchor.setAttribute('aria-expanded', 'false');
}
function placePopup() {
  if (!popup) return;
  const { el, anchor, right } = popup, a = anchor.getBoundingClientRect(), below = innerHeight - a.bottom - 14, above = a.top - 14;
  el.style.minWidth = right ? '' : a.width + 'px';
  el.style.maxHeight = '';
  const up = el.offsetHeight > below && above > below;
  el.style.maxHeight = Math.max(120, up ? above : below) + 'px';
  el.style.top = (up ? a.top - 6 - el.offsetHeight : a.bottom + 6) + 'px';
  el.style.left = Math.max(8, Math.min(right ? a.right - el.offsetWidth : a.left, innerWidth - el.offsetWidth - 8)) + 'px';
}
/** right: alinha pela direita do botão. */
function openPopup(anchor, el, right) {
  const same = popup && popup.anchor === anchor;
  closePopup();
  if (same) return false;
  popup = { anchor, el, right };
  document.body.append(el);
  anchor.setAttribute('aria-expanded', 'true');
  placePopup();
  return true;
}
document.addEventListener('mousedown', ev => { if (popup && !popup.el.contains(ev.target) && !popup.anchor.contains(ev.target)) closePopup(); }, true);
document.addEventListener('keydown', ev => {
  if (!popup || ev.key !== 'Escape') return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  const a = popup.anchor;
  closePopup();
  a.focus();
}, true);
addEventListener('blur', closePopup); // clicou no vídeo ou em outra janela
addEventListener('resize', placePopup);
document.addEventListener('scroll', ev => { if (popup && !popup.el.contains(ev.target)) placePopup(); }, true);

/** Lista de escolha, igual no app todo. options: [[valor, texto, detalhe, marcado]] ou função que devolve isso. */
function pick(label, options, value, fn) {
  const list = () => typeof options === 'function' ? options() : options, text = h('span');
  const b = h('button.pick', { type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' }, text, icon('down'));
  b.set = v => {
    b.choice = v;
    text.textContent = (list().find(o => o[0] === v) || ['', ''])[1];
    b.setAttribute('aria-label', label + ': ' + text.textContent);
  };
  const open = () => {
    const menu = h('div.menu', { role: 'listbox', 'aria-label': label }, list().map(o => h('button.opt', { type: 'button', role: 'option', 'aria-selected': String(o[0] === b.choice), onclick: () => {
      closePopup();
      b.focus();
      if (o[0] === b.choice) return;
      b.set(o[0]);
      fn(o[0]);
    } }, h('span', {}, o[1]), o[2] && h('small', {}, o[2]), o[3] && icon('check'))));
    menu.onkeydown = ev => {
      const all = [...menu.children], at = all.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[ev.key];
      if (ev.key === 'Tab') closePopup();
      if (to === undefined) return;
      ev.preventDefault();
      all[Math.max(0, Math.min(all.length - 1, to))].focus();
    };
    if (openPopup(b, menu)) (menu.querySelector('[aria-selected=true]') || menu.firstChild).focus();
  };
  b.onclick = open;
  b.onkeydown = ev => { if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && !popup) { ev.preventDefault(); open(); } };
  b.set(value);
  return b;
}

/* ---- Cache: a resposta guardada aparece na hora e, se já tem algum tempo, é renovada por trás ---- */
const HOUR = 36e5, FRESH = HOUR, KEEP = 7 * 24 * HOUR;
const memory = new Map(), running = new Map();
const db = new Promise(ok => {
  try {
    const r = indexedDB.open('catalogo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tmdb', { keyPath: 'key' }).createIndex('at', 'at');
    r.onsuccess = () => ok(r.result);
    r.onerror = r.onblocked = () => ok(null); // sem disco, segue só com a memória
  } catch { ok(null); }
});
async function stored(key) {
  if (memory.has(key)) return memory.get(key);
  const d = await db;
  if (!d) return null;
  const hit = await new Promise(ok => { const r = d.transaction('tmdb').objectStore('tmdb').get(key); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); });
  if (hit && !memory.has(key)) memory.set(key, hit);
  return memory.get(key) || null;
}
function download(key) {
  if (running.has(key)) return running.get(key);
  const p = (async () => {
    let r;
    try {
      r = await fetch('https://api.themoviedb.org/3/' + key, { headers: { Authorization: 'Bearer ' + CONFIG.token, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    } catch { throw new Error('Sem conexão com o TMDB. Confira a internet.'); }
    if (!r.ok) throw new Error(r.status === 401 ? 'O TMDB recusou o token. Confira em Conta, players e backup.' : r.status === 429 ? 'Muitas consultas ao TMDB. Aguarde um pouco.' : `O TMDB respondeu com erro ${r.status}.`);
    const hit = { key, at: Date.now(), json: await r.json() };
    memory.set(key, hit);
    db.then(d => { if (d) try { d.transaction('tmdb', 'readwrite').objectStore('tmdb').put(hit); } catch { /* disco cheio */ } });
    return hit.json;
  })().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
async function api(path, params) {
  const key = path + '?' + new URLSearchParams({ language: 'pt-BR', ...params }), hit = await stored(key);
  if (!hit) return download(key);
  const age = Date.now() - hit.at;
  if (age > KEEP) return download(key).catch(() => hit.json); // sem internet, o antigo ainda serve
  if (age > FRESH) download(key).catch(() => {});
  return hit.json;
}
/** Apaga do disco o que passou da validade. */
db.then(d => {
  if (!d) return;
  const r = d.transaction('tmdb', 'readwrite').objectStore('tmdb').index('at').openCursor(IDBKeyRange.upperBound(Date.now() - KEEP));
  r.onsuccess = () => { const c = r.result; if (c) { c.delete(); c.continue(); } };
});

/* ---- Telas: as anteriores continuam montadas, para o Voltar ser imediato ---- */
const views = document.getElementById('views'), header = document.getElementById('top');
const stack = []; // {el, name, title, keep, show, hide, close, scroll}
const now = () => stack[stack.length - 1];
function paint() {
  const v = now();
  header.classList.toggle('solid', v.el.scrollTop > 8);
}
function enter(v) {
  closePopup();
  if (!v.el.isConnected) { views.append(v.el); v.el.addEventListener('scroll', paint, { passive: true }); }
  v.el.hidden = false;
  v.el.scrollTop = v.scroll || 0;
  document.title = v.title ? v.title + ' · FlixAll' : 'FlixAll';
  header.hidden = !!v.full;
  document.getElementById('back').hidden = stack.length < 2;
  const field = header.querySelector('input');
  if (field !== document.activeElement) { field.value = v.query || ''; field.oninput(); }
  for (const b of header.querySelectorAll('nav button')) b.classList.toggle('on', b.dataset.name === v.name);
  if (v.show) v.show();
  paint();
}
function leave(v) {
  v.scroll = v.el.scrollTop;
  v.el.hidden = true;
  if (v.hide) v.hide();
}
function drop(v) {
  if (v.keep || stack.includes(v)) return;
  if (v.close) v.close();
  v.el.remove();
}
function go(v) {
  if (now() === v) { v.el.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (now()) leave(now());
  stack.push(v);
  if (stack.length > 25) drop(stack.shift());
  enter(v);
}
function back() {
  if (stack.length < 2) return;
  const v = stack.pop();
  leave(v);
  drop(v);
  enter(now());
}
