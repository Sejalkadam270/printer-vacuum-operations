import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';

// Reads a barcode/QR code from the device camera and calls onDetected(text) once.
// The camera only works on https:// or http://localhost.
export default function CameraScanner({ onDetected, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let controls;
    let done = false;
    const reader = new BrowserMultiFormatReader();
    reader
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, videoRef.current, (result, _err, ctrl) => {
        if (result && !done) {
          done = true;
          ctrl.stop();
          onDetected(result.getText());
        }
      })
      .then((c) => {
        controls = c;
        if (done) c.stop();
      })
      .catch((e) => {
        setError(
          window.isSecureContext
            ? `Camera not available: ${e.message}`
            : 'Camera needs a secure (https) connection. Type the AWB or use a USB scanner instead.'
        );
      });
    return () => controls?.stop();
  }, [onDetected]);

  return (
    <div className="scanner">
      {error ? <div className="alert error">{error}</div> : <video ref={videoRef} muted playsInline />}
      <p className="muted small">Point the camera at the AWB barcode.</p>
      <button type="button" className="btn ghost" onClick={onClose}>Close camera</button>
    </div>
  );
}
