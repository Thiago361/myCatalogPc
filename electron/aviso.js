// Roda ao lado da página do player, sem que ela veja, e só avisa o app quando o vídeo acaba.
const { ipcRenderer } = require('electron');
addEventListener('ended', ev => { const v = ev.target; if (v && v.duration > 300) ipcRenderer.sendToHost('fim'); }, true); // vídeo curto é anúncio ou vinheta
addEventListener('message', ev => { // há players que avisam por mensagem
  const m = ev.data;
  if (typeof m === 'string' ? m.length < 2000 : m && typeof m === 'object') try { ipcRenderer.sendToHost('mensagem', JSON.stringify(m).slice(0, 4000)); } catch { /* não dá para copiar */ }
});
