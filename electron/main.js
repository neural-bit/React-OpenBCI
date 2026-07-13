'use strict';

const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const { OpenBCIReader, listPorts } = require('./serial/OpenBCIReader');
const { Filtering } = require('./serial/Filtering');
const { Recorder } = require('./serial/Recorder');

const OPENBCI_GAIN = 1000000; // GAIN
const SAMPLE_RATE = 250; // OpenBCI sampling rate
const NUM_CHANNELS = OpenBCIReader.NUM_CHANNELS;
const DISPLAY_INTERVAL_MS = 16; // ~60 fps batch flush to the renderer

let mainWindow = null;
let reader = null;
let recorder = null;
let flushTimer = null;

// One Filtering instance per channel
const filters = Array.from({ length: NUM_CHANNELS }, () => new Filtering(SAMPLE_RATE));
let freq1 = 0.5;
let freq2 = 70;

// Pending, filtered samples waiting to be pushed to the renderer on the next tick
let pendingSamples = [];

function createWindow() {
  // Remove the default menu bar entirely
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0f14',
    autoHideMenuBar: true, // belt-and-suspenders: hides the bar even if some menu gets set later
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendStatus(patch) {
  if (mainWindow) mainWindow.webContents.send('status:update', patch);
}

function startFlushTimer() {
  if (flushTimer) return;
  flushTimer = setInterval(() => {
    if (pendingSamples.length === 0) return;
    if (mainWindow) mainWindow.webContents.send('samples:batch', pendingSamples);
    pendingSamples = [];
  }, DISPLAY_INTERVAL_MS);
}

function stopFlushTimer() {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  pendingSamples = [];
}

function handleRawSample(rawSample) {
  const filtered = new Array(NUM_CHANNELS);
  for (let ch = 0; ch < NUM_CHANNELS; ch++) {
    filtered[ch] = filters[ch].process(rawSample[ch] * OPENBCI_GAIN);
  }

  if (recorder && recorder.isRecording) {
    recorder.push(rawSample);
  }

  pendingSamples.push(filtered);
}

// IPC handlers 

ipcMain.handle('ports:list', async () => {
  try {
    return { ok: true, ports: await listPorts() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('device:connect', async (_evt, portPath) => {
  try {
    if (reader) await reader.close();
    reader = new OpenBCIReader(portPath);
    await reader.open();
    reader.on('sample', handleRawSample);
    reader.on('error', (err) => sendStatus({ error: err.message }));
    return { ok: true };
  } catch (err) {
    reader = null;
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('device:disconnect', async () => {
  try {
    if (reader) {
      reader.stopStreaming();
      await reader.close();
      reader = null;
    }
    stopFlushTimer();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('stream:start', async () => {
  if (!reader) return { ok: false, error: 'Not connected' };
  reader.startStreaming();
  startFlushTimer();
  return { ok: true };
});

ipcMain.handle('stream:stop', async () => {
  if (reader) reader.stopStreaming();
  stopFlushTimer();
  return { ok: true };
});

ipcMain.handle('record:start', async () => {
  if (!recorder) recorder = new Recorder(NUM_CHANNELS, SAMPLE_RATE);
  const outputDir = path.join(app.getPath('documents'), 'OpenBCIRecorder', 'recordings');
  const filePath = recorder.start(outputDir);
  return { ok: true, filePath };
});

ipcMain.handle('record:stop', async () => {
  if (!recorder) return { ok: true, filePath: null };
  const filePath = recorder.stop();
  return { ok: true, filePath };
});

ipcMain.handle('filter:set-bandpass', async (_evt, { f1, f2 }) => {
  freq1 = f1;
  freq2 = f2;
  filters.forEach((f) => f.setBandPassFrequencyCorners(freq1, freq2));
  return { ok: true };
});

// App lifecycle 

app.whenReady().then(createWindow);

app.on('window-all-closed', async () => {
  stopFlushTimer();
  if (reader) await reader.close();
  if (recorder && recorder.isRecording) recorder.stop();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
