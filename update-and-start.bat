@echo off
setlocal
cd /d "%~dp0"

echo.
echo === Wafer Dashboard: pull main + build + start ===
echo.

REM Always latest main (do not use run-v0.0.bat for new work)
git fetch origin main
git checkout main
if errorlevel 1 goto :fail
git pull origin main
if errorlevel 1 goto :fail

echo.
call npm run build
if errorlevel 1 goto :fail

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
