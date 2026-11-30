# Share the dashboard (no Git / Cursor / Python)

Make a zip that coworkers can run with their CSV files.  
`START-DASHBOARD.bat` auto-downloads Node.js LTS on first run if needed.

## You (once, on a machine with Node)

```bat
git pull origin main
npm install
npm run pack:portable
```

Then zip the folder:

`dist\wafer-dashboard-portable\`

Send that zip (USB, email, Teams, shared drive).

## They (coworkers)

1. Unzip the folder  
2. Drop class CSVs into `data\bin-analysis\`  
3. Double-click **`START-DASHBOARD.bat`**  
   - First run downloads **Node.js LTS** from nodejs.org into `runtime\node\` if Node is not already installed  
4. Browser → http://localhost:5173 → pick CSV → **Load**

No GitHub, no Python, no Cursor, no manual Node install, no `npm install` on their PC.

## Updates from OneDrive

You publish overwrites to OneDrive folder **wafer dashboard** (see `ONEDRIVE-PUBLISH.md`).

Coworkers run **`UPDATE-DASHBOARD.bat`** to overwrite their app with the new zip (CSV data kept).

## CSV format (class)

`lotid, enddate, prgnm, curfbin, lcode, tiuid, …`

See `data/bin-analysis/README.md` inside the package.
