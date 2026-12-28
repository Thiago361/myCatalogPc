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
  const movie = field('Player de filmes', 'Endereço do seu player, com {id} no lugar do número do filme.', CONFIG.movie);
  const tv = field('Player de séries', 'Com {id}, {season} e {episode}.', CONFIG.tv);
  const base = CONFIG.padrao || {}, standard = base.movie || base.tv ? h('button.link', { type: 'button' }, 'Voltar ao player padrão') : null;
  const compare = () => { standard.hidden = movie.input.value === base.movie && tv.input.value === base.tv; };
  if (standard) {
    standard.onclick = () => { movie.input.value = base.movie; tv.input.value = base.tv; compare(); };
    movie.input.oninput = tv.input.oninput = compare;
    compare();
  }
  const error = h('p.bad', { hidden: true, role: 'alert' }), save = h('button.btn.main', { type: 'submit' }, first ? 'Começar' : 'Salvar');
  const bad = text => { error.textContent = text; error.hidden = false; save.disabled = false; };
  const form = h('form.form', {}, h('h1', {}, first ? 'Boas-vindas ao Meu Catálogo' : 'Conta e player'),
    h('p.muted', {}, 'Estes dados ficam guardados só neste computador.'), key.el,
    h('button.link', { type: 'button', onclick: () => window.open('https://www.themoviedb.org/settings/api') }, 'Abrir o site do TMDB'), movie.el, tv.el, standard || '', error, h('div.acts', {}, save));
  form.onsubmit = async ev => {
    ev.preventDefault();
    const c = { token: key.input.value.trim(), movie: movie.input.value.trim(), tv: tv.input.value.trim() };
    if (!c.token) return bad('Falta a chave do TMDB.');
    if (c.movie && !/^https:\/\/.*\{id\}/i.test(c.movie)) return bad('O endereço do player de filmes precisa começar com https:// e ter {id}.');
    if (c.tv && !(/^https:\/\/.*\{id\}/i.test(c.tv) && c.tv.includes('{season}') && c.tv.includes('{episode}'))) return bad('O endereço do player de séries precisa começar com https:// e ter {id}, {season} e {episode}.');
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
  go({ name: 'ajustes', title: 'Conta e player', full: first, el: h('div.view.pad', {}, form) });
  if (first) key.input.focus();
}
