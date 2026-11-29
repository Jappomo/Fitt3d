// FITT3D desktop: Send to (preload). Gives the page window.fitt3dNative, which src/app/export/send-to.js uses.
// Paste these lines into the shell's preload.js: a sandboxed preload can only require 'electron', not local files.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fitt3dNative', {
  version: 1,
  send: p => ipcRenderer.invoke('fitt3d:send', p),
  info: () => ipcRenderer.invoke('fitt3d:send-info'),
  pick: o => ipcRenderer.invoke('fitt3d:pick', o)
});
