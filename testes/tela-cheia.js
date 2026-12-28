// Tela cheia no programa de verdade, com um player de mentira dentro de um quadro de outro site.
// Uso: node_modules\electron\dist\electron.exe testes\tela-cheia.js [max] (abre em tela cheia por alguns segundos)
const { app, session, net } = require('electron'), fs = require('fs'), os = require('os'), path = require('path'), sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogo-app-')), result = path.join(__dirname, 'tela-cheia.txt');
process.env.CATALOGO_DADOS = dir;
const { token } = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA, 'Meu Catalogo', 'config.json'), 'utf8'));
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ token, players: [{ id: 'a', nome: 'a', movie: 'https://a.exemplo/?{id}', tv: 'https://a.exemplo/?{id}-{season}-{episode}' }] }));
const big = process.argv.includes('max'); // começa com a janela maximizada
if (big) fs.writeFileSync(path.join(dir, 'janela.json'), JSON.stringify({ x: 100, y: 100, width: 1200, height: 750, max: true }));
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // com outra janela por cima, o Chromium congelaria a página e o teste mediria tamanhos antigos
let good = 0, bad = 0, guest;
fs.writeFileSync(result, '');
const log = t => fs.appendFileSync(result, t + '\n'), end = () => { log(`${bad ? 'FALHOU' : 'ok    '} tela cheia (${good} de ${good + bad})`); app.exit(bad ? 1 : 0); };
setTimeout(() => { bad++; log('   - demorou demais'); end(); }, 50000);
const pages = {
  'a.exemplo': '<body style="margin:0"><iframe allow="fullscreen *" style="border:0;width:100vw;height:100vh;display:block" src="https://b.exemplo/"></iframe>',
  'b.exemplo': '<body style="margin:0"><div id="p" style="width:100vw;height:100vh;background:#363" onmousemove="window.n=(window.n||0)+1" onclick="window.c=(window.c||0)+1"><button id="b" onclick="document.fullscreenElement?document.exitFullscreen():p.requestFullscreen()">x</button></div>'
};
app.whenReady().then(() => session.defaultSession.protocol.handle('https', r => {
  const page = pages[new URL(r.url).host];
  return page ? new Response(page, { headers: { 'content-type': 'text/html' } }) : net.fetch(r, { bypassCustomProtocolHandlers: true });
}));
app.on('web-contents-created', (ev, c) => { if (c.getType() === 'webview') guest = c; });
app.on('browser-window-created', (ev, win) => win.webContents.once('did-finish-load', async () => {
  const js = x => win.webContents.executeJavaScript(x, true), inside = x => guest.mainFrame.frames[0].executeJavaScript(x, true);
  const key = async (w, keyCode) => { for (const type of ['keyDown', 'keyUp']) w.sendInputEvent({ type, keyCode }); await sleep(900); };
  const site = async () => { await inside('b.click()'); await sleep(900); }, ours = async () => { await js("document.querySelector('.pbar .full').click()"); await sleep(900); };
  const check = async (full, what) => {
    const [cls, bar, top, w, h, sw, sh, name] = JSON.parse(await js("(function(){var r=document.querySelector('webview').getBoundingClientRect();return JSON.stringify([document.documentElement.classList.contains('fs'),document.querySelector('.pbar').getBoundingClientRect().bottom,r.top,r.width,r.height,screen.width,screen.height,now().name])})()"));
    const inner = await inside('[innerWidth,innerHeight].join()'), html = await inside('!!document.fullscreenElement');
    const ok = name === 'player' && win.isFullScreen() === full && cls === full && (full ? bar <= 0 && top === 0 && w === sw && h === sh && inner === `${sw},${sh}` : bar > 0 && Math.abs(top - bar) < 1 && !html);
    if (ok) good++; else { bad++; log('   - ' + what + ' ' + JSON.stringify([win.isFullScreen(), cls, bar, top, w, h, inner, html, name])); }
  };
  try {
    await sleep(2000);
    await js("play({type:'tv',id:1396,title:'a',season:1,episode:1});0"); await sleep(2000); await check(false, 'começa em janela');
    await site(); await check(true, 'botão do player cobre a tela'); await site(); await check(false, 'botão do player sai');
    await site(); await key(guest, 'Escape'); await check(false, 'Esc no vídeo sai');
    await ours(); await check(true, 'botão do app cobre a tela'); await ours(); await check(false, 'botão do app sai');
    await site(); await ours(); await check(false, 'entrou pelo player, sai pelo app');
    await ours(); await site(); await check(true, 'entrou pelo app e depois pelo player'); await key(win.webContents, 'Escape'); await check(false, 'Esc no app sai dos dois');
    await key(guest, 'F11'); await check(true, 'F11 entra'); await key(guest, 'F11'); await check(false, 'F11 sai');
    await site(); await key(win.webContents, 'F11'); await check(false, 'F11 no app sai');
    for (const enter of [site, ours]) { await enter(); await js("document.querySelector('.pbar [title=\"Próximo episódio\"]').click()"); await sleep(2200); await check(true, 'o próximo episódio continua em tela cheia, ' + (enter === site ? 'pelo player' : 'pelo app')); await ours(); await check(false, 'e ainda dá para sair'); }
    // mouse de verdade, pelo caminho que o do sistema faz
    win.webContents.debugger.attach();
    const mouse = async (type, x, y, more) => { await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type, x, y, ...more }); await sleep(60); };
    const pass = async () => { await inside('window.n=window.c=0'); for (let i = 0; i < 6; i++) await mouse('mouseMoved', 300 + i * 30, 300 + i * 10); for (const t of ['mousePressed', 'mouseReleased']) await mouse(t, 450, 350, { button: 'left', clickCount: 1 }); await sleep(250); return JSON.parse(await inside('JSON.stringify([n,c])')); };
    const test = (ok, what, more) => { if (ok) good++; else { bad++; log('   - ' + what + ' ' + JSON.stringify(more)); } };
    const press = async () => { // clica no botão da barra com o mouse; em tela cheia, encosta no topo antes
      await mouse('mouseMoved', 400, 3); await sleep(500);
      const [x, y] = await js("(function(){var r=document.querySelector('.pbar [title$=\"loquear mouse\"]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
      await mouse('mouseMoved', x, y); for (const t of ['mousePressed', 'mouseReleased']) await mouse(t, x, y, { button: 'left', clickCount: 1 }); await sleep(300);
    };
    for (const enter of [null, ours]) {
      const where = enter ? 'em tela cheia' : 'em janela';
      if (enter) await enter();
      let r = await pass(); test(r[0] > 0 && r[1] === 1, 'o player percebe o mouse ' + where, r);
      await press(); r = await pass(); test(!r[0] && !r[1], 'bloqueado, não percebe ' + where, r);
      test(await js("document.querySelectorAll('.toast').length===1&&getComputedStyle(document.querySelector('.stage')).cursor==='none'"), 'clicar avisa e o cursor some ' + where);
      if (enter) { await sleep(400); test(await js("document.querySelector('.pbar').getBoundingClientRect().bottom<=0"), 'a barra some de novo'); }
      await js("document.querySelector('.pbar [title=\"Próximo episódio\"]').click()"); await sleep(1800); r = await pass(); test(!r[0] && !r[1], 'o próximo episódio continua bloqueado ' + where, r);
      await press(); r = await pass(); test(r[0] > 0 && r[1] === 1, 'desbloqueia ' + where, r);
      if (enter) await enter();
    }
    await site(); await js('back()'); await sleep(1200);
    if (!win.isFullScreen() && !(await js("document.documentElement.classList.contains('fs')"))) good++; else { bad++; log('   - Voltar sai da tela cheia'); }
    if (win.isMaximized() === big) good++; else { bad++; log('   - a janela volta como estava'); }
  } catch (e) { bad++; log('   - ' + e.stack); }
  end();
}));
require('../electron/main.js');
