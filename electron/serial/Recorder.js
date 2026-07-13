'use strict';

const fs = require('fs');
const path = require('path');


const BLOCK_SIZE = 1000; // samples buffered before each disk flush

class Recorder {
  constructor(numChannels, sampleRate) {
    this.numChannels = numChannels;
    this.sampleRate = sampleRate;
    this._filePath = null;
    this._fd = null;
    this._buffer = [];
    this._sampleIndex = 0;
  }

  get isRecording() {
    return this._fd !== null;
  }

  get filePath() {
    return this._filePath;
  }

  start(outputDir) {
    if (this.isRecording) return this._filePath;

    fs.mkdirSync(outputDir, { recursive: true });
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .slice(0, 19);
    this._filePath = path.join(outputDir, `EEG_${stamp}.csv`);
    this._fd = fs.openSync(this._filePath, 'w');
    this._sampleIndex = 0;
    this._buffer = [];

    const header = ['time_s', ...Array.from({ length: this.numChannels }, (_, i) => `ch${i + 1}_uV`)];
    fs.writeSync(this._fd, header.join(',') + '\n');

    return this._filePath;
  }

  // Call once per decoded (and filtered) sample while recording is active
  push(sample) {
    if (!this.isRecording) return;
    this._buffer.push(sample);
    if (this._buffer.length >= BLOCK_SIZE) this._flush();
  }

  _flush() {
    if (!this._fd || this._buffer.length === 0) return;
    let lines = '';
    for (const sample of this._buffer) {
      const t = (this._sampleIndex / this.sampleRate).toFixed(6);
      lines += t + ',' + sample.map((v) => v.toFixed(4)).join(',') + '\n';
      this._sampleIndex++;
    }
    fs.writeSync(this._fd, lines);
    this._buffer = [];
  }

  stop() {
    if (!this.isRecording) return null;
    this._flush();
    fs.closeSync(this._fd);
    const finished = this._filePath;
    this._fd = null;
    this._filePath = null;
    return finished;
  }
}

module.exports = { Recorder, BLOCK_SIZE };
