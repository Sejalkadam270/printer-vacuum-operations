// Label print helper — runs on the label PC (Windows, 64-bit Node).
//
// How it works:
//  1. The printer maker's autoreplyprint.dll builds the label commands (text, barcode...).
//     Its own Bluetooth code does not work on Windows, so we point the DLL at a tiny local
//     TCP port that only *captures* the bytes it would send.
//  2. We send those bytes to the printer over Bluetooth Low Energy (BLE) ourselves.
//
// It only listens on this PC (127.0.0.1) and only answers the web pages in ALLOWED_ORIGINS.
//
//   npm install
//   npm start            -> http://127.0.0.1:5055
//   npm run scan         -> lists BLE devices nearby and exits
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import koffi from 'koffi';
import noble from '@stoprocent/noble';
import { createCanvas } from '@napi-rs/canvas';
import QRCode from 'qrcode';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PRINT_HELPER_PORT || 5055);
const DLL = process.env.AUTOREPLYPRINT_DLL || path.join(here, 'dll', 'autoreplyprint.dll');
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',').map((s) => s.trim()).filter(Boolean);
const SAVED = path.join(here, 'printer.json'); // remembers the chosen printer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- the vendor DLL (builds the label commands) ----------
const lib = koffi.load(DLL);
const dll = {
  version: lib.func('const char *CP_Library_Version()'),
  openTcp: lib.func('void *CP_Port_OpenTcp(const char *local_ip, const char *dest_ip, unsigned short dest_port, uint timeout, int autoreplymode)'),
  close: lib.func('int CP_Port_Close(void *h)'),
  pageBegin: lib.func('int CP_Label_PageBegin(void *h, int x, int y, int w, int hgt, int rotation)'),
  pagePrint: lib.func('int CP_Label_PagePrint(void *h, int copies)'),
  rasterData: lib.func('int CP_Pos_PrintRasterImageFromData(void *h, int dstw, int dsth, const uint8_t *data, uint size, int method, int compress)'),
  enableLabel: lib.func('int CP_Label_EnableLabelMode(void *h)'),
  calibrate: lib.func('int CP_Label_CalibrateLabel(void *h)'),
  text: lib.func('int CP_Label_DrawText(void *h, int x, int y, int font, int style, const char *s)'),
  textUtf8: lib.func('int CP_Label_DrawTextInUTF8(void *h, int x, int y, int font, int style, str16 s)'),
  barcode: lib.func('int CP_Label_DrawBarcode(void *h, int x, int y, int type, int textPos, int height, int unit, int rotation, const char *s)'),
};
const CODE128 = 8;
const TEXT_BELOW = 2;
const DPMM = Number(process.env.DOTS_PER_MM || 8); // 203 dpi printers are 8 dots per mm
// How the label is sent: 'image' (the label is drawn as a picture, like a phone app does),
// 'vendor' (the DLL's own label commands), 'tspl' or 'cpcl' (text commands).
const LANGUAGE = (process.env.PRINT_LANGUAGE || 'image').toLowerCase();
if (!['image', 'vendor', 'tspl', 'cpcl'].includes(LANGUAGE)) throw new Error('PRINT_LANGUAGE must be image, vendor, tspl or cpcl');
// After an image: how the printer moves to the next label. ff = form feed byte, none = nothing,
// or a number of dots to feed (for example 40).
const IMAGE_FEED = (process.env.IMAGE_FEED || 'ff').toLowerCase();

// ---------- capture server: collects the bytes the DLL "sends" ----------
let captured = [];
let lastByteAt = 0;
const capture = net.createServer((sock) => {
  sock.on('data', (d) => { captured.push(d); lastByteAt = Date.now(); });
  sock.on('error', () => {});
});
await new Promise((r) => capture.listen(0, '127.0.0.1', r));
const capturePort = capture.address().port;

// ---------- BLE ----------
let printer = null; // { address, name } chosen by the user
try { printer = JSON.parse(fs.readFileSync(SAVED, 'utf8')); } catch { /* none saved yet */ }
const seen = new Map(); // address -> peripheral (from the last scan)
let link = null; // { peripheral, characteristic, withoutResponse }

async function bleReady() {
  if (noble.state === 'poweredOn') return;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Bluetooth is not available. Turn Bluetooth on in Windows.')), 8000);
    noble.on('stateChange', (s) => { if (s === 'poweredOn') { clearTimeout(t); resolve(); } });
  });
}

const addrOf = (p) => String(p.address || p.id || '').toLowerCase();

async function scan(ms = 6000) {
  await bleReady();
  const onDiscover = (p) => { seen.set(addrOf(p), p); };
  noble.on('discover', onDiscover);
  try {
    await noble.startScanningAsync([], true);
    await sleep(ms);
    await noble.stopScanningAsync();
  } finally {
    noble.removeListener('discover', onDiscover);
  }
  return [...seen.values()]
    .map((p) => ({ name: p.advertisement?.localName || '', address: addrOf(p), rssi: p.rssi }))
    .filter((d) => d.name) // printers advertise a name; hides the many anonymous devices
    .sort((a, b) => b.rssi - a.rssi);
}

// Write characteristics that label printers commonly use, tried first.
const PREFERRED = ['ffe1', 'fff2', 'ff02', 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', '49535343-8841-43f4-a8d4-ecbe34729bb3', '2af1'];

async function connect() {
  if (!printer?.address) throw new Error('No printer chosen yet. Open the label card and choose your printer.');
  if (link && link.peripheral.state === 'connected') return link;
  link = null;
  await bleReady();
  let p = seen.get(printer.address.toLowerCase());
  if (!p) { await scan(5000); p = seen.get(printer.address.toLowerCase()); }
  if (!p) throw new Error('Printer not found. Switch it on, keep it close, and make sure no phone is connected to it.');
  // Windows may still hold a link from an earlier attempt: reuse it instead of connecting again.
  if (p.state !== 'connected') {
    await Promise.race([
      p.connectAsync(),
      sleep(15000).then(() => { throw new Error('Timed out connecting to the printer. Switch it off and on, then try again.'); }),
    ]);
  }
  p.removeAllListeners('disconnect');
  p.once('disconnect', () => { link = null; });
  const { characteristics } = await p.discoverAllServicesAndCharacteristicsAsync();
  const writable = characteristics.filter((c) => c.properties.includes('write') || c.properties.includes('writeWithoutResponse'));
  if (!writable.length) { await p.disconnectAsync(); throw new Error('This Bluetooth device has no writable channel, so it is probably not a label printer.'); }
  const short = (u) => String(u).toLowerCase().replace(/^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/, '$1');
  const pick = PREFERRED.map((u) => writable.find((c) => short(c.uuid) === u)).find(Boolean) || writable[0];
  link = { peripheral: p, characteristic: pick, withoutResponse: pick.properties.includes('writeWithoutResponse') };
  console.log(`Connected to ${printer.name || printer.address}; writing to ${short(pick.uuid)} (${link.withoutResponse ? 'without' : 'with'} response)`);
  return link;
}

async function disconnect() {
  const l = link; link = null;
  if (l) { try { await l.peripheral.disconnectAsync(); } catch { /* ignore */ } }
}

async function sendToPrinter(bytes) {
  const l = await connect();
  const CHUNK = 20; // safe for the default BLE packet size
  for (let i = 0; i < bytes.length; i += CHUNK) {
    await l.characteristic.writeAsync(bytes.subarray(i, i + CHUNK), l.withoutResponse);
    if (l.withoutResponse && (i / CHUNK) % 8 === 7) await sleep(15); // don't overrun the printer
  }
}

// ---------- the label ----------
const SIZES = { '50x50': [50, 50], '50x30': [50, 30] };
const clean = (s, max) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const isAscii = (s) => /^[\x20-\x7e]*$/.test(s);
function drawText(h, x, y, s, style = 0) {
  if (!s) return;
  return isAscii(s) ? dll.text(h, x, y, 24, style, s) : dll.textUtf8(h, x, y, 24, style, s);
}

// Customer (bold) and product, then the AWB as a barcode with its number underneath.
function drawLabel(h, { awb, customer, product }, size) {
  const [wmm, hmm] = SIZES[size];
  const W = Math.round(wmm * DPMM);
  const H = Math.round(hmm * DPMM);
  const m = Math.round(1.5 * DPMM); // margin
  const maxChars = Math.max(8, Math.floor((W - 2 * m) / 12)); // font 24 is ~12 dots per character

  dll.pageBegin(h, 0, 0, W, H, 0);
  const productY = m + 28;
  drawText(h, m, m, clean(customer, maxChars), 1);
  drawText(h, m, productY, clean(product, maxChars));
  const barcodeY = productY + 36;
  const room = H - barcodeY - 36 - m; // keep space for the number under the bars
  const barcodeHeight = Math.min(Math.max(40, room), 200);
  const unit = (String(awb).length * 11 + 35) * 2 <= W - 2 * m ? 2 : 1;
  dll.barcode(h, m, barcodeY, CODE128, TEXT_BELOW, barcodeHeight, unit, 0, String(awb));
}

// The label drawn as a black-and-white picture: QR code of the AWB, AWB (bold), customer, product.
// Printers that only print pictures (phone apps send a picture too) understand this.
function renderLabelPng({ awb, customer, product, qr: qrText }, size) {
  const [wmm, hmm] = SIZES[size];
  const W = Math.round(wmm * DPMM);
  const H = Math.round(hmm * DPMM);
  const mm = (v) => Math.round(v * DPMM);
  const pt = (v) => Math.round((v * DPMM * 25.4) / 72); // font points -> dots
  const wide = size === '50x30';
  const pad = mm(2);
  const FONT = 'Arial, Helvetica, sans-serif';
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';

  const setFont = (weight, px) => { ctx.font = `${weight} ${px}px ${FONT}`; };
  // AWB: shrinks until it fits on one line.
  const shrink = (text, weight, px, maxW) => {
    let s = px;
    for (;;) { setFont(weight, s); if (ctx.measureText(text).width <= maxW || s <= 10) return s; s -= 1; }
  };
  // Customer / product: cut with "…" when too long.
  const ellipsize = (text, weight, px, maxW) => {
    setFont(weight, px);
    let t = text;
    while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
    return t === text ? t : `${t.trimEnd()}…`;
  };

  // The AWB as a QR code, drawn with whole-dot squares so it stays sharp.
  const drawQr = (x, y, box) => {
    // The QR holds a link that opens the report (sent by the app); plain AWB if none was sent.
    const qr = QRCode.create(String(qrText || awb), { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const cell = Math.max(1, Math.floor(box / n));
    const ox = x + Math.floor((box - cell * n) / 2);
    const oy = y + Math.floor((box - cell * n) / 2);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
  };

  // Same layout as the label preview in the app.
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
    ty = Math.round((H - textH) / 2); // text block centered next to the QR
    ctx.textAlign = 'left';
  } else {
    drawQr(Math.round((W - qrBox) / 2), pad, qrBox);
    ty = H - pad - textH; // text block at the bottom, centered
    ctx.textAlign = 'center';
  }
  const tx = wide ? textX : Math.round(W / 2);
  setFont('bold', awbPx);
  ctx.fillText(String(awb), tx, ty);
  setFont('normal', linePx);
  ctx.fillText(ellipsize(String(customer || ''), 'normal', linePx, textW), tx, ty + awbH);
  ctx.fillText(ellipsize(String(product || ''), 'normal', linePx, textW), tx, ty + awbH + lineH);
  return { png: canvas.toBuffer('image/png'), W, H };
}

// ESC/POS-style raster commands for the picture, built by the DLL, plus the feed to the next label.
async function imageLabelBytes(data, size, copies) {
  const { png, W, H } = renderLabelPng(data, size);
  const one = await buildBytes((h) => {
    if (!dll.rasterData(h, W, H, png, png.length, 1 /* thresholding */, 0 /* no compression */)) throw new Error('Internal error: could not build the label image');
  });
  let feed = Buffer.alloc(0);
  if (IMAGE_FEED === 'ff') feed = Buffer.from([0x0c]);
  else if (/^\d+$/.test(IMAGE_FEED)) feed = Buffer.from([0x1b, 0x4a, Math.min(Number(IMAGE_FEED), 255)]); // ESC J n
  return Buffer.concat(Array.from({ length: copies }, () => Buffer.concat([one, feed])));
}

// Plain-text label languages (no DLL). Text is ASCII only; quotes are removed.
const ascii = (s, max) => clean(s, max).replace(/[^\x20-\x7e]/g, '?').replace(/"/g, "'");

function tsplLabel({ awb, customer, product }, size, copies) {
  const [wmm, hmm] = SIZES[size];
  const W = Math.round(wmm * DPMM);
  const H = Math.round(hmm * DPMM);
  const m = Math.round(1.5 * DPMM);
  const barH = Math.min(Math.max(40, H - (m + 80) - 36 - m), 160);
  const unit = (String(awb).length * 11 + 35) * 2 <= W - 2 * m ? 2 : 1;
  return Buffer.from([
    `SIZE ${wmm} mm,${hmm} mm`,
    'GAP 2 mm,0 mm',
    'DIRECTION 1',
    'CLS',
    `TEXT ${m},${m},"3",0,1,1,"${ascii(customer, Math.floor((W - 2 * m) / 16))}"`,
    `TEXT ${m},${m + 30},"2",0,1,1,"${ascii(product, Math.floor((W - 2 * m) / 12))}"`,
    `BARCODE ${m},${m + 62},"128",${barH},1,0,${unit},${unit},"${awb}"`,
    `PRINT ${copies}`,
    '',
  ].join('\r\n'), 'ascii');
}

function cpclLabel({ awb, customer, product }, size, copies) {
  const [wmm, hmm] = SIZES[size];
  const W = Math.round(wmm * DPMM);
  const H = Math.round(hmm * DPMM);
  const m = Math.round(1.5 * DPMM);
  const barH = Math.min(Math.max(40, H - (m + 80) - 36 - m), 160);
  return Buffer.from([
    `! 0 200 200 ${H} ${copies}`,
    `PAGE-WIDTH ${W}`,
    `TEXT 4 0 ${m} ${m} ${ascii(customer, Math.floor((W - 2 * m) / 16))}`,
    `TEXT 2 0 ${m} ${m + 30} ${ascii(product, Math.floor((W - 2 * m) / 12))}`,
    'BARCODE-TEXT 7 0 5',
    `BARCODE 128 2 1 ${barH} ${m} ${m + 62} ${awb}`,
    'BARCODE-TEXT OFF',
    'PRINT',
    '',
  ].join('\r\n'), 'ascii');
}

// Builds label commands with the DLL (build(h) calls its functions) and returns the bytes.
async function buildLabelBytes(data, size, copies) {
  return buildBytes((h) => {
    drawLabel(h, data, size);
    if (!dll.pagePrint(h, copies)) throw new Error('Internal error: could not build the label');
  });
}

async function buildBytes(build) {
  captured = [];
  lastByteAt = Date.now();
  const h = await new Promise((resolve, reject) => {
    dll.openTcp.async(null, '127.0.0.1', capturePort, 3000, 0, (err, r) => (err ? reject(err) : resolve(r)));
  });
  if (!h) throw new Error('Internal error: could not start the label builder');
  try {
    build(h);
    // wait until the DLL has finished writing (no new bytes for a moment)
    const start = Date.now();
    while ((captured.length === 0 || Date.now() - lastByteAt < 400) && Date.now() - start < 5000) await sleep(50);
  } finally {
    dll.close(h);
  }
  return Buffer.concat(captured);
}

// One-time setup for new label paper: switch the printer to label mode and let it measure the
// label gap (it feeds a few labels). Needed before the first print and when the paper changes.
function setupPrinter() {
  const job = queue.then(async () => {
    if (LANGUAGE !== 'vendor') return { ok: true, skipped: true }; // only the vendor commands need this setup
    const bytes = await buildBytes((h) => { dll.enableLabel(h); dll.calibrate(h); });
    console.log(`Setting up the printer (${bytes.length} bytes)…`);
    try {
      await sendToPrinter(bytes);
    } catch (err) {
      await disconnect();
      throw err;
    }
    return { ok: true };
  });
  queue = job.catch(() => {});
  return job;
}

// One print at a time (the printer takes one job at a time).
let queue = Promise.resolve();
function printLabel(data) {
  const job = queue.then(async () => {
    const size = data.size;
    if (!SIZES[size]) throw new Error('Label size must be 50x50 or 50x30');
    if (!/^[A-Za-z0-9]{6,25}$/.test(String(data.awb || ''))) throw new Error('Invalid AWB number');
    if (data.qr != null && (typeof data.qr !== 'string' || data.qr.length > 200)) throw new Error('Invalid QR text');
    const copies = Math.min(Math.max(parseInt(data.copies, 10) || 1, 1), 10);
    const bytes = LANGUAGE === 'image' ? await imageLabelBytes(data, size, copies)
      : LANGUAGE === 'tspl' ? tsplLabel(data, size, copies)
      : LANGUAGE === 'cpcl' ? cpclLabel(data, size, copies)
        : await buildLabelBytes(data, size, copies);
    if (!bytes.length) throw new Error('Internal error: the label was empty');
    console.log(`Printing ${size} label for ${data.awb} (${bytes.length} bytes)…`);
    try {
      await sendToPrinter(bytes);
    } catch (err) {
      await disconnect(); // reconnect next time
      throw err;
    }
    return { ok: true, confirmed: null, bytes: bytes.length }; // BLE gives no print confirmation
  });
  queue = job.catch(() => {});
  return job;
}

// ---------- HTTP ----------
function cors(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    if (!ALLOWED.includes(origin)) return false;
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Private-Network', 'true'); // https site -> this PC
  }
  return true;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20_000) { reject(new Error('Too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error('Invalid JSON')); } });
  });
}

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  if (!cors(req, res)) return send(res, 403, { error: 'This page is not allowed to use the print helper' });
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (req.method === 'GET' && url.pathname === '/status') {
      return send(res, 200, { ok: true, version: dll.version(), printer, connected: !!(link && link.peripheral.state === 'connected') });
    }
    if (req.method === 'GET' && url.pathname === '/devices') {
      const ms = Math.min(Math.max(Number(url.searchParams.get('ms')) || 6000, 3000), 15000);
      return send(res, 200, { devices: await scan(ms) });
    }
    if (req.method === 'POST' && url.pathname === '/connect') {
      const { address, name } = await readJson(req);
      if (!address) return send(res, 400, { error: 'address is required' });
      await disconnect();
      printer = { address: String(address).toLowerCase(), name: String(name || '') };
      await connect(); // only saved if it connects
      fs.writeFileSync(SAVED, JSON.stringify(printer));
      return send(res, 200, { ok: true, printer });
    }
    if (req.method === 'POST' && url.pathname === '/print') {
      return send(res, 200, await printLabel(await readJson(req)));
    }
    if (req.method === 'POST' && url.pathname === '/setup') {
      return send(res, 200, await setupPrinter());
    }
    send(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(`${req.method} ${url.pathname} failed:`, err.message);
    send(res, 500, { error: err.message });
  }
});

// npm run dump: builds a sample label and shows the bytes, without touching any printer.
if (process.argv.includes('--dump')) {
  for (const size of Object.keys(SIZES)) {
    const sample = { awb: '69286910046922', customer: 'Sarvottam Kirana Store', product: 'DEV Printer' };
    if (LANGUAGE === 'image') {
      const { png } = renderLabelPng(sample, size);
      const file = path.join(here, `label-preview-${size}.png`);
      fs.writeFileSync(file, png);
      const b = await imageLabelBytes(sample, size, 1);
      console.log(`--- image ${size}: ${b.length} bytes, starts ${b.subarray(0, 16).toString('hex')} — preview saved to ${file}`);
      continue;
    }
    if (LANGUAGE !== 'vendor') {
      const b = LANGUAGE === 'tspl' ? tsplLabel(sample, size, 1) : cpclLabel(sample, size, 1);
      console.log(`--- ${LANGUAGE} ${size} (${b.length} bytes) ---\n${b.toString('ascii')}`);
      continue;
    }
    const bytes = await buildLabelBytes({ awb: '69286910046922', customer: 'Sarvottam Kirana Store', product: 'DEV Printer' }, size, 1);
    console.log(`${size}: ${bytes.length} bytes, starts ${bytes.subarray(0, 24).toString('hex')}`);
  }
  process.exit(0);
}

if (process.argv.includes('--scan')) {
  console.log('Scanning for Bluetooth LE devices with a name (6 s)…');
  try {
    const list = await scan(6000);
    console.log(list.length ? list.map((d) => `${d.name.padEnd(26)} ${d.address}  (signal ${d.rssi})`).join('\n') : 'No named BLE devices found. Is Bluetooth on?');
  } catch (err) { console.log(err.message); }
  process.exit(0);
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Print helper ready on http://127.0.0.1:${PORT}  (autoreplyprint ${dll.version()})`);
  console.log(`Allowed web pages: ${ALLOWED.join(', ')}`);
  console.log(`Label language: ${LANGUAGE}`);
  console.log(printer ? `Printer: ${printer.name || printer.address}` : 'No printer chosen yet.');
});
process.on('SIGINT', async () => { await disconnect(); process.exit(0); });
