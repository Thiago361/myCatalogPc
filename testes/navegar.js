// Abre o app no Chrome e usa mouse e teclado. Cenários em paralelo, cada um com armazenamento próprio.
// Uso: node testes/navegar.js [cenario ...]
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const app = pathToFileURL(path.join(__dirname, '..', 'pc', 'index.html')).href, fake = pathToFileURL(path.join(__dirname, 'player-falso.html')).href;
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
// a chave é a deste computador, já cadastrada no programa
const saved = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA, 'Meu Catalogo', 'config.json'), 'utf8'));
const desktop = `window.desktop={config:${JSON.stringify({ token: saved.token, players: [{ id: 'p1', nome: 'Player 1', movie: fake + '?id={id}', tv: fake + '?s={season}&e={episode}&id={id}' }] })},preview:'',dados:null,imported(){},save(c){window.salvo=c},resize(){},full(){},onFull(){},async saveBackup(x){window.arquivo=x;return 'ok'},async openBackup(){return window.arquivo||null},versao:'0',onUpdate(f){window.novaVersao=f},lookUpdate(){window.procurou=(window.procurou||0)+1},update(){window.reiniciou=true}}`;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogo-pc-')), sleep = ms => new Promise(r => setTimeout(r, ms));
const VK = { Escape: 27, Enter: 13, Backspace: 8, '/': 191, ArrowDown: 40 };
let ws, seq = 0;
const waiting = new Map(), listeners = [];
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

async function page(w, height) {
  const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), s = (m, p) => send(m, p, sessionId), errors = [];
  listeners.push(m => { if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  await s('Page.enable'); await s('Runtime.enable'); await s('Network.enable'); await s('Emulation.setFocusEmulationEnabled', { enabled: true });
  const t = {
    s, errors, fails: [], n: 0,
    size: (width, height) => s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
    async js(e) {
      const r = await s('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(e + ' -> ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async wait(e, what = e, ms = 15000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await t.js(`!!(${e})`)) return true; t.fails.push('não aconteceu: ' + what); return false; },
    async check(e, what) { t.n++; if (!await t.js(`!!(${e})`)) t.fails.push(what); },
    async key(key) { const p = { key, windowsVirtualKeyCode: VK[key], ...(key === 'Enter' ? { text: '\r' } : {}) }; await s('Input.dispatchKeyEvent', { type: key === 'Enter' ? 'keyDown' : 'rawKeyDown', ...p }); await s('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: VK[key] }); },
    /** Mouse no centro do elemento; confere se nada está na frente dele. */
    async over(e) {
      const p = await t.js(`(function(){var e=${e};if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});var r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,a=document.elementFromPoint(x,y);return [x,y,!!a&&(e.contains(a)||a.contains(e))]})()`);
      if (!p || !p[2]) { t.fails.push((p ? 'coberto: ' : 'não existe: ') + e); return null; }
      await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] });
      return p;
    },
    async click(e, button = 'left') { const p = await t.over(e); if (!p) return; for (const type of ['mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button, clickCount: 1 }); await sleep(60); },
    /** Abre o seletor e escolhe, sempre com o mouse. */
    async choose(e, text) {
      await t.click(e);
      if (!await t.wait("document.querySelector('.menu .opt')", 'o seletor abre: ' + e, 2000)) return;
      await t.click(`[].find.call(document.querySelectorAll('.menu .opt'),function(o){return o.firstChild.textContent===${JSON.stringify(text)}})`);
      await t.check(`!document.querySelector('.menu')&&(${e}).firstChild.textContent===${JSON.stringify(text)}`, 'o seletor mostra ' + text);
    },
    async shot(file) { await t.js("Promise.race([Promise.all([].filter.call(document.images,function(i){var r=i.getBoundingClientRect();return r.width&&r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0}).map(function(i){return i.decode().catch(function(){})})),new Promise(function(r){setTimeout(r,6000)})]).then(function(){})"); await sleep(500); fs.writeFileSync(path.join(__dirname, file + '.png'), Buffer.from((await s('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
  };
  await t.size(w, height);
  await s('Page.addScriptToEvaluateOnNewDocument', { source: desktop });
  await s('Page.navigate', { url: app });
  await t.wait("typeof stack!=='undefined'&&stack.length===1&&document.querySelectorAll('.card:not(.ghost)').length>20", 'início carregado');
  return t;
}
const V = "now().el", q = s => `${V}.querySelector('${s}')`, tab = n => `document.querySelector('nav [data-name=${n}]')`, noSide = `${V}.scrollWidth<=${V}.clientWidth&&document.documentElement.scrollWidth<=innerWidth`;
const cenarios = {
  async inicio(t) {
    await t.check("document.getElementById('back').hidden", 'sem para onde voltar, o botão some');
    await t.wait(q('.hero h1'), 'destaque'); await sleep(1500); await t.shot('inicio');
    await t.js(`${V}.scrollTop=500`); await sleep(100);
    await t.click(q('.sec:not([hidden]) .card:not(.wide):nth-child(3)'));
    await t.wait(`now().name==='detalhes'&&${q('h1')}`, 'clicar na capa abre os detalhes');
    await t.click("document.getElementById('back')");
    await t.check(`now().name==='inicio'&&${V}.scrollTop>300`, 'Voltar mantém a rolagem');
    await t.click(tab('filmes'));
    await t.wait(`now().name==='filmes'&&${V}.querySelectorAll('.card:not(.ghost)').length>40`, 'aba Filmes');
    await t.key('Backspace'); await t.check("now().name==='inicio'", 'Backspace volta');
    await t.click(tab('filmes')); await t.key('Escape'); await t.check("now().name==='inicio'", 'Esc volta');
    await t.click(tab('animes')); await t.click(tab('series')); await t.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: 300, y: 300, button: 'back', clickCount: 1 }); await t.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 300, y: 300, button: 'back', clickCount: 1 });
    await t.wait("now().name==='animes'", 'botão voltar do mouse', 2000);
    await t.click(tab('filmes')); await t.over(q('.rail')); await sleep(300);
    await t.click(q('.arrow.r')); await t.wait(`${q('.line')}.scrollLeft>200`, 'seta da fileira rola', 3000);
    await t.over(q('.card')); await t.js(`${q('.line')}.scrollLeft=0`); await sleep(100);
    const first = await t.js(`titleOf(${`{title:${q('.card')}.title}`})`);
    await t.click(q('.card .corner')); await t.check("Store.list('favorites').length===1&&now().name==='filmes'", 'coração favorita sem abrir');
    await t.click(tab('favoritos')); await t.check(`${V}.querySelectorAll('.card').length===1&&${q('.card')}.title===${JSON.stringify(first)}`, 'aparece em Favoritos');
  },
  async listas(t) {
    const load = (n, what) => t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>${n}`, what);
    for (const n of ['filmes', 'series', 'animes']) {
      await t.js(`nav('${n}')`); await load(40, n); await t.wait(q('.lead h2'), 'abertura de ' + n);
      await t.check(`${V}.querySelectorAll('.scenic').length>5&&![].some.call(${V}.querySelectorAll('.sec:first-of-type .card,.chips+.sec .card'),function(c){return c.title===${q('.lead h2')}.textContent})`, 'cartões largos, sem repetir o da abertura, em ' + n);
      for (const [w, h] of [[1920, 1040], [1000, 560], [500, 400], [420, 760], [1440, 860]]) { await t.size(w, h); await sleep(120); await t.check(`${noSide}&&${q('.lead .kind')}.getBoundingClientRect().top>=header.getBoundingClientRect().bottom-1`, `${n} cabe em ${w}x${h}`); }
    }
    await t.js("nav('filmes')"); await t.click(q('.lead .acts .btn:last-child')); await t.check(`Store.list('favorites').length===1&&/Favoritado/.test(${q('.lead .acts')}.textContent)`, 'favorita na abertura');
    await t.click(`[].find.call(${V}.querySelectorAll('.chip'),function(b){return b.textContent==='Terror'})`); await load(15, 'gênero'); await t.check(`/^FilmesTerror$/.test(${q('h1')}.textContent)&&/Terror/.test(document.title)&&/FlixAll/.test(document.title)&&${V}.querySelectorAll('.leads .card').length===3`, 'gênero abre a lista filtrada');
    await t.choose(`${V}.querySelectorAll('.pick')[1]`, 'Todos'); await t.choose(`${V}.querySelectorAll('.pick')[3]`, 'Mais bem avaliados'); await load(15, 'lista refeita'); await t.check(`/^FilmesMais bem avaliados$/.test(${q('h1')}.textContent)`, 'o título acompanha os filtros');
    await t.check(`(function(l){return new Set(l).size===l.length})([].map.call(${V}.querySelectorAll('.card:not(.ghost) .name'),function(e){return e.closest('.card').title+e.closest('.card').textContent}))`, 'nenhum título repetido');
    await t.js("nav('explorar')"); await load(15, 'Explorar'); await t.size(900, 700); await sleep(200);
    await t.check(`(function(l){return l.length>10&&l.every(function(e){return e.offsetHeight<parseFloat(getComputedStyle(e).lineHeight)*1.5})})([].slice.call(${V}.querySelectorAll('.card:not(.ghost) .name')))`, 'todos os nomes em uma linha');
    const long = `[].find.call(${V}.querySelectorAll('.grid .card .name'),function(e){return e.scrollWidth>e.clientWidth+4||e.matches('.slide')})`, x = `new DOMMatrix(getComputedStyle(document.querySelector('.name.slide span')).transform).e`;
    await t.js(`window.nome=${long};window.texto=nome.textContent`); await t.over("nome.closest('.card')"); await t.wait(`document.querySelector('.name.slide')===nome&&${x}<-3`, 'nome longo desliza com o mouse', 3000); await t.shot('deslizar');
    await t.wait(`(function(a,b){return a.right<=b.right+1})(nome.firstChild.getBoundingClientRect(),nome.getBoundingClientRect())`, 'até mostrar o fim', 9000);
    await t.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 20 }); await sleep(100); await t.check("!document.querySelector('.name.slide')&&nome.textContent===texto&&!nome.children.length", 'ao tirar o mouse, volta ao normal');
    await t.js("nav('filmes')"); await t.js("back()"); await t.js('back()');
    for (const [w, h] of [[1920, 1040], [800, 600], [420, 760]]) { await t.size(w, h); await sleep(120); await t.check(noSide, `lista cabe em ${w}x${h}`); }
  },
  async pessoal(t) {
    const btn = re => `[].find.call(${V}.querySelectorAll('button'),function(b){return ${re}.test(b.textContent)&&b.offsetParent})`, D = 864e5;
    await t.js("detail('movie',557)"); await t.wait(btn('/Marcar como assistido/'), 'botão de assistido');
    await t.click(btn('/Marcar como assistido/')); await t.check(`watched('movie',557)&&${btn('/^Assistido$/')}`, 'marca como assistido');
    await t.click(btn('/Dar nota/')); await t.check("document.querySelectorAll('.grades button').length===11", 'notas de 0 a 10'); await t.shot('nota'); await t.click("document.querySelectorAll('.grades button')[9]"); await t.check(`noteOf('movie',557)===9&&/Sua nota: 9/.test(${btn('/Sua nota/')}.textContent)`, 'guarda a nota');
    for (const [w, h] of [[1000, 640], [420, 700]]) { await t.size(w, h); await sleep(100); await t.check(noSide, 'detalhes cabem em ' + w); await t.click(btn('/Sua nota/')); await t.check("(function(r){return r.left>=0&&r.right<=innerWidth})(document.querySelector('.rate').getBoundingClientRect())", 'notas cabem em ' + w); await t.js('closePopup()'); } await t.size(1440, 860);
    await t.js("detail('tv',1396)"); await t.wait(btn('/Dar nota/'), 'série'); await t.click(btn('/Dar nota/')); await t.click("document.querySelectorAll('.grades button')[0]"); await t.check("noteOf('tv',1396)===0", 'zero também é nota');
    await t.js(`Previa.url='${fake.replace('player-falso.html', '')}falso-'`); await t.click(btn('/^Trailer$/')); await t.check("/falso-video.html\\?v=[\\w-]+$/.test(document.querySelector('.cinema iframe').src)", 'trailer abre no app'); await t.shot('trailer');
    await t.js("window.dispatchEvent(new MessageEvent('message',{data:'trailer-erro',source:document.querySelector('.cinema iframe').contentWindow}))"); await t.check("/só toca no YouTube/.test(document.querySelector('.cinema').textContent)", 'trailer bloqueado avisa'); await t.click("document.querySelector('.cinema .icon')"); await sleep(100); await t.check("!document.querySelector('.cinema')&&now().name==='detalhes'", 'fecha o trailer');
    await t.js("LOG=1500;play({type:'tv',id:1396,title:'Breaking Bad',season:1,episode:1})"); await t.wait("Store.list('historico').length===1", 'entra no histórico depois do tempo', 5000);
    await t.wait(`!${q('.pbar [title="Próximo episódio"]')}.disabled`, 'próximo'); await t.click(q('.pbar [title="Próximo episódio"]')); await t.wait("Store.list('historico').length===2", 'cada episódio entra', 5000); await t.js('back()');
    await t.js(`Store.save('historico',Store.list('historico').concat([{type:'movie',id:557,title:'Homem-Aranha',poster_path:null,at:Date.now()-${D}},{type:'movie',id:27205,title:'A Origem',poster_path:null,at:Date.now()-9*${D}}]))`);
    await t.click(tab('historico')); await t.check(`${V}.querySelectorAll('.day').length===3&&/^Hoje/.test(${q('.day')}.textContent)&&/2 episódios, até T1 E2/.test(${q('.day')}.textContent)&&/^Ontem/.test(${V}.querySelectorAll('.day')[1].textContent)`, 'histórico por dia, com episódios juntos'); await t.shot('historico');
    await t.click(btn('/^Assistidos$/')); await t.check(`${V}.querySelectorAll('.card').length===1&&${q('.mine')}.textContent==='9'`, 'lista de assistidos');
    await t.click(btn('/^Suas notas$/')); await t.check(`[].map.call(${V}.querySelectorAll('.mine'),function(e){return e.textContent}).join()==='9,0'`, 'notas da maior para a menor'); await t.shot('notas');
    await t.click(tab('inicio')); await t.wait("document.querySelector('.watching .card')", 'continue'); await t.over("document.querySelector('.watching .card')"); await sleep(250); await t.click("document.querySelector('.watching .corner.two')"); await t.check("watched('tv',1396)&&document.querySelectorAll('.watching .card').length===1&&/Assistido/.test(document.querySelector('.watching .sub').textContent)", 'marca em Continue assistindo, sem tirar da fila'); await t.shot('continuar-visto');
    // backup: salva, esvazia, importa em cima de outros dados, duas vezes
    await t.click("document.querySelector('.right>.icon')"); await t.click("[].find.call(document.querySelectorAll('.panel .opt'),function(b){return /backup/.test(b.textContent)})"); await t.click(btn('/Baixar backup/')); await t.wait('window.arquivo', 'backup sai', 2000); await t.js(`${V}.scrollTop=1e6`); await t.shot('backup');
    const back = await t.js('arquivo'), sum = "JSON.stringify([Store.list('historico').length,Store.list('vistos').length,Store.list('notas').length,Store.list('watching').length,Store.seen(1396).length,Store.list('favorites').length])", was = await t.js(sum);
    await t.check("JSON.parse(arquivo).config.token.length>20&&JSON.parse(arquivo).config.players.length===1", 'leva chave e players');
    await t.js("localStorage.clear();Store.add('favorites',{type:'movie',id:1,title:'só aqui'});Store.add('notas',{type:'movie',id:557,title:'x',nota:3})");
    t.n++; const got = await t.js(`mergeBackup(${back});mergeBackup(${back});${sum}`); if (got !== was.replace(/0\]$/, '1]')) t.fails.push(`importar traz tudo uma vez só e mantém o que havia: ${was} -> ${got}`);
    await t.check("noteOf('movie',557)===3", 'o que está no app vale mais');
    await t.check(`(function(){CONFIG.players=[{id:'p1',nome:'Outro',movie:'https://o.exemplo/{id}',tv:''}];var b=${back};b.dados.escolhas={movie5:'p1'};var c=mergeBackup(b).config.players;return c.length===2&&c[0].id==='p1'&&c[1].id!=='p1'&&Store.read('escolhas').movie5===c[1].id})()`, 'players com o mesmo código não se misturam');
    await t.check("(function(){try{mergeBackup({a:1})}catch(e){return /não é um backup/.test(e.message)}})()", 'arquivo errado avisa');
    await t.js("window.arquivo='lixo'"); await t.js("settings(false)"); await t.click(btn('/Importar backup/')); await sleep(100); await t.check(`/não é um backup/.test(${q('.backup .bad')}.textContent)`, 'e a tela mostra');
    await t.click(tab('historico')); await t.click(btn('/^Histórico$/')); await t.click(btn('/Apagar histórico/')); await t.click("document.querySelector('.ask .btn')"); await t.check("Store.list('historico').length===4", 'cancelar mantém'); await t.click(btn('/Apagar histórico/')); await t.click("document.querySelector('.ask .btn.main')"); await t.check("!Store.list('historico').length&&Store.list('vistos').length", 'apagar só o histórico');
  },
  async players(t) {
    const src = "document.querySelector('iframe').src", ask = "document.querySelector('.ask')", opt = n => `${ask}.querySelectorAll('.opt')[${n}]`, next = q('.pbar [title="Próximo episódio"]');
    await t.js("play({type:'tv',id:1396,title:'Breaking Bad',season:1,episode:1})"); await t.check(`!${ask}&&now().name==='player'&&!${q('.pbar [title="Trocar player"]')}`, 'com um player só, não pergunta'); await t.js('back()');
    await t.js(`CONFIG.players.push({id:'p2',nome:'Reserva',movie:'',tv:'${fake}?b=1&s={season}&e={episode}&id={id}'},{id:'p3',nome:'Terceiro',movie:'${fake}?c=1&id={id}',tv:''})`);
    await t.js("detail('tv',1396)"); await t.wait(q('.eps .card:not(.ghost)'), 'episódios'); await t.js("Store.remove('watching','tv',1396)"); await t.click(q('.eps .card:nth-child(1)'));
    await t.check(`${ask}&&${ask}.querySelectorAll('.opt').length===2&&now().name==='detalhes'`, 'primeira vez pergunta, só com os players de série'); await t.shot('escolher');
    await t.s('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', windowsVirtualKeyCode: 27 }); await t.s('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(150); await t.check(`!${ask}&&now().name==='detalhes'`, 'Esc desiste sem sair da tela');
    await t.click(q('.eps .card:nth-child(1)')); await t.click(opt(1)); await t.check(`now().name==='player'&&/b=1&s=1&e=1&/.test(${src})`, 'abre no escolhido');
    await t.wait(`!${next}.disabled`, 'próximo disponível'); await t.click(next); await t.check(`!${ask}&&/b=1&s=1&e=2&/.test(${src})`, 'próximo episódio usa o mesmo, sem perguntar');
    await t.wait(`!${next}.disabled`, 'próximo disponível de novo'); await t.js("window.dispatchEvent(new MessageEvent('message',{data:'{\"event\":\"ended\"}',source:document.querySelector('iframe').contentWindow}))"); await t.click(q('.offer .main')); await t.check(`!${ask}&&/b=1&s=1&e=3&/.test(${src})`, 'ao acabar o episódio também');
    await t.js('back()'); await t.js("play({type:'tv',id:1396,title:'Breaking Bad',season:2,episode:1})"); await t.check(`!${ask}&&/b=1&s=2&e=1&/.test(${src})`, 'outra temporada também');
    await t.click(q('.pbar [title="Trocar player"]')); await t.check(`${opt(1)}.getAttribute('aria-selected')==='true'`, 'mostra o atual'); await t.click(opt(0)); await t.check(`!/b=1/.test(${src})&&/s=2&e=1&/.test(${src})`, 'troca sem mudar de episódio'); await t.shot('player-trocar');
    const lock = q('.pbar [title$="loquear mouse"]'); await t.click(lock); await t.check(`/^Desbloquear/.test(${lock}.title)&&getComputedStyle(document.querySelector('iframe')).pointerEvents==='none'`, 'bloquear mouse'); await t.shot('bloqueado');
    for (const [w, h] of [[1190, 700], [1000, 600], [500, 400]]) { await t.size(w, h); await sleep(100); await t.check(`(function(b){return b.scrollWidth<=b.clientWidth&&b.querySelector('.what').clientWidth>60})(${q('.pbar')})`, `barra cabe em ${w}x${h}`); }
    await t.size(1440, 860); await t.click(q('.pbar [title="Trocar player"]')); await t.click(opt(1)); await t.check(`/^Bloquear/.test(${lock}.title)`, 'trocar de player desbloqueia'); await t.click(q('.pbar [title="Trocar player"]')); await t.click(opt(0));
    await t.js('back()'); await t.js("play({type:'tv',id:1396,title:'Breaking Bad',season:2,episode:2})"); await t.check(`!${ask}&&!/b=1/.test(${src})`, 'a troca fica guardada'); await t.js('back()');
    await t.js("play({type:'tv',id:1399,title:'Game of Thrones',season:1,episode:1})"); await t.check(ask, 'outra série pergunta de novo'); await t.js(`${ask}.close()`); await t.wait(`!${ask}`, "a escolha fecha", 2000);
    await t.js("CONFIG.players.splice(0,1);play({type:'tv',id:1396,title:'Breaking Bad',season:2,episode:3})"); await t.check(`!${ask}&&/b=1/.test(${src})`, 'player removido: usa o que sobrou'); await t.js('back()');
    await t.js("CONFIG.players.forEach(function(p){p.movie='https://a.exemplo/{id}';p.tv=''});settings(false)"); await t.check(`${V}.querySelectorAll('.players .one').length===2`, 'os dois nos ajustes'); await t.click(q('.under .btn')); await t.check(`${V}.querySelectorAll('.players .one').length===3`, 'botão adiciona outro'); await t.shot('players');
    const last = `[].slice.call(${V}.querySelectorAll('.players .one:last-child input'))`;
    await t.js(`${last}[0].value='Novo';${last}[1].value='http://x.com';document.querySelector('.form').requestSubmit()`); await t.check(`/Novo/.test(${q('.bad')}.textContent)`, 'o erro diz qual player');
    await t.click(q('.players .one:last-child .top .link')); await t.check(`${V}.querySelectorAll('.players .one').length===2`, 'remover');
    await t.size(500, 700); await t.check(noSide, 'cabe na janela estreita');
  },
  async atualizar(t) {
    const b = "document.querySelector('.look')", has = async (o, re, what) => { await t.js(`novaVersao(${JSON.stringify(o)})`); await t.check(`${re}.test(${b}.textContent)`, what); };
    await t.click("document.querySelector('.right>.icon')"); await t.check(`/Procurar atualização/.test(${b}.textContent)`, 'botão no painel'); await t.click(b); await t.check('window.procurou===1', 'o clique procura');
    await has({ fase: 'procurando' }, '/Procurando/', 'procurando'); await t.click(b); await t.check('window.procurou===1', 'não procura duas vezes');
    await has({ fase: 'atual' }, '/mais nova/', 'já atualizado'); await has({ fase: 'erro' }, '/Não deu/', 'erro'); await has({ fase: 'baixando', versao: '9.9.9', pct: 40 }, '/9\\.9\\.9.*40%/', 'andamento'); await t.shot('atualizar');
    await has({ fase: 'pronta', versao: '9.9.9' }, '/Reiniciar e instalar a 9/', 'pronta'); await t.check("document.querySelector('.update')", 'aviso aparece'); await t.click(b); await t.check('window.reiniciou', 'instala');
  },
  async filme(t) {
    await t.js("detail('movie',557)"); await t.wait(`${q('.acts')}&&${V}.querySelectorAll('.face').length>5&&${q('.card.here')}`, 'detalhes, elenco e coleção'); await t.shot('filme');
    await t.click(q('.names .link')); await t.wait(`now().name==='pessoa'&&${V}.querySelectorAll('.grid .card:not(.ghost)').length>3`, 'direção abre a pessoa');
    await t.js('back()'); await t.click(q('.face')); await t.wait(`now().name==='pessoa'&&${q('.link')}&&${V}.querySelectorAll('.grid .card:not(.ghost)').length>5`, 'ator'); await t.shot('pessoa');
    await t.js('back()'); await t.js(`${V}.scrollTop=0`); await t.click(q('.btn.main'));
    await t.wait("now().name==='player'&&/id=557/.test(document.querySelector('iframe').src)", 'Assistir abre o player');
    await t.check("header.hidden", 'o player esconde a barra do app');
    for (const [w, h] of [[1920, 1080], [1000, 640], [420, 300]]) {
      await t.size(w, h); await sleep(120);
      await t.check(`(function(){var r=document.querySelector('iframe').getBoundingClientRect(),b=${q('.pbar')};return r.left===0&&r.width===innerWidth&&r.bottom===innerHeight&&b.scrollWidth<=b.clientWidth})()`, `player ocupa a janela em ${w}x${h}`);
    }
    await t.click(q('.pbar .icon')); await t.check("now().name==='detalhes'&&!document.querySelector('iframe')", 'Voltar sai do player');
    await t.check("Store.list('watching')[0].id===557", 'entra em Continue assistindo');
  },
  async serie(t) {
    await t.js(`detail('tv',1396)`);
    await t.wait(`${q('.btn.main')}&&/Assistir T1 E1/.test(${q('.btn.main')}.textContent)`, 'Assistir T1 E1'); 
    await t.choose(q('.tools .pick'), 'Temporada 2'); await t.wait(`/Assistir T2 E1/.test(${q('.btn.main')}.textContent)&&${V}.querySelectorAll('.eps .card:not(.ghost)').length===13`, 'temporada 2 carrega');
    await t.check(`/13 episódios/.test(${q('.state')}.textContent)&&/Marcar temporada como assistida/.test(${q('.tools .btn')}.textContent)`, 'estado inicial da temporada');
    await t.click(q('.tools .btn')); await t.check(`Store.seen(1396).length===13&&${q('.state.done')}&&/Desmarcar temporada/.test(${q('.tools .btn')}.textContent)&&${V}.querySelectorAll('.eps .seen').length===13`, 'marca a temporada inteira');
    await t.js(`${V}.scrollTop=330`); await t.shot('temporada');
    await t.click(q('.tools .pick')); await t.check("document.querySelectorAll('.menu .opt svg').length===1", 'o menu mostra qual temporada foi assistida'); await t.shot('dropdown'); await t.key('ArrowDown'); await t.key('Enter'); await t.wait(`/Temporada 3/.test(${q('.tools .pick')}.textContent)`, 'teclado também escolhe', 3000);
    await t.choose(q('.tools .pick'), 'Temporada 2'); await t.wait(q('.state.done'), 'volta à temporada marcada'); await t.click(q('.tools .btn')); await t.check('!Store.seen(1396).length', 'desmarca a temporada');
    await t.choose(q('.tools .pick'), 'Temporada 1'); await t.wait(`/Assistir T1 E1/.test(${q('.btn.main')}.textContent)`, 'temporada 1 de novo');
    await t.over(q('.eps .card:nth-child(2)')); await sleep(200); await t.click(q('.eps .card:nth-child(2) .corner'));
    await t.check(`Store.seen(1396).join()==='1:2'&&${q('.eps .card:nth-child(2)')}.classList.contains('seen')`, 'marca como assistido');
    await t.click(q('.eps .card:nth-child(2)')); await t.wait("now().name==='player'&&/s=1&e=2/.test(document.querySelector('iframe').src)", 'episódio abre');
    await t.wait(`!${q('.pbar [title="Próximo episódio"]')}.disabled`, 'próximo episódio disponível'); await t.click(q('.pbar [title=Episódios]')); await t.check(`!${q('.side')}.hidden&&/^2/.test(${q('.side .on')}.textContent)`, 'lista de episódios'); await t.shot('player');
    await t.choose(q('.side .pick'), 'Temporada 2'); await t.wait(`${V}.querySelectorAll('.side .ep').length===13&&/s=1&e=2/.test(document.querySelector('iframe').src)`, 'trocar a temporada na lista não interrompe o vídeo'); await t.choose(q('.side .pick'), 'Temporada 1');
    await t.js("window.fim=function(){window.dispatchEvent(new MessageEvent('message',{data:'{\"event\":\"ended\"}',source:document.querySelector('iframe').contentWindow}))};fim()");
    await t.check(`/Próximo episódio em/.test(${q('.offer')}.textContent)`, 'fim do episódio mostra a contagem');
    await t.click(q('.offer .main')); await t.check("/s=1&e=3/.test(document.querySelector('iframe').src)&&!document.querySelector('.offer')", 'vai para o episódio 3');
    await t.wait(`!${q('.pbar [title="Próximo episódio"]')}.disabled`, 'episódio 4 encontrado'); await t.js('fim()'); await t.wait("/s=1&e=4/.test(document.querySelector('iframe').src)", 'a contagem passa sozinha', 14000);
    await t.click(q('.pbar .icon')); await t.wait(`/Continuar T1 E4/.test(${q('.btn.main')}.textContent)`, 'detalhes acompanham o episódio');
    await t.click(tab('inicio')); await t.check(`/T1 · E4/.test(${q('.wide')}.textContent)`, 'Continue assistindo');
    await t.click(q('.wide')); await t.check("now().name==='player'&&/s=1&e=4/.test(document.querySelector('iframe').src)", 'um clique continua direto'); await t.js('back()');
    await t.over(q('.wide')); await t.click(q('.wide .corner')); await t.check(`!Store.list('watching').length&&now().name==='inicio'&&!${q('.wide')}`, 'remover');
  },
  async buscar(t) {
    await t.key('/'); await t.check("document.activeElement===document.querySelector('.search input')", 'atalho / leva à busca');
    await t.s('Input.insertText', { text: 'keanu reeves' }); await t.wait(`now().name==='busca'&&${q('h2')}&&${q('h2')}.textContent==='Pessoas'`, 'busca enquanto digita, com a pessoa antes'); await t.shot('busca');
    await t.check("!Store.searches().length", 'digitar sem abrir nada não guarda'); await t.key('Enter'); await t.check("Store.searches().join()==='keanu reeves'", 'Enter guarda');
    await t.key('Escape'); await t.check("!document.querySelector('.drop').hidden&&now().name==='busca'", 'Esc limpa e mostra as recentes');
    await t.click("document.querySelector('.drop .opt')"); await t.check("document.querySelector('.search input').value==='keanu reeves'", 'clicar em uma recente');
    await t.click(tab('explorar')); await t.wait(`now().name==='explorar'&&${V}.querySelectorAll('.card:not(.ghost)').length>13`, 'Explorar');
    await t.check("document.querySelector('.search input').value===''", 'o campo esvazia ao sair da busca'); await t.js('back()'); await t.check("document.querySelector('.search input').value==='keanu reeves'", 'e volta com ela'); await t.click(tab('explorar'));
    await t.choose(`${V}.querySelectorAll('.pick')[0]`, 'Animes');
    await t.click(`${V}.querySelectorAll('.pick')[1]`); await t.check("/Shounen/.test(document.querySelector('.menu').textContent)", 'gêneros de anime'); await t.key('Escape'); await t.check("!document.querySelector('.menu')&&now().name==='explorar'", 'Esc fecha só o menu');
    for (const [i, name] of [[1, 'gênero'], [2, 'época'], [3, 'ordem']]) {
      const text = await t.js(`(function(){var l={1:Catalog.GENRES.anime,2:Catalog.YEARS,3:Catalog.ORDERS}[${i}];return l[1][1]})()`);
      await t.choose(`${V}.querySelectorAll('.pick')[${i}]`, text); await t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>0||!${q('.note')}.hidden`, 'lista refeita por ' + name);
    }
    await t.choose(`${V}.querySelectorAll('.pick')[1]`, 'Todos'); await t.choose(`${V}.querySelectorAll('.pick')[2]`, await t.js('Catalog.YEARS[0][1]')); await t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>13`, 'filtro de animes'); await t.shot('explorar');
    const n = await t.js(`${V}.querySelectorAll('.card:not(.ghost)').length`); await t.js(`${V}.scrollTop=1e6`); await t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>${n}`, 'carrega mais ao descer');
  },
  async tamanhos(t) {
    await t.size(700, 700); await sleep(200); await t.check("document.getElementById('back').hidden&&document.querySelector('nav').getBoundingClientRect().top>=document.querySelector('.search').getBoundingClientRect().bottom-2", 'janela estreita: busca em cima, abas embaixo');
    for (const [w, h, name] of [[2560, 1440], [1000, 700, 'media'], [600, 800], [1500, 620, 'larga'], [900, 480], [1920, 1040, 'maximizada'], [420, 760, 'estreita']]) {
      await t.size(w, h); await sleep(250);
      for (const n of ['inicio', 'explorar']) { await t.js(`nav('${n}')`); await sleep(100); await t.check(noSide, `${n} sem sobra para o lado em ${w}x${h}`); }
      await t.js("nav('inicio')"); await sleep(1500); await t.js("(function(){var e=document.querySelector('.hero .in:not(.out)');window.antes=e.innerHTML;e.querySelector('h1').className='long';e.querySelector('h1').textContent='Homem-Aranha: Através do Aranhaverso e Muito Além';e.querySelector('p').textContent=Array(40).join('sinopse longa ')})()"); await t.check("(function(){var b=document.querySelector('.hero').getBoundingClientRect(),i=document.querySelector('.hero .in:not(.out)').getBoundingClientRect(),c=document.querySelector('.ctl').getBoundingClientRect(),a=document.querySelector('.hero .in:not(.out) .round').getBoundingClientRect();return i.top>=header.getBoundingClientRect().bottom-4&&c.bottom<=b.bottom&&c.right<=innerWidth&&(c.left>=a.right||c.top>=a.bottom)})()", `carrossel sem corte nem sobreposição em ${w}x${h}`); await t.js("document.querySelector('.hero .in:not(.out)').innerHTML=antes"); if (name) await t.shot(name);
      await t.js("detail('movie',557)"); await t.wait(q('.acts'), 'detalhes'); await sleep(200); await t.check(noSide, `detalhes sem sobra em ${w}x${h}`);
      await t.check(`[].every.call(document.querySelectorAll('nav button,.search,.right>.icon,#back:not([hidden])'),function(e){var r=e.getBoundingClientRect();return r.bottom<=header.getBoundingClientRect().bottom&&(r.right<=innerWidth||e.closest('nav'))})`, `barra cabe em ${w}x${h}`);
      if (name) await t.shot('filme-' + name);
      await t.js('back()');
    }
  },
  async continuar(t) {
    await t.js("[[1396,'Breaking Bad'],[1399,'Game of Thrones'],[66732,'Stranger Things']].forEach(function(x,i){Store.add('watching',{type:'tv',id:x[0],title:x[1],season:1,episode:2+i,minutes:50,played:900,poster_path:null})})");
    await t.js("Janela.set({previas:false});nav('filmes');nav('inicio')"); await t.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 300 }); await t.wait("document.querySelector('.hero .in:not(.out)')", 'destaque'); await sleep(1500);
    for (const [w, h, name] of [[1920, 1032, 'c-max'], [1156, 683, 'c-media'], [2560, 1400], [1500, 620], [1000, 560], [1400, 440], [1100, 380, 'c-baixa'], [860, 700], [900, 480], [700, 420], [420, 760, 'c-estreita'], [420, 520], [500, 400, 'c-mini'], [500, 360]]) {
      await t.size(w, h); await sleep(150); if (name) await t.shot(name);
      await t.js("(function(){var e=document.querySelector('.hero .in:not(.out)');e.querySelector('h1').className='long';e.querySelector('h1').textContent='Homem-Aranha: Através do Aranhaverso e Muito Além';e.querySelector('p').textContent=Array(40).join('sinopse longa ')})()");
      await t.size(w, h - 1); await sleep(80); await t.size(w, h); await sleep(150);
      const m = await t.js("(function(){var r=function(s){return document.querySelector(s).getBoundingClientRect()},s=r('.watching'),i=r('.hero .in:not(.out)');return {fim:Math.round(s.bottom),janela:innerHeight,topo:Math.round(i.top-header.getBoundingClientRect().bottom),texto:Math.round(s.top-r('.hero .in:not(.out) .acts').bottom),controles:Math.round(s.top-r('.ctl').bottom)}})()");
      t.n++; if (m.fim > m.janela || m.topo < -4 || m.texto < 4 || m.controles < 0) t.fails.push(`Continue assistindo não encaixa em ${w}x${h}: ${JSON.stringify(m)}`);
    }
  },
  async destaque(t) {
    const H = "document.querySelector('.hero .in:not(.out) h1')", name = () => t.js(H + '.textContent'), first = new Set(), one = async what => { await sleep(450); t.n++; const n = await t.js("document.querySelectorAll('.hero .in').length+'/'+document.querySelectorAll('.film iframe').length"); if (!/^1\/[01]$/.test(n)) t.fails.push(what + ': textos/vídeos ' + n); };
    for (let i = 0; i < 3; i++) {
      if (i) { await t.s('Page.reload'); await sleep(300); }
      await t.wait("typeof stack!=='undefined'&&stack.length&&" + H, 'destaque'); first.add(await name());
    }
    t.n++; if (first.size < 3) t.fails.push('o destaque repetiu: ' + [...first]);
    await t.js("Previa.key=function(){return 'abcdefghijk'}"); // nem todo título em alta tem vídeo
    await t.js(`Previa.url='${fake.replace('player-falso.html', '')}falso-'`);
    await t.check("document.querySelectorAll('.dots button').length===6&&document.querySelector('.hero .meta').children.length>=4&&document.querySelectorAll('.hero .acts button').length===3", 'dados e botões');
    let a = await name(); await t.click("document.querySelector('.ctl [title=Próximo]')"); await t.wait(`${H}.textContent!==${JSON.stringify(a)}`, 'seta avança', 3000);
    a = await name(); await t.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1000, y: 200 }); await t.key('ArrowLeft'); await t.wait(`${H}.textContent!==${JSON.stringify(a)}`, 'teclado volta', 3000);
    await t.click("document.querySelector('.dots button:nth-child(4)')"); await t.wait("document.querySelector('.dots button:nth-child(4)').getAttribute('aria-current')==='true'", 'indicador', 2000);
    for (let i = 0; i < 5; i++) { await t.key('ArrowRight'); await sleep(60); } await sleep(1300); await one('cliques rápidos não acumulam');
    await t.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1000, y: 200 });
    await t.check("!document.querySelector('.film iframe.ok')", 'o vídeo não aparece logo de cara');
    await t.wait("document.querySelector('.hero.playing .film iframe.ok')", 'prévia começa sozinha', 9000) || t.fails.push(await t.js("JSON.stringify([Previa.on,Previa.failed,innerWidth,document.querySelector('.hero h1').textContent,[].map.call(document.querySelectorAll('.film iframe'),function(f){return f.src.replace(/.*\\//,'')})])")); await sleep(1500); await t.shot('previa'); await t.check("!document.querySelector('.ctl .icon').hidden&&document.querySelector('.ctl .icon').title==='Ligar o som'", 'começa sem som');
    await t.key('ArrowRight'); await sleep(700); await t.check("!document.querySelector('.film iframe.ok')&&!document.querySelector('.hero.playing')&&document.querySelectorAll('.film iframe').length===1", 'trocar de título interrompe a prévia');
    await t.wait("document.querySelector('.hero.playing')", 'prévia do seguinte', 9000); await t.js(`${V}.scrollTop=700`); await sleep(800); await t.check("!document.querySelector('.film iframe')", 'rolar a página interrompe a prévia'); await t.js(`${V}.scrollTop=0`);
    a = await name(); await t.click("document.querySelector('.hero .in:not(.out) .acts button:nth-child(2)')"); await t.check(`now().name==='detalhes'`, 'Ver detalhes'); await sleep(5200); await t.check("!document.querySelector('.film iframe')", 'nada toca em outra tela');
    await t.js('back()'); await t.wait(`${H}.textContent!==${JSON.stringify(a)}`, 'ao voltar, outro destaque', 3000); await sleep(500);
    await t.click("document.querySelector('.hero .in:not(.out) .round')"); await t.check("Store.list('favorites').length===1&&document.querySelector('.hero .in:not(.out) .round.on')", 'favoritar no destaque');
    await t.click("document.querySelector('.right>.icon')"); await t.check("document.querySelector('.panel')", 'painel da janela'); await t.shot('painel'); await t.click("document.querySelector('.check input')"); await t.check('!Previa.on', 'prévias desligadas');
    await t.size(420, 700); await sleep(200); await t.check("(function(){var r=document.querySelector('.panel').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()", 'painel cabe na janela estreita');
    await t.js('closePopup();novaVersao({fase:"pronta",versao:"9.9.9"})'); await t.check("(function(){var r=document.querySelector('.update').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()", 'aviso de versão nova cabe'); await t.click("document.querySelector('.update .main')"); await t.check('window.reiniciou', 'Reiniciar pede a atualização');
  },
  async cache(t) {
    await t.js("nav('filmes')"); await t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>100`, 'Filmes carregado'); await sleep(600);
    await t.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await t.s('Page.reload'); await sleep(300); const t0 = Date.now();
    await t.wait("typeof stack!=='undefined'&&stack.length===1&&document.querySelectorAll('.card:not(.ghost)').length>60", 'reabre sem internet, pelo cache', 4000); t.note = `reabrir pelo cache: ${Date.now() - t0 + 300} ms`;
    await t.js("nav('filmes')"); await t.wait(`${V}.querySelectorAll('.card:not(.ghost)').length>100`, 'Filmes também', 3000);
    await t.js("detail('movie',1)"); await t.wait(`/Sem conexão/.test(${V}.textContent)`, 'o que não está no cache avisa', 5000);
  }
};

(async () => {
  const started = Date.now(), names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(cenarios);
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--mute-audio', '--allow-file-access-from-files', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  ws = new WebSocket(await new Promise(ok => { let b = ''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); }));
  await new Promise(ok => { ws.onopen = ok; });
  ws.onmessage = e => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else listeners.forEach(l => l(m)); };
  setTimeout(() => { console.log('Passou de 75 s; interrompido.'); proc.kill(); process.exit(1); }, 75000).unref();
  let bad = 0;
  await Promise.all(names.map(async n => {
    let t;
    try { t = await page(1440, 860); await cenarios[n](t); } catch (e) { (t ||= { fails: [], errors: [], n: 0 }).fails.push('parou: ' + e.message.slice(0, 300)); }
    bad += t.fails.length + t.errors.length;
    console.log(`${t.fails.length + t.errors.length ? 'FALHOU' : 'ok    '} ${n} (${t.n} verificações)${t.note ? ' ' + t.note : ''}` + [...t.fails, ...t.errors.map(e => 'erro JS: ' + e)].map(f => '\n   - ' + f).join(''));
  }));
  console.log(`${Math.round((Date.now() - started) / 1000)} s`);
  proc.on('exit', () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} process.exit(bad ? 1 : 0); });
  await send('Browser.close').catch(() => {});
})();
