@echo off
REM Thin wrapper — real logic in sync-csv-from-onedrive.ps1
setlocal EnableExtensions
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-csv-from-onedrive.ps1"
exit /b %ERRORLEVEL%
