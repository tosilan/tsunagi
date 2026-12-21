const { contextBridge, ipcRenderer: i, webUtils } = require('electron'); const c = (n) => (...a) => i.invoke(n, ...a).catch((e) => { throw Error(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); });
const b64 = (s) => { const u = new TextEncoder().encode(s); let t = ''; for (const x of u) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
contextBridge.exposeInMainWorld('tsunagi', {
  version: i.sendSync('version'), platform: process.platform, pathFor: (f) => { const p = webUtils.getPathForFile(f); return p ? i.sendSync('allow', p) : ''; }, mediaUrl: (p) => 'tsmedia://f/' + b64(p),
  saveDialog: c('save-dialog'), openWrite: c('open-write'), write: c('write'), closeWrite: c('close-write'), reveal: c('reveal'), progress: c('progress'), keepAwake: c('awake'), transcribe: c('transcribe'), modelInfo: c('model-info'), modelDelete: c('model-delete'), onModel: (f) => i.on('model-progress', (_, v) => f(v)),
  checkUpdate: c('update-check'), installUpdate: c('update-install'), autoUpdate: c('update-auto'), onUpdate: (f) => i.on('update', (_, v) => f(v)), onFlush: (f) => i.on('flush', async (_, id) => { try { await f(); } catch {} i.send('flushed', id); }), onOpenFile: (f) => { i.on('open-file', (_, p) => f(p)); i.invoke('ready').then((p) => p && f(p)); },
});
