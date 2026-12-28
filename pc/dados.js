/* Consultas ao TMDB, categorias e listas pessoais. ES5, para funcionar em TVs antigas. */
var Tmdb = {
  /** owner: elemento que pediu; se ele saiu da tela, a resposta é ignorada. params: {nome: valor}. */
  get: function (owner, path, params, ok, fail) {
    var url = 'https://api.themoviedb.org/3/' + path + '?language=pt-BR', k;
    for (k in params) url += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    var x = new XMLHttpRequest();
    x.open('GET', url);
    x.timeout = 20000;
    x.setRequestHeader('Authorization', 'Bearer ' + CONFIG.token);
    x.setRequestHeader('Accept', 'application/json');
    x.onloadend = function () {
      if (!document.documentElement.contains(owner)) return;
      var json = null;
      if (x.status === 200) try { json = JSON.parse(x.responseText); } catch (e) { json = null; }
      if (json) { ok(json); return; }
      if (fail) fail(x.status === 401 ? 'O TMDB recusou o token. Confira em Conta, players e backup.'
        : x.status === 429 ? 'Muitas consultas ao TMDB. Aguarde um pouco.'
        : x.status && x.status !== 200 ? 'O TMDB respondeu com erro ' + x.status + '.'
        : 'Sem conexão com o TMDB. Confira a internet.');
    };
    x.send();
  }
};

function today() {
  var d = new Date();
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}
function two(n) { return (n < 10 ? '0' : '') + n; }
function aired(o) { var d = o.air_date || ''; return d.length === 10 && d <= today(); }
function titleOf(o) { return o.title || o.name || 'Sem título'; }
function yearOf(o) { return (o.release_date || o.first_air_date || '').slice(0, 4); }
/** Até n gêneros por extenso, para itens de lista (genre_ids) e de detalhes (genres). */
function genresOf(o, n) {
  var ids = o.genre_ids || (o.genres || []).map(function (g) { return g.id; }), out = [];
  ids.forEach(function (id) { if (Catalog.NAMES[id] && !(id === 16 && Catalog.anime(o))) out.push(Catalog.NAMES[id]); });
  return out.slice(0, n).join(', ');
}
function voteOf(o) { return o.vote_average > 0 ? '★ ' + o.vote_average.toFixed(1).replace('.', ',') : ''; }

var ALL = ['', 'Todos'];
var Catalog = {
  KINDS: [['movie', 'Filmes'], ['series', 'Séries'], ['anime', 'Animes'], ['dorama', 'Doramas'], ['cartoon', 'Desenhos'], ['doc', 'Documentários']],
  ORDERS: [['popular', 'Mais populares'], ['best', 'Mais bem avaliados'], ['new', 'Mais recentes']],
  YEARS: [['', 'Qualquer época'], ['2020-2029', 'Anos 2020'], ['2010-2019', 'Anos 2010'], ['2000-2009', 'Anos 2000'],
    ['1990-1999', 'Anos 90'], ['1980-1989', 'Anos 80'], ['1900-1979', 'Antes de 1980']],
  // "k" na frente: palavra-chave, para gêneros que o TMDB não tem em séries.
  GENRES: {
    movie: [ALL, ['28', 'Ação'], ['12', 'Aventura'], ['35', 'Comédia'], ['27', 'Terror'], ['53', 'Suspense'], ['878', 'Ficção científica'],
      ['14', 'Fantasia'], ['10749', 'Romance'], ['18', 'Drama'], ['16', 'Animação'], ['10751', 'Família'], ['80', 'Crime'], ['9648', 'Mistério'],
      ['10752', 'Guerra'], ['36', 'História'], ['10402', 'Música'], ['37', 'Faroeste']],
    series: [ALL, ['10759', 'Ação e aventura'], ['35', 'Comédia'], ['18', 'Drama'], ['10765', 'Ficção e fantasia'], ['80', 'Crime'],
      ['9648', 'Mistério'], ['k9840', 'Romance'], ['k315058', 'Terror'], ['10764', 'Reality'], ['10751', 'Família'],
      ['10768', 'Guerra e política'], ['10766', 'Novela'], ['37', 'Faroeste']],
    anime: [ALL, ['10759', 'Ação e aventura'], ['k207826', 'Shounen'], ['k237451', 'Isekai'], ['10765', 'Ficção e fantasia'], ['k9840', 'Romance'],
      ['35', 'Comédia'], ['18', 'Drama'], ['k315058', 'Terror'], ['9648', 'Mistério'], ['k6075', 'Esportes'], ['k9914', 'Cotidiano']],
    dorama: [ALL, ['k9840', 'Romance'], ['35', 'Comédia'], ['10759', 'Ação e aventura'], ['10765', 'Ficção e fantasia'], ['80', 'Crime'],
      ['9648', 'Mistério'], ['10751', 'Família']],
    cartoon: [ALL, ['35', 'Comédia'], ['10759', 'Ação e aventura'], ['10765', 'Ficção e fantasia'], ['10762', 'Infantil'], ['10751', 'Família'],
      ['9648', 'Mistério']],
    doc: [ALL, ['36', 'História'], ['10402', 'Música'], ['80', 'Crime'], ['10752', 'Guerra'], ['10751', 'Família'], ['12', 'Aventura']]
  },
  NAMES: { 28: 'Ação', 12: 'Aventura', 16: 'Animação', 35: 'Comédia', 80: 'Crime', 99: 'Documentário', 18: 'Drama', 10751: 'Família', 14: 'Fantasia', 36: 'História', 27: 'Terror', 10402: 'Música',
    9648: 'Mistério', 10749: 'Romance', 878: 'Ficção científica', 53: 'Suspense', 10752: 'Guerra', 37: 'Faroeste', 10759: 'Ação e aventura', 10762: 'Infantil', 10764: 'Reality', 10765: 'Ficção e fantasia', 10766: 'Novela', 10768: 'Guerra e política' },
  type: function (kind) { return kind === 'movie' || kind === 'doc' ? 'movie' : 'tv'; },
  /** Animação de origem japonesa. Vale para itens de lista, de detalhes e guardados na TV. */
  anime: function (o) {
    if ('anime' in o) return !!o.anime;
    if (o.original_language !== 'ja') return false;
    return (o.genre_ids || []).indexOf(16) >= 0 || (o.genres || []).some(function (g) { return g.id === 16; });
  },
  /** As listas prontas do TMDB misturam anime e série; aqui cada um fica no seu lugar. */
  fits: function (kind, o) {
    if (kind === 'anime') return Catalog.anime(o);
    return !(kind === 'series' || kind === 'cartoon') || !Catalog.anime(o);
  },
  path: function (kind) { return 'discover/' + Catalog.type(kind); },
  params: function (kind, genre, order, years) {
    var date = Catalog.type(kind) === 'movie' ? 'primary_release_date' : 'first_air_date';
    var genres = [], votes = 0, until = today(), p = { include_adult: 'false' };
    if (kind === 'series') p.without_keywords = '210024'; // palavra-chave "anime"
    else if (kind === 'anime') { genres.push('16'); votes = 100; p.with_original_language = 'ja'; }
    else if (kind === 'dorama') { genres.push('18'); votes = 20; p.with_original_language = 'ko|zh|th'; p.without_genres = '16'; }
    else if (kind === 'cartoon') { genres.push('16'); p.without_keywords = '210024'; }
    else if (kind === 'doc') { genres.push('99'); votes = 20; }
    if (genre.charAt(0) === 'k') p.with_keywords = genre.slice(1);
    else if (genre) genres.push(genre);
    if (genres.length) p.with_genres = genres.join(',');
    if (years) {
      p[date + '.gte'] = years.slice(0, 4) + '-01-01';
      if (years.slice(5) + '-12-31' < until) until = years.slice(5) + '-12-31';
    }
    if (order === 'best') { p.sort_by = 'vote_average.desc'; votes = kind === 'movie' ? 300 : 100; }
    else if (order === 'new') { p.sort_by = date + '.desc'; votes = 5; } // sem isso vêm cadastros vazios
    else p.sort_by = 'popularity.desc';
    if (years || order === 'new') p[date + '.lte'] = until;
    if (votes) p['vote_count.gte'] = votes;
    return p;
  }
};

/** Listas pessoais, guardadas só nesta TV. */
var Store = {
  version: 0, // muda a cada alteração, para as telas saberem quando se atualizar
  read: function (key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; }
  },
  write: function (key, list) { try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* sem espaço: segue sem guardar */ } },
  list: function (key) { return Store.read(key); },
  save: function (key, list) { Store.write(key, list); Store.version++; },
  same: function (o, type, id) { return o.id === id && o.type === type; },
  find: function (key, type, id) {
    return Store.list(key).filter(function (o) { return Store.same(o, type, id); })[0] || null;
  },
  add: function (key, item) {
    var l = Store.list(key).filter(function (o) { return !Store.same(o, item.type, item.id); });
    l.unshift(item);
    if (key === 'watching') l = l.slice(0, 20);
    Store.save(key, l);
    if (key === 'watching' && item.season !== undefined) Store.mark(item.id, [item.season + ':' + item.episode], true);
  },
  remove: function (key, type, id) {
    Store.save(key, Store.list(key).filter(function (o) { return !Store.same(o, type, id); }));
  },
  /** Episódios já abertos de uma série, como "3:4" (temporada 3, episódio 4). */
  seen: function (id) { return Store.read('seen_' + id); },
  mark: function (id, episodes, on) {
    var s = Store.seen(id).filter(function (k) { return episodes.indexOf(k) < 0; });
    Store.write('seen_' + id, on ? s.concat(episodes) : s);
  },
  /** Últimas buscas, da mais nova para a mais antiga. */
  searches: function () { return Store.read('searches'); },
  searched: function (q) {
    var l = Store.searches().filter(function (s) { return s.toLowerCase() !== q.toLowerCase(); });
    Store.write('searches', [q].concat(l).slice(0, 5));
  },
  clearSearches: function () { Store.write('searches', []); },
  item: function (type, id, d) {
    return { type: type, id: id, title: titleOf(d), poster_path: d.poster_path, anime: Catalog.anime(d) };
  }
};
