import { useEffect, useRef } from 'react';
import './ScopeWidget.css';

const N_CHANNELS = 8;
const SR = 250; // OpenBCI Cyton default sample rate
const SAMPLE_IN_SECONDS = 10;
const N_SAMPLES = SAMPLE_IN_SECONDS * SR;

const LEFT_MARGIN = 50; // px – channel number labels
const BOTTOM_MARGIN = 20; // px – time axis labels
const PIXELS_PER_DIV = 20; // pixels per division for waveform rendering

const CHANNEL_COLORS = [
  '#5FE3E0', // ch1 – cyan
  '#E8D24C', // ch2 – amber
  '#63D67A', // ch3 – green
  '#E8934C', // ch4 – orange
  '#D66FE0', // ch5 – magenta
  '#6FA8E8', // ch6 – sky blue
  '#E86F6F', // ch7 – red
  '#A8E86F' // ch8 – lime
];

function formatTime(totalSamples) {
  const totalSec = Math.floor(totalSamples / SR);
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}

export default function ScopeWidget({ uvPerDiv, subscribeSamples }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const offscreenRef = useRef(null);
  const ctxRef = useRef(null);
  const offCtxRef = useRef(null);

  // Mutable scope state 
  const state = useRef({
    channelData: Array.from({ length: N_CHANNELS }, () => new Int32Array(N_SAMPLES)),
    currentX: 0,
    sampleCount: 0,
    totalSamples: 0,
    uvPerDiv: uvPerDiv,
    plotWidth: 0,
    plotHeight: 0,
    dpr: 1
  }).current;

  const plotWidth = () => Math.max(1, containerRef.current.clientWidth - LEFT_MARGIN);
  const plotHeight = () => Math.max(1, containerRef.current.clientHeight - BOTTOM_MARGIN);

  function setupCanvases() {
    const dpr = window.devicePixelRatio || 1;
    const pw = plotWidth();
    const ph = plotHeight();
    const cw = containerRef.current.clientWidth;
    const ch = containerRef.current.clientHeight;

    state.plotWidth = pw;
    state.plotHeight = ph;
    state.dpr = dpr;

    const visible = canvasRef.current;
    visible.width = cw * dpr;
    visible.height = ch * dpr;
    visible.style.width = cw + 'px';
    visible.style.height = ch + 'px';
    const vctx = visible.getContext('2d');
    vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxRef.current = vctx;

    const off = document.createElement('canvas');
    off.width = pw * dpr;
    off.height = ph * dpr;
    const octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.fillStyle = '#000000';
    octx.fillRect(0, 0, pw, ph);
    offscreenRef.current = off;
    offCtxRef.current = octx;

    // Reset the trace buffers
    state.channelData.forEach((arr) => arr.fill(0));
    state.sampleCount = 0;
    state.currentX = 0;

    render();
  }

  function drawSample(sample) {
    const octx = offCtxRef.current;
    const ph = state.plotHeight;
    const pw = state.plotWidth;
    const heightSegment = ph / N_CHANNELS;
    const boxWidth = pw / N_SAMPLES;
    const prevX = (state.currentX - 1 + N_SAMPLES) % N_SAMPLES;
    const currentXL = state.currentX * boxWidth;

    // Erase the column just ahead of the write head (sweep-line effect)
    octx.strokeStyle = '#000000';
    octx.beginPath();
    octx.moveTo(currentXL + 1, 0);
    octx.lineTo(currentXL + 1, ph);
    octx.lineWidth = 2;
    octx.stroke();

    // Draw segment from previous sample to current sample, per channel
    if (state.sampleCount >= 1 && (state.currentX !== 0 || state.sampleCount < N_SAMPLES)) {
      for (let ch = 0; ch < N_CHANNELS; ch++) {
        const midY = heightSegment * ch + heightSegment / 2;
        const prevY = midY - state.channelData[ch][prevX];
        const currY = midY - sample[ch];
        const pX = prevX * boxWidth;
        const cX = state.currentX * boxWidth;

        octx.strokeStyle = CHANNEL_COLORS[ch];
        octx.lineWidth = 1.25;
        octx.beginPath();
        octx.moveTo(pX, prevY);
        octx.lineTo(cX, currY);
        octx.stroke();
      }
    }

    // Grid tick on each channel's centre-line
    octx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let ch = 0; ch < N_CHANNELS; ch++) {
      const midY = heightSegment * ch + heightSegment / 2;
      octx.fillRect(currentXL, midY, 1, 1);
    }

    for (let ch = 0; ch < N_CHANNELS; ch++) {
      state.channelData[ch][state.currentX] = sample[ch];
    }

    state.currentX = (state.currentX + 1) % N_SAMPLES;
    state.sampleCount++;
    state.totalSamples++;
  }

  function addSample(data) {
    const uvPerPixel = state.uvPerDiv / PIXELS_PER_DIV;
    const intSample = new Array(N_CHANNELS);
    const n = Math.min(data.length, N_CHANNELS);
    for (let ch = 0; ch < n; ch++) intSample[ch] = Math.round(data[ch] / uvPerPixel);
    for (let ch = n; ch < N_CHANNELS; ch++) intSample[ch] = 0;
    drawSample(intSample);
  }

  function render() {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const cw = containerRef.current.clientWidth;
    const chh = containerRef.current.clientHeight;
    const pw = state.plotWidth;
    const ph = state.plotHeight;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, chh);
    ctx.drawImage(offscreenRef.current, 0, 0, offscreenRef.current.width, offscreenRef.current.height, LEFT_MARGIN, 0, pw, ph);

    // Moving cursor
    const boxWidth = pw / N_SAMPLES;
    const currentXL = state.currentX * boxWidth;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(LEFT_MARGIN + currentXL + 1, 0);
    ctx.lineTo(LEFT_MARGIN + currentXL + 1, ph);
    ctx.stroke();

    // Channel labels
    const heightSegment = ph / N_CHANNELS;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    for (let ch = 0; ch < N_CHANNELS; ch++) {
      const midY = ch * heightSegment + heightSegment / 2;
      ctx.fillStyle = CHANNEL_COLORS[ch];
      ctx.fillText(`CH${ch + 1}`, 6, midY);
    }

    // Time axis
    ctx.font = '400 9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(231,237,242,0.55)';
    ctx.strokeStyle = 'rgba(231,237,242,0.25)';

    const sweepBase = Math.floor(state.totalSamples / N_SAMPLES) * N_SAMPLES;
    const absSampleForCol = (col) => {
      if (state.totalSamples <= N_SAMPLES) return col;
      return col < state.currentX ? sweepBase + col : sweepBase - N_SAMPLES + col;
    };

    let tickEvery = SR;
    if (pw / SAMPLE_IN_SECONDS < 40) tickEvery = SR * 2;
    if (pw / SAMPLE_IN_SECONDS < 20) tickEvery = SR * 5;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let col = 0; col < N_SAMPLES; col += 5) {
      const abs = absSampleForCol(col);
      if (abs % tickEvery !== 0) continue;
      const xPos = LEFT_MARGIN + col * boxWidth;
      ctx.beginPath();
      ctx.moveTo(xPos, ph - 3);
      ctx.lineTo(xPos, ph + 2);
      ctx.stroke();
      ctx.fillText(formatTime(abs), xPos, ph + 3);
    }
    ctx.textAlign = 'left';

    // Separator line
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(LEFT_MARGIN, ph);
    ctx.lineTo(cw, ph);
    ctx.stroke();
  }

  // (Re)build canvases on mount and whenever the container resizes
  useEffect(() => {
    setupCanvases();
    const ro = new ResizeObserver(() => setupCanvases());
    ro.observe(containerRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Vertical scale changes clear the trace
  useEffect(() => {
    state.uvPerDiv = uvPerDiv;
    if (offCtxRef.current) {
      offCtxRef.current.fillStyle = '#000000';
      offCtxRef.current.fillRect(0, 0, state.plotWidth, state.plotHeight);
      render();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uvPerDiv]);

  // Subscribe to incoming sample batches (~60 Hz), draw them, repaint once per batch
  useEffect(() => {
    if (!subscribeSamples) return undefined;
    const unsubscribe = subscribeSamples((batch) => {
      for (const sample of batch) addSample(sample);
      render();
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeSamples]);

  return (
    <div className="scope-shell">
      <div className="scope-bezel">
        <div className="scope-viewport" ref={containerRef}>
          <canvas ref={canvasRef} />
        </div>
      </div>
    </div>
  );
}
