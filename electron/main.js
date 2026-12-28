// Janela, configuração e página da prévia. As telas ficam em pc/.
const { app, BrowserWindow, Menu, ipcMain, shell, screen, session } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http'), { pathToFileURL } = require('url');
const pages = path.join(__dirname, '..', 'pc'), home = pathToFileURL(path.join(pages, 'index.html')).href;
app.setName('Meu Catálogo');
app.setPath('userData', process.env.CATALOGO_DADOS || path.join(app.getPath('appData'), 'Meu Catalogo'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disk-cache-size', String(1 << 30));

const file = name => path.join(app.getPath('userData'), name);
const read = (name, other) => { try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return other; } };
const write = (name, data) => { fs.writeFileSync(file(name) + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file(name) + '.tmp', file(name)); };
/** Só o que a tela de ajustes conhece, e só endereços https. */
function clean(c) {
  const text = v => String(v || '').trim().slice(0, 2000), link = v => /^https:\/\//i.test(text(v)) ? text(v) : '';
  return { token: text((c || {}).token), movie: link((c || {}).movie), tv: link((c || {}).tv) };
}

/** Player padrão deste computador (padrao.json, na pasta de dados; não vai no instalador): vale quando o campo está vazio. */
function config() {
  const c = clean(read('config.json', {})), base = clean(read('padrao.json', {}));
  return { token: c.token, movie: c.movie || base.movie, tv: c.tv || base.tv, padrao: { movie: base.movie, tv: base.tv } };
}

let win, preview = '';
function open() {
  const area = screen.getPrimaryDisplay().workArea, old = read('janela.json', null);
  const w = Math.round(Math.min(area.width, area.height * 1.6) * .75), size = { width: w, height: Math.round(w / 1.6) };
  // a posição só vale se ainda houver um monitor ali
  const seen = old && screen.getAllDisplays().some(d => old.x < d.bounds.x + d.bounds.width - 80 && old.x + old.width > d.bounds.x + 80 && old.y >= d.bounds.y - 10 && old.y < d.bounds.y + d.bounds.height - 80);
  win = new BrowserWindow({
    ...(seen ? { x: old.x, y: old.y, width: old.width, height: old.height } : size), minWidth: 500, minHeight: 400, show: false, backgroundColor: '#101014', title: 'Meu Catálogo',
    icon: path.join(__dirname, '..', 'recursos', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: true }
  });
  if (old && old.max) win.maximize();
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
    guest.setWindowOpenHandler(() => ({ action: 'deny' }));
    guest.on('before-input-event', (e, key) => { // com o foco no vídeo, as teclas não chegam às telas
      if (key.type !== 'keyDown' || key.isAutoRepeat || !['F11', 'Escape'].includes(key.key)) return;
      win.webContents.executeJavaScript(`playerKey(${JSON.stringify(key.key)})`, true).catch(() => {});
      if (key.key === 'F11') e.preventDefault();
    });
  });
  win.loadURL(home);
}
/** Na prévia, esconde o botão do centro e o sombreado que o YouTube deixa por uns 4 s (ampliado, o sombreado mostra uma linha escura), e avisa a trailer.html que não precisa esperar por ele. */
function tidy(frame) {
  if (!preview || !frame.parent || !frame.parent.url.startsWith(preview) || !frame.url.startsWith('https://www.youtube-nocookie.com/embed/')) return;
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
ipcMain.on('tamanho', (ev, w, h) => {
  if (!ours(ev) || !(w > 0 && h > 0)) return;
  if (win.isMaximized()) win.unmaximize();
  win.setSize(Math.round(w), Math.round(h));
  win.center();
});

/** Baixa a versão nova em segundo plano. Ela entra ao fechar o app, ou na hora se a pessoa pedir. */
function updates() {
  if (!app.isPackaged || process.env.CATALOGO_DADOS && !process.env.CATALOGO_ATUALIZAR) return; // nem no desenvolvimento nem nos testes, a não ser que peçam
  const { autoUpdater } = require('electron-updater');
  let ready = false;
  autoUpdater.on('error', () => {}); // sem internet ou GitHub fora do ar: tenta de novo depois
  autoUpdater.on('update-downloaded', () => { ready = true; if (win && !win.isDestroyed()) win.webContents.send('versao-nova'); });
  ipcMain.on('atualizar', ev => { if (ours(ev) && ready) autoUpdater.quitAndInstall(true, true); });
  const look = () => { if (!ready) autoUpdater.checkForUpdates().catch(() => {}); };
  setTimeout(look, 5000);
  setInterval(look, 3 * 60 * 60 * 1000);
}

/** O YouTube não toca em arquivo local; a prévia sai deste endereço, visível só neste computador. */
function serve() {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      const good = req.method === 'GET' && req.url.startsWith('/trailer.html?');
      res.writeHead(good ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(good ? fs.readFileSync(path.join(pages, 'trailer.html')) : '');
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
    const agent = session.defaultSession.getUserAgent().replace(/ (?:Electron|catalogo-pc|Meu\S*(?: Cat\S*)?)\/\S+/g, '');
    session.defaultSession.setUserAgent(agent);
    session.defaultSession.setPermissionRequestHandler((w, what, ok) => ok(what === 'fullscreen'));
    preview = await serve();
    open();
    updates();
  });
}
