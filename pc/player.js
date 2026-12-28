/* Player: ocupa a janela inteira em qualquer tamanho, com uma barra fina que some na tela cheia. */
/* Com mais de um player, a pessoa escolhe na primeira vez de cada título; os episódios seguintes usam o mesmo. */
const Escolha = {
  key: o => (o.season !== undefined ? 'tv' : 'movie') + o.id,
  get: o => Object.assign({}, Store.read('escolhas'))[Escolha.key(o)],
  set: (o, id) => Store.write('escolhas', { ...Object.assign({}, Store.read('escolhas')), [Escolha.key(o)]: id })
};
const playersFor = o => CONFIG.players.filter(p => o.season !== undefined ? p.tv : p.movie);
/** Pergunta qual player usar. Esc ou clicar fora desiste. */
function askPlayer(o, fn, current) {
  const box = h('dialog.ask', { 'aria-label': 'Escolher player' }, h('h2', {}, 'Qual player usar?'),
    h('p.muted', {}, o.season !== undefined ? `“${titleOf(o)}” vai usar o mesmo nos próximos episódios.` : `Para “${titleOf(o)}”.`),
    playersFor(o).map(p => h('button.opt', { type: 'button', 'aria-selected': String(p === current), onclick: () => { box.close(); if (p !== current) { Escolha.set(o, p.id); fn(p); } } }, h('span', {}, p.nome), p === current && icon('check'))));
  box.onclick = ev => { if (ev.target === box) box.close(); };
  box.onclose = () => box.remove();
  for (const e of ['keydown', 'mouseup']) box.addEventListener(e, ev => ev.stopPropagation()); // Esc e o botão voltar não mexem na tela de trás
  document.body.append(box);
  box.showModal();
}
let LOG = 60000; // tempo aberto no player para entrar no histórico
function play(from, using) {
  const options = playersFor(from), player = using || options.find(p => p.id === Escolha.get(from)) || (options.length === 1 ? options[0] : null);
  if (!options.length) { // cada pessoa indica o seu
    settings(false);
    toast('Para assistir, indique o endereço do seu player.');
    return;
  }
  if (!player) return askPlayer(from, p => play(from, p));
  let source = player;
  const item = { ...from }, tv = item.season !== undefined, COUNT = 10, IN_A_ROW = 4;
  let frame, episodes = [], following = null, offered = false, card = null, left = 0, alone = 0, last = Date.now(), ticks = 0, open = 0;
  item.played = item.played || 0;
  item.done = false;
  delete item.next;

  const what = h('div.what'), side = h('aside.side', { hidden: true }), stage = h('div.stage', {}, side);
  const text = (ic, label, fn) => h('button.text', { title: label, 'aria-label': label, onclick: fn }, icon(ic), h('span', {}, label));
  const next = text('skip', 'Próximo episódio', () => { if (following) change(following); }), list = text('list', 'Episódios', () => { side.hidden = !side.hidden; list.classList.toggle('on', !side.hidden); });
  const swap = text('screen', 'Trocar player', () => askPlayer(item, p => { source = p; hold(false); offered = false; drop(); load(); if (tv) find(); }, source));
  /* Mouse bloqueado: o vídeo não percebe o mouse, então os controles dele não aparecem à toa, e o cursor some. Vale até desbloquear ou sair do player. */
  const mouse = text('unlock', 'Bloquear mouse', () => hold(!stage.classList.contains('held')));
  let hint = null;
  function hold(on) {
    stage.classList.toggle('held', on);
    mouse.classList.toggle('on', on);
    mouse.replaceChildren(icon(on ? 'lock' : 'unlock'), h('span', {}, on ? 'Desbloquear mouse' : 'Bloquear mouse'));
    mouse.title = mouse.lastChild.textContent;
    mouse.setAttribute('aria-label', mouse.title);
    if (hint) hint.remove();
    hint = null;
    if (frame) frame.focus(); // as teclas continuam indo para o vídeo
  }
  stage.addEventListener('click', ev => { // só chega aqui com o mouse bloqueado
    if (ev.target !== stage || hint) return;
    const t = hint = h('div.toast', { role: 'status' }, isFull() ? 'Mouse bloqueado. Leve-o ao topo da tela para desbloquear.' : 'Mouse bloqueado. Desbloqueie na barra de cima.');
    document.body.append(t);
    setTimeout(() => { t.remove(); if (hint === t) hint = null; }, 3000);
  });
  const full = text('full', 'Tela cheia', toggleFull);
  full.classList.add('full');
  const bar = h('div.pbar', {}, h('button.icon', { title: 'Voltar', 'aria-label': 'Voltar', onclick: back }, icon('back')), what, mouse, options.length > 1 && swap, tv && next, tv && list, full);
  const el = h('div.view.player', {}, h('div.edge'), bar, stage);
  const url = () => tv ? source.tv.replace('{id}', item.id).replace('{season}', item.season).replace('{episode}', item.episode) : source.movie.replace('{id}', item.id);

  function load() {
    if (frame) frame.remove();
    if (desktop.webview) {
      frame = document.createElement('webview');
      frame.setAttribute('allowfullscreen', '');
      frame.addEventListener('ipc-message', ev => {
        if (ev.channel === 'fim') ended(); else if (ev.channel === 'mensagem') try { heard(JSON.parse(ev.args[0])); } catch { /* não interessa */ }
      });
    } else frame = h('iframe', { allow: 'autoplay *; fullscreen *; encrypted-media *; picture-in-picture *', title: 'Player' });
    frame.src = url();
    stage.prepend(frame);
    label();
  }
  function label(name) { what.replaceChildren(h('b', {}, titleOf(item)), tv ? h('span', {}, `T${item.season} E${item.episode}${name ? ' · ' + name : ''}`) : ''); }
  function save() {
    item.done = item.done || item.minutes > 0 && item.played >= item.minutes * 51000; // 85%
    item.following = tv && following ? { season: following.season_number, episode: following.episode_number } : null;
    Store.add('watching', item);
  }

  /** Lista da temporada, duração e o próximo episódio já lançado, nesta ou na seguinte. */
  async function find() {
    const s = item.season, n = item.episode, same = () => item.season === s && item.episode === n;
    following = null;
    next.disabled = true;
    try {
      const json = await api(`tv/${item.id}/season/${s}`, { append_to_response: 'aggregate_credits' });
      if (!same()) return;
      episodes = json.episodes || [];
      const here = episodes.find(e => e.episode_number === n), after = episodes.filter(e => e.episode_number > n).sort((a, b) => a.episode_number - b.episode_number);
      if (here) { item.minutes = here.runtime || 0; label(here.name); }
      draw(s, episodes);
      following = after.find(aired) || null;
      if (!after.length && s > 0) { // especiais não emendam na temporada 1
        const e = ((await api(`tv/${item.id}/season/${s + 1}`, { append_to_response: 'aggregate_credits' }).catch(() => ({}))).episodes || [])[0];
        if (same() && e && aired(e)) following = e;
      }
      if (same()) next.disabled = !following;
    } catch { /* sem a lista, o vídeo continua */ }
  }
  async function draw(s, l) {
    const d = await api('tv/' + item.id, DETAIL(true)).catch(() => ({})), seen = Store.seen(item.id);
    const all = (d.seasons || []).filter(x => x.episode_count > 0).map(x => [x.season_number, x.season_number ? 'Temporada ' + x.season_number : 'Especiais']);
    side.replaceChildren(all.length > 1 ? pick('Temporada', all, s, v => api(`tv/${item.id}/season/${v}`, { append_to_response: 'aggregate_credits' }).then(j => draw(v, j.episodes || [])).catch(e => toast(e.message))) : '',
      ...l.map(e => {
        const on = s === item.season && e.episode_number === item.episode, b = h('button.ep', { disabled: !aired(e), onclick: () => { if (!on) change(e); } }, h('i', {}, e.episode_number), e.name);
        b.classList.toggle('on', on);
        b.classList.toggle('seen', !on && seen.includes(`${s}:${e.episode_number}`));
        return b;
      }));
    const on = side.querySelector('.on');
    if (on && !side.hidden) on.scrollIntoView({ block: 'nearest' });
  }
  function change(e, auto) {
    drop();
    alone = auto ? alone + 1 : 0;
    save();
    Object.assign(item, { season: e.season_number, episode: e.episode_number, played: 0, done: false, minutes: e.runtime || 0 });
    offered = false;
    open = 0;
    following = null;
    Store.add('watching', { ...item, following: null });
    load();
    find();
  }

  /** O player avisa, por postMessage, que o vídeo acabou. */
  function message(ev) {
    if (!desktop.webview && ev.source === frame.contentWindow) heard(ev.data);
  }
  function ended() { if (tv && !offered) { item.done = true; offer(); } }
  function heard(m) {
    if (typeof m === 'string') try { m = JSON.parse(m); } catch { /* texto simples */ }
    m = m || {};
    const i = m.data || {};
    if ([m, m.event, m.type, m.name, m.action, i.event, i.type].some(s => typeof s === 'string' && /^((video|player|media)[ :_.-]?)?(ended|completed?|finish(ed)?)$/i.test(s))) ended();
  }
  function offer() {
    if (card || !following) return;
    offered = true;
    left = alone < IN_A_ROW ? COUNT : 0; // depois de vários seguidos sem ninguém mexer, espera o clique
    card = h('div.offer', {}, h('span.muted'), h('b', {}, `T${following.season_number} E${following.episode_number} · ${following.name}`),
      h('div.acts', {}, h('button.btn.main', { onclick: () => change(following) }, icon('play', true), 'Assistir agora'), h('button.btn', { onclick: drop }, 'Cancelar')));
    count();
    el.append(card);
  }
  function count() { card.firstChild.textContent = left > 0 ? `Próximo episódio em ${left}` : 'Continuar assistindo?'; }
  function drop() { if (card) card.remove(); card = null; }
  function tick() {
    const t = Date.now(), step = t - last;
    last = t;
    if (card) { if (left > 0 && --left === 0) change(following, true); else count(); return; }
    item.played += Math.min(step, 2000);
    const before = open;
    open += Math.min(step, 2000);
    if (before < LOG && open >= LOG) logWatch(item);
    if (++ticks % 30 === 0) save(); // se a janela for fechada, perde no máximo meio minuto
  }

  addEventListener('message', message);
  addEventListener('pagehide', save);
  const timer = setInterval(tick, 1000);
  load();
  save();
  if (tv) find(); else if (!item.minutes) api('movie/' + item.id, DETAIL(false)).then(d => { item.minutes = d.runtime || 0; }).catch(() => {});
  go({
    name: 'player', title: titleOf(item), el, full: true,
    close() {
      clearInterval(timer);
      if (hint) hint.remove();
      removeEventListener('message', message);
      removeEventListener('pagehide', save);
      if (isFull()) toggleFull();
      save();
      frame.remove();
    }
  });
}
