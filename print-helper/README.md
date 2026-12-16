# Label print helper

Runs on the **label PC** (Windows, 64-bit Node). Lets the web app print labels straight to the
Bluetooth (BLE) label printer.

How: the maker's `autoreplyprint.dll` (in `dll/`) builds the label commands, and this helper sends
them to the printer over Bluetooth LE. (The DLL's own Bluetooth code does not work on Windows, so
its output is captured locally and sent by the helper.)

## Set up (once)
1. `cd print-helper` then `npm install`
2. Switch the printer on, turn Bluetooth on in Windows, make sure no phone is connected to the printer.
3. `npm run scan` lists the named BLE devices nearby. Your printer's name is usually on its label/box.

## Run
`npm start` (leave the window open). It listens only on `http://127.0.0.1:5055`.

In the app, open a report's **Labels** card: click **Find printer**, then **Use this** next to your
printer. After that **Print label** prints straight to it. If the helper isn't running, the button
falls back to the normal browser print window.

## Other commands
- `npm run dump` – builds a sample label and shows its size in bytes (no printer needed).

## Settings (environment variables)
- `ALLOWED_ORIGINS` – web pages allowed to use the helper, comma separated.
  Default: `http://localhost:5173,http://127.0.0.1:5173`. Add your live site, e.g.
  `ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:5173`
- `PRINT_HELPER_PORT` – default 5055 (if you change it, set `VITE_PRINT_HELPER_URL` in the client too)
- `DOTS_PER_MM` – default 8 (203 dpi printers). Use 12 for 300 dpi.

The chosen printer is remembered in `printer.json` (not committed).
