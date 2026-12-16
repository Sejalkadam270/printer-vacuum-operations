import QRCode from 'qrcode';

// Prints a label straight from the browser to the Bluetooth label printer (Web Bluetooth).
// Works in Chrome / Edge on Android and on computers, on an https site. No helper needed.
// The label is drawn as a picture and sent as ESC/POS raster bands, like the print helper does.

const SIZES = { '50x50': [50, 50], '50x30': [50, 30] };
const DPMM = 8; // 203 dpi printers: 8 dots per mm
const BAND = 24; // rows per raster command (the same split the vendor library uses)
const CHUNK = 20; // safe for the default BLE packet size

// Services a label printer may use. The browser only lets the page see services listed here.
const SERVICES = [
  0xff00, 0xff10, 0xffe0, 0xfff0, 0xae30, 0x18f0, 0xfee7, 0xff12,
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
];
const PREFERRED = ['0000ff02', '0000ffe1', '0000fff2', 'bef8d6c9', '49535343-8841', '00002af1'];

export const webBluetoothSupported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;

let device = null;
let characteristic = null;
let withoutResponse = true;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const connectedName = () => (device?.gatt?.connected ? device.name || 'label printer' : '');

async function findWritable(server) {
  const services = await server.getPrimaryServices();
  let best = null;
  for (const s of services) {
    const chars = await s.getCharacteristics();
    for (const c of chars) {
      if (!c.properties.writeWithoutResponse && !c.properties.write) continue;
      const rank = PREFERRED.findIndex((p) => c.uuid.startsWith(p));
      const score = rank === -1 ? 100 : rank;
      if (!best || score < best.score) best = { c, score };
    }
  }
  if (!best) throw new Error('This device has no writable Bluetooth channel. Is it the label printer?');
  return best.c;
}

async function open() {
  const server = await device.gatt.connect();
  characteristic = await findWritable(server);
  withoutResponse = !!characteristic.properties.writeWithoutResponse;
}

// Connects (asking the user to pick the printer the first time). Must run from a click.
export async function connectPrinter({ forcePick = false } = {}) {
  if (!webBluetoothSupported()) throw new Error('This browser cannot use Bluetooth. Use Chrome or Edge.');
  if (!forcePick && device?.gatt?.connected && characteristic) return device.name;
  try {
    if (forcePick || !device) {
      device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
      device.addEventListener('gattserverdisconnected', () => { characteristic = null; });
    }
    await open();
  } catch (err) {
    if (err?.name === 'NotFoundError') throw new Error('No printer was chosen.');
    if (err?.name === 'SecurityError') throw new Error('Bluetooth is blocked for this site. Allow it in the browser settings.');
    throw new Error(`Could not connect to the printer: ${err.message}`);
  }
  return device.name;
}

export function disconnectPrinter() {
  try { device?.gatt?.disconnect(); } catch { /* already gone */ }
  device = null;
  characteristic = null;
}

// ---- drawing the label (same layout as the app preview and the helper) ----
function drawLabel({ awb, customer, product, qr }, size) {
  const [wmm, hmm] = SIZES[size];
  const W = Math.round(wmm * DPMM);
  const H = Math.round(hmm * DPMM);
  const mm = (v) => Math.round(v * DPMM);
  const pt = (v) => Math.round((v * DPMM * 25.4) / 72);
  const wide = size === '50x30';
  const pad = mm(2);
  const FONT = 'Arial, Helvetica, sans-serif';
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';

  const setFont = (weight, px) => { ctx.font = `${weight} ${px}px ${FONT}`; };
  const shrink = (text, weight, px, maxW) => {
    let s = px;
    for (;;) { setFont(weight, s); if (ctx.measureText(text).width <= maxW || s <= 10) return s; s -= 1; }
  };
  const ellipsize = (text, weight, px, maxW) => {
    setFont(weight, px);
    let t = text;
    while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
    return t === text ? t : `${t.trimEnd()}…`;
  };
  const drawQr = (x, y, box) => {
    const code = QRCode.create(String(qr || awb), { errorCorrectionLevel: 'M' });
    const n = code.modules.size;
    const cell = Math.max(1, Math.floor(box / n));
    const ox = x + Math.floor((box - cell * n) / 2);
    const oy = y + Math.floor((box - cell * n) / 2);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.modules.get(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
  };

  const awbPt = wide ? 9 : 11;
  const linePt = wide ? 7.5 : 8.5;
  const qrBox = mm(wide ? 22 : 29);
  const textX = wide ? pad + qrBox + mm(1.5) : pad;
  const textW = wide ? W - textX - pad : W - 2 * pad;
  const awbPx = shrink(String(awb), 'bold', pt(awbPt), textW);
  const linePx = pt(linePt);
  const awbH = Math.round(awbPx * 1.15) + mm(1);
  const lineH = Math.round(linePx * 1.2);
  const textH = awbH + 2 * lineH;

  let ty;
  if (wide) {
    drawQr(pad, Math.round((H - qrBox) / 2), qrBox);
    ty = Math.round((H - textH) / 2);
    ctx.textAlign = 'left';
  } else {
    drawQr(Math.round((W - qrBox) / 2), pad, qrBox);
    ty = H - pad - textH;
    ctx.textAlign = 'center';
  }
  const tx = wide ? textX : Math.round(W / 2);
  setFont('bold', awbPx);
  ctx.fillText(String(awb), tx, ty);
  setFont('normal', linePx);
  ctx.fillText(ellipsize(String(customer || ''), 'normal', linePx, textW), tx, ty + awbH);
  ctx.fillText(ellipsize(String(product || ''), 'normal', linePx, textW), tx, ty + awbH + lineH);
  return { ctx, W, H };
}

// Picture -> ESC/POS "GS v 0" raster bands (1 bit per dot, 1 = black), then a form feed.
function labelBytes(data, size) {
  const { ctx, W, H } = drawLabel(data, size);
  const px = ctx.getImageData(0, 0, W, H).data;
  const rowBytes = Math.ceil(W / 8);
  const out = [];
  for (let y0 = 0; y0 < H; y0 += BAND) {
    const rows = Math.min(BAND, H - y0);
    out.push(0x1d, 0x76, 0x30, 0x00, rowBytes & 255, rowBytes >> 8, rows & 255, rows >> 8);
    for (let y = y0; y < y0 + rows; y++) {
      for (let bx = 0; bx < rowBytes; bx++) {
        let b = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = bx * 8 + bit;
          if (x < W) {
            const i = (y * W + x) * 4;
            const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
            if (lum < 128) b |= 0x80 >> bit;
          }
        }
        out.push(b);
      }
    }
  }
  out.push(0x0c); // move to the next label
  return Uint8Array.from(out);
}

async function send(bytes) {
  for (let i = 0, n = 0; i < bytes.length; i += CHUNK, n++) {
    const part = bytes.subarray(i, i + CHUNK);
    if (withoutResponse) await characteristic.writeValueWithoutResponse(part);
    else await characteristic.writeValueWithResponse(part);
    if (withoutResponse && n % 8 === 7) await sleep(15); // don't overrun the printer
  }
}

// data: { awb, customer, product, qr, size }. Must be called from a click the first time.
export async function printViaBluetooth(data) {
  const size = data.size;
  if (!SIZES[size]) throw new Error('Label size must be 50x50 or 50x30');
  await connectPrinter();
  const bytes = labelBytes(data, size);
  try {
    await send(bytes);
  } catch (err) {
    characteristic = null; // reconnect next time
    throw new Error(`Printing failed: ${err.message}`);
  }
}
