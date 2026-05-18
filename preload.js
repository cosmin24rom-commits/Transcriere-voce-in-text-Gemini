const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  uiStart:          () => ipcRenderer.send('ui-start'),
  uiStop:           () => ipcRenderer.send('ui-stop'),
  loadConfig:       () => ipcRenderer.invoke('load-config'),
  pasteText:        (text) => ipcRenderer.send('paste-text', text),
  startStream:      (apiKey) => ipcRenderer.send('start-stream', apiKey),
  stopStream:       () => ipcRenderer.send('stop-stream'),
  sendAudioChunk:   (buf) => ipcRenderer.send('audio-chunk', buf),
  onDoStart:        (cb) => ipcRenderer.on('do-start', cb),
  onDoStop:         (cb) => ipcRenderer.on('do-stop', cb),
  onSpeechResult:   (cb) => ipcRenderer.on('speech-result', (_, d) => cb(d)),
  onSpeechError:    (cb) => ipcRenderer.on('speech-error', (_, m) => cb(m)),
});
