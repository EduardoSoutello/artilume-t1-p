const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const net = require('net');
const http = require('http');

let mainWindow = null;
let tcpSocket = null;
let tcpBuffer = '';

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Artilume T1-P Studio',
    backgroundColor: '#13161c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {
      // ignora URL invalida
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

// Proxy HTTP sem restrição de CORS para conversar com o ESP32 da Artilume T1-P (ex.: http://192.168.4.1/command?commandText=?)
ipcMain.handle('artilume:http-command', async (_event, { host, port = 80, command }) => {
  return new Promise((resolve, reject) => {
    const encoded = encodeURIComponent(command);
    const req = http.request(
      {
        hostname: host,
        port,
        path: `/command?commandText=${encoded}`,
        method: 'GET',
        timeout: 4500
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode || 0, body: data });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite esgotado ao comunicar com a Artilume T1-P.'));
    });
    req.on('error', (err) => {
      reject(new Error(`Falha HTTP com ${host}:${port}: ${err.message}`));
    });
    req.end();
  });
});

// Conexão TCP direta (porta 8080 / 23 Telnet GRBL-ESP32 / MKS)
ipcMain.handle('artilume:tcp-connect', async (_event, { host, port = 8080 }) => {
  if (tcpSocket) {
    tcpSocket.destroy();
    tcpSocket = null;
  }
  tcpBuffer = '';

  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    socket.setTimeout(5000);

    socket.connect(port, host, () => {
      settled = true;
      socket.setTimeout(0);
      tcpSocket = socket;
      resolve({ connected: true, host, port });
    });

    socket.on('data', (chunk) => {
      tcpBuffer += chunk.toString('utf8');
      const lines = tcpBuffer.split(/\r?\n/);
      tcpBuffer = lines.pop() || '';
      for (const line of lines) {
        if (line.trim()) {
          sendToRenderer('artilume:tcp-line', line.trim());
        }
      }
    });

    socket.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(new Error(`Erro TCP (${host}:${port}): ${err.message}`));
      } else {
        sendToRenderer('artilume:tcp-error', err.message);
      }
    });

    socket.on('timeout', () => {
      if (!settled) {
        settled = true;
        socket.destroy();
        reject(new Error(`Timeout ao conectar via TCP em ${host}:${port}.`));
      }
    });

    socket.on('close', () => {
      if (tcpSocket === socket) {
        tcpSocket = null;
      }
      sendToRenderer('artilume:tcp-closed', { host, port });
    });
  });
});

ipcMain.handle('artilume:tcp-send', async (_event, { line }) => {
  if (!tcpSocket || tcpSocket.destroyed) {
    throw new Error('Conexão TCP não está ativa.');
  }
  return new Promise((resolve, reject) => {
    const payload = line.endsWith('\n') ? line : `${line}\n`;
    tcpSocket.write(payload, 'utf8', (err) => {
      if (err) reject(err);
      else resolve({ sent: true });
    });
  });
});

ipcMain.handle('artilume:tcp-disconnect', async () => {
  if (tcpSocket) {
    tcpSocket.destroy();
    tcpSocket = null;
  }
  return { disconnected: true };
});

ipcMain.handle('artilume:open-external', async (_event, { url }) => {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas links HTTP/HTTPS podem ser abertos externamente.');
  }
  await shell.openExternal(parsed.toString());
  return { opened: true };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (tcpSocket) {
    tcpSocket.destroy();
    tcpSocket = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
