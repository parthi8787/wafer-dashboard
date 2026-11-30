@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Build portable zip for teammates (Node only, no Git needed) ===
echo.

call npm run pack:portable
if errorlevel 1 goto :fail

echo.
echo Creating zip...
powershell -NoProfile -Command "Compress-Archive -Path 'dist\wafer-dashboard-portable\*' -DestinationPath 'dist\wafer-dashboard-portable.zip' -Force"
if errorlevel 1 (
  echo Zip step failed — you can still zip dist\wafer-dashboard-portable manually.
) else (
  echo.
  echo Ready to share:
  echo   dist\wafer-dashboard-portable.zip
)

echo.
echo Recipients: unzip and double-click START-DASHBOARD.bat
echo ^(first run auto-downloads Node.js LTS if needed^)
echo.
pause
goto :eof

:fail
echo.
echo FAILED.
pause
exit /b 1
