'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('eeg', {
  listPorts: () => ipcRenderer.invoke('ports:list'),
  connect: (portPath) => ipcRenderer.invoke('device:connect', portPath),
  disconnect: () => ipcRenderer.invoke('device:disconnect'),
  startStreaming: () => ipcRenderer.invoke('stream:start'),
  stopStreaming: () => ipcRenderer.invoke('stream:stop'),
  startRecording: () => ipcRenderer.invoke('record:start'),
  stopRecording: () => ipcRenderer.invoke('record:stop'),
  setBandpass: (f1, f2) => ipcRenderer.invoke('filter:set-bandpass', { f1, f2 }),

  /** cb receives an array of samples, each an array of 8 channel values in µV */
  onSamples: (cb) => {
    const listener = (_evt, batch) => cb(batch);
    ipcRenderer.on('samples:batch', listener);
    return () => ipcRenderer.removeListener('samples:batch', listener);
  },

  onStatus: (cb) => {
    const listener = (_evt, patch) => cb(patch);
    ipcRenderer.on('status:update', listener);
    return () => ipcRenderer.removeListener('status:update', listener);
  }
});
