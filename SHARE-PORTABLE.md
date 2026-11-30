# Share the dashboard (no Git / Cursor / Python)

Make a zip that coworkers can run with **only Node.js** and their CSV files.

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

1. Install **Node.js LTS** once: https://nodejs.org  
2. Unzip the folder  
3. Drop class CSVs into `data\bin-analysis\`  
4. Double-click **`START-DASHBOARD.bat`**  
5. Browser → http://localhost:5173 → pick CSV → **Load**

No GitHub, no Python, no Cursor, no `npm install` on their PC.

## CSV format (class)

`lotid, enddate, prgnm, curfbin, lcode, tiuid, …`

See `data/bin-analysis/README.md` inside the package.
