/* O que é da pessoa: histórico, assistidos, notas e backup. */
const DAY = 24 * HOUR, dayOf = at => new Date(at).toDateString();
const entry = (type, o) => ({ ...Store.item(type, o.id, o), backdrop_path: o.backdrop_path, year: yearOf(o) || o.year, vote_average: o.vote_average, genre_ids: o.genre_ids || (o.genres || []).map(g => g.id), at: Date.now() });
const watched = (type, id) => !!Store.find('vistos', type, id);
function toggleWatched(type, o) { if (watched(type, o.id)) Store.remove('vistos', type, o.id); else Store.add('vistos', entry(type, o)); }
const noteOf = (type, id) => { const n = Store.find('notas', type, id); return n ? n.nota : null; };
/** Escolhe a nota, de 0 a 10. */
function askNote(anchor, type, o, fn) {
  const mine = noteOf(type, o.id), set = n => { closePopup(); if (n === null) Store.remove('notas', type, o.id); else Store.add('notas', { ...entry(type, o), nota: n }); fn(); anchor.focus(); };
  openPopup(anchor, h('div.menu.rate', { role: 'dialog', 'aria-label': 'Sua nota' }, h('div.grades', {}, Array.from({ length: 11 }, (x, n) => h('button', { type: 'button', 'aria-pressed': String(n === mine), onclick: () => set(n) }, n))),
    mine !== null && h('button.opt', { type: 'button', onclick: () => set(null) }, 'Tirar a nota')));
}
/** Botões "Assistido" e "Sua nota" da página do título. Devolve {all, paint}. */
function personal(type, o) {
  const seen = h('button.btn'), note = h('button.btn', { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
  const paint = () => {
    const on = watched(type, o.id), n = noteOf(type, o.id);
    seen.classList.toggle('on', on);
    seen.replaceChildren(icon('check'), on ? 'Assistido' : 'Marcar como assistido');
    seen.title = on ? 'Tirar dos assistidos' : '';
    note.classList.toggle('on', n !== null);
    note.replaceChildren(icon('star', n !== null), n === null ? 'Dar nota' : 'Sua nota: ' + n);
  };
  seen.onclick = () => { toggleWatched(type, o); paint(); };
  note.onclick = () => askNote(note, type, o, paint);
  paint();
  return { all: [seen, note], paint };
}

/** Guarda no histórico: uma entrada por título ou episódio a cada dia. */
function logWatch(o) {
  const at = Date.now(), same = x => x.type === o.type && x.id === o.id && x.season === o.season && x.episode === o.episode && dayOf(x.at) === dayOf(at);
  const e = { type: o.type, id: o.id, title: titleOf(o), poster_path: o.poster_path, backdrop_path: o.backdrop_path, anime: o.anime, at };
  if (o.season !== undefined) Object.assign(e, { season: o.season, episode: o.episode });
  Store.save('historico', [e, ...Store.list('historico').filter(x => !same(x))].slice(0, 3000));
}
function dayName(at) {
  const d = new Date(at), n = new Date();
  if (dayOf(at) === dayOf(n)) return 'Hoje';
  n.setDate(n.getDate() - 1);
  if (dayOf(at) === dayOf(n)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
function confirmBox(title, text, label, fn) {
  const box = h('dialog.ask', { 'aria-label': title }, h('h2', {}, title), h('p.muted', {}, text),
    h('div.acts', {}, h('button.btn', { type: 'button', onclick: () => box.close() }, 'Cancelar'), h('button.btn.main', { type: 'button', onclick: () => { box.close(); fn(); } }, label)));
  showBox(box);
}
/** Janela por cima da tela. Esc ou clicar fora fecha. */
function showBox(box) {
  box.addEventListener('click', ev => { if (ev.target === box) box.close(); });
  box.addEventListener('close', () => box.remove());
  for (const e of ['keydown', 'mouseup']) box.addEventListener(e, ev => ev.stopPropagation());
  document.body.append(box);
  box.showModal();
}

PAGES.historico = () => {
  const TABS = [['historico', 'Histórico'], ['vistos', 'Assistidos'], ['notas', 'Suas notas']];
  const tabs = h('div.seg.tabs', { role: 'group', 'aria-label': 'Lista' }), wipe = h('button.btn', {}, 'Apagar histórico'), body = h('div'), v = page('historico', 'Histórico', h('div.pad', {}, h('div.top', {}, h('h1.page', {}, 'Histórico'), h('div.tools', {}, tabs, wipe)), body));
  let tab = 'historico';
  wipe.onclick = () => confirmBox('Apagar o histórico?', 'Assistidos, notas, favoritos e Continue assistindo não mudam. Não dá para desfazer.', 'Apagar', () => { Store.save('historico', []); draw(); });
  const empty = t => h('p.note', {}, t);
  function days() {
    const groups = new Map();
    for (const o of Store.list('historico')) {
      const d = dayOf(o.at), k = o.type + o.id;
      if (!groups.has(d)) groups.set(d, { at: o.at, items: new Map() });
      const items = groups.get(d).items;
      if (items.has(k)) items.get(k).push(o); else items.set(k, [o]);
    }
    return [...groups.values()].map(g => h('section.day', {}, h('h2', {}, dayName(g.at)), h('div.eps', {}, [...g.items.values()].map(l => {
      const o = l[0], hour = new Date(o.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return press(h('div.card.wide', { title: o.title }, h('div.pic', {}, img('w500', o.backdrop_path || o.poster_path), corner('close', 'Tirar do histórico', false, () => { Store.save('historico', Store.list('historico').filter(x => !l.some(y => y.at === x.at && y.id === x.id && y.type === x.type && y.episode === x.episode))); draw(); })),
        h('div.name', {}, o.title), h('div.sub', {}, (o.season === undefined ? 'Filme' : l.length > 1 ? `${l.length} episódios, até T${o.season} E${o.episode}` : `T${o.season} E${o.episode}`) + ' · ' + hour)), () => detail(o.type, o.id));
    }))));
  }
  function cards(l) {
    return h('div.grid', {}, l.map(o => {
      const c = poster(o.type, o), n = noteOf(o.type, o.id);
      if (n !== null) c.querySelector('.pic').append(h('span.mine', { title: 'Sua nota' }, icon('star', true), n));
      return c;
    }));
  }
  function draw() {
    v.version = Store.version;
    tabs.replaceChildren(...TABS.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; v.el.scrollTop = 0; draw(); } }, t)));
    const l = Store.list(tab);
    wipe.hidden = tab !== 'historico' || !l.length;
    body.replaceChildren(...(tab === 'historico' ? l.length ? days() : [empty('Nada por aqui ainda. O que ficar aberto no player por um minuto aparece aqui, com a data.')]
      : tab === 'vistos' ? [l.length ? cards(l) : empty('Nada por aqui ainda. Use “Marcar como assistido” na página de um título ou em Continue assistindo.')]
        : [l.length ? cards(l.sort((a, b) => b.nota - a.nota)) : empty('Nada por aqui ainda. Use “Dar nota” na página de um título.')]));
  }
  v.show = () => { if (v.version !== Store.version) draw(); };
  return v;
};

/* ---- Trailer dentro do app ---- */
function showTrailer(key, title) {
  const site = () => window.open('https://www.youtube.com/watch?v=' + encodeURIComponent(key));
  if (!Previa.url) return site();
  const frame = h('iframe', { title: 'Trailer: ' + title, allow: 'autoplay *; encrypted-media *' }), screen = h('div.screen', {}, frame);
  const box = h('dialog.cinema', { 'aria-label': 'Trailer: ' + title }, h('div.top', {}, h('b', {}, title), h('button.link', { type: 'button', onclick: () => { box.close(); site(); } }, 'Abrir no YouTube'), h('button.icon', { type: 'button', title: 'Fechar', 'aria-label': 'Fechar', autofocus: true, onclick: () => box.close() }, icon('close'))), screen);
  const heard = ev => { if (ev.source === frame.contentWindow && ev.data === 'trailer-erro') screen.replaceChildren(h('p.note', {}, 'Este trailer só toca no YouTube.')); };
  addEventListener('message', heard);
  box.addEventListener('close', () => removeEventListener('message', heard));
  frame.src = Previa.url + 'video.html?v=' + encodeURIComponent(key);
  showBox(box);
}

/* ---- Backup: um arquivo com tudo, para levar a outro computador ---- */
const LISTS = ['favorites', 'watching', 'vistos', 'notas', 'historico'];
function makeBackup() {
  const dados = {};
  for (const k of Object.keys(localStorage)) if ([...LISTS, 'searches', 'escolhas', 'janela'].includes(k) || /^seen_\d+$/.test(k)) dados[k] = Store.read(k);
  return { app: 'FlixAll', formato: 1, criado: new Date().toISOString(), config: { token: CONFIG.token, players: CONFIG.players }, dados };
}
/** Junta o arquivo com o que já existe: nada do app se perde, e o que há nos dois fica como está no app. Devolve {config, added}. */
function mergeBackup(b) {
  if (!b || b.app !== 'FlixAll' || b.formato !== 1 || !b.dados || typeof b.dados !== 'object' || !b.config) throw new Error('Este arquivo não é um backup do FlixAll.');
  const d = b.dados, picture = p => typeof p === 'string' && /^\/[\w.-]+$/.test(p) ? p : null, whole = Number.isInteger;
  const good = o => o && (o.type === 'movie' || o.type === 'tv') && whole(o.id) && typeof o.title === 'string' && (o.season === undefined || whole(o.season) && whole(o.episode));
  let added = 0;
  for (const k of LISTS) {
    const key = o => o.type + o.id + (k === 'historico' ? `:${o.season}:${o.episode}:${o.at}` : ''), have = Store.list(k), ids = new Set(have.map(key));
    const extra = (Array.isArray(d[k]) ? d[k] : []).filter(o => good(o) && (k !== 'notas' || whole(o.nota) && o.nota >= 0 && o.nota <= 10) && (k !== 'historico' || o.at > 0) && !ids.has(key(o)) && ids.add(key(o)))
      .map(o => ({ ...o, poster_path: picture(o.poster_path), backdrop_path: picture(o.backdrop_path) }));
    added += extra.length;
    const all = [...have, ...extra];
    if (k === 'historico') all.sort((x, y) => y.at - x.at);
    Store.save(k, k === 'watching' ? all.slice(0, 20) : all);
  }
  for (const k in d) if (/^seen_\d+$/.test(k) && Array.isArray(d[k])) Store.mark(k.slice(5), d[k].filter(e => typeof e === 'string' && /^\d+:\d+$/.test(e)), true);
  if (!Store.searches().length && Array.isArray(d.searches)) Store.write('searches', d.searches.filter(s => typeof s === 'string').slice(0, 5));
  if (!localStorage.getItem('janela') && d.janela) Store.write('janela', Object.assign({}, d.janela));
  // players: os iguais viram um só; se o código interno já for de outro, o que chega ganha um novo
  const players = CONFIG.players.slice(), renamed = {};
  for (const p of Array.isArray(b.config.players) ? b.config.players : []) {
    if (!p || !(p.movie || p.tv)) continue;
    const twin = players.find(x => x.movie === (p.movie || '') && x.tv === (p.tv || ''));
    const id = twin ? twin.id : players.some(x => x.id === p.id) ? 'p' + Date.now().toString(36) + players.length : p.id;
    renamed[p.id] = id;
    if (!twin) players.push({ ...p, id });
  }
  const choices = {};
  for (const [k, id] of Object.entries(Object.assign({}, d.escolhas))) if (/^(tv|movie)\d+$/.test(k) && renamed[id]) choices[k] = renamed[id];
  Store.write('escolhas', { ...choices, ...Object.assign({}, Store.read('escolhas')) });
  return { config: { token: CONFIG.token || String(b.config.token || ''), players }, added };
}
/** Parte dos ajustes. first: na primeira abertura só dá para importar. */
function backupPanel(first) {
  const bad = h('p.bad', { hidden: true, role: 'alert' }), fail = e => { bad.textContent = e.message; bad.hidden = false; };
  const run = fn => async () => { bad.hidden = true; try { await fn(); } catch (e) { fail(e); } };
  const down = h('button.btn', { type: 'button', onclick: run(async () => {
    const r = await desktop.saveBackup(JSON.stringify(makeBackup(), null, 1));
    if (r === 'ok') toast('Backup salvo.'); else if (r) throw new Error('Não deu para salvar o arquivo nessa pasta.');
  }) }, icon('save'), 'Baixar backup');
  const up = h('button.btn', { type: 'button', onclick: run(async () => {
    const text = await desktop.openBackup();
    if (text === null) return;
    let b;
    try { b = JSON.parse(text); } catch { throw new Error('Este arquivo não é um backup do FlixAll.'); }
    const { config } = mergeBackup(b);
    await desktop.save(config);
    location.reload();
  }) }, 'Importar backup');
  return h('div.backup', {}, h('b', {}, first ? 'Já usava o FlixAll?' : 'Backup'),
    h('p.muted', {}, first ? 'Importe seu backup para trazer favoritos, histórico, notas e players.' : 'Um arquivo com favoritos, histórico, assistidos, notas e players. Ele leva sua chave do TMDB: não envie a ninguém. Importar junta com o que já está aqui.'),
    h('div.acts', {}, !first && down, up), bad);
}
