'use strict';

const SQRT2 = Math.SQRT2;

// One RBJ biquad section: y = (b0 x + b1 x1 + b2 x2 - a1 y1 - a2 y2) / a0 
class Biquad {
  constructor(b0, b1, b2, a0, a1, a2) {
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }

  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }

  reset() {
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
}

// RBJ cookbook highpass biquad
function makeHighpass(sampleRate, freqHz, Q) {
  const w0 = (2 * Math.PI * freqHz) / sampleRate;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Q);

  const b0 = (1 + cosw0) / 2;
  const b1 = -(1 + cosw0);
  const b2 = (1 + cosw0) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha;
  return new Biquad(b0, b1, b2, a0, a1, a2);
}

// RBJ cookbook lowpass biquad
function makeLowpass(sampleRate, freqHz, Q) {
  const w0 = (2 * Math.PI * freqHz) / sampleRate;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Q);

  const b0 = (1 - cosw0) / 2;
  const b1 = 1 - cosw0;
  const b2 = (1 - cosw0) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha;
  return new Biquad(b0, b1, b2, a0, a1, a2);
}

// RBJ cookbook notch
function makeNotch(sampleRate, freqHz, Q) {
  const w0 = (2 * Math.PI * freqHz) / sampleRate;
  const cosw0 = Math.cos(w0);
  const sinw0 = Math.sin(w0);
  const alpha = sinw0 / (2 * Q);

  const b0 = 1;
  const b1 = -2 * cosw0;
  const b2 = 1;
  const a0 = 1 + alpha;
  const a1 = -2 * cosw0;
  const a2 = 1 - alpha;
  return new Biquad(b0, b1, b2, a0, a1, a2);
}

// Two cascaded stages with these Q values produce a flat 4th-order
// Butterworth response (standard 2-stage Butterworth Q table)
const BUTTERWORTH_Q_STAGE = [0.5411961, 1.3065630];

class Filtering {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this._hp = [];
    this._lp = [];
    this._notch = null;
    this.setBandPassFrequencyCorners(0.5, 70);
  }

  setBandPassFrequencyCorners(freqCorner1, freqCorner2) {
    this._hp = BUTTERWORTH_Q_STAGE.map((q) => makeHighpass(this.sampleRate, freqCorner1, q));
    this._lp = BUTTERWORTH_Q_STAGE.map((q) => makeLowpass(this.sampleRate, freqCorner2, q));
  }

   setNotchFrequency(freqHz, Q = 30) {
    this._notch = makeNotch(this.sampleRate, freqHz, Q);
  }

  clearNotch() {
    this._notch = null;
  }

  // Filters one scalar sample (one channel, one time-step) through the cascade
  process(value) {
    let v = value;
    for (const stage of this._hp) v = stage.process(v);
    for (const stage of this._lp) v = stage.process(v);
    if (this._notch) v = this._notch.process(v);
    return Number.isFinite(v) ? v : 0; // guard against NaN, as the original did
  }
}

module.exports = { Filtering, Biquad, makeHighpass, makeLowpass, makeNotch };
