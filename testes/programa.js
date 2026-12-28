// Testa o programa em Electron com dados descartáveis. Uso: node testes/programa.js [caminho do .exe instalado]
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.join(__dirname, '..'), exe = process.argv[2] || require('electron'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogo-app-'));
const secret = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA, 'Meu Catalogo', 'config.json'), 'utf8')); // a chave já cadastrada neste computador
if (secret.players) secret.movie = (secret.players.find(p => p.movie) || {}).movie || ''; // no formato antigo havia um player só
secret.movie = secret.movie || 'https://padrao.exemplo/outro/{id}';
const bad = [], T0 = Date.now(); let total = 0, proc;
async function start() {
  try { fs.unlinkSync(path.join(data, 'DevToolsActivePort')); } catch {}
  const port = 9300 + Math.floor(Math.random() * 500);
  proc = spawn(exe, [...(process.argv[2] ? [] : [root]), '--remote-debugging-port=' + port, '--mute-audio', '--disable-features=CalculateNativeWinOcclusion'], { stdio: 'ignore', env: { ...process.env, CATALOGO_DADOS: data, CATALOGO_BACKUP: path.join(data, 'copia.json') } });
  let t; for (let i = 0; i < 100 && !t; i++) { await sleep(150); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && /index\.html/.test(x.url)); } catch {} }
  if (!t) throw new Error('o programa não abriu');
  const ws = new WebSocket(t.webSocketDebuggerUrl), w = new Map(); let n = 0;
  await new Promise(r => { ws.onopen = r; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) w.get(m.id)(m.result || {}); else if (m.method === 'Runtime.exceptionThrown') bad.push('erro JS: ' + m.params.exceptionDetails.exception?.description); };
  const s = (method, params = {}) => new Promise(r => { w.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async x => { const r = await s('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) bad.push(x.slice(0, 80) + ': ' + r.exceptionDetails.exception?.description); return r.result?.value; };
  await s('Runtime.enable');
  return { s, js, port,
    until: async (x, what, ms = 12000) => { total++; for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await js(`(function(){try{return !!(${x})}catch(e){return false}})()`)) return process.env.PASSOS && console.log(((Date.now() - T0) / 1000).toFixed(1), what); bad.push(what); },
    shot: async f => { const p = await Promise.race([s('Page.captureScreenshot', { format: 'png' }), sleep(4000)]); if (p && p.data) fs.writeFileSync(path.join(__dirname, f + '.png'), Buffer.from(p.data, 'base64')); }, // janela coberta por outra não fotografa
    close: async () => { const end = new Promise(r => proc.on('exit', r)); js('window.close()'); await Promise.race([end, sleep(4000)]); } };
}
(async () => {
  setTimeout(() => { console.log('Passou de 75 s; interrompido.', bad); proc.kill(); process.exit(1); }, 75000).unref();
  fs.writeFileSync(path.join(data, 'importar.json'), JSON.stringify({ favorites: JSON.stringify([{ type: 'movie', id: 557, title: 'Homem-Aranha', poster_path: null }]) }));
  fs.writeFileSync(path.join(data, 'padrao.json'), JSON.stringify({ movie: 'https://padrao.exemplo/f/{id}', tv: 'https://padrao.exemplo/s/{id}/{season}/{episode}' }));
  let a = await start();
  await a.until("document.querySelectorAll('.field input')[1].value==='https://padrao.exemplo/f/{id}'", 'player padrão já preenchido');
  await a.until("now().name==='ajustes'&&document.querySelectorAll('.field input').length===3", 'primeira abertura pede a chave'); await sleep(400); await a.shot('programa-inicio');
  await a.until("Store.list('favorites').length===1", 'favoritos importados');
  const fill = async (t, m, v) => a.js(`(function(){var i=document.querySelectorAll('.field input'),v=${JSON.stringify([t, m, v])};i.forEach(function(e,k){e.value=v[k]});document.querySelector('.form').requestSubmit()})()`);
  await fill('errada', '', ''); await a.until("/não reconheceu/.test(document.querySelector('.bad').textContent)", 'chave errada avisa');
  await fill(secret.token, 'http://x.com', ''); await a.until("/https/.test(document.querySelector('.bad').textContent)", 'endereço inválido avisa');
  await fill(secret.token, secret.movie, ''); await a.until("typeof stack!=='undefined'&&now().name==='inicio'&&document.querySelector('.hero .in')&&document.querySelectorAll('.card:not(.ghost)').length>20", 'chave certa abre o Início', 20000);
  await a.until("typeof require==='undefined'&&!('process' in window)", 'telas sem acesso ao computador');
  await a.js("document.querySelector('.right>.icon').click();[].find.call(document.querySelectorAll('.panel button'),function(b){return b.textContent==='Pequena'}).click()"); await a.until("Math.abs(outerWidth-windowSize('padrao',50)[0])<4", 'tamanho escolhido');
  await a.js('closePopup()'); await a.js("window.ouvi=[];addEventListener('message',function(e){if(typeof e.data==='string'&&/^(playing|error|ended)/.test(e.data))ouvi.push(e.data)})");
  total++; let ok = false; const tries = [];
  for (let k = 0; k < 3 && !ok; k++) { // um título pode não ter trailer que toque; o normal é seguir para o próximo
    for (let i = 0; i < 100 && !ok; i++) { ok = await a.js("!!document.querySelector('.hero.playing')"); await sleep(120); }
    if (!ok) { tries.push(await a.js("document.querySelector('.hero .in:not(.out) h1').textContent+' '+ouvi+' falhas '+Previa.failed+' quadros '+document.querySelectorAll('.film iframe').length+' foco '+document.hasFocus()+' oculto '+document.hidden")); await a.js("document.querySelector('.ctl [title=Próximo]').click()"); }
  }
  if (!ok) bad.push('trailer real não tocou'); if (tries.length) console.log('trailer, tentativas:', tries.join(' | ')); await sleep(1500); await a.shot('programa-trailer');
  await a.until(`CONFIG.players.length===1&&CONFIG.players[0].movie===${JSON.stringify(secret.movie)}&&CONFIG.players[0].tv===''`, 'vale o que foi salvo');
  await a.js("settings(false)"); await a.js("[].find.call(document.querySelectorAll('.form .link'),function(b){return /padrão/.test(b.textContent)}).click()"); await a.until("document.querySelectorAll('.field input')[1].value==='https://padrao.exemplo/f/{id}'", 'voltar ao padrão'); await a.js('back()');
  await a.js("play({type:'movie',id:557,title:'Homem-Aranha',minutes:121})"); await a.until("now().name==='player'", 'player abre'); await sleep(6000); await a.shot('programa-player');
  await a.js("back();detail('movie',27205)"); await a.until("[].some.call(now().el.querySelectorAll('.btn'),function(b){return b.textContent==='Trailer'})", 'página do título');
  await a.js("window.trailer='';addEventListener('message',function(e){if(/^trailer-/.test(e.data))trailer=e.data});[].find.call(now().el.querySelectorAll('.btn'),function(b){return b.textContent==='Trailer'}).click()"); await a.until("trailer==='trailer-tocando'", 'trailer toca dentro do app', 15000); await sleep(1500); await a.shot('programa-trailer-app'); await a.js("document.querySelector('.cinema').close()");
  await a.js("settings(false);[].find.call(now().el.querySelectorAll('button'),function(b){return /Baixar backup/.test(b.textContent)}).click()"); await a.until("document.querySelector('.toast')&&/Backup salvo/.test(document.querySelector('.toast').textContent)", 'backup vai para o arquivo');
  await a.js("Store.save('favorites',[]);[].find.call(now().el.querySelectorAll('button'),function(b){return /Importar backup/.test(b.textContent)}).click()"); await sleep(1200); await a.until("typeof stack!=='undefined'&&now().name==='inicio'&&Store.list('favorites').length===1", 'importar traz de volta');
  await a.js("play({type:'movie',id:557,title:'Homem-Aranha',minutes:121})"); await sleep(500);
  await a.js("window.open('https://example.com')"); await a.js("location.href='https://example.com'"); await sleep(800);
  total++; const pages = (await (await fetch(`http://127.0.0.1:${a.port}/json`)).json()).filter(x => x.type === 'page'); if (pages.length !== 1 || !/index\.html/.test(pages[0].url)) bad.push('abriu janela ou página de fora');
  await a.js('toggleFull()'); await a.until('innerHeight===screen.height', 'vídeo em tela cheia'); await a.js('toggleFull()'); await sleep(1200);
  const size = await a.js('outerWidth'); await a.close();
  a = await start(); await a.until("typeof stack!=='undefined'&&now().name==='inicio'&&Store.list('favorites').length===1&&Store.list('watching').length===1", 'reabre com chave, favoritos e andamento'); await a.until(`Math.abs(outerWidth-${size})<4`, 'reabre no mesmo tamanho, ' + size + ' -> ' + await a.js('outerWidth') + ' ' + fs.readFileSync(path.join(data, 'janela.json'), 'utf8').replace(/\s+/g, '')); await a.close();
  console.log(`${bad.length ? 'FALHOU' : 'ok    '} programa (${total} verificações)` + bad.map(b => '\n   - ' + b).join(''));
  await sleep(500); try { fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  process.exit(bad.length ? 1 : 0);
})();
