@echo off
REM Sync CSVs only (shows full status). Useful to debug OneDrive sync.
setlocal EnableExtensions
cd /d "%~dp0"

call "%~dp0sync-csv-from-onedrive.bat"
set "ERR=%ERRORLEVEL%"
echo.
if "%ERR%"=="0" (
  echo Success. data\probe\wafer-data.csv and data\bin-analysis\class-units.csv are ready.
) else (
  echo Failed. Read the messages above, then fix onedrive-data.config.json.
)
echo.
pause
exit /b %ERR%
