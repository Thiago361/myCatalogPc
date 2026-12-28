/* Início, listas, busca, detalhes e pessoa. */
const DETAIL = tv => ({ append_to_response: tv ? 'videos,content_ratings' : 'videos,credits,release_dates', include_video_language: 'pt,en,null' });
const kindOf = (type, o) => type === 'movie' ? 'Filme' : Catalog.anime(o) ? 'Anime' : 'Série';
const time = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}` : m + ' min';
const metaLine = (...l) => h('div.meta', {}, l.filter(Boolean).map(t => h('span', {}, t)));

/* ---- Cartões ---- */
/** Deixa o elemento clicável também pelo teclado. */
function press(e, fn) {
  e.tabIndex = 0;
  e.setAttribute('role', 'button');
  e.onclick = fn;
  e.onkeydown = ev => { if (ev.key === 'Enter' && ev.target === e) fn(ev); };
  return e;
}
function corner(name, label, on, fn) {
  const b = h('button.corner', { title: label, 'aria-label': label, onclick: ev => { ev.stopPropagation(); fn(b); } }, icon(name, on));
  b.classList.toggle('on', !!on);
  return b;
}
function heart(type, o) {
  const make = () => {
    const on = !!Store.find('favorites', type, o.id);
    return corner('heart', on ? 'Remover dos favoritos' : 'Favoritar', on, b => { favorite(type, o); b.replaceWith(make()); });
  };
  return make();
}
function favorite(type, o) {
  if (Store.find('favorites', type, o.id)) Store.remove('favorites', type, o.id);
  else Store.add('favorites', entry(type, o));
}
const score = o => o.vote_average > 0 && h('span.score', { title: 'Nota no TMDB' }, icon('star', true), o.vote_average.toFixed(1).replace('.', ','));
const about = (o, n) => [yearOf(o) || o.year, genresOf(o, n)].filter(Boolean).join(' · ') || '\u00a0';
function poster(type, o) {
  return early(press(h('div.card', { title: titleOf(o) }, h('div.pic', {}, img('w342', o.poster_path), heart(type, o)),
    h('div.name', {}, titleOf(o)), h('div.sub', {}, h('span', {}, about(o, 1)), score(o))), () => detail(type, o.id)), type, o);
}
/** Cartão largo, com o nome sobre a cena do título. */
function scene(type, o) {
  return early(press(h('div.card.scenic', { title: titleOf(o) }, h('div.pic', {}, img('w780', o.backdrop_path || o.poster_path),
    h('div.over', {}, h('div.name', {}, titleOf(o)), h('div.sub', {}, h('span', {}, about(o, 2)), score(o))), heart(type, o))), () => detail(type, o.id)), type, o);
}
/** Nome que não cabe em uma linha: desliza até o fim e volta enquanto o mouse, ou o foco do teclado, está no cartão. */
let sliding = null;
function slideName(card) {
  if (sliding && sliding.card === card) return;
  if (sliding) {
    sliding.move.cancel();
    sliding.name.classList.remove('slide');
    sliding.name.textContent = sliding.name.textContent;
    sliding = null;
  }
  const name = card && !card.matches('.face,.ghost') && card.querySelector('.name');
  if (!name) return;
  const extra = name.scrollWidth - name.clientWidth;
  if (extra < 1) return;
  const text = h('span', {}, name.textContent), go = Math.max(700, extra * 22), all = go * 2 + 1900; // 45 px por segundo, com pausa nas pontas
  name.replaceChildren(text);
  name.classList.add('slide');
  const end = `translateX(${-extra - 2}px)`;
  sliding = { card, name, move: text.animate([{ transform: 'none', offset: 0 }, { transform: 'none', offset: 400 / all }, { transform: end, offset: (400 + go) / all }, { transform: end, offset: (1500 + go) / all }, { transform: 'none', offset: (1500 + go * 2) / all }, { transform: 'none', offset: 1 }], { duration: all, iterations: Infinity }) };
}
function early(c, type, o) {
  let t; // parou em cima: já deixa os detalhes no cache
  c.onmouseenter = () => { t = setTimeout(() => api(type + '/' + o.id, DETAIL(type === 'tv')).catch(() => {}), 120); };
  c.onmouseleave = () => clearTimeout(t);
  return c;
}
function face(p) {
  return press(h('div.card.face', { title: p.name }, h('div.pic', {}, img('w185', p.profile_path)), h('div.name', {}, p.name)), () => person(p, false));
}
const ghosts = (n, cls) => Array.from({ length: n }, () => h('div.card.ghost' + (cls || ''), {}, h('div.pic'), h('div.name', {}, '\u00a0'), h('div.sub', {}, '\u00a0')));

/* ---- Fileiras ---- */
function rail(title, items, more) {
  const line = h('div.line'), l = h('button.arrow.l', { tabIndex: -1, 'aria-label': 'Anteriores' }, icon('back')), r = h('button.arrow.r', { tabIndex: -1, 'aria-label': 'Próximos' }, icon('next'));
  const box = h('div.rail', {}, line, l, r);
  const edges = () => {
    l.disabled = line.scrollLeft < 4;
    r.disabled = line.scrollLeft + line.clientWidth > line.scrollWidth - 4;
    const p = line.querySelector('.pic');
    if (p) box.style.setProperty('--pic', p.offsetHeight + 'px');
  };
  const slide = d => line.scrollBy({ left: d * line.clientWidth * .85, behavior: 'smooth' });
  l.onclick = () => slide(-1);
  r.onclick = () => slide(1);
  line.addEventListener('scroll', edges, { passive: true });
  box.onmouseenter = edges;
  const s = h('section.sec', {}, h('div.head.pad', {}, h('h2', {}, title), more && h('button.link', { onclick: more, 'aria-label': 'Ver tudo: ' + title }, 'Ver tudo', icon('next'))), box);
  s.fill = list => { line.replaceChildren(...list); s.hidden = !list.length; edges(); };
  s.fill(items || []);
  return s;
}
/** Fileira de títulos do TMDB. filter: a lista completa abre no Explorar já filtrado. big: cartões largos. */
function section(title, kind, path, params, trim, { filter, big } = {}) {
  const type = Catalog.type(kind), s = rail(title, ghosts(12, big && '.scenic'), () => go(listView(filter ? { kind, filter } : { title, kind, path, params })));
  const load = () => api(path, params).then(json => {
    const l = (json.results || []).filter(o => o.poster_path && Catalog.fits(kind, o)), ranked = !/popular|trending|now_playing|on_the_air/.test(path + (params && params.sort_by));
    s.fill((trim ? trim(l, type, ranked) : l).map(o => (big ? scene : poster)(type, o)));
  },
    e => s.fill([h('button.btn', { onclick: load }, e.message + ' Tentar de novo')]));
  load();
  return s;
}
const genre = (title, kind, id, order, trim, more) => section(title, kind, Catalog.path(kind), Catalog.params(kind, id, order || 'popular', ''), trim, { filter: { genre: id, order: order || 'popular' }, ...more });
function shuffle(l) {
  l = l.slice();
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
/** Para as fileiras de uma tela: não repete título entre elas e varia a ordem, menos nas que são classificação. */
function variety() {
  const used = new Set();
  return (l, type, ranked) => {
    if (!ranked) l = shuffle(l);
    const fresh = l.filter(o => !used.has(type + o.id)), out = fresh.length < 8 ? l : fresh;
    out.forEach(o => used.add(type + o.id));
    return out;
  };
}
/** Abertura de Filmes, Séries e Animes: um título popular, com a cena ao fundo, e os gêneros. Devolve também a fileira, sem o título da abertura. */
function lead(label, kind, path, params, trim) {
  const type = Catalog.type(kind), photo = h('div.photo'), body = h('div.words'), top = h('section.bleed.lead', { 'aria-label': 'Em destaque' }, photo, h('div.in.pad', {}, h('h1.kind', {}, label), body));
  let chosen;
  const row = section('Populares', kind, path, params, (l, ...rest) => {
    if (!chosen) {
      const able = l.slice(0, 12).filter(o => o.backdrop_path && (o.overview || '').length > 60), good = able.filter(o => o.vote_average >= 6.5);
      chosen = shuffle(good.length ? good : able)[0];
    }
    top.classList.toggle('empty', !chosen);
    if (chosen && !body.firstChild) {
      const o = chosen, fav = h('button.btn'), paintFav = () => { const on = !!Store.find('favorites', type, o.id); fav.classList.toggle('on', on); fav.replaceChildren(icon('heart', on), on ? 'Favoritado' : 'Favoritar'); };
      fav.onclick = () => { favorite(type, o); paintFav(); };
      paintFav();
      top.fresh = paintFav;
      photo.append(img(innerWidth * devicePixelRatio > 1300 ? 'w1920' : 'w1280', o.backdrop_path));
      body.append(h('h2', {}, titleOf(o)), h('div.meta', {}, score(o), [yearOf(o), genresOf(o, 2)].filter(Boolean).map(t => h('span', {}, t))), h('p', {}, o.overview),
        h('div.acts', {}, h('button.btn.main', { onclick: () => detail(type, o.id) }, 'Ver detalhes'), fav));
    }
    return trim(l.filter(o => o !== chosen && (!chosen || o.id !== chosen.id)), ...rest);
  }, { filter: { order: 'popular' }, big: true });
  const chips = h('div.chips.pad', { role: 'group', 'aria-label': 'Gêneros' }, Catalog.GENRES[kind].slice(1).map(([id, name]) => h('button.chip', { onclick: () => go(listView({ kind, filter: { genre: id } })) }, name)));
  return { all: [top, chips, row], show: () => { if (top.fresh) top.fresh(); } };
}
const credits = () => h('p.pad.muted', { style: 'margin-top:40px;font-size:12px' }, 'Dados e imagens: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.');

/* ---- Início ---- */
function progress(o) { return o.minutes && o.played ? Math.min(100, o.played / o.minutes / 600) : 0; }
function resume(o) {
  if (o.type === 'movie') return play(o);
  const next = o.done && o.following;
  if (o.done && !next) return detail('tv', o.id);
  play({ ...o, ...(next || {}), ...(next ? { played: 0, done: false, following: null } : {}) });
}
function watching() {
  const s = rail('Continue assistindo');
  s.classList.add('watching');
  s.refresh = () => s.fill(Store.list('watching').map(o => {
    const seen = watched(o.type, o.id), at = o.done && o.following || o, pct = o.done ? 0 : progress(o), pic = h('div.pic');
    const c = press(h('div.card.wide', { title: titleOf(o) }, pic, h('div.name', {}, titleOf(o)),
      h('div.sub', {}, (o.type === 'movie' ? 'Filme' : o.done && !o.following && o.next ? o.next : `T${at.season} · E${at.episode}`) + (seen ? ' · Assistido' : ''))), () => resume(o));
    const mark = () => { const b = corner('check', seen ? 'Tirar dos assistidos' : 'Marcar como assistido', false, () => { toggleWatched(o.type, o); s.refresh(); }); b.classList.add('two'); b.classList.toggle('on', seen); return b; };
    const draw = path => pic.replaceChildren(...[img('w500', path || o.poster_path), h('div.go', {}, icon('play', true)),
      corner('close', 'Remover de Continue assistindo', false, () => { Store.remove('watching', o.type, o.id); s.refresh(); }),
      mark(),
      pct > 0 && h('div.bar', {}, h('i', { style: `width:${pct}%` }))].filter(Boolean));
    draw(o.backdrop_path);
    if (o.backdrop_path === undefined) api(o.type + '/' + o.id, DETAIL(o.type === 'tv')).then(d => draw(d.backdrop_path)).catch(() => {});
    return c;
  }));
  return s;
}
const page = (name, title, ...kids) => ({ name, title, keep: true, el: h('div.view', {}, ...kids) });
const opened = (name, title, top, ...rest) => ({ ...page(name, title, ...top.all, ...rest), show: top.show });
const PAGES = {
  inicio() {
    const w = watching(), top = hero(), t = variety(), v = page('inicio', '', top, w, section('Filmes em alta', 'movie', 'trending/movie/week', {}, t), section('Séries em alta', 'series', 'trending/tv/week', {}, t),
      genre('Animes populares', 'anime', '', '', t), section('Nos cinemas', 'movie', 'movie/now_playing', { region: 'BR' }, t), section('Séries no ar', 'series', 'tv/on_the_air', {}, t), credits());
    v.show = () => { w.refresh(); top.fresh(); };
    return v;
  },
  filmes() {
    const t = variety();
    return opened('filmes', 'Filmes', lead('Filmes', 'movie', 'movie/popular', {}, t), section('Mais bem avaliados', 'movie', 'movie/top_rated', {}, t, { filter: { order: 'best' } }),
      [['Ação', '28'], ['Comédia', '35'], ['Terror', '27'], ['Ficção científica', '878'], ['Romance', '10749'], ['Animação', '16']].map(g => genre(g[0], 'movie', g[1], '', t)), credits());
  },
  series() {
    const t = variety();
    return opened('series', 'Séries', lead('Séries', 'series', 'tv/popular', {}, t), section('Mais bem avaliadas', 'series', 'tv/top_rated', {}, t, { filter: { order: 'best' } }), genre('Drama', 'series', '18', '', t),
      genre('Comédia', 'series', '35', '', t), genre('Ficção científica e fantasia', 'series', '10765', '', t), genre('Doramas', 'dorama', '', '', t), genre('Desenhos', 'cartoon', '', '', t), credits());
  },
  animes() {
    const t = variety();
    return opened('animes', 'Animes', lead('Animes', 'anime', Catalog.path('anime'), Catalog.params('anime', '', 'popular', ''), t), genre('Lançamentos', 'anime', '', 'new', t), genre('Mais bem avaliados', 'anime', '', 'best', t),
      genre('Ação e aventura', 'anime', '10759', '', t), genre('Isekai', 'anime', 'k237451', '', t), genre('Romance', 'anime', 'k9840', '', t),
      section('Filmes de anime', 'movie', 'discover/movie', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc', include_adult: 'false' }, t), credits());
  },
  explorar: () => { const v = listView({ title: 'Explorar', kind: 'movie' }); v.name = 'explorar'; v.keep = true; return v; },
  favoritos() {
    const box = h('div.pad'), v = page('favoritos', 'Favoritos', box);
    v.show = () => {
      if (v.version === Store.version) return;
      v.version = Store.version;
      const all = Store.list('favorites'), groups = [['Filmes', 'movie'], ['Séries', 'series'], ['Animes', 'anime']]
        .map(([t, k]) => [t, all.filter(o => o.type === Catalog.type(k) && Catalog.fits(k, o))]).filter(g => g[1].length);
      box.replaceChildren(h('h1.page', {}, 'Favoritos'), ...groups.map(([t, l]) => h('section', { style: 'margin-bottom:32px' }, h('h2', { style: 'margin-bottom:12px' }, t, h('span.count', {}, l.length)), h('div.grid', {}, l.map(o => poster(o.type, o))))),
        groups.length ? '' : h('p.note', {}, 'Nada por aqui ainda. Passe o mouse em uma capa e clique no coração.'));
    };
    return v;
  }
};
const roots = {};
function nav(name) { go(roots[name] = roots[name] || PAGES[name]()); }

/* ---- Lista completa e Explorar ---- */
/** Com path, a lista de uma fileira; sem path, os filtros do Explorar. */
function listView({ title, kind, path, params, filter }) {
  const head = h('h1.page'), first = h('div.leads'), grid = h('div.grid'), end = h('div', { style: 'height:1px' }), note = h('div.note', { hidden: true }), tools = h('div.tools');
  const el = h('div.view', {}, h('div.pad', {}, h('div.top', {}, head, tools), first, grid, note, end));
  const view = { name: 'lista', title, el };
  let f = { genre: '', order: 'popular', years: '', ...filter }, n = 0, pages = 1, ids, turn = 0, busy = false;
  async function more() {
    if (busy || n >= Math.min(pages, 500)) return;
    busy = true;
    const mine = turn, ghost = n ? [] : ghosts(21);
    grid.append(...ghost);
    try {
      const json = await api(path || Catalog.path(kind), { ...(path ? params : Catalog.params(kind, f.genre, f.order, f.years)), page: n + 1 });
      if (mine !== turn) return;
      n++;
      pages = json.total_pages || 1;
      const l = (json.results || []).filter(o => o.poster_path && Catalog.fits(kind, o) && !ids.has(o.id) && ids.add(o.id)), type = Catalog.type(kind);
      if (n === 1 && l.length > 8) { // os três primeiros com cena abrem a página, maiores
        const big = l.filter(o => o.backdrop_path).slice(0, 3);
        if (big.length === 3) { first.replaceChildren(...big.map(o => scene(type, l.splice(l.indexOf(o), 1)[0]))); first.hidden = false; }
      }
      grid.append(...l.map(o => poster(type, o)));
      note.hidden = ids.size > 0 || n < pages;
      note.textContent = 'Nada encontrado com esses filtros.';
    } catch (e) {
      if (mine !== turn) return;
      pages = 0;
      note.hidden = false;
      note.replaceChildren(h('button.btn', { onclick: () => { note.hidden = true; pages = n + 1; more(); } }, e.message + ' Tentar de novo'));
    } finally {
      ghost.forEach(g => g.remove());
      if (mine === turn) { busy = false; if (!el.hidden && end.getBoundingClientRect().top < innerHeight + 800) more(); }
    }
  }
  function reset() { turn++; busy = false; n = 0; pages = 1; ids = new Set(); grid.replaceChildren(); first.replaceChildren(); first.hidden = true; name(); note.hidden = true; more(); }
  /** O título acompanha os filtros: "Terror" com "Filmes" em cima. */
  function name() {
    const label = l => l.find(x => x[0] === kind)[1];
    head.replaceChildren(...title ? [title] : [h('small', {}, label(Catalog.KINDS)), f.genre ? Catalog.GENRES[kind].find(g => g[0] === f.genre)[1] : Catalog.ORDERS.find(o => o[0] === f.order)[1]]);
    if (!title) { view.title = head.lastChild.textContent + ' · ' + head.firstChild.textContent; if (now() === view) document.title = view.title + ' · FlixAll'; }
  }
  function filters() {
    tools.replaceChildren(pick('Tipo', Catalog.KINDS, kind, v => { kind = v; f.genre = ''; filters(); reset(); }), pick('Gênero', Catalog.GENRES[kind], f.genre, v => { f.genre = v; reset(); }),
      pick('Época', Catalog.YEARS, f.years, v => { f.years = v; reset(); }), pick('Ordem', Catalog.ORDERS, f.order, v => { f.order = v; reset(); }));
  }
  if (!path) filters(); else tools.remove();
  new IntersectionObserver(e => { if (e[0].isIntersecting) more(); }, { root: el, rootMargin: '800px' }).observe(end);
  reset();
  return view;
}

/* ---- Busca ---- */
let results = null;
function search(q) {
  if (!results) {
    const box = h('div');
    results = { name: 'busca', el: h('div.view', {}, box), box, keep: true };
  }
  const v = results;
  if (v.query === q) { if (now() !== v) go(v); return; }
  v.query = q;
  v.title = q;
  if (now() !== v) go(v); else { v.el.scrollTop = 0; document.title = q + ' · FlixAll'; }
  const p = { query: q, include_adult: 'false' };
  Promise.all(['movie', 'tv', 'person'].map(t => api('search/' + t, p))).then(([m, t, a]) => {
    if (v.query !== q) return;
    const ok = l => (l.results || []).filter(o => o.poster_path), tv = ok(t);
    const cast = (a.results || []).filter(x => x.profile_path && x.known_for_department === 'Acting').map(face);
    const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), exact = (a.results || [])[0] && plain(a.results[0].name) === plain(q);
    const rows = [rail('Filmes', ok(m).map(o => poster('movie', o)), m.total_pages > 1 && (() => go(listView({ title: 'Filmes: ' + q, kind: 'movie', path: 'search/movie', params: p })))),
      rail('Séries', tv.filter(o => !Catalog.anime(o)).map(o => poster('tv', o)), t.total_pages > 1 && (() => go(listView({ title: 'Séries: ' + q, kind: 'series', path: 'search/tv', params: p })))),
      rail('Animes', tv.filter(o => Catalog.anime(o)).map(o => poster('tv', o)))];
    rows[exact ? 'unshift' : 'push'](rail('Pessoas', cast)); // nome completo: a pessoa vem antes
    v.box.replaceChildren(h('h1.page.pad', {}, `Resultados para “${q}”`), ...rows, rows.every(r => r.hidden) ? h('p.pad.note', {}, `Nada encontrado para “${q}”.`) : '');
  }).catch(e => { if (v.query === q) { v.query = null; v.box.replaceChildren(h('p.pad.note', {}, e.message)); } });
}

/* ---- Detalhes ---- */
function trailerOf(d) {
  let best = null, top = 0;
  for (const v of d.videos && d.videos.results || []) {
    let score = v.site !== 'YouTube' ? 0 : v.type === 'Trailer' ? 10 : v.type === 'Teaser' ? 1 : 0;
    if (score && v.iso_639_1 === 'pt') score += 4;
    if (score && v.official) score += 2;
    if (score > top) { top = score; best = v.key; }
  }
  return best;
}
function detail(type, id) {
  const tv = type === 'tv', el = h('div.view'), v = { name: 'detalhes', title: '', el };
  const load = () => api(type + '/' + id, DETAIL(tv)).then(draw, e => el.replaceChildren(h('div.pad.note', {}, h('button.btn', { onclick: load }, e.message + ' Tentar de novo'))));
  function draw(d) {
    v.title = titleOf(d);
    if (now() === v) document.title = v.title + ' · FlixAll';
    const watch = h('button.btn.main', { disabled: tv }, icon('play', true), h('span', {}, 'Assistir')), base = { ...Store.item(type, id, d), backdrop_path: d.backdrop_path, minutes: d.runtime || 0 };
    const fav = h('button.btn'), paintFav = () => { const on = !!Store.find('favorites', type, id); fav.classList.toggle('on', on); fav.replaceChildren(icon('heart', on), on ? 'Favoritado' : 'Favoritar'); };
    fav.onclick = () => { favorite(type, d); paintFav(); };
    paintFav();
    const mine = personal(type, d), key = trailerOf(d), makers = (tv ? d.created_by || [] : (d.credits && d.credits.crew || []).filter(p => p.job === 'Director')).slice(0, 3);
    const names = makers.length > 0 && h('div.names', {}, tv ? 'Criação: ' : 'Direção: ', makers.map((p, i) => [i ? ', ' : '', h('button.link', { onclick: () => person(p, true) }, p.name)]));
    const cast = rail('Elenco'), showCast = c => {
      let l = (c && c.cast || []).filter(p => p.profile_path);
      const often = l.filter(p => p.total_episode_count > 1);
      if (often.length >= 5) l = often; // deixa de fora quem fez um episódio só
      cast.fill(l.sort((a, b) => (b.total_episode_count || 0) - (a.total_episode_count || 0)).slice(0, 30).map(face));
    };
    const saga = rail('Coleção');
    el.replaceChildren(h('div.bleed.detail', {}, h('div.photo', {}, img('w1280', d.backdrop_path)), h('div.in.pad', {}, img('w342', d.poster_path, 'img.cover'), h('div.info', {}, h('h1', {}, titleOf(d)),
      metaLine(kindOf(type, d), yearOf(d), voteOf(d), d.runtime > 0 && time(d.runtime), d.number_of_seasons > 0 && (d.number_of_seasons === 1 ? '1 temporada' : d.number_of_seasons + ' temporadas'),
        (d.genres || []).slice(0, 3).map(g => g.name).join(', ')),
      h('p', {}, d.overview || 'Sem sinopse em português.'), names,
      h('div.acts', {}, watch, fav, mine.all, key && h('button.btn', { onclick: () => showTrailer(key, titleOf(d)) }, icon('film'), 'Trailer'))))),
    ...(tv ? [seasons(v, d, base, watch, showCast)] : []), saga, cast, similar(type, id), credits());
    if (!tv) {
      watch.onclick = () => play({ ...base, played: (Store.find('watching', 'movie', id) || {}).played || 0 });
      showCast(d.credits);
      if (d.belongs_to_collection) api('collection/' + d.belongs_to_collection.id).then(c => {
        const l = (c.parts || []).filter(o => o.poster_path).sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'));
        if (l.length > 1) saga.fill(l.map(o => { const p = poster('movie', o); if (o.id === id) { p.classList.add('here'); p.onclick = () => el.scrollTo({ top: 0, behavior: 'smooth' }); } return p; }));
      }).catch(() => {});
    }
    const others = v.show;
    v.show = () => { if (others) others(); paintFav(); mine.paint(); };
  }
  load();
  go(v);
}
const similar = (type, id) => section('Títulos parecidos', type, `${type}/${id}/recommendations`);
function seasons(view, d, base, watch, showCast) {
  const list = (d.seasons || []).filter(s => s.episode_count > 0), eps = h('div.eps'), state = h('div.state'), all = h('button.btn'), line = h('div.track', {}, h('i')), box = h('section.sec.pad'), totals = {};
  let n, episodes = [];
  if (!list.length) return h('p.pad.note', {}, 'Nenhum episódio cadastrado no TMDB.');
  const last = () => Store.find('watching', 'tv', d.id), out = () => episodes.filter(aired).map(e => `${n}:${e.episode_number}`);
  const start = e => play({ ...base, season: e.season_number, episode: e.episode_number, minutes: e.runtime || 0 });
  const options = () => {
    const seen = Store.seen(d.id);
    return list.map(s => {
      const k = s.season_number, count = seen.filter(x => x.startsWith(k + ':')).length, total = k in totals ? totals[k] : s.episode_count, done = total > 0 && count >= total;
      return [k, k === 0 ? 'Especiais' : 'Temporada ' + k, done ? '' : count ? `${count}/${total}` : '', done];
    });
  };
  const select = pick('Temporada', options, list[0].season_number, load);
  all.onclick = () => { const l = out(), seen = Store.seen(d.id); Store.mark(d.id, l, !l.every(k => seen.includes(k))); marks(); };
  function marks() {
    const seen = Store.seen(d.id), l = out();
    for (const c of eps.children) if (c.dataset.key) c.classList.toggle('seen', seen.includes(c.dataset.key));
    const count = l.filter(k => seen.includes(k)).length, done = l.length > 0 && count === l.length;
    all.hidden = state.hidden = line.hidden = !l.length;
    if (episodes.length) totals[n] = l.length; // só o que já foi lançado
    state.classList.toggle('done', done);
    state.replaceChildren(...(done ? [icon('check'), 'Temporada assistida'] : [count ? `${count} de ${l.length} episódios assistidos` : l.length === 1 ? '1 episódio' : l.length + ' episódios']));
    all.replaceChildren(...(done ? ['Desmarcar temporada'] : [icon('check'), 'Marcar temporada como assistida']));
    line.firstChild.style.width = l.length ? count / l.length * 100 + '%' : 0;
  }
  function button() {
    const o = last(), at = o && (o.done && o.following || o), e = at && at.season === n && episodes.find(x => x.episode_number === at.episode), first = e || episodes.find(aired);
    watch.disabled = !first;
    if (!first) return;
    watch.lastChild.textContent = `${e ? 'Continuar' : 'Assistir'} T${n} E${first.episode_number}`;
    watch.onclick = () => e && !o.done ? play({ ...base, ...o, minutes: first.runtime || o.minutes }) : start(first);
  }
  async function load(s) {
    n = s;
    select.set(s);
    episodes = [];
    eps.replaceChildren(...ghosts(6, '.wide'));
    try {
      const json = await api(`tv/${d.id}/season/${s}`, { append_to_response: 'aggregate_credits' });
      if (n !== s) return;
      episodes = json.episodes || [];
      eps.replaceChildren(...episodes.map(e => {
        const k = `${s}:${e.episode_number}`, c = press(h('div.card.wide', { title: e.name }, h('div.pic', {}, img('w300', e.still_path), h('div.go', {}, icon('play', true)),
          corner('check', 'Marcar ou desmarcar como assistido', false, () => { Store.mark(d.id, [k], !Store.seen(d.id).includes(k)); marks(); })),
        h('div.name', {}, `${e.episode_number}. ${e.name}`), h('div.sub', {}, aired(e) ? e.runtime ? time(e.runtime) : '\u00a0' : e.air_date ? 'Estreia em ' + e.air_date.split('-').reverse().join('/') : 'Sem data de estreia'),
        e.overview && h('div.over', {}, e.overview)), () => start(e));
        c.dataset.key = k;
        return c;
      }));
      marks();
      button();
      showCast(json.aggregate_credits);
    } catch (e) { if (n === s) eps.replaceChildren(h('button.btn', { onclick: () => load(s) }, e.message + ' Tentar de novo')); }
  }
  box.append(h('div.tools', {}, select, state, all), line, eps);
  const o = last(), at = o && (o.done && o.following || o), first = list.find(s => at && s.season_number === at.season) || list.find(s => s.season_number === 1) || list[0];
  load(first.season_number);
  view.show = () => { // o player pode ter passado para outro episódio ou temporada
    const w = last(), t = w && (w.done && w.following || w);
    if (view.seen !== Store.version && t && t.season !== n && list.some(s => s.season_number === t.season)) load(t.season); else { marks(); button(); }
    view.seen = Store.version;
  };
  view.seen = Store.version;
  return box;
}

/* ---- Pessoa ---- */
/** Trabalhos dos mais conhecidos aos menos, sem entrevistas e participações rápidas. */
function known(c, crew) {
  const ids = new Set();
  return (c && c[crew ? 'crew' : 'cast'] || []).filter(o => {
    const tv = o.media_type === 'tv', g = o.genre_ids || [];
    if (!o.poster_path || o.adult || g.includes(10767) || g.includes(10763)) return false; // talk show e jornalismo
    if (crew && !(tv ? ['Director', 'Creator', 'Executive Producer'] : ['Director']).includes(o.job)) return false;
    if (tv && (!crew || 'episode_count' in o) && (o.episode_count || 0) < 3 || /\b(self|himself|herself)\b/i.test(o.character || '')) return false;
    return !ids.has(o.media_type + o.id) && ids.add(o.media_type + o.id);
  }).sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));
}
function person(p, crew) {
  const text = h('div', {}, h('h1', {}, p.name)), grid = h('div.grid', {}, ghosts(14)), el = h('div.view', {}, h('div.pad', {}, h('div.person', {}, img('h632', p.profile_path), text), grid));
  api('person/' + p.id, { append_to_response: 'combined_credits' }).then(d => {
    const born = d.birthday || '', died = d.deathday || '', t = today(), bio = (d.biography || '').trim();
    const life = !born ? '' : died ? `${born.slice(0, 4)} – ${died.slice(0, 4)}` : t.slice(0, 4) - born.slice(0, 4) - (t.slice(5) < born.slice(5) ? 1 : 0) + ' anos';
    text.append(metaLine(life, d.place_of_birth));
    if (bio) {
      const b = h('p.cut', {}, bio), more = h('button.link', { onclick: () => { more.textContent = b.classList.toggle('cut') ? 'Ler mais' : 'Ler menos'; } }, 'Ler mais');
      text.append(b, more);
      more.hidden = b.scrollHeight <= b.clientHeight + 2;
    }
    const l = known(d.combined_credits, crew);
    grid.replaceChildren(...l.map(o => poster(o.media_type, o)));
    if (!l.length) grid.replaceWith(h('p.note', {}, 'Nada encontrado.'));
  }).catch(e => grid.replaceWith(h('p.note', {}, e.message)));
  go({ name: 'pessoa', title: p.name, el });
}

/* ---- Barra do topo e atalhos ---- */
function start() {
  const input = h('input', { type: 'text', placeholder: 'Pesquisar filmes e séries', 'aria-label': 'Pesquisar filmes, séries, animes ou pessoas', spellcheck: false, autocomplete: 'off' });
  const wipe = h('button.wipe', { type: 'button', title: 'Limpar', 'aria-label': 'Limpar pesquisa', hidden: true }, icon('close')), drop = h('div.drop', { hidden: true, onmousedown: ev => ev.preventDefault() });
  const box = h('div.search', {}, icon('search'), input, h('kbd', {}, '/'), wipe, drop);
  let timer;
  box.onclick = ev => { if (ev.target === box || ev.target.closest('svg') === box.firstChild) input.focus(); };
  const remember = () => { const q = input.value.trim(); if (q.length > 1) Store.searched(q); };
  const run = q => { clearTimeout(timer); if (q) search(q); };
  const recent = () => {
    const l = input.value ? [] : Store.searches();
    wipe.hidden = !input.value;
    drop.hidden = !l.length || !box.contains(document.activeElement);
    drop.replaceChildren(h('div.cap', {}, 'Buscas recentes', h('button.link', { onclick: () => { Store.clearSearches(); input.focus(); recent(); } }, 'Limpar')),
      ...l.map(q => h('button.opt', { onclick: () => { input.value = q; remember(); run(q); input.focus(); recent(); } }, icon('clock'), h('span', {}, q))));
  };
  const empty = () => { input.value = ''; clearTimeout(timer); recent(); };
  wipe.onclick = () => { empty(); input.focus(); };
  input.oninput = ev => { recent(); if (!ev) return; clearTimeout(timer); const q = input.value.trim(); if (q.length > 1) timer = setTimeout(run, 300, q); };
  input.onkeydown = ev => {
    if (ev.key === 'Enter') { remember(); run(input.value.trim()); }
    if (ev.key === 'ArrowDown' && !drop.hidden) { ev.preventDefault(); drop.querySelector('.opt').focus(); }
    if (ev.key === 'Escape') { ev.stopPropagation(); if (input.value) empty(); else input.blur(); }
  };
  drop.onkeydown = ev => {
    const to = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[ev.key];
    if (ev.key === 'Escape') { ev.stopPropagation(); input.focus(); }
    if (!to) return;
    ev.preventDefault();
    const e = document.activeElement[to];
    if (e && e.matches('.opt')) e.focus(); else if (ev.key === 'ArrowUp') input.focus();
  };
  box.addEventListener('focusin', recent);
  box.addEventListener('focusout', () => setTimeout(recent));
  views.addEventListener('click', ev => { if (results && now() === results && ev.target.closest('.card')) remember(); }, true); // abriu um resultado: vale guardar
  const mode = h('button.icon', { title: 'Janela e prévias', 'aria-label': 'Janela e prévias', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, icon('screen'));
  mode.onclick = () => openPopup(mode, windowPanel(), true);
  header.append(h('div.left', {}, h('button.icon', { id: 'back', title: 'Voltar (Esc)', 'aria-label': 'Voltar', onclick: back }, icon('back'))),
  h('nav', {}, [['inicio', 'Início'], ['filmes', 'Filmes'], ['series', 'Séries'], ['animes', 'Animes'], ['explorar', 'Explorar'], ['favoritos', 'Favoritos'], ['historico', 'Histórico']].map(([n, t]) => {
    const b = h('button', { onclick: () => nav(n) }, t);
    b.dataset.name = n;
    return b;
  })), h('div.right', {}, box, mode));

  views.addEventListener('mouseover', ev => slideName(ev.target.closest('.card')));
  views.addEventListener('mouseleave', () => slideName(null));
  views.addEventListener('focusin', ev => { if (ev.target.matches(':focus-visible')) slideName(ev.target.closest('.card')); });
  document.addEventListener('keydown', ev => {
    const typing = ev.target.matches && ev.target.matches('input');
    if (ev.key === 'F11') { ev.preventDefault(); if (isFull() || now().name === 'player') toggleFull(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); if (isFull()) toggleFull(); else back(); }
    else if (ev.altKey && ev.key === 'ArrowLeft' || ev.key === 'Backspace' && !typing) { ev.preventDefault(); back(); }
    else if ((ev.key === '/' && !typing || ev.ctrlKey && ev.key.toLowerCase() === 'k') && !header.hidden) { ev.preventDefault(); input.focus(); input.select(); }
  });
  for (const t of ['mousedown', 'mouseup']) document.addEventListener(t, ev => { if (ev.button === 3) { ev.preventDefault(); if (t === 'mouseup') back(); } });
  startWindow();
  if (!CONFIG.token) settings(true); else nav('inicio');
}
