@echo off
REM Auto-detect OneDrive path into onedrive-data.config.json, sync CSVs, start app.
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === start_dashboard.bat ===
echo 1^) Detect OneDrive path -^> onedrive-data.config.json
echo 2^) Sync CSVs
echo 3^) Start dashboard
echo.

if exist "%~dp0ensure-onedrive-config.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ensure-onedrive-config.ps1"
  if errorlevel 1 (
    echo Warning: could not update onedrive-data.config.json
    echo.
  )
) else (
  echo Warning: ensure-onedrive-config.ps1 missing
  echo.
)

if exist "%~dp0START-DASHBOARD.bat" (
  call "%~dp0START-DASHBOARD.bat"
  goto :eof
)

if exist "%~dp0pull-csv-and-start.bat" (
  call "%~dp0pull-csv-and-start.bat"
  goto :eof
)

call "%~dp0sync-csv-from-onedrive.bat"
if errorlevel 1 (
  echo.
  echo CSV sync failed. Check onedrive-data.config.json and re-run.
  pause
  exit /b 1
)

echo.
echo No START-DASHBOARD.bat / pull-csv-and-start.bat found.
echo CSVs synced. Start the app manually.
pause
exit /b 0
