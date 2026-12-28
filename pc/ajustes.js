/* Chave do TMDB e player de cada pessoa. No programa instalado, ficam só no computador dela. */
const CONFIG = desktop.config;
if (desktop.dados) { // favoritos vindos da versão anterior: só na primeira vez, sem passar por cima de nada
  if (!localStorage.length) for (const k in desktop.dados) localStorage.setItem(k, desktop.dados[k]);
  desktop.imported();
}

/** first: primeira abertura, sem Voltar. */
function settings(first) {
  const field = (label, hint, value, type) => {
    const input = h('input', { type: type || 'text', value: value || '', spellcheck: false, autocomplete: 'off' });
    return { input, el: h('label.field', {}, h('b', {}, label), h('span', {}, hint), input) };
  };
  const key = field('Chave do TMDB', 'É gratuita. No site do TMDB, crie uma conta e copie o “Token de leitura da API”.', CONFIG.token, 'password');
  const base = CONFIG.padrao || {}, list = h('div.players'), more = h('button.btn', { type: 'button', onclick: () => { add({}); draw(); rows[rows.length - 1].nome.input.focus(); } }, icon('plus'), 'Adicionar outro player');
  const standard = base.movie || base.tv ? h('button.link', { type: 'button' }) : null;
  let rows = [];
  const add = p => {
    const n = rows.length + 1;
    rows.push({ id: p.id || 'p' + Date.now().toString(36) + n, nome: field('Nome', 'Aparece quando o app perguntar qual player usar.', p.nome || 'Player ' + n),
      movie: field('Player de filmes', 'Endereço do seu player, com {id} no lugar do número do filme.', p.movie), tv: field('Player de séries', 'Com {id}, {season} e {episode}.', p.tv) });
    for (const f of ['movie', 'tv']) rows[rows.length - 1][f].input.oninput = compare;
  };
  function compare() { // o link some quando o padrão já está na lista
    if (!standard) return;
    standard.hidden = rows.some(r => r.movie.input.value === base.movie && r.tv.input.value === base.tv);
    standard.textContent = rows.length > 1 ? 'Adicionar o player padrão' : 'Voltar ao player padrão';
  }
  function draw() { // com um player só, nada de nome nem de remover
    const many = rows.length > 1;
    list.replaceChildren(...rows.map((r, i) => h('div.one', {}, many && h('div.top', {}, h('b', {}, 'Player ' + (i + 1)), h('button.link', { type: 'button', onclick: () => { rows = rows.filter(x => x !== r); draw(); } }, 'Remover')), many && r.nome.el, r.movie.el, r.tv.el)));
    list.classList.toggle('many', many);
    compare();
  }
  if (standard) standard.onclick = () => {
    if (rows.length > 1) { add(base); return draw(); }
    rows[0].movie.input.value = base.movie;
    rows[0].tv.input.value = base.tv;
    compare();
  };
  (CONFIG.players.length ? CONFIG.players : [{}]).forEach(add);
  draw();
  const error = h('p.bad', { hidden: true, role: 'alert' }), save = h('button.btn.main', { type: 'submit' }, first ? 'Começar' : 'Salvar');
  const bad = text => { error.textContent = text; error.hidden = false; save.disabled = false; };
  const form = h('form.form', {}, h('h1', {}, first ? 'Boas-vindas ao FlixAll' : 'Conta, players e backup'),
    h('p.muted', {}, 'Estes dados ficam guardados só neste computador.'), key.el,
    h('button.link', { type: 'button', onclick: () => window.open('https://www.themoviedb.org/settings/api') }, 'Abrir o site do TMDB'), list, h('div.under', {}, more, standard || ''), error, h('div.acts', {}, save), backupPanel(first));
  form.onsubmit = async ev => {
    ev.preventDefault();
    const c = { token: key.input.value.trim(), players: rows.map(r => ({ id: r.id, nome: r.nome.input.value.trim(), movie: r.movie.input.value.trim(), tv: r.tv.input.value.trim() })).filter(p => p.movie || p.tv) };
    if (!c.token) return bad('Falta a chave do TMDB.');
    for (const { nome, movie, tv } of c.players) {
      const of = c.players.length > 1 ? ` (${nome || 'sem nome'})` : '';
      if (movie && !/^https:\/\/.*\{id\}/i.test(movie)) return bad(`O endereço do player de filmes${of} precisa começar com https:// e ter {id}.`);
      if (tv && !(/^https:\/\/.*\{id\}/i.test(tv) && tv.includes('{season}') && tv.includes('{episode}'))) return bad(`O endereço do player de séries${of} precisa começar com https:// e ter {id}, {season} e {episode}.`);
    }
    save.disabled = true;
    error.hidden = true;
    try {
      const r = await fetch('https://api.themoviedb.org/3/configuration', { headers: { Authorization: 'Bearer ' + c.token }, signal: AbortSignal.timeout(15000) });
      if (r.status === 401) return bad('O TMDB não reconheceu essa chave. Copie o token de leitura, que é o mais longo.');
      if (!r.ok) return bad(`O TMDB respondeu com erro ${r.status}. Tente de novo.`);
    } catch { return bad('Sem conexão com o TMDB. Confira a internet.'); }
    await desktop.save(c);
    location.reload();
  };
  go({ name: 'ajustes', title: 'Conta, players e backup', full: first, el: h('div.view.pad', {}, form) });
  if (first) key.input.focus();
}
