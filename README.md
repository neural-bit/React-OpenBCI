# OpenBCI Recorder

A JavaScript-based desktop application that uses Electron, Node.js, and React to view, scope, and record live EEG brainwave data from an OpenBCI device.

![OpenBCI Recorder](docs/gui.png)

---

## Stack

- **Electron** — desktop shell, native serial I/O lives in the main process
- **Node.js** (`serialport` package) — talks to the Cyton board over USB/UART
- **React + Vite** — renderer UI, canvas-based scope widget
- Plain Canvas 2D for the scope (no charting library) — the animation needs
  frame-level control over a scrolling sweep-line trace.

## Project layout

```
electron/
  main.js               window + IPC + acquisition orchestration
  preload.js             contextBridge — the only thing the renderer can call
  serial/
    OpenBCIReader.js      byte-stream parser for the Cyton 33-byte packet
    Filtering.js          per-channel Butterworth bandpass (biquad cascade)
    Recorder.js           buffered CSV writer
src/
  main.jsx                React entry
  App.jsx                 top-level state + IPC wiring
  App.css
  components/
    Toolbar.jsx / .css     connect / stream / record controls, scale & bandpass
    ScopeWidget.jsx / .css 8-channel scrolling scope (canvas)
index.html
vite.config.js
package.json
```

## Setup

```bash
npm install
```

`serialport` ships prebuilt native bindings for the common platforms/Node
versions; if `npm install` tries to compile from source, install your
platform's build tools (Xcode Command Line Tools on macOS, `build-essential`
+ `python3` on Linux, "Desktop development with C++" on Windows).

## Run in development

```bash
npm run dev
```

This starts the Vite dev server and launches Electron pointed at it, with
hot reload on the renderer.

## Build a distributable

```bash
npm run build
```

Produces platform installers in `release/` via `electron-builder`.

## Using it

1. Plug in the Cyton USB dongle, pick its serial port from the dropdown, hit
   **CONNECT**.
2. Hit **STREAM** — the board starts sending packets and the scope starts
   sweeping.
3. **RECORD** buffers raw (unfiltered) µV samples and flushes them to a CSV
   under `Documents/OpenBCIRecorder/recordings/`, one row per sample:
   `time_s, ch1_uV … ch8_uV`.
4. **Scale** sets µV-per-division on the scope. **Bandpass** sets the two
   corner frequencies of the filter applied to the *displayed* trace (the
   recorded file stays unfiltered).

---

## License

This project is licensed under the GNU General Public License v3.0.
