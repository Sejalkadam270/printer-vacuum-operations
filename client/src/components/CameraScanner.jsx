import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { cameraErrorMessage, countCameras, defaultFacing, deviceIdOf, facingOf, openCameraStream } from '../utils/camera.js';

// Reads a barcode/QR code from the device camera and calls onDetected(text) once.
// Phones start on the back camera, laptops on the front camera; "Switch camera" flips it.
// The camera only works on https:// or http://localhost.
export default function CameraScanner({ onDetected, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const controlsRef = useRef(null);
  const doneRef = useRef(false);
  const [facing, setFacing] = useState(defaultFacing);
  const [cameraCount, setCameraCount] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const stopAll = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const startScan = async (requested, exact = false) => {
    if (!window.isSecureContext) {
      setError('Camera needs a secure (https) connection. Type the AWB or use a USB scanner instead.');
      setBusy(false);
      return;
    }
    const oldId = deviceIdOf(streamRef.current);
    stopAll();
    setBusy(true);
    setError('');
    try {
      const stream = await openCameraStream({ facing: requested, exact, currentDeviceId: oldId });
      streamRef.current = stream;
      setFacing(facingOf(stream, requested));
      const reader = new BrowserMultiFormatReader();
      controlsRef.current = await reader.decodeFromStream(stream, videoRef.current, (result) => {
        if (result && !doneRef.current) {
          doneRef.current = true;
          stopAll();
          onDetected(result.getText());
        }
      });
      setCameraCount(await countCameras());
    } catch (err) {
      if (exact) return startScan(facing); // switching failed: go back to the camera we had
      setError(cameraErrorMessage(err).replace('choose a video file', 'type the AWB'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    startScan(facing);
    return stopAll;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchCamera = () => startScan(facing === 'user' ? 'environment' : 'user', true);

  return (
    <div className="scanner">
      {error ? (
        <div className="alert error">{error}</div>
      ) : (
        <div className="live-wrap">
          <video ref={videoRef} muted playsInline className={facing === 'user' ? 'mirror' : ''} />
          <span className="cam-label">{facing === 'user' ? 'Front camera' : 'Back camera'}</span>
          {cameraCount > 1 && (
            <button type="button" className="btn ghost small switch-btn" onClick={switchCamera} disabled={busy}>
              {busy ? 'Switching…' : '⟲ Switch camera'}
            </button>
          )}
        </div>
      )}
      <p className="muted small">Point the camera at the AWB barcode.</p>
      <button type="button" className="btn ghost" onClick={() => { stopAll(); onClose(); }}>Close camera</button>
    </div>
  );
}
