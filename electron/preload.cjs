const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('artilumeDesktop', {
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('artilume:open-external', { url }),
  httpCommand: (host, port, command) =>
    ipcRenderer.invoke('artilume:http-command', { host, port, command }),
  tcpConnect: (host, port) =>
    ipcRenderer.invoke('artilume:tcp-connect', { host, port }),
  tcpSend: (line) =>
    ipcRenderer.invoke('artilume:tcp-send', { line }),
  tcpDisconnect: () =>
    ipcRenderer.invoke('artilume:tcp-disconnect'),
  onTcpLine: (callback) => {
    const listener = (_event, line) => callback(line);
    ipcRenderer.on('artilume:tcp-line', listener);
    return () => ipcRenderer.removeListener('artilume:tcp-line', listener);
  },
  onTcpClosed: (callback) => {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('artilume:tcp-closed', listener);
    return () => ipcRenderer.removeListener('artilume:tcp-closed', listener);
  },
  onTcpError: (callback) => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('artilume:tcp-error', listener);
    return () => ipcRenderer.removeListener('artilume:tcp-error', listener);
  }
});
