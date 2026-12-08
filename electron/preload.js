const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  info: () => ipcRenderer.invoke('app:info'),
  setLanguage: (language) => ipcRenderer.invoke('language:set', language),
  newFile: (dir) => ipcRenderer.invoke('dialog:newFile', dir),
  openDialog: () => ipcRenderer.invoke('dialog:open'),
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),
  scanDir: (dir) => ipcRenderer.invoke('fs:scanDir', dir),
  readFile: (file) => ipcRenderer.invoke('file:read', file),
  writeFile: (file, text, encoding, expectedMtimeMs) => ipcRenderer.invoke('file:write', file, text, encoding, expectedMtimeMs),
  saveAs: (name, text, encoding, dir) => ipcRenderer.invoke('dialog:saveAs', name, text, encoding, dir),
  confirmSave: (name) => ipcRenderer.invoke('dialog:confirmSave', name),
  setDirty: (dirty) => ipcRenderer.send('app:dirty', dirty),
  mtimes: (files) => ipcRenderer.invoke('file:mtimes', files),
  watchFiles: (files) => ipcRenderer.invoke('file:watchSet', files),
  onFileChanged: (cb) => ipcRenderer.on('file-changed', (_e, file) => cb(file)),
  searchInFiles: (files, query, options) => ipcRenderer.invoke('file:searchInFiles', files, query, options),
  reveal: (file) => ipcRenderer.invoke('shell:reveal', file),
  openExternal: (url) => ipcRenderer.invoke('shell:external', url),
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  saveLibrary: (json) => ipcRenderer.invoke('library:save', json),
  confirmUtf8: (name, encoding) => ipcRenderer.invoke('dialog:confirmUtf8', name, encoding),
  showEmojiPanel: () => ipcRenderer.invoke('app:emoji'),
  closeWindow: () => ipcRenderer.invoke('app:closeWindow'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  applyUpdate: () => ipcRenderer.invoke('update:apply'),
  onUpdateProgress: (cb) => ipcRenderer.on('update:progress', (_e, progress) => cb(progress)),
  pathForFile: (file) => {
    const p = webUtils.getPathForFile(file);
    if (p) ipcRenderer.sendSync('file:approveDrop', p);
    return p;
  },
  onMenu: (cb) => ipcRenderer.on('menu', (_e, action) => cb(action)),
  onOpenFiles: (cb) => ipcRenderer.on('open-files', (_e, paths) => cb(paths)),
  saveSession: (session) => ipcRenderer.invoke('session:save', session),
  takeSession: () => ipcRenderer.invoke('session:take'),
  saveRecovery: (file, text) => ipcRenderer.invoke('recovery:save', file, text),
  removeRecovery: (file) => ipcRenderer.invoke('recovery:remove', file),
  listRecovery: () => ipcRenderer.invoke('recovery:list'),
  exportDocument: (name, kind, html) => ipcRenderer.invoke('export:save', name, kind, html),
  ready: () => ipcRenderer.send('renderer:ready'),
});
