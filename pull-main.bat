@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === Pull latest main (code only — do not overwrite local CSV files) ===
echo.

git checkout main
if errorlevel 1 goto :fail

REM Backup local CSVs before pull
if not exist ".\_csv_keep\bin-analysis" mkdir ".\_csv_keep\bin-analysis"
if not exist ".\_csv_keep\probe" mkdir ".\_csv_keep\probe"
copy /Y "data\bin-analysis\*.csv" ".\_csv_keep\bin-analysis\" >nul 2>&1
copy /Y "data\probe\*.csv" ".\_csv_keep\probe\" >nul 2>&1

git pull origin main
if errorlevel 1 goto :fail

REM Put local CSVs back (ignore any CSV changes from the pull)
copy /Y ".\_csv_keep\bin-analysis\*.csv" "data\bin-analysis\" >nul 2>&1
copy /Y ".\_csv_keep\probe\*.csv" "data\probe\" >nul 2>&1

echo.
echo Done. Branch:
git branch --show-current
git log -1 --oneline
echo.
echo Local CSV files under data\ were kept (not overwritten by the pull).
echo.
pause
goto :eof

:fail
echo.
echo FAILED. Fix the error above, then re-run.
pause
exit /b 1
