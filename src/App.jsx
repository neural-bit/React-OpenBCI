import { useCallback, useEffect, useState } from 'react';
import Toolbar from './components/Toolbar.jsx';
import ScopeWidget from './components/ScopeWidget.jsx';

export default function App() {
  const [ports, setPorts] = useState([]);
  const [selectedPort, setSelectedPort] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingFile, setRecordingFile] = useState(null);
  const [uvPerDiv, setUvPerDiv] = useState(50);
  const [freq1, setFreq1] = useState(0.5);
  const [freq2, setFreq2] = useState(70);
  const [errorMessage, setErrorMessage] = useState('');

  const refreshPorts = useCallback(async () => {
    const res = await window.eeg.listPorts();
    if (res.ok) setPorts(res.ports);
  }, []);

  useEffect(() => {
    refreshPorts();
    const unsubscribe = window.eeg.onStatus((patch) => {
      if (patch.error) setErrorMessage(patch.error);
    });
    return unsubscribe;
  }, [refreshPorts]);

  // Bandpass corners are pushed to the filter chain whenever either edge changes.
  useEffect(() => {
    window.eeg.setBandpass(freq1, freq2);
  }, [freq1, freq2]);

  async function handleToggleConnect() {
    setErrorMessage('');
    if (isConnected) {
      if (isStreaming) {
        setErrorMessage('Stop streaming before disconnecting.');
        return;
      }
      await window.eeg.disconnect();
      setIsConnected(false);
    } else {
      const res = await window.eeg.connect(selectedPort);
      if (res.ok) {
        setIsConnected(true);
      } else {
        setErrorMessage(res.error);
      }
    }
  }

  async function handleToggleStreaming() {
    if (isStreaming) {
      if (isRecording) await handleToggleRecording();
      await window.eeg.stopStreaming();
      setIsStreaming(false);
    } else {
      const res = await window.eeg.startStreaming();
      if (res.ok) setIsStreaming(true);
      else setErrorMessage(res.error);
    }
  }

  async function handleToggleRecording() {
    if (isRecording) {
      await window.eeg.stopRecording();
      setIsRecording(false);
      setRecordingFile(null);
    } else {
      const res = await window.eeg.startRecording();
      if (res.ok) {
        setIsRecording(true);
        setRecordingFile(res.filePath);
      } else {
        setErrorMessage(res.error);
      }
    }
  }

  const subscribeSamples = useCallback((onBatch) => window.eeg.onSamples(onBatch), []);

  return (
    <div className="app">
      <Toolbar
        ports={ports}
        selectedPort={selectedPort}
        onSelectPort={setSelectedPort}
        onRefreshPorts={refreshPorts}
        isConnected={isConnected}
        onToggleConnect={handleToggleConnect}
        isStreaming={isStreaming}
        onToggleStreaming={handleToggleStreaming}
        isRecording={isRecording}
        onToggleRecording={handleToggleRecording}
        uvPerDiv={uvPerDiv}
        onScaleChange={setUvPerDiv}
        freq1={freq1}
        freq2={freq2}
        onFreq1Change={setFreq1}
        onFreq2Change={setFreq2}
        recordingFile={recordingFile}
        errorMessage={errorMessage}
      />
      <ScopeWidget uvPerDiv={uvPerDiv} subscribeSamples={subscribeSamples} />
    </div>
  );
}
