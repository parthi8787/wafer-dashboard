@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard: LATEST (main) ===
echo This pulls origin/main, rebuilds, then opens http://localhost:5173
echo (Do NOT use run-v0.0.bat - that opens the frozen old Version 0.0.)
echo.

REM --- always switch to latest main ---
git fetch origin main
if errorlevel 1 goto :fail

git checkout main
if errorlevel 1 (
  echo.
  echo Could not checkout main. If you have local edits blocking checkout, commit/stash them first.
  goto :fail
)

REM --- keep local CSV data (copied back after pull); back up local config, then reset it so the pull can run ---
if not exist ".\_csv_keep\bin-analysis" mkdir ".\_csv_keep\bin-analysis"
if not exist ".\_csv_keep\probe" mkdir ".\_csv_keep\probe"
copy /Y "data\bin-analysis\*.csv" ".\_csv_keep\bin-analysis\" >nul 2>&1
copy /Y "data\probe\*.csv" ".\_csv_keep\probe\" >nul 2>&1
copy /Y "onedrive-publish.config.json" ".\_csv_keep\onedrive-publish.config.json.bak" >nul 2>&1
git checkout -- data/bin-analysis data/probe onedrive-publish.config.json >nul 2>&1

git pull origin main
if errorlevel 1 goto :fail

copy /Y ".\_csv_keep\bin-analysis\*.csv" "data\bin-analysis\" >nul 2>&1
copy /Y ".\_csv_keep\probe\*.csv" "data\probe\" >nul 2>&1

echo.
echo On branch:
git branch --show-current
echo Latest commit:
git log -1 --oneline
echo.

REM --- stop any old server still bound to 5173 ---
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":5173 .*LISTENING"') do (
  echo Stopping old process on port 5173 ^(PID %%P^)...
  taskkill /F /PID %%P >nul 2>&1
)

echo.
echo Building latest dashboard...
call npm run build
if errorlevel 1 goto :fail

echo.
echo Starting LATEST server on http://localhost:5173
echo Browser will open in a few seconds...
echo Press Ctrl+C to stop the server.
echo.

REM Simple open - do NOT nest escaped quotes (that causes Windows cannot find '\')
start /b cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:5173"

call npm start
goto :eof

:fail
echo.
echo FAILED. Fix the error above, then re-run this file.
pause
exit /b 1
