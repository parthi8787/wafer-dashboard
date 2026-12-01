@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo === Wafer Dashboard: PULL CSV + START ===
echo Downloads latest CSVs from OneDrive ^(synced folder^), then starts the app.
echo No git pull / no code update.
echo.
echo Sources:
echo   probe\wafer-data.csv
echo   bin-analysis\class-units.csv
echo.

REM ---------------------------------------------------------------------------
REM Resolve OneDrive "wafer dashboard" folder (first match wins)
REM Override anytime: set WAFER_ONEDRIVE_FOLDER=C:\path\to\wafer dashboard
REM ---------------------------------------------------------------------------
set "OD_ROOT="

if defined WAFER_ONEDRIVE_FOLDER if exist "%WAFER_ONEDRIVE_FOLDER%\" set "OD_ROOT=%WAFER_ONEDRIVE_FOLDER%"

if not defined OD_ROOT if exist "onedrive-publish.config.json" (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "$c=Get-Content -Raw 'onedrive-publish.config.json'|ConvertFrom-Json; if($c.localSyncFolder){$c.localSyncFolder}"`) do (
    if exist "%%~I\" set "OD_ROOT=%%~I"
  )
)

if not defined OD_ROOT if defined OneDriveCommercial if exist "%OneDriveCommercial%\wafer dashboard\" set "OD_ROOT=%OneDriveCommercial%\wafer dashboard"
if not defined OD_ROOT if defined OneDrive if exist "%OneDrive%\wafer dashboard\" set "OD_ROOT=%OneDrive%\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive - Altera\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive - Altera\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive - Intel Corporation\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive - Intel Corporation\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive\wafer dashboard"

if not defined OD_ROOT (
  echo Could not find synced OneDrive folder: wafer dashboard
  echo.
  echo Sync these SharePoint folders with the OneDrive client, then re-run:
  echo   probe:        .../Documents/wafer dashboard/probe
  echo   bin-analysis: .../Documents/wafer dashboard/bin-analysis
  echo   ^(see ONEDRIVE-PUBLISH.md for full SharePoint links^)
  echo.
  echo Or set the local path and re-run:
  echo   set WAFER_ONEDRIVE_FOLDER=C:\Users\%USERNAME%\OneDrive - Altera\wafer dashboard
  echo   pull-csv-and-start.bat
  echo.
  echo Optional: set "localSyncFolder" in onedrive-publish.config.json
  goto :fail
)

echo OneDrive folder: %OD_ROOT%
echo.

set "SRC_PROBE=%OD_ROOT%\probe\wafer-data.csv"
set "SRC_CLASS=%OD_ROOT%\bin-analysis\class-units.csv"
set "DST_PROBE=%~dp0data\probe\wafer-data.csv"
set "DST_CLASS=%~dp0data\bin-analysis\class-units.csv"

if not exist "%~dp0data\probe\" mkdir "%~dp0data\probe\"
if not exist "%~dp0data\bin-analysis\" mkdir "%~dp0data\bin-analysis\"

set "COPY_FAIL=0"

if exist "%SRC_PROBE%" (
  echo Copying wafer-data.csv ...
  copy /Y "%SRC_PROBE%" "%DST_PROBE%" >nul
  if errorlevel 1 (
    echo FAILED to copy wafer-data.csv
    set "COPY_FAIL=1"
  ) else (
    for %%A in ("%DST_PROBE%") do echo   OK  data\probe\wafer-data.csv  ^(%%~zA bytes^)
  )
) else (
  echo MISSING: %SRC_PROBE%
  echo   Put wafer-data.csv in OneDrive folder: wafer dashboard\probe\
  set "COPY_FAIL=1"
)

if exist "%SRC_CLASS%" (
  echo Copying class-units.csv ...
  copy /Y "%SRC_CLASS%" "%DST_CLASS%" >nul
  if errorlevel 1 (
    echo FAILED to copy class-units.csv
    set "COPY_FAIL=1"
  ) else (
    for %%A in ("%DST_CLASS%") do echo   OK  data\bin-analysis\class-units.csv  ^(%%~zA bytes^)
  )
) else (
  echo MISSING: %SRC_CLASS%
  echo   Put class-units.csv in OneDrive folder: wafer dashboard\bin-analysis\
  set "COPY_FAIL=1"
)

if "%COPY_FAIL%"=="1" (
  echo.
  echo CSV sync incomplete. Fix the missing files above, then re-run.
  goto :fail
)

echo.
echo CSV sync done. Starting dashboard ^(no git pull^)...
echo Opens http://localhost:5173
echo.

REM Stop any old server still bound to 5173
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":5173 .*LISTENING"') do (
  echo Stopping old process on port 5173 ^(PID %%P^)...
  taskkill /F /PID %%P >nul 2>&1
)

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js not found on PATH.
  echo Install from https://nodejs.org or use the portable START-DASHBOARD.bat package.
  goto :fail
)

if not exist "node_modules\" (
  echo node_modules missing — running npm install...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist ".next\" (
  echo No build found — running npm run build...
  call npm run build
  if errorlevel 1 goto :fail
) else (
  echo Using existing build ^(.next^). Skip rebuild.
)

echo.
echo Starting server on http://localhost:5173
echo Browser will open in a few seconds...
echo Press Ctrl+C to stop the server.
echo.

start /b cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:5173"

call npm start
goto :eof

:fail
echo.
echo FAILED. Fix the error above, then re-run this file.
pause
exit /b 1
