# Printer & Vacuum Cleaner Operations

React (Vite) website + Node/Express API. Reports are stored in **Zoho Sheet**, customer details come from **Zoho CRM**, videos go to **Zoho WorkDrive** (India data center).

Until Zoho is connected, the app runs on **sample data** (`DATA_SOURCE=mock`).

## Run it locally

Two terminals:

```
cd server
npm run dev        # API on http://localhost:4000

cd client
npm run dev        # website on http://localhost:5173
```

Sample logins (sample-data mode only): `admin / admin123`, `agent1 / agent123`, `agent2 / agent123`.

Sample AWBs that are found in the sample "CRM": `AWB900000001` – `AWB900000004`. Any other valid AWB shows the manual-entry form.

To reset sample data, delete `server/data/mock-db.json`.

## What works now (Step 1)

- Login (admin / agent roles)
- Dashboard: today / total, Attended / Unattended / Sent to Warehouse, per-product counts, issues by category
- Product selection and per-product issue history (filter by status, "only my reports")
- New report: AWB by USB scanner (types + Enter), typing, or camera; AWB check; CRM lookup with manual fallback; duplicate-AWB warning
- Report page: handling status with history and notes, issue report (Yes/No, category, description) with required-field checks

Not yet built: admin assignment, video recording + WorkDrive upload, labels, agent performance dashboard.

## Connecting Zoho (Step 3)

1. In `server/.env` fill `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_WORKDRIVE_FOLDER_ID`, `ZOHO_SHEET_RESOURCE_ID`.
2. In api-console.zoho.in → Self Client → Generate Code, with scopes:
   ```
   ZohoCRM.modules.READ,ZohoCRM.modules.UPDATE,ZohoCRM.settings.modules.READ,ZohoCRM.settings.fields.READ,WorkDrive.files.ALL,WorkDrive.workspace.READ,WorkDrive.team.READ,WorkDrive.links.ALL,ZohoSheet.dataAPI.READ,ZohoSheet.dataAPI.UPDATE
   ```
   Paste the code into `server/.env` as `ZOHO_GRANT_CODE=` and within 10 minutes run:
   ```
   cd server
   npm run zoho:setup
   ```
   It saves the refresh token to `.env` (never printed) and checks CRM, WorkDrive and Sheet.
3. Map the CRM fields:
   ```
   npm run test:crm                     # list modules
   npm run test:crm -- fields Deals     # list field API names of the module that holds the AWB
   ```
   Fill `ZOHO_CRM_MODULE` and `ZOHO_CRM_FIELD_*` in `.env`, then `npm run test:crm -- awb <real AWB>`.
4. `npm run sheet:init` creates the sheet tabs and headers; `npm run test:workdrive` uploads a test file and makes an external link.
5. Create real logins: `npm run user:create -- <username> <password> <agent|admin> "Full Name"`.
6. Set `DATA_SOURCE=zoho` and restart the server.

Never commit `server/.env` or paste its values into chat.

## Deploying on Vercel (website + API together)

- `vercel.json` builds `client/` as the website and serves `server/` through `api/index.js` at `/api/*`.
- Videos: Vercel rejects requests over 4.5 MB, so on Vercel the browser uploads the video to a **Vercel Blob** store first; the API then converts it to MP4, sends it to WorkDrive and deletes the Blob copy. Locally (no `BLOB_READ_WRITE_TOKEN`) videos are uploaded directly.
- Settings: add the `server/.env` values as Vercel Environment Variables (with `DATA_SOURCE=zoho` and a new `JWT_SECRET`), and connect a **private** Blob store to the project.

## Camera note

Browsers only allow the camera on `https://` or `http://localhost`. Phones on the same Wi-Fi opening `http://<pc-ip>:5173` will not get the camera (USB scanner and typing still work). HTTPS is set up at deployment.

## Project layout

```
client/src/
  api/          API calls
  context/      login session + app config
  components/   Layout, CameraScanner, ReportTable, StatusBadge, ProductImage
  pages/        Login, Dashboard, ProductSelect, ProductHistory, NewReport, ReportDetail
server/src/
  config/       .env loading, statuses, issue categories (placeholders), AWB rule
  routes/       auth, meta, lookup, reports, dashboard
  services/
    zoho/       tokenManager (auto-renew), zohoClient, crm, workdrive, sheet
    store/      mockStore (sample data) and zohoSheetStore, same interface
    lookup.js   AWB -> customer/product (sample data or Zoho CRM)
server/scripts/ zoho-setup, test-crm, test-workdrive, test-sheet, sheet-init, create-user
```
