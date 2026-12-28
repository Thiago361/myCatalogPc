/* Destaque do Início: carrossel com imagem grande e, para quem fica, a prévia do trailer. */

/* ---- Prévia: um trailer por vez. O player fica entre um título e outro e sai com o destaque ---- */
const Previa = {
  url: desktop.preview, // página servida por electron/main.js: o YouTube não toca em arquivo local
  weak: (navigator.hardwareConcurrency || 8) <= 2 || !!(navigator.connection && navigator.connection.saveData),
  failed: 0,
  get on() { return Previa.url && Janela.get().previas !== false && !Previa.weak && Previa.failed < 2; },
  /** Trailer, teaser ou, sem eles, uma cena ou a abertura da série. Full HD pesa mais que o idioma. */
  key(d) {
    const kinds = { Trailer: 20, Teaser: 10, Clip: 1, 'Opening Credits': 1 };
    const score = v => kinds[v.type] + (v.size >= 1080 ? 5 : 0) + (v.iso_639_1 === 'pt' ? 4 : 0) + (v.official ? 2 : 0);
    const l = (d.videos && d.videos.results || []).filter(v => v.site === 'YouTube' && kinds[v.type]).sort((a, b) => score(b) - score(a));
    return l.length ? l[0].key : null;
  },
  /** Player aberto: {box, frame, size, ready}. */
  live: null,
  open(box, key) {
    const small = (navigator.hardwareConcurrency || 8) <= 4, w = small ? 1280 : 2560, height = w * 9 / 16; // o YouTube escolhe a qualidade por este tamanho: 720p ou 1440p, se houver
    const frame = h('iframe', { title: 'Prévia', tabIndex: -1, allow: 'autoplay *; encrypted-media *', width: w, height });
    const fit = () => { frame.style.transform = `translate(-50%,-50%) scale(${Math.max(box.clientWidth / w, box.clientHeight / (w / 2.39)) * 1.02})`; }; // cobre também as faixas pretas
    const live = Previa.live = { box, frame, size: new ResizeObserver(fit), ready: false };
    frame.onload = () => { live.ready = true; };
    frame.src = Previa.url + 'trailer.html?v=' + encodeURIComponent(key) + '&q=' + (small ? 'hd720' : 'hd1080');
    box.append(frame);
    live.size.observe(box);
  },
  /** Fecha o player; some suavemente antes de sair. */
  close() {
    const live = Previa.live;
    if (!live) return;
    Previa.live = null;
    live.size.disconnect();
    if (live.frame.contentWindow) live.frame.contentWindow.postMessage('stop', '*');
    live.frame.classList.remove('ok');
    setTimeout(() => live.frame.remove(), 500);
  },
  /** Toca em box, no player já aberto se houver. fn recebe 'playing', 'ended' ou 'error'. Devolve {stop, sound}. */
  play(box, key, fn) {
    if (Previa.live && (Previa.live.box !== box || !Previa.live.ready || !Previa.live.frame.contentWindow)) Previa.close();
    if (Previa.live) Previa.live.frame.contentWindow.postMessage('load ' + key, '*'); else Previa.open(box, key);
    const { frame } = Previa.live, tell = m => { if (frame.contentWindow) frame.contentWindow.postMessage(m, '*'); };
    let over = false;
    const late = setTimeout(() => end('error'), 20000);
    function heard(ev) {
      if (ev.source !== frame.contentWindow || over) return;
      if (ev.data === 'playing') { clearTimeout(late); Previa.failed = 0; frame.classList.add('ok'); fn('playing'); }
      if (ev.data === 'ended' || ev.data === 'error') end(ev.data);
    }
    function end(why) {
      stop();
      if (why === 'error') { Previa.failed++; Previa.close(); }
      fn(why);
    }
    function stop() {
      if (over) return;
      over = true;
      clearTimeout(late);
      removeEventListener('message', heard);
      frame.classList.remove('ok');
      tell('stop');
    }
    addEventListener('message', heard);
    return { stop, sound: on => tell(on ? 'unmute' : 'mute') };
  }
};

/* ---- Escolha dos títulos ---- */
/** Seis títulos em alta: filme e série alternados, gêneros variados, sem os das últimas aberturas. */
async function spotlight() {
  const [m, t] = await Promise.all(['movie', 'tv'].map(async type => ((await api(`trending/${type}/week`)).results || [])
    .filter(o => o.backdrop_path && (o.overview || '').length > 60).map(o => ({ type, o, key: type + o.id }))));
  const before = Store.read('destaques'), genres = new Set();
  const choose = l => {
    const fresh = shuffle(l.filter(x => !before.includes(x.key))), order = [...fresh, ...shuffle(l.filter(x => before.includes(x.key)))], out = [];
    const good = x => !(x.o.vote_count > 50 && x.o.vote_average < 6), g = x => (x.o.genre_ids || [])[0];
    for (const test of [x => good(x) && !genres.has(g(x)), good, () => true]) for (const x of order) if (out.length < 3 && !out.includes(x) && test(x)) { out.push(x); genres.add(g(x)); }
    return out;
  };
  const a = choose(m), b = choose(t), list = [];
  if (Math.random() < .5) a.splice(0, a.length, ...b.splice(0, b.length, ...a));
  for (let i = 0; i < 3; i++) list.push(...[a[i], b[i]].filter(Boolean));
  Store.write('destaques', [...list.map(x => x.key), ...before.filter(k => !list.some(x => x.key === k))].slice(0, 18));
  return list;
}
function rating(type, d) {
  const l = (d[type === 'tv' ? 'content_ratings' : 'release_dates'] || {}).results || [], br = l.find(r => r.iso_3166_1 === 'BR') || {};
  return br.rating || ((br.release_dates || []).find(r => r.certification) || {}).certification || '';
}

/* ---- Carrossel ---- */
function hero() {
  const WAIT = 200, STILL = 11000, CLIP = 45000; // espera para carregar a prévia (passar rápido pelos títulos não carrega todos), tempo só com imagem, tempo com a prévia
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // O vídeo toca atrás da imagem, que some assim que ele está nítido.
  const scene = h('div.scene'), film = h('div.film'), texts = h('div.texts.pad'), dots = h('div.dots');
  const sound = h('button.icon', { hidden: true, onclick: () => setSound(!loud) });
  const ctl = h('div.ctl', {}, sound, h('button.icon', { title: 'Anterior', 'aria-label': 'Destaque anterior', onclick: () => step(-1) }, icon('back')), dots,
    h('button.icon', { title: 'Próximo', 'aria-label': 'Próximo destaque', onclick: () => step(1) }, icon('next')));
  const box = h('section.hero', { 'aria-label': 'Destaques', 'aria-roledescription': 'carrossel' }, film, scene, h('div.shade'), texts, ctl);
  let list = [], at = -1, turn = 0, awake = false, hold = false, loud = false, clip = null, timer = 0, bar = null, playing = false, drawn = null;

  const load = x => x.d ||= api(x.type + '/' + x.o.id, DETAIL(x.type === 'tv')).catch(() => { x.d = null; return {}; });
  const picture = x => {
    if (!x.pic) {
      x.pic = h('img', { alt: '', draggable: false, decoding: 'async' });
      x.pic.src = 'https://image.tmdb.org/t/p/' + (innerWidth * devicePixelRatio > 1300 ? 'w1920' : 'w1280') + x.o.backdrop_path;
      x.ready = x.pic.decode().catch(() => {});
    }
    return x.ready;
  };

  /* Tempo: a barrinha do indicador é o próprio relógio. */
  function clock(ms) {
    if (bar) bar.cancel();
    bar = null;
    if (calm || list.length < 2) return;
    bar = dots.children[at].firstChild.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: ms, fill: 'forwards' });
    bar.onfinish = () => step(1);
    tempo();
  }
  function tempo() { if (bar && bar.playState !== 'finished') bar[awake && !hold && !loud && !(clip && !playing) ? 'play' : 'pause'](); }

  function stopClip() {
    clearTimeout(timer);
    if (clip) clip.stop();
    clip = null;
    playing = loud = false;
    sound.hidden = true;
    box.classList.remove('playing');
  }
  /** Para e fecha o player: o destaque saiu da vista ou as prévias foram desligadas. */
  function sleep() {
    const was = playing;
    stopClip();
    Previa.close();
    if (was) clock(STILL);
  }
  function arm() {
    clearTimeout(timer);
    if (!awake || calm || clip || !list[at] || !Previa.on) return;
    const mine = turn;
    timer = setTimeout(async () => {
      const key = Previa.key(await load(list[at]));
      if (mine !== turn || !awake || clip || !key || list[at].mute) return;
      clip = Previa.play(film, key, async what => {
        await drawn; // o vídeo pode ficar pronto antes da imagem e do texto
        if (mine !== turn || !clip) return;
        if (what === 'playing') {
          if (playing) return;
          playing = true;
          box.classList.add('playing');
          paintSound();
          sound.hidden = false;
          clock(CLIP);
        } else {
          if (what === 'error') list[at].mute = true; // este não toca: fica na imagem
          const was = playing;
          stopClip();
          if (was && awake && !hold) step(1); else if (was) clock(STILL); else tempo();
        }
      });
      tempo(); // enquanto o trailer carrega, o carrossel espera
    }, WAIT);
  }
  function setSound(on) {
    loud = on;
    if (clip) clip.sound(on);
    paintSound();
    tempo();
  }
  function paintSound() {
    const on = loud;
    sound.replaceChildren(icon(on ? 'loud' : 'quiet'));
    sound.title = on ? 'Desligar o som' : 'Ligar o som';
    sound.setAttribute('aria-label', sound.title);
  }

  function words({ type, o }, d) {
    const tv = type === 'tv', old = Store.find('watching', type, o.id), fav = h('button.btn.round');
    const base = () => ({ ...Store.item(type, o.id, { ...o, ...d }), backdrop_path: o.backdrop_path, minutes: d.runtime || 0 });
    const paint = () => {
      const on = !!Store.find('favorites', type, o.id);
      fav.replaceChildren(icon('heart', on));
      fav.classList.toggle('on', on);
      fav.title = on ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
      fav.setAttribute('aria-label', fav.title);
    };
    fav.onclick = () => { favorite(type, o); paint(); };
    paint();
    const watch = () => {
      const w = Store.find('watching', type, o.id);
      if (w) resume(w); else if (!tv) play(base()); else if ((d.seasons || []).some(s => s.season_number === 1 && s.episode_count > 0)) play({ ...base(), minutes: 0, season: 1, episode: 1 }); else detail(type, o.id);
    };
    const age = rating(type, d), n = d.number_of_seasons, name = titleOf(o);
    const meta = metaLine(kindOf(type, o), yearOf(o), d.runtime > 0 ? time(d.runtime) : n > 0 && (n === 1 ? '1 temporada' : n + ' temporadas'), (d.genres || []).slice(0, 2).map(g => g.name).join(', '), voteOf(o));
    if (age) meta.prepend(h('span.age', { title: 'Classificação indicativa' }, age));
    const e = h('div.in', {}, h('h1' + (name.length > 26 ? '.long' : ''), {}, name), meta, h('p', {}, o.overview),
      h('div.acts', {}, h('button.btn.main', { onclick: watch }, icon('play', true), old ? 'Continuar' : 'Assistir'), h('button.btn', { onclick: () => detail(type, o.id) }, 'Ver detalhes'), fav));
    e.refresh = paint;
    return e;
  }

  /** Encaixa tudo na altura da janela: enquanto o texto não couber abaixo da barra, passa a um nível mais enxuto (ver data-fit no CSS). */
  function fit() {
    const view = box.parentElement, text = texts.querySelector('.in:not(.out)');
    if (!view || !text || !box.offsetHeight) return;
    for (let level = 0; level <= 4; level++) {
      view.dataset.fit = level;
      if (texts.offsetTop + text.offsetTop >= header.offsetHeight + 4) break;
    }
  }
  new ResizeObserver(fit).observe(box);

  async function show(i, dir) {
    const mine = ++turn, x = list[i];
    at = i;
    let done;
    drawn = new Promise(ok => { done = ok; });
    stopClip();
    arm();
    if (bar) bar.cancel();
    bar = null;
    [...dots.children].forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
    const got = await Promise.race([Promise.all([load(x), picture(x)]), new Promise(ok => setTimeout(ok, 1200, []))]); // troca só com a imagem pronta
    if (mine !== turn) return;
    const old = [...texts.children], layer = h('div.layer', {}, x.pic), next = words(x, got[0] || {}), had = old.some(e => e.contains(document.activeElement));
    next.style.setProperty('--dir', dir < 0 ? -1 : 1);
    for (const e of old) { e.classList.add('out'); e.inert = true; setTimeout(() => e.remove(), 320); }
    texts.append(next);
    fit();
    if (had) next.querySelector('.main').focus({ preventScroll: true });
    const below = [...scene.children];
    scene.append(layer);
    setTimeout(() => below.forEach(e => e.remove()), 1000);
    if (!got[0]) load(x).then(d => { if (mine === turn && d.id) { const full = words(x, d); full.classList.add('still'); next.replaceWith(full); fit(); } }); // detalhes chegaram depois
    clock(STILL);
    done();
    const after = list[(i + 1) % list.length]; // só o próximo fica preparado; nenhum vídeo é adiantado
    setTimeout(() => { if (mine === turn) { load(after); picture(after); } }, 900);
  }
  const step = d => { if (list.length > 1) show((at + d + list.length) % list.length, d); };

  /* Só funciona enquanto o destaque está à vista. */
  let seen = false;
  const wake = () => {
    const on = seen && !document.hidden;
    if (on === awake) return;
    awake = on;
    if (on) { if (at >= 0 && !bar) clock(STILL); arm(); } else sleep();
    tempo();
  };
  new IntersectionObserver(e => { seen = e[e.length - 1].intersectionRatio >= .5; wake(); }, { threshold: [0, .5] }).observe(box);
  document.addEventListener('visibilitychange', wake);
  const holding = () => { hold = texts.matches(':hover') || ctl.matches(':hover') || !!box.querySelector(':focus-visible'); tempo(); };
  for (const t of ['mouseover', 'mouseleave', 'focusin']) box.addEventListener(t, holding);
  box.addEventListener('focusout', () => setTimeout(holding));
  document.addEventListener('keydown', ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (!d || !awake || ev.altKey || ev.ctrlKey || popup || ev.target.closest && ev.target.closest('input,.card,.drop')) return;
    ev.preventDefault();
    if (ctl.contains(document.activeElement)) document.activeElement.blur();
    step(d);
  });

  spotlight().then(l => {
    list = l;
    if (!list.length) { box.remove(); return; }
    dots.append(...list.map((x, i) => h('button', { title: titleOf(x.o), 'aria-label': `${i + 1} de ${list.length}: ${titleOf(x.o)}`, onclick: () => { if (i !== at) show(i, i - at); } }, h('i'))));
    show(0, 1);
  }).catch(() => box.remove());

  /** Voltou ao Início: segue para o próximo, para nenhum título ficar fixo. */
  box.fresh = () => { if (at >= 0) step(1); };
  box.previews = () => { if (Previa.on) arm(); else sleep(); };
  return box;
}
