# Share the dashboard (no Git / Cursor / Python)

Make a zip that coworkers can run with OneDrive CSVs (or dropped files).  
`START-DASHBOARD.bat` / `PULL-CSV-AND-START.bat` auto-download Node.js LTS on first run if needed.

## You (once, on a machine with Node)

```bat
git pull origin main
npm install
npm run pack:portable
```

Then either:

- Zip `dist\wafer-dashboard-portable\` and send it, **or**
- Run `.\publish-to-onedrive.bat` so `wafer-dashboard-portable.zip` lands in OneDrive
  (PowerShell requires the `.\` prefix)

Also share the OneDrive **wafer dashboard** data folders (so they can sync CSVs):

| File | Folder |
|------|--------|
| `wafer-data.csv` | `wafer dashboard\probe\` |
| `class-units.csv` | `wafer dashboard\bin-analysis\` |

See `SETUP-FOR-OTHER-USERS.txt` and `ONEDRIVE-PUBLISH.md`.

## They (coworkers)

### Recommended (OneDrive CSV sync)

1. Unzip `wafer-dashboard-portable` anywhere  
2. Open the shared SharePoint folders → **Add shortcut to My files** (or Sync)  
3. Edit `onedrive-data.config.json` once — either:

```json
"localSyncFolder": "C:/Users/THEIR_NAME/OneDrive - Altera/wafer dashboard"
```

or paste SharePoint **file** share links:

```json
"probeCsvUrl": "https://altera-my.sharepoint.com/...",
"classCsvUrl": "https://altera-my.sharepoint.com/..."
```

4. Double-click **`START-DASHBOARD.bat`**  
   - Copies/downloads CSVs into `data\`  
   - Starts http://localhost:5173  
   - First run may download portable Node LTS  
   (`PULL-CSV-AND-START.bat` is the same action.)

### Manual CSV drop

1. Unzip the folder  
2. Drop class CSVs into `data\bin-analysis\`  
3. Drop probe CSVs into `data\probe\`  
4. Double-click **`START-DASHBOARD.bat`** (still starts even if OneDrive sync is not set up)

No GitHub, no Python, no Cursor, no manual Node install, no `npm install` on their PC.

## Updates from OneDrive

You publish overwrites to OneDrive folder **wafer dashboard** (see `ONEDRIVE-PUBLISH.md`).

Coworkers run **`UPDATE-DASHBOARD.bat`** to overwrite their app with the new zip (CSV data kept).

## CSV format (class)

`lotid, enddate, prgnm, curfbin, lcode, tiuid, …`

See `data/bin-analysis/README.md` inside the package.
