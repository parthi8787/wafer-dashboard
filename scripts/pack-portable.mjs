/**
 * Build a portable folder you can zip and share.
 * Recipients need only Node.js LTS - no Git, Python, or Cursor.
 *
 * Usage: npm run pack:portable
 * Output: dist/wafer-dashboard-portable/
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const out = path.join(root, 'dist', 'wafer-dashboard-portable')

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true })
}

function mkdirp(p) {
  fs.mkdirSync(p, { recursive: true })
}

function copyDir(src, dest) {
  mkdirp(dest)
  fs.cpSync(src, dest, { recursive: true })
}

function write(file, text) {
  mkdirp(path.dirname(file))
  fs.writeFileSync(file, text, 'utf8')
}

console.log('=== Building Next.js standalone ===')
// Call the Next CLI via node: spawning npm.cmd with shell:false fails silently
// (EINVAL) on Windows with Node >= 20.12.
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next')
const build = spawnSync(process.execPath, [nextBin, 'build', '--webpack'], {
  cwd: root,
  stdio: 'inherit',
  shell: false,
  windowsHide: true,
})
if (build.error) console.error('Build failed to start:', build.error.message)
if (build.status !== 0) process.exit(build.status || 1)

const standalone = path.join(root, '.next', 'standalone')
if (!fs.existsSync(standalone)) {
  console.error('Missing .next/standalone - is output: "standalone" set in next.config.ts?')
  process.exit(1)
}

console.log('=== Assembling portable package ===')
rmrf(out)
mkdirp(out)

// Standalone server (includes minimal node_modules)
copyDir(standalone, out)

// Static assets Next expects beside the server
const staticSrc = path.join(root, '.next', 'static')
const staticDest = path.join(out, '.next', 'static')
copyDir(staticSrc, staticDest)

const publicSrc = path.join(root, 'public')
if (fs.existsSync(publicSrc)) {
  copyDir(publicSrc, path.join(out, 'public'))
}

// Data folders - always ship the two deploy CSVs (no size cap)
mkdirp(path.join(out, 'data', 'bin-analysis'))
mkdirp(path.join(out, 'data', 'probe'))

const baReadme = path.join(root, 'data', 'bin-analysis', 'README.md')
if (fs.existsSync(baReadme)) {
  fs.copyFileSync(baReadme, path.join(out, 'data', 'bin-analysis', 'README.md'))
}

function copyIfExists(src, dest) {
  if (!fs.existsSync(src)) return false
  fs.copyFileSync(src, dest)
  const mb = (fs.statSync(dest).size / (1024 * 1024)).toFixed(1)
  console.log(`  CSV -> ${path.relative(out, dest)} (${mb} MB)`)
  return true
}

function findLocalWaferDashboard() {
  const home = process.env.USERPROFILE || process.env.HOME || ''
  const list = []
  if (process.env.WAFER_ONEDRIVE_FOLDER) list.push(process.env.WAFER_ONEDRIVE_FOLDER)
  try {
    const pub = JSON.parse(
      fs.readFileSync(path.join(root, 'onedrive-publish.config.json'), 'utf8'),
    )
    if (pub.localSyncFolder) list.push(String(pub.localSyncFolder).replace(/\//g, path.sep))
  } catch {
    /* ignore */
  }
  try {
    const dataCfg = JSON.parse(
      fs.readFileSync(path.join(root, 'onedrive-data.config.json'), 'utf8'),
    )
    if (dataCfg.localSyncFolder) {
      list.push(String(dataCfg.localSyncFolder).replace(/\//g, path.sep))
    }
  } catch {
    /* ignore */
  }
  const one = process.env.OneDriveCommercial || process.env.OneDrive || ''
  if (one) list.push(path.join(one, 'wafer dashboard'))
  if (home) {
    list.push(path.join(home, 'OneDrive - Altera', 'wafer dashboard'))
    list.push(path.join(home, 'OneDrive - Intel Corporation', 'wafer dashboard'))
    list.push(path.join(home, 'OneDrive', 'wafer dashboard'))
  }
  for (const dir of [...new Set(list.filter(Boolean))]) {
    if (fs.existsSync(dir)) return dir
  }
  return null
}

console.log('=== Bundling deploy CSVs into portable ===')
const odRoot = findLocalWaferDashboard()
const probeSrcCandidates = [
  odRoot ? path.join(odRoot, 'probe', 'wafer-data.csv') : null,
  path.join(root, 'data', 'probe', 'wafer-data.csv'),
].filter(Boolean)
const classSrcCandidates = [
  odRoot ? path.join(odRoot, 'bin-analysis', 'class-units.csv') : null,
  path.join(root, 'data', 'bin-analysis', 'class-units.csv'),
].filter(Boolean)

let gotProbe = false
let gotClass = false
for (const src of probeSrcCandidates) {
  if (copyIfExists(src, path.join(out, 'data', 'probe', 'wafer-data.csv'))) {
    gotProbe = true
    break
  }
}
for (const src of classSrcCandidates) {
  if (copyIfExists(src, path.join(out, 'data', 'bin-analysis', 'class-units.csv'))) {
    gotClass = true
    break
  }
}
const idvpSrcCandidates = [
  odRoot ? path.join(odRoot, 'probe', 'idvp-data.csv') : null,
  path.join(root, 'data', 'probe', 'idvp-data.csv'),
].filter(Boolean)
for (const src of idvpSrcCandidates) {
  if (copyIfExists(src, path.join(out, 'data', 'probe', 'idvp-data.csv'))) break
}
if (!gotProbe) console.warn('  WARN: wafer-data.csv not found - portable will need OneDrive sync')
if (!gotClass) console.warn('  WARN: class-units.csv not found - portable will need OneDrive sync')

// Also copy other small bin-analysis CSVs as extras (optional samples)
const baDir = path.join(root, 'data', 'bin-analysis')
if (fs.existsSync(baDir)) {
  for (const name of fs.readdirSync(baDir)) {
    if (!name.toLowerCase().endsWith('.csv')) continue
    if (name === 'class-units.csv') continue
    const src = path.join(baDir, name)
    if (fs.statSync(src).size <= 3 * 1024 * 1024) {
      fs.copyFileSync(src, path.join(out, 'data', 'bin-analysis', name))
    }
  }
}

function assertAsciiScripts(dir) {
  // Windows PowerShell 5.1 reads BOM-less .ps1 as ANSI; one em dash breaks parsing.
  for (const name of fs.readdirSync(dir)) {
    if (!/\.(ps1|bat)$/i.test(name)) continue
    const text = fs.readFileSync(path.join(dir, name), 'utf8')
    const bad = text.match(/[^\x00-\x7F]/)
    if (bad) {
      console.error(`Non-ASCII character in ${name}: U+${bad[0].codePointAt(0).toString(16)}`)
      process.exit(1)
    }
  }
}

// Node bootstrap + OneDrive CSV sync (shared with git-checkout bats)
for (const name of [
  'ENSURE-NODE.bat',
  'download-node-lts.ps1',
  'ensure-onedrive-config.ps1',
  'sync-csv-from-onedrive.bat',
  'sync-csv-from-onedrive.ps1',
  'push-update-to-onedrive.ps1',
  'PUSH-UPDATE-TO-ONEDRIVE.bat',
  'start_dashboard.bat',
  'onedrive-data.config.json',
  'onedrive-secrets.example.json',
  'SETUP-FOR-OTHER-USERS.txt',
]) {
  const src = path.join(root, name)
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(out, name))
  }
}

write(
  path.join(out, 'PULL-CSV-AND-START.bat'),
  `@echo off
REM Same as start_dashboard.bat (detect OneDrive path, sync CSVs, start).
setlocal EnableExtensions
cd /d "%~dp0"
call "%~dp0start_dashboard.bat"
`,
)

write(
  path.join(out, 'START-DASHBOARD.bat'),
  `@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard (portable) ===
echo Syncs CSVs from OneDrive, then starts the app.
echo.

if exist "%~dp0ensure-onedrive-config.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ensure-onedrive-config.ps1"
)

REM Pull latest CSVs from OneDrive (local sync and/or probeCsvUrl/classCsvUrl)
if exist "%~dp0sync-csv-from-onedrive.bat" (
  call "%~dp0sync-csv-from-onedrive.bat"
  if errorlevel 1 (
    echo.
    if not exist "%~dp0data\\probe\\wafer-data.csv" if not exist "%~dp0data\\bin-analysis\\class-units.csv" (
      echo No CSV files in data\\ - cannot start.
      echo Fix OneDrive sync or set probeCsvUrl/classCsvUrl in onedrive-data.config.json
      echo See SETUP-FOR-OTHER-USERS.txt
      pause
      exit /b 1
    )
    echo CSV sync failed - starting with whatever is already in data\\
    echo Tip: set localSyncFolder or probeCsvUrl/classCsvUrl in onedrive-data.config.json
    echo.
  )
) else (
  echo sync-csv-from-onedrive.bat missing - using existing data\\ CSVs only.
  echo.
)

call "%~dp0ENSURE-NODE.bat"
if errorlevel 1 (
  pause
  exit /b 1
)

REM Resolve node.exe: system PATH, else portable runtime
set "NODE_EXE=node"
if exist "%~dp0runtime\\node\\node.exe" (
  where node >nul 2>&1
  if errorlevel 1 set "NODE_EXE=%~dp0runtime\\node\\node.exe"
)

echo Node:
"%NODE_EXE%" -v
echo.

REM Stop anything already using 5173
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":5173 .*LISTENING"') do (
  echo Stopping old process on port 5173 ^(PID %%P^)...
  taskkill /F /PID %%P >nul 2>&1
)

echo Data folders:
echo   %cd%\\data\\bin-analysis\\   ^(class-units.csv^)
echo   %cd%\\data\\probe\\          ^(wafer-data.csv^)
echo.
echo Starting http://localhost:5173
echo Press Ctrl+C to stop.
echo.

set PORT=5173
set HOSTNAME=127.0.0.1

start /b cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:5173"

"%NODE_EXE%" server.js
if errorlevel 1 (
  echo.
  echo Server exited with an error.
  pause
  exit /b 1
)
`,
)

write(
  path.join(out, 'HOW-TO-USE.txt'),
  `Wafer Dashboard - portable package
=================================

Who this is for
---------------
Coworkers who should NOT need Git, Cursor, or Python.
No manual Node install required (first run can download portable Node LTS).

Every day
---------
Double-click START-DASHBOARD.bat
  - Copies wafer-data.csv + class-units.csv from synced OneDrive
  - Starts http://localhost:5173
(PULL-CSV-AND-START.bat does the same thing.)

First-time OneDrive setup (once per PC)
---------------------------------------
1. Open the shared SharePoint folders (links in onedrive-data.config.json).
2. Click "Add shortcut to My files" (or Sync) for "wafer dashboard".
3. Edit onedrive-data.config.json and set:
     "localSyncFolder": "C:/Users/YOU/OneDrive - Altera/wafer dashboard"
   (forward slashes; leave empty to auto-detect).
4. See SETUP-FOR-OTHER-USERS.txt for the full deploy checklist.

Manual CSV drop (no OneDrive)
-----------------------------
1. Copy class CSV -> data\\bin-analysis\\
2. Copy probe CSV -> data\\probe\\
3. Double-click START-DASHBOARD.bat
   (OneDrive sync may warn; app still starts with your dropped files.)

App updates (no Git)
--------------------
Double-click UPDATE-DASHBOARD.bat
(overwrites app from OneDrive zip; keeps your data\\ CSVs).

Notes
-----
- Do not delete the .next, node_modules, or runtime folders.
- If port 5173 is busy, close the other dashboard window and try again.
- Corporate proxy must allow https://nodejs.org for the first-run Node download.
`,
)

write(
  path.join(out, 'README-SHARE.txt'),
  `Share this whole "wafer-dashboard-portable" folder (or zip it).

Coworkers:
  1. Add OneDrive shortcut to shared "wafer dashboard"
  2. Set localSyncFolder in onedrive-data.config.json (once)
  3. Double-click START-DASHBOARD.bat
     (syncs CSVs from OneDrive, then starts)

Later: UPDATE-DASHBOARD.bat refreshes the app from OneDrive (keeps CSVs).
See SETUP-FOR-OTHER-USERS.txt
`,
)

write(
  path.join(out, 'update-url.txt'),
  `# Paste a SharePoint/OneDrive "anyone in org can view" link to wafer-dashboard-portable.zip
# Example: create share link on the zip in "wafer dashboard" folder, paste URL below (no #).
#
`,
)

write(
  path.join(out, 'UPDATE-DASHBOARD.bat'),
  `@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo === Update Wafer Dashboard from OneDrive ===
echo Keeps your CSV files. Overwrites app files with the latest zip.
echo.

set "ZIPNAME=wafer-dashboard-portable.zip"
set "TMPDIR=%TEMP%\\wafer-dashboard-update-%RANDOM%"
set "ZIPFILE=%TMPDIR%\\%ZIPNAME%"
set "EXTRACT=%TMPDIR%\\extract"
mkdir "%TMPDIR%" >nul 2>&1
mkdir "%EXTRACT%" >nul 2>&1

REM --- 1) Prefer synced OneDrive folder (same PC / synced share) ---
set "SRC="
if defined OneDriveCommercial if exist "%OneDriveCommercial%\\wafer dashboard\\%ZIPNAME%" set "SRC=%OneDriveCommercial%\\wafer dashboard\\%ZIPNAME%"
if not defined SRC if defined OneDrive if exist "%OneDrive%\\wafer dashboard\\%ZIPNAME%" set "SRC=%OneDrive%\\wafer dashboard\\%ZIPNAME%"
if not defined SRC if exist "%USERPROFILE%\\OneDrive - Altera\\wafer dashboard\\%ZIPNAME%" set "SRC=%USERPROFILE%\\OneDrive - Altera\\wafer dashboard\\%ZIPNAME%"
if not defined SRC if exist "%USERPROFILE%\\OneDrive\\wafer dashboard\\%ZIPNAME%" set "SRC=%USERPROFILE%\\OneDrive\\wafer dashboard\\%ZIPNAME%"

if defined SRC (
  echo Found synced OneDrive zip:
  echo   !SRC!
  copy /Y "!SRC!" "%ZIPFILE%" >nul
  goto :extract
)

REM --- 2) Download from update-url.txt ---
set "URL="
if exist "%~dp0update-url.txt" (
  for /f "usebackq eol=# tokens=* delims=" %%U in ("%~dp0update-url.txt") do (
    if not defined URL if not "%%U"=="" set "URL=%%U"
  )
)

if not defined URL (
  echo Could not find the update zip.
  echo.
  echo Fix one of these:
  echo   A^) Sync the OneDrive folder "wafer dashboard" on this PC
  echo   B^) Put a SharePoint download/share link in update-url.txt
  echo.
  echo OneDrive folder:
  echo   https://altera-my.sharepoint.com/  ^(Documents\\wafer dashboard^)
  echo.
  pause
  exit /b 1
)

echo Downloading from update-url.txt ...
echo !URL!
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { Invoke-WebRequest -Uri '!URL!' -OutFile '%ZIPFILE%' -UseBasicParsing } catch { Write-Error $_; exit 1 }"
if errorlevel 1 (
  echo Download failed. Check update-url.txt and your network/SSO.
  pause
  exit /b 1
)

:extract
echo.
echo Backing up your CSV data...
mkdir "%TMPDIR%\\csv-bak\\bin-analysis" >nul 2>&1
mkdir "%TMPDIR%\\csv-bak\\probe" >nul 2>&1
copy /Y "%~dp0data\\bin-analysis\\*.csv" "%TMPDIR%\\csv-bak\\bin-analysis\\" >nul 2>&1
copy /Y "%~dp0data\\probe\\*.csv" "%TMPDIR%\\csv-bak\\probe\\" >nul 2>&1

echo Extracting update...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Expand-Archive -Path '%ZIPFILE%' -DestinationPath '%EXTRACT%' -Force"
if errorlevel 1 (
  echo Extract failed.
  pause
  exit /b 1
)

echo Overwriting app files...
xcopy /E /Y /I /Q "%EXTRACT%\\*" "%~dp0" >nul
if errorlevel 1 (
  echo Copy failed.
  pause
  exit /b 1
)

echo Restoring your CSV files...
copy /Y "%TMPDIR%\\csv-bak\\bin-analysis\\*.csv" "%~dp0data\\bin-analysis\\" >nul 2>&1
copy /Y "%TMPDIR%\\csv-bak\\probe\\*.csv" "%~dp0data\\probe\\" >nul 2>&1

rmdir /S /Q "%TMPDIR%" >nul 2>&1

echo.
echo Update complete.
if exist "%~dp0VERSION.txt" (
  echo New version:
  type "%~dp0VERSION.txt"
)
echo.
echo Run START-DASHBOARD.bat to open the new build.
echo.
pause
`,
)

write(
  path.join(out, 'VERSION.txt'),
  (() => {
    const verPath = path.join(root, 'VERSION')
    const ver = fs.existsSync(verPath)
      ? fs.readFileSync(verPath, 'utf8').trim()
      : '0.1'
    return `version=${ver}\nbuiltAt=${new Date().toISOString()}\n`
  })(),
)

assertAsciiScripts(out)

console.log('')
console.log('Portable package ready:')
console.log(' ', out)
console.log('')
console.log('Zip that folder and share it. START-DASHBOARD.bat auto-fetches Node LTS if missing.')
console.log('Users can later run UPDATE-DASHBOARD.bat to overwrite from OneDrive.')
