// A única ponte entre as telas e o programa. Não chega aos quadros do player nem do trailer.
const { contextBridge, ipcRenderer } = require('electron');
const start = ipcRenderer.sendSync('inicio') || { config: {} };
contextBridge.exposeInMainWorld('desktop', {
  config: start.config, preview: start.preview, dados: start.dados,
  versao: start.versao, webview: true,
  onUpdate: fn => ipcRenderer.on('atualizacao', (ev, o) => fn(o)),
  lookUpdate: () => ipcRenderer.send('procurar'),
  update: () => ipcRenderer.send('atualizar'),
  imported: () => ipcRenderer.send('importado'),
  save: c => ipcRenderer.invoke('config', c),
  resize: (w, h) => ipcRenderer.send('tamanho', w, h)
});
