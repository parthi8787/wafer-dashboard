# Versions

| Version | Git tag | Notes |
|---------|---------|--------|
| **0.0** | `v0.0` | Working baseline (build + start bat, Chrome localhost, probe + bin analysis). **Frozen — do not move or delete this tag.** |
| **0.1** | _(on main; tag when you freeze)_ | SDS + SDT + SDE on one probe page; LCode dropdown removed. |
| **0.2** | _(on main)_ | Portable zip + auto Node LTS + OneDrive publish/update. |
| **0.3** | _(on main)_ | No CSV Load UI; auto-load `wafer-data.csv` / `class-units.csv` only (legacy pparumjo ignored). |
| **0.4** | _(on main)_ | Sort Bin Analysis: IDVP parametrics tab (scatter per measurement, bin 701 highlighted, weekly/monthly). Optional `data/probe/idvp-data.csv`. |

## Run Version 0.0

```bat
run-v0.0.bat
```

## Share with someone who has no Git / Cursor / Python

```bat
npm run pack:portable
```

Zip `dist\wafer-dashboard-portable\` and send it. Recipients double-click `START-DASHBOARD.bat` (auto-downloads Node LTS if needed). See `SHARE-PORTABLE.md`.

## Pull latest code only (keep local CSV)

```bat
pull-main.bat
```

Runs `git checkout main` + `git pull origin main`, then restores your local `data\**\*.csv` so exports are not overwritten.

## Run latest (main)

```bat
update-and-start.bat
```

Or:

```bat
python update-and-start.py
```

Both pull `main`, rebuild, then open http://localhost:5173.

### Start only (no git pull / no update)

```bat
start-dashboard.bat
```

Starts the dashboard already on this PC (uses existing `.next` build; builds once if missing). Does **not** pull or update from Git.

### Pull OneDrive CSVs + start (no git pull)

```bat
pull-csv-and-start.bat
```

Uses `sync-csv-from-onedrive.bat`, installs portable Node LTS via `ENSURE-NODE.bat` if needed, then starts the app. Copies:

| OneDrive path | Local path |
|---------------|------------|
| `probe\wafer-data.csv` | `data\probe\wafer-data.csv` |
| `bin-analysis\class-units.csv` | `data\bin-analysis\class-units.csv` |

**Deploy to other users:** `npm run pack:portable` (includes `PULL-CSV-AND-START.bat` + `onedrive-data.config.json`). See `SETUP-FOR-OTHER-USERS.txt` and `SHARE-PORTABLE.md`.

Per-PC setup: set `localSyncFolder` in `onedrive-data.config.json`, or `WAFER_ONEDRIVE_FOLDER`.

**Note:** `run-v0.0.bat` opens the **frozen old** Version 0.0 — not the latest dashboard.

## Rules for agents / future updates

- Never `git tag -f v0.0` or delete `v0.0`.
- Never force-push `release/v0.0`.
- New work goes on `main` (or feature branches). Bump to `0.1`, `0.2`, … with **new** tags only.
