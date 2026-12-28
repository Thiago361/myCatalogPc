/* Tamanho e formato da janela. Minimizar, maximizar, restaurar e fechar são os do Windows. */
const SHAPES = [['padrao', 'Padrão', 16 / 10], ['largo', 'Largo', 21 / 10], ['alto', 'Alto', 4 / 5]], SIZES = [[50, 'Pequena'], [70, 'Média'], [90, 'Grande']];
const Janela = {
  get: () => ({ shape: 'padrao', ...Object.assign({}, Store.read('janela')) }),
  set: o => Store.write('janela', { ...Janela.get(), ...o })
};
/* Tela cheia: só no player, para o vídeo. Esc sai, como em qualquer site de vídeo. */
const isFull = () => !!document.fullscreenElement;
const toggleFull = () => (isFull() ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});

/** O maior retângulo do formato que cabe no monitor, reduzido à porcentagem escolhida. */
function windowSize(shape, pct) {
  const r = SHAPES.find(s => s[0] === shape)[2], w = Math.min(screen.availWidth, screen.availHeight * r) * pct / 100;
  return [Math.round(Math.max(500, w)), Math.round(Math.max(400, w / r))];
}
function applySize(shape, pct) {
  Janela.set({ shape });
  desktop.resize(...windowSize(shape, pct));
}
/** Quanto a janela atual ocupa do maior tamanho no formato. */
function currentPct(shape) {
  const [w] = windowSize(shape, 100);
  return Math.max(35, Math.min(100, Math.round(outerWidth / w * 100)));
}

function windowPanel() {
  const el = h('div.menu.panel', { role: 'dialog', 'aria-label': 'Janela e prévias' });
  let { shape } = Janela.get(), pct = currentPct(shape);
  const group = (label, list, on, fn) => h('div.seg', { role: 'group', 'aria-label': label }, list.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(on(v)), onclick: () => fn(v) }, t)));
  function draw() {
    const mini = h('i'), preview = h('div.preview', { 'aria-hidden': 'true', style: `aspect-ratio:${screen.width}/${screen.height}` }, mini);
    const look = p => { const [w, x] = windowSize(shape, p); mini.style.cssText = `width:${w / screen.availWidth * 100}%;height:${x / screen.availHeight * 100}%`; };
    const apply = () => { applySize(shape, pct); setTimeout(draw, 80); };
    const near = v => { const [w, x] = windowSize(shape, v); return Math.abs(outerWidth - w) < 12 && Math.abs(outerHeight - x) < 12; };
    const range = h('input', { type: 'range', min: 35, max: 100, 'aria-label': 'Tamanho da janela' });
    range.value = pct;
    range.oninput = () => { pct = +range.value; look(pct); }; // só a miniatura; a janela muda ao soltar, para não fugir do mouse
    range.onchange = apply;
    look(pct);
    const clips = h('input', { type: 'checkbox', checked: Janela.get().previas !== false });
    clips.onchange = () => { Janela.set({ previas: clips.checked }); Previa.failed = 0; const b = document.querySelector('.hero'); if (b) b.previews(); };
    el.replaceChildren(preview, h('div.cap', {}, 'Formato da janela'), group('Formato', SHAPES, v => v === shape, v => { shape = v; apply(); }),
      h('div.cap', {}, 'Tamanho'), group('Tamanho', SIZES, near, v => { pct = v; apply(); }), range,
      h('label.check', {}, clips, h('span', {}, 'Prévias no Início', h('small', {}, 'Toca o trailer, sem som, após alguns segundos'))),
      h('button.opt', { type: 'button', onclick: () => { closePopup(); settings(false); } }, 'Conta e player'), updateButton(), h('p.muted.version', {}, 'Versão ' + desktop.versao));
    if (popup && popup.el === el) placePopup();
  }
  el.redraw = () => { pct = currentPct(shape); draw(); };
  draw();
  return el;
}

/* ---- Atualização: o programa procura e baixa sozinho; o botão mostra em que pé está ---- */
let update = { fase: '' };
const updateText = () => ({ procurando: 'Procurando…', atual: 'Você já tem a versão mais nova', baixando: `Baixando a versão ${update.versao}… ${update.pct || 0}%`, pronta: `Reiniciar e instalar a ${update.versao}`,
  erro: 'Não deu para procurar. Tentar de novo', dev: 'Só funciona no app instalado' })[update.fase] || 'Procurar atualização';
function updateButton() {
  const b = h('button.opt.look', { type: 'button', onclick: () => { if (update.fase === 'pronta') desktop.update(); else if (update.fase !== 'procurando' && update.fase !== 'baixando') desktop.lookUpdate(); } });
  b.draw = () => { b.textContent = updateText(); b.setAttribute('aria-live', 'polite'); };
  b.draw();
  return b;
}
function updateChanged(o) {
  const ready = o.fase === 'pronta' && update.fase !== 'pronta';
  update = o;
  const b = document.querySelector('.look');
  if (b) b.draw();
  if (ready) updateReady();
}
/** Aviso discreto; quem ignorar recebe a versão nova ao fechar o app. Durante o vídeo, espera. */
function updateReady() {
  if (now().name === 'player') { setTimeout(updateReady, 60000); return; }
  if (document.querySelector('.update')) return;
  const note = h('div.toast.update', { role: 'status' }, h('span', {}, 'Há uma versão nova pronta.'), h('button.btn.main', { onclick: () => desktop.update() }, 'Reiniciar'), h('button.btn', { onclick: () => note.remove() }, 'Depois'));
  document.body.append(note);
}

function startWindow() {
  desktop.onUpdate(updateChanged);
  addEventListener('resize', () => { if (popup && popup.el.redraw && !popup.el.matches(':active')) popup.el.redraw(); });
  document.addEventListener('fullscreenchange', () => {
    document.documentElement.classList.toggle('fs', isFull());
    for (const b of document.querySelectorAll('.pbar .full')) { b.title = b.lastChild.textContent = isFull() ? 'Sair da tela cheia' : 'Tela cheia'; b.setAttribute('aria-label', b.title); }
  });
}
