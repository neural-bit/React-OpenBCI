import './Toolbar.css';

const SCALE_OPTIONS = [10, 20, 50, 70, 100, 200, 500, 1000];
const FREQ1_OPTIONS = [0.5, 1, 2, 5, 10, 20, 50];
const FREQ2_OPTIONS = [10, 20, 30, 50, 60, 70, 80, 100, 150, 200, 250];

function Rocker({ label, active, disabled, onClick, tone = 'brass' }) {
  return (
    <button
      type="button"
      className={`rocker rocker--${tone} ${active ? 'is-active' : ''}`}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="rocker__led" />
      <span className="rocker__label">{label}</span>
    </button>
  );
}

export default function Toolbar({
  ports,
  selectedPort,
  onSelectPort,
  onRefreshPorts,
  isConnected,
  onToggleConnect,
  isStreaming,
  onToggleStreaming,
  isRecording,
  onToggleRecording,
  uvPerDiv,
  onScaleChange,
  freq1,
  freq2,
  onFreq1Change,
  onFreq2Change,
  recordingFile,
  errorMessage
}) {
  return (
    <header className="toolbar">
      <div className="toolbar__group">
        <label className="toolbar__field">
          <span className="toolbar__field-label">Port</span>
          <select
            value={selectedPort}
            onChange={(e) => onSelectPort(e.target.value)}
            onFocus={onRefreshPorts}
            disabled={isConnected}
          >
            <option value="">Select…</option>
            {ports.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <Rocker
          label={isConnected ? 'DISCONNECT' : 'CONNECT'}
          active={isConnected}
          disabled={!selectedPort && !isConnected}
          onClick={onToggleConnect}
          tone="brass"
        />
      </div>

      <div className="toolbar__divider" />

      <div className="toolbar__group">
        <Rocker
          label={isStreaming ? 'STREAMING' : 'STREAM'}
          active={isStreaming}
          disabled={!isConnected}
          onClick={onToggleStreaming}
          tone="cyan"
        />
        <Rocker
          label={isRecording ? 'RECORDING' : 'RECORD'}
          active={isRecording}
          disabled={!isStreaming}
          onClick={onToggleRecording}
          tone="red"
        />
      </div>

      <div className="toolbar__divider" />

      <div className="toolbar__group">
        <label className="toolbar__field">
          <span className="toolbar__field-label">Scale (µV/div)</span>
          <select value={uvPerDiv} onChange={(e) => onScaleChange(Number(e.target.value))}>
            {SCALE_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>

        <label className="toolbar__field">
          <span className="toolbar__field-label">Bandpass (Hz)</span>
          <div className="toolbar__field-pair">
            <select value={freq1} onChange={(e) => onFreq1Change(Number(e.target.value))}>
              {FREQ1_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <span className="toolbar__field-sep">–</span>
            <select value={freq2} onChange={(e) => onFreq2Change(Number(e.target.value))}>
              {FREQ2_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>

      <div className="toolbar__status">
        {errorMessage ? (
          <span className="toolbar__status-error">{errorMessage}</span>
        ) : isRecording && recordingFile ? (
          <span className="toolbar__status-recording">● writing {recordingFile.split(/[\\/]/).pop()}</span>
        ) : null}
      </div>
    </header>
  );
}
