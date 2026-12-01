@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Pack + publish to OneDrive (overwrite old zip) ===
echo Folder: wafer dashboard
echo File:   wafer-dashboard-portable.zip
echo.
echo Tip ^(PowerShell^): run  .\publish-to-onedrive.bat
echo.

call npm run publish:onedrive
if errorlevel 1 (
  echo.
  echo Publish failed - see messages above.
  pause
  exit /b 1
)

echo.
echo Done. Old zip on OneDrive was overwritten.
echo Users can run UPDATE-DASHBOARD.bat to get this build.
echo.
pause
