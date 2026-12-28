// Janela, configuração e página da prévia. As telas ficam em pc/.
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, screen, session } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http'), { pathToFileURL } = require('url');
const pages = path.join(__dirname, '..', 'pc'), home = pathToFileURL(path.join(pages, 'index.html')).href;
app.setName('FlixAll'); // o app já se chamou Meu Catálogo: a pasta de dados, o appId e o .exe mantêm o nome antigo, para a atualização não perder nada
app.setPath('userData', process.env.CATALOGO_DADOS || path.join(app.getPath('appData'), 'Meu Catalogo'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disk-cache-size', String(1 << 30));

const file = name => path.join(app.getPath('userData'), name);
const read = (name, other) => { try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return other; } };
const write = (name, data) => { fs.writeFileSync(file(name) + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file(name) + '.tmp', file(name)); };
/** Só o que a tela de ajustes conhece, e só endereços https. Antes havia um player só, em movie e tv. */
function clean(c) {
  c = c || {};
  const text = v => String(v || '').trim().slice(0, 2000), link = v => /^https:\/\//i.test(text(v)) ? text(v) : '', ids = new Set();
  const list = Array.isArray(c.players) ? c.players : [{ id: 'p1', movie: c.movie, tv: c.tv }];
  const players = list.slice(0, 20).map((p, i) => ({ id: /^[\w-]{1,20}$/.test((p || {}).id) ? p.id : 'p' + (i + 1), nome: text((p || {}).nome).slice(0, 40) || 'Player ' + (i + 1), movie: link((p || {}).movie), tv: link((p || {}).tv) }))
    .filter(p => (p.movie || p.tv) && !ids.has(p.id) && ids.add(p.id));
  return { token: text(c.token), players };
}

/** Player padrão deste computador (padrao.json, na pasta de dados; não vai no instalador): vale quando não há nenhum cadastrado. */
function config() {
  const old = read('config.json', {}), c = clean(old), base = clean(read('padrao.json', {})).players[0] || { movie: '', tv: '' };
  if (!c.players.length && (base.movie || base.tv)) c.players = [base];
  else if (!Array.isArray(old.players)) for (const p of c.players) { p.movie ||= base.movie; p.tv ||= base.tv; } // no formato antigo, o campo vazio usava o padrão
  return { ...c, padrao: { movie: base.movie, tv: base.tv } };
}

let win, video, preview = '';
/** Uma tela cheia só, a da janela: vale igual para o botão do app, o do player, Esc e F11. */
function full(on) {
  if (!win || win.isDestroyed()) return;
  if (win.isFullScreen() !== on) win.setFullScreen(on);
  if (!on && video && !video.isDestroyed()) video.executeJavaScript('document.fullscreenElement && document.exitFullscreen(), 0').catch(() => {});
}
function open() {
  const area = screen.getPrimaryDisplay().workArea, old = read('janela.json', null);
  const w = Math.round(Math.min(area.width, area.height * 1.6) * .75), size = { width: w, height: Math.round(w / 1.6) };
  // a posição só vale se ainda houver um monitor ali
  const seen = old && screen.getAllDisplays().some(d => old.x < d.bounds.x + d.bounds.width - 80 && old.x + old.width > d.bounds.x + 80 && old.y >= d.bounds.y - 10 && old.y < d.bounds.y + d.bounds.height - 80);
  win = new BrowserWindow({
    ...(seen ? { x: old.x, y: old.y, width: old.width, height: old.height } : size), minWidth: 500, minHeight: 400, show: false, backgroundColor: '#101014', title: 'FlixAll',
    icon: path.join(__dirname, '..', 'recursos', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: true }
  });
  if (old && old.max) win.maximize();
  for (const [what, on] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(what, () => win.webContents.send('tela-cheia', on));
  win.once('ready-to-show', () => win.show());
  let timer;
  const keep = () => { if (!win.isDestroyed() && !win.isFullScreen() && !win.isMinimized()) write('janela.json', { ...win.getNormalBounds(), max: win.isMaximized() }); };
  for (const what of ['resize', 'move', 'maximize', 'unmaximize']) win.on(what, () => { clearTimeout(timer); timer = setTimeout(keep, 400); });
  win.on('close', () => { clearTimeout(timer); keep(); });
  // o player pode tentar abrir anúncios ou trocar a página: só o trailer do YouTube sai, para o navegador da pessoa
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (url.split('#')[0] !== home) ev.preventDefault(); });
  win.webContents.on('frame-created', (ev, { frame }) => { if (frame) frame.on('dom-ready', () => tidy(frame)); });
  // o player roda em uma <webview>: só endereços https, sem acesso ao programa e sem abrir janelas
  win.webContents.on('will-attach-webview', (ev, prefs, params) => {
    prefs.preload = path.join(__dirname, 'aviso.js');
    prefs.nodeIntegration = false;
    prefs.contextIsolation = prefs.sandbox = true;
    if (!/^https:\/\//i.test(params.src)) ev.preventDefault();
  });
  win.webContents.on('did-attach-webview', (ev, guest) => {
    video = guest;
    guest.on('enter-html-full-screen', () => { if (guest === video) full(true); });
    guest.on('leave-html-full-screen', () => { if (guest === video) full(false); });
    guest.setWindowOpenHandler(() => ({ action: 'deny' }));
    guest.on('before-input-event', (e, key) => { // com o foco no vídeo, as teclas não chegam às telas
      if (key.type !== 'keyDown' || key.isAutoRepeat || !['F11', 'Escape'].includes(key.key)) return;
      if (key.key === 'F11') { e.preventDefault(); full(!win.isFullScreen()); } else if (win.isFullScreen()) full(false);
    });
  });
  win.loadURL(home);
}
/** Na prévia, esconde o botão do centro e o sombreado que o YouTube deixa por uns 4 s (ampliado, o sombreado mostra uma linha escura), e avisa a trailer.html que não precisa esperar por ele. */
function tidy(frame) {
  if (!preview || !frame.parent || !frame.parent.url.startsWith(preview + 'trailer.html?') || !frame.url.startsWith('https://www.youtube-nocookie.com/embed/')) return;
  frame.executeJavaScript(`{
    const css = new CSSStyleSheet(), part = '.player-controls-middle';
    css.replaceSync(part + ',.player-controls-background{display:none!important}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
    let left = 200;
    const look = setInterval(() => {
      const e = document.querySelector(part);
      if (e && getComputedStyle(e).display === 'none') parent.postMessage('limpo', ${JSON.stringify(preview.slice(0, -1))});
      if (e || !--left) clearInterval(look);
    }, 50);
  }`).catch(() => {}); // o quadro já saiu
}
function external(url) { if (/^https:\/\/www\.(youtube\.com\/watch\?|themoviedb\.org\/)/.test(url)) shell.openExternal(url); }

const ours = ev => win && ev.sender === win.webContents && ev.senderFrame === win.webContents.mainFrame;
ipcMain.on('inicio', ev => { ev.returnValue = ours(ev) ? { config: config(), versao: app.getVersion(), preview, dados: read('importar.json', null) } : null; });
ipcMain.on('importado', ev => { if (ours(ev)) try { fs.renameSync(file('importar.json'), file('importado.json')); } catch { /* já foi */ } });
ipcMain.handle('config', (ev, c) => { if (!ours(ev)) return null; write('config.json', clean(c)); return true; });
/* Backup: a pessoa escolhe o arquivo; as telas só recebem o conteúdo. CATALOGO_BACKUP: arquivo fixo, para os testes. */
const KINDS = [{ name: 'Backup do FlixAll', extensions: ['json'] }];
ipcMain.handle('salvar-backup', async (ev, text) => {
  if (!ours(ev) || typeof text !== 'string') return '';
  const d = new Date(), two = n => String(n).padStart(2, '0'), name = `FlixAll backup ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
  const to = process.env.CATALOGO_BACKUP || (await dialog.showSaveDialog(win, { title: 'Salvar backup', defaultPath: path.join(app.getPath('documents'), name), filters: KINDS })).filePath;
  if (!to) return '';
  try { fs.writeFileSync(to, text); return 'ok'; } catch { return 'erro'; }
});
ipcMain.handle('abrir-backup', async ev => {
  if (!ours(ev)) return null;
  const from = process.env.CATALOGO_BACKUP || ((await dialog.showOpenDialog(win, { title: 'Importar backup', properties: ['openFile'], filters: KINDS })).filePaths || [])[0];
  if (!from) return null;
  try { return fs.statSync(from).size > 20e6 ? '' : fs.readFileSync(from, 'utf8'); } catch { return ''; }
});
ipcMain.on('tela-cheia', (ev, on) => { if (ours(ev)) full(!!on); });
ipcMain.on('tamanho', (ev, w, h) => {
  if (!ours(ev) || !(w > 0 && h > 0)) return;
  if (win.isMaximized()) win.unmaximize();
  win.setSize(Math.round(w), Math.round(h));
  win.center();
});

/** Baixa a versão nova em segundo plano. Ela entra ao fechar o app, ou na hora se a pessoa pedir. */
function updates() {
  let state = { fase: '' }, asked = false, look = () => tell({ fase: 'dev' });
  function tell(o) { state = o; if (win && !win.isDestroyed()) win.webContents.send('atualizacao', o); }
  ipcMain.on('procurar', ev => { if (ours(ev)) { asked = true; look(); } });
  if (!app.isPackaged || process.env.CATALOGO_DADOS && !process.env.CATALOGO_ATUALIZAR) return; // nem no desenvolvimento nem nos testes, a não ser que peçam
  const { autoUpdater } = require('electron-updater');
  const busy = () => ['procurando', 'baixando', 'pronta'].includes(state.fase);
  const failed = () => { if (state.fase !== 'pronta') tell({ fase: asked ? 'erro' : '' }); }; // sem internet ou GitHub fora do ar: só avisa quem pediu
  autoUpdater.on('error', failed);
  autoUpdater.on('update-not-available', () => tell({ fase: 'atual' }));
  autoUpdater.on('update-available', i => tell({ fase: 'baixando', versao: i.version, pct: 0 }));
  autoUpdater.on('download-progress', p => { if (state.fase === 'baixando') tell({ ...state, pct: Math.floor(p.percent) }); });
  autoUpdater.on('update-downloaded', i => tell({ fase: 'pronta', versao: i.version }));
  ipcMain.on('atualizar', ev => { if (ours(ev) && state.fase === 'pronta') autoUpdater.quitAndInstall(true, true); });
  look = () => {
    if (busy()) return tell(state);
    tell({ fase: 'procurando' });
    autoUpdater.checkForUpdates().catch(failed);
  };
  const alone = () => { if (!busy()) { asked = false; look(); } };
  setTimeout(alone, 5000);
  setInterval(alone, 3 * 60 * 60 * 1000);
}

/** O YouTube não toca em arquivo local; a prévia sai deste endereço, visível só neste computador. */
function serve() {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      const name = (/^\/(trailer|video)\.html\?/.exec(req.url) || [])[1], good = req.method === 'GET' && name;
      res.writeHead(good ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(good ? fs.readFileSync(path.join(pages, name + '.html')) : '');
    });
    s.on('error', () => ok(''));
    s.listen(0, '127.0.0.1', () => ok(`http://localhost:${s.address().port}/`));
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    Menu.setApplicationMenu(null);
    app.setAppUserModelId('br.pessoal.catalogo.pc');
    // identifica-se como o Chrome que é por dentro: há players que não conhecem "Electron"
    const agent = session.defaultSession.getUserAgent().replace(/ (?:Electron|catalogo-pc|FlixAll|Meu\S*(?: Cat\S*)?)\/\S+/g, '');
    session.defaultSession.setUserAgent(agent);
    session.defaultSession.setPermissionRequestHandler((w, what, ok) => ok(what === 'fullscreen'));
    preview = await serve();
    open();
    updates();
  });
}
