@echo off
setlocal EnableExtensions
cd /d "%~dp0"

REM Prefer system Node if present
where node >nul 2>&1
if not errorlevel 1 (
  for /f "delims=" %%V in ('node -v 2^>nul') do echo Using system Node %%V
  exit /b 0
)

REM Prefer already-downloaded portable Node
if exist "%~dp0runtime\node\node.exe" (
  echo Using portable Node:
  "%~dp0runtime\node\node.exe" -v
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
  echo Install manually from https://nodejs.org then re-run.
  exit /b 1
)

if not exist "%~dp0runtime\node\node.exe" (
  echo Portable Node.exe missing after download.
  exit /b 1
)

echo Portable Node ready:
"%~dp0runtime\node\node.exe" -v
exit /b 0
