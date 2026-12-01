@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard: PULL CSV + START ===
echo Syncs CSVs from OneDrive, then starts the app.
echo No git pull / no code update.
echo Installs portable Node.js LTS if Node is missing.
echo.

call "%~dp0sync-csv-from-onedrive.bat"
if errorlevel 1 goto :fail

echo.
echo Starting dashboard ^(no git pull^)...
echo Opens http://localhost:5173
echo.

REM Prefer portable start if this is a packed folder
if exist "%~dp0server.js" if exist "%~dp0START-DASHBOARD.bat" (
  call "%~dp0START-DASHBOARD.bat"
  goto :eof
)

REM Ensure Node (system PATH or download portable LTS into runtime\node)
call "%~dp0ENSURE-NODE.bat"
if errorlevel 1 goto :fail

REM If only portable Node exists, put it on PATH for npm / node
where node >nul 2>&1
if errorlevel 1 (
  if exist "%~dp0runtime\node\node.exe" (
    set "PATH=%~dp0runtime\node;%PATH%"
    echo Using portable Node on PATH for this session.
  )
)

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js still not available after ENSURE-NODE.
  goto :fail
)

for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":5173 .*LISTENING"') do (
  echo Stopping old process on port 5173 ^(PID %%P^)...
  taskkill /F /PID %%P >nul 2>&1
)

if not exist "node_modules\" (
  echo node_modules missing - running npm install...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist ".next\" (
  echo No build found - running npm run build...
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
