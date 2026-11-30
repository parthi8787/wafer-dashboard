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
  path.join(out, 'START-DASHBOARD.bat'),
  `@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard (portable) ===
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed or not on PATH.
  echo Install Node.js LTS from https://nodejs.org then re-run this file.
  echo.
  pause
  exit /b 1
)

echo Node:
node -v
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

node server.js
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

One-time setup
--------------
1. Install Node.js LTS (Windows installer):
   https://nodejs.org
2. Unzip this folder anywhere (Desktop, USB, shared drive).

Every time you use it
---------------------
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
- You need Node.js installed once; you do NOT need to run npm install.
- Do not delete the .next or node_modules folders inside this package.
- If port 5173 is busy, close the other dashboard window and try again.
`,
)

write(
  path.join(out, 'README-SHARE.txt'),
  `Share this whole "wafer-dashboard-portable" folder (or zip it).
Recipients: install Node.js LTS once, then double-click START-DASHBOARD.bat.
`,
)

console.log('')
console.log('Portable package ready:')
console.log(' ', out)
console.log('')
console.log('Zip that folder and share it. Recipients need Node.js LTS only.')
