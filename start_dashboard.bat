@echo off
REM Sync OneDrive CSVs, then start the dashboard.
REM Portable: calls START-DASHBOARD.bat. Git checkout: calls pull-csv-and-start.bat.
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === start_dashboard.bat ===
echo Syncs CSVs from OneDrive, then starts the app.
echo.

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
  echo CSV sync failed. Fix onedrive-data.config.json and re-run.
  pause
  exit /b 1
)

echo.
echo No START-DASHBOARD.bat / pull-csv-and-start.bat found.
echo CSVs synced. Start the app manually.
pause
exit /b 0
