'use strict';

const { SerialPort } = require('serialport');
const { EventEmitter } = require('events');

//  OpenBCI Cyton – 8-channel serial reader
//
//  Packet layout (33 bytes):
//   [0]      0xA0        – start byte
//   [1]      sample #    – 0–255, wraps
//   [2..25]  3 bytes × 8 – EEG channels (24-bit signed, big-endian)
//   [26..31] 6 bytes     – AUX (accelerometer)
//   [32]     0xC0/0xC1   – stop byte


const NUM_CHANNELS = 8;
const PACKET_SIZE = 33;
const START_BYTE = 0xa0;
const SCALE_UV = 4.5 / 24.0 / Math.pow(2, 23); // ~0.02235 µV/LSB

function interpret24bitAsInt32(bytes, offset) {
  let value = (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
  if (value & 0x800000) value |= 0xff000000; // sign-extend bit 23
  return value;
}

class OpenBCIReader extends EventEmitter {
  static NUM_CHANNELS = NUM_CHANNELS;
  static PACKET_SIZE = PACKET_SIZE;
  static SCALE_UV = SCALE_UV;

  constructor(portPath, options = {}) {
    super();
    this.portPath = portPath;
    this.baudRate = options.baudRate || 115200;
    this._port = null;
    this._rxBuffer = Buffer.alloc(0);
  }

  // Resolves once the OS port handle is open
  open() {
    return new Promise((resolve, reject) => {
      this._port = new SerialPort(
        { path: this.portPath, baudRate: this.baudRate, autoOpen: false },
        (err) => {
          if (err) return reject(err);
        }
      );

      this._port.open((err) => {
        if (err) return reject(new Error(`Cannot open port ${this.portPath}: ${err.message}`));

        this._port.on('data', (chunk) => this._onData(chunk));
        this._port.on('error', (e) => this.emit('error', e));
        resolve();
      });
    });
  }

  isOpen() {
    return !!this._port && this._port.isOpen;
  }

  startStreaming() {
    this._rxBuffer = Buffer.alloc(0);
    this._sendCommand('b');
  }

  stopStreaming() {
    this._sendCommand('s');
  }

  close() {
    return new Promise((resolve) => {
      if (this._port && this._port.isOpen) {
        this._port.close(() => resolve());
      } else {
        resolve();
      }
    });
  }

  _sendCommand(cmd) {
    if (this._port && this._port.isOpen) {
      this._port.write(cmd);
    }
  }

  _onData(chunk) {
    this._rxBuffer = Buffer.concat([this._rxBuffer, chunk]);

    // Scan for start byte, then require a full packet with a valid stop byte.
    // On a bad stop byte we resync by advancing a single byte, same spirit
    // as the original "skip stray byte" logging loop.
    for (;;) {
      const startIdx = this._rxBuffer.indexOf(START_BYTE);
      if (startIdx === -1) {
        this._rxBuffer = Buffer.alloc(0);
        return;
      }
      if (startIdx > 0) {
        this._rxBuffer = this._rxBuffer.subarray(startIdx);
      }
      if (this._rxBuffer.length < PACKET_SIZE) {
        return; // wait for more data
      }

      const stopByte = this._rxBuffer[PACKET_SIZE - 1];
      if (stopByte !== 0xc0 && stopByte !== 0xc1) {
        // Not a valid packet at this offset — drop the start byte and rescan.
        this._rxBuffer = this._rxBuffer.subarray(1);
        continue;
      }

      const raw = this._rxBuffer.subarray(0, PACKET_SIZE);
      this._rxBuffer = this._rxBuffer.subarray(PACKET_SIZE);

      const data = new Array(NUM_CHANNELS);
      for (let ch = 0; ch < NUM_CHANNELS; ch++) {
        data[ch] = interpret24bitAsInt32(raw, 2 + ch * 3) * SCALE_UV;
      }
      this.emit('sample', data);
    }
  }
}

//Lists available serial ports
async function listPorts() {
  const ports = await SerialPort.list();
  return ports.map((p) => p.path);
}

module.exports = { OpenBCIReader, listPorts };
