@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Push latest portable build to OneDrive ===
echo Downloads the newest build from GitHub and overwrites
echo wafer-dashboard-portable.zip in your synced "wafer dashboard" folder.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0push-update-to-onedrive.ps1"
if errorlevel 1 (
  echo.
  echo Failed - see messages above.
  pause
  exit /b 1
)

echo.
echo Done.
pause
