// A scanned label QR code holds a link like https://app/awb/<AWB>. Scanner boxes in the app
// want just the AWB, so this returns the AWB from such a link; any other text is returned as is.
export function awbFromScan(text) {
  const s = String(text ?? '').trim();
  const m = s.match(/\/awb\/([A-Za-z0-9]{6,25})\/?(?:[?#].*)?$/);
  return m ? m[1] : s;
}

// What the QR code on a label contains: a link that opens the product's report.
export function labelQrText(awb) {
  return `${window.location.origin}/awb/${encodeURIComponent(awb)}`;
}
