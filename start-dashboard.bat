@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Wafer Dashboard: START ONLY ===
echo No git pull / no update — starts the app already on this PC.
echo Opens http://localhost:5173
echo.
echo To pull latest code instead, use update-and-start.bat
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
