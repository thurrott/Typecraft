const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('typecraftAPI', {
  getInitialState: () => ipcRenderer.invoke('app:getInitialState'),
  openDialog: () => ipcRenderer.invoke('app:openDialog'),
  openPath: (filePath) => ipcRenderer.invoke('app:openPath', filePath),
  saveFile: (payload) => ipcRenderer.invoke('app:saveFile', payload),
  exportHtml: (payload) => ipcRenderer.invoke('app:exportHtml', payload),
  exportPdf: (payload) => ipcRenderer.invoke('app:exportPdf', payload),
  savePrefs: (partial) => ipcRenderer.invoke('app:savePrefs', partial),
  readClipboard: () => ipcRenderer.invoke('app:readClipboard'),
  writeClipboard: (text) => ipcRenderer.invoke('app:writeClipboard', text),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  setDirty: (dirty) => ipcRenderer.send('app:setDirty', dirty),
  setWindowTitle: (title) => ipcRenderer.send('app:setWindowTitle', title),
  confirmClose: () => ipcRenderer.send('app:confirmClose'),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  onOpenExternalFile: (cb) => ipcRenderer.on('app:open-external-file', (_e, filePath) => cb(filePath)),
  onSaveAndClose: (cb) => ipcRenderer.on('app:save-and-close', () => cb())
});
