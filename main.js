const { app, BrowserWindow, globalShortcut, clipboard, ipcMain } = require('electron');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const speech = require('@google-cloud/speech');

// Single instance lock — dacă rulează deja, aduce fereastra existentă în față
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let win;
let isListening   = false;
let speechClient  = null;
let recogStream   = null;
let currentApiKey = '';

function getExeDir() {
  return process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe'));
}

function loadConfig() {
  try {
    const p = path.join(getExeDir(), 'config.json');
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {}
  return {};
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 520,
    height: 430,
    resizable: false,
    alwaysOnTop: true,
    backgroundColor: '#0d1117',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));
  win.setMenuBarVisibility(false);

  win.webContents.session.setPermissionRequestHandler((wc, permission, cb) => {
    cb(permission === 'media');
  });

  globalShortcut.register('F9', () => {
    if (isListening) doStop();
    else doStart();
  });
});

function openStream(apiKey) {
  if (!apiKey) return;
  if (!speechClient) speechClient = new speech.SpeechClient({ apiKey });

  recogStream = speechClient
    .streamingRecognize({
      config: {
        encoding: 'LINEAR16',
        sampleRateHertz: 16000,
        languageCode: 'ro-RO',
        enableAutomaticPunctuation: true,
        model: 'latest_long',
      },
      interimResults: true,
    })
    .on('error', (err) => {
      // Google STT streaming has a 5-minute limit — restart automatically
      recogStream = null;
      if (isListening) setTimeout(() => openStream(currentApiKey), 300);
      else if (win) win.webContents.send('speech-error', err.message);
    })
    .on('data', (data) => {
      const r = data.results?.[0];
      if (!r || !r.alternatives?.[0]?.transcript) return;
      win.webContents.send('speech-result', {
        transcript: r.alternatives[0].transcript,
        isFinal:    !!r.isFinal,
      });
    });
}

function closeStream() {
  if (recogStream) {
    try { recogStream.end(); } catch (_) {}
    recogStream = null;
  }
}

function doStart() {
  isListening = true;
  win.setFocusable(false);
  win.setAlwaysOnTop(true);
  win.webContents.send('do-start');
}

function doStop() {
  isListening = false;
  win.setFocusable(true);
  closeStream();
  win.webContents.send('do-stop');
}

ipcMain.on('ui-start', () => doStart());
ipcMain.on('ui-stop',  () => doStop());
ipcMain.handle('load-config', () => loadConfig());

ipcMain.on('start-stream', (_, apiKey) => {
  currentApiKey = apiKey;
  openStream(apiKey);
});

ipcMain.on('audio-chunk', (_, buf) => {
  if (recogStream && isListening) {
    try { recogStream.write(Buffer.from(buf)); } catch (_) {}
  }
});

ipcMain.on('stop-stream', () => closeStream());

ipcMain.on('paste-text', (_, text) => {
  const prev = clipboard.readText();
  clipboard.writeText(text);
  setTimeout(() => {
    exec(
      "powershell -NoProfile -NonInteractive -Command \"Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')\"",
      () => setTimeout(() => { try { clipboard.writeText(prev); } catch (_) {} }, 250)
    );
  }, 60);
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
