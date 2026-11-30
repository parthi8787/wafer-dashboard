/**
 * Build a portable folder you can zip and share.
 * Recipients need only Node.js LTS — no Git, Python, or Cursor.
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
const build = spawnSync('npm', ['run', 'build'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
if (build.status !== 0) process.exit(build.status || 1)

const standalone = path.join(root, '.next', 'standalone')
if (!fs.existsSync(standalone)) {
  console.error('Missing .next/standalone — is output: "standalone" set in next.config.ts?')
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

// Data folders for CSV drops (keep README + samples if present, skip huge optional)
mkdirp(path.join(out, 'data', 'bin-analysis'))
mkdirp(path.join(out, 'data', 'probe'))

const baReadme = path.join(root, 'data', 'bin-analysis', 'README.md')
if (fs.existsSync(baReadme)) {
  fs.copyFileSync(baReadme, path.join(out, 'data', 'bin-analysis', 'README.md'))
}

// Copy small sample CSVs only (< 3 MB each) so demo works out of the box
for (const name of fs.readdirSync(path.join(root, 'data', 'bin-analysis'))) {
  if (!name.toLowerCase().endsWith('.csv')) continue
  const src = path.join(root, 'data', 'bin-analysis', name)
  const st = fs.statSync(src)
  if (st.size <= 3 * 1024 * 1024) {
    fs.copyFileSync(src, path.join(out, 'data', 'bin-analysis', name))
  }
}
const probeDir = path.join(root, 'data', 'probe')
if (fs.existsSync(probeDir)) {
  for (const name of fs.readdirSync(probeDir)) {
    if (!name.toLowerCase().endsWith('.csv')) continue
    const src = path.join(probeDir, name)
    const st = fs.statSync(src)
    if (st.size <= 5 * 1024 * 1024) {
      fs.copyFileSync(src, path.join(out, 'data', 'probe', name))
    }
  }
}

write(
  path.join(out, 'ENSURE-NODE.bat'),
  `@echo off
setlocal EnableExtensions
cd /d "%~dp0"

REM Prefer system Node if present
where node >nul 2>&1
if not errorlevel 1 (
  for /f "delims=" %%V in ('node -v 2^>nul') do echo Using system Node %%V
  exit /b 0
)

REM Prefer already-downloaded portable Node
if exist "%~dp0runtime\\node\\node.exe" (
  echo Using portable Node:
  "%~dp0runtime\\node\\node.exe" -v
  exit /b 0
)

echo.
echo Node.js not found. Downloading Node.js LTS ^(portable^) from nodejs.org ...
echo ^(one-time; needs internet^)
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0download-node-lts.ps1"
if errorlevel 1 (
  echo.
  echo Failed to download Node.js LTS.
  echo Install manually from https://nodejs.org then re-run START-DASHBOARD.bat
  exit /b 1
)

if not exist "%~dp0runtime\\node\\node.exe" (
  echo Portable Node.exe missing after download.
  exit /b 1
)

echo Portable Node ready:
"%~dp0runtime\\node\\node.exe" -v
exit /b 0
`,
)

write(
  path.join(out, 'download-node-lts.ps1'),
  `# Downloads portable Node.js LTS (win-x64 zip) into .\\runtime\\node
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root 'runtime'
$NodeDir = Join-Path $Runtime 'node'
$ZipPath = Join-Path $Runtime 'node-lts-win-x64.zip'
$Extract = Join-Path $Runtime '_extract'

New-Item -ItemType Directory -Force -Path $Runtime | Out-Null
if (Test-Path $Extract) { Remove-Item -Recurse -Force $Extract }

Write-Host 'Fetching latest LTS version from https://nodejs.org/dist/index.json ...'
$index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
$lts = $index | Where-Object { $_.lts -ne $false } | Select-Object -First 1
if (-not $lts) { throw 'Could not find an LTS release on nodejs.org' }

$ver = $lts.version   # e.g. v22.14.0
$folder = "node-$ver-win-x64"
$url = "https://nodejs.org/dist/$ver/$folder.zip"
Write-Host "Downloading $url"
Invoke-WebRequest -Uri $url -OutFile $ZipPath -UseBasicParsing

Write-Host 'Extracting...'
Expand-Archive -Path $ZipPath -DestinationPath $Extract -Force

$src = Join-Path $Extract $folder
if (-not (Test-Path (Join-Path $src 'node.exe'))) {
  throw "node.exe not found in extracted folder $src"
}

if (Test-Path $NodeDir) { Remove-Item -Recurse -Force $NodeDir }
Move-Item -Path $src -Destination $NodeDir

Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $Extract -ErrorAction SilentlyContinue

Write-Host "Installed portable Node to $NodeDir"
& (Join-Path $NodeDir 'node.exe') -v
`,
)

write(
  path.join(out, 'START-DASHBOARD.bat'),
  `@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard (portable) ===
echo.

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

echo Put your class CSV files in:
echo   %cd%\\data\\bin-analysis\\
echo Put probe CSV files in:
echo   %cd%\\data\\probe\\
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
  `Wafer Dashboard — portable package
=================================

Who this is for
---------------
People who only have CSV files (same format as your exports).
No Cursor, no Python, no GitHub required.

First time
----------
1. Unzip this folder anywhere (Desktop, USB, shared drive).
2. Double-click START-DASHBOARD.bat
   - If Node.js is missing, it downloads Node.js LTS from nodejs.org
     into runtime\\node\\ (one-time, needs internet).
   - No manual install from the website required.

Every time
----------
1. Copy your class CSV into:
     data\\bin-analysis\\
   (columns: lotid, enddate, prgnm, curfbin, lcode, tiuid, ...)
2. Double-click START-DASHBOARD.bat
3. Browser opens http://localhost:5173
4. Pick your CSV in the dropdown → Load
5. Press Ctrl+C in the black window to stop.

Probe Actuals (optional)
------------------------
Put probe CSVs in data\\probe\\ then open the Probe page in the app.

Notes
-----
- Do not delete the .next, node_modules, or runtime folders.
- If port 5173 is busy, close the other dashboard window and try again.
- Corporate proxy/firewall must allow https://nodejs.org for the first-run download.
- To update later without Git: run UPDATE-DASHBOARD.bat (pulls latest zip from OneDrive).
`,
)

write(
  path.join(out, 'README-SHARE.txt'),
  `Share this whole "wafer-dashboard-portable" folder (or zip it).
Recipients: double-click START-DASHBOARD.bat
(First run auto-downloads Node.js LTS if needed — no Git/Python/Cursor.)

To get a newer build later: double-click UPDATE-DASHBOARD.bat
(overwrites app files from OneDrive; keeps your CSV data).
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

console.log('')
console.log('Portable package ready:')
console.log(' ', out)
console.log('')
console.log('Zip that folder and share it. START-DASHBOARD.bat auto-fetches Node LTS if missing.')
console.log('Users can later run UPDATE-DASHBOARD.bat to overwrite from OneDrive.')
