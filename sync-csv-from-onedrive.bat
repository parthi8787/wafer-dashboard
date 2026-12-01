@echo off
REM Sync wafer-data.csv + class-units.csv from OneDrive into .\data\
REM Works in a git checkout OR the portable zip. Does not start the server.
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo === Sync CSVs from OneDrive ===
echo   probe\wafer-data.csv           -^> data\probe\wafer-data.csv
echo   bin-analysis\class-units.csv   -^> data\bin-analysis\class-units.csv
echo.

set "OD_ROOT="
set "CFG=%~dp0onedrive-data.config.json"
if not exist "%CFG%" if exist "%~dp0onedrive-publish.config.json" set "CFG=%~dp0onedrive-publish.config.json"

REM 1) Env override
if defined WAFER_ONEDRIVE_FOLDER if exist "%WAFER_ONEDRIVE_FOLDER%\" (
  set "OD_ROOT=%WAFER_ONEDRIVE_FOLDER%"
  goto :have_root
)

REM 2) localSyncFolder from config
if exist "%CFG%" (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='%CFG%'; $c=Get-Content -Raw -LiteralPath $p | ConvertFrom-Json; if($c.localSyncFolder){ Write-Output (($c.localSyncFolder -replace '/','\').TrimEnd('\')) }"`) do (
    if exist "%%~I\" set "OD_ROOT=%%~I"
  )
)
if defined OD_ROOT goto :have_root

REM 3) Common synced / "Add shortcut to My files" paths
if defined OneDriveCommercial if exist "%OneDriveCommercial%\wafer dashboard\" set "OD_ROOT=%OneDriveCommercial%\wafer dashboard"
if not defined OD_ROOT if defined OneDrive if exist "%OneDrive%\wafer dashboard\" set "OD_ROOT=%OneDrive%\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive - Altera\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive - Altera\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive - Intel Corporation\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive - Intel Corporation\wafer dashboard"
if not defined OD_ROOT if exist "%USERPROFILE%\OneDrive\wafer dashboard\" set "OD_ROOT=%USERPROFILE%\OneDrive\wafer dashboard"
if defined OD_ROOT goto :have_root

REM 4) Search OneDrive trees for wafer dashboard\probe\wafer-data.csv
echo Searching OneDrive for wafer dashboard\probe\wafer-data.csv ...
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$roots=@(); foreach($e in @($env:OneDriveCommercial,$env:OneDrive,(Join-Path $env:USERPROFILE 'OneDrive - Altera'),(Join-Path $env:USERPROFILE 'OneDrive - Intel Corporation'),(Join-Path $env:USERPROFILE 'OneDrive'))){ if($e -and (Test-Path -LiteralPath $e)){ $roots += $e } }; foreach($r in ($roots | Select-Object -Unique)){ $hit=Get-ChildItem -LiteralPath $r -Filter 'wafer-data.csv' -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match '[\\/]wafer dashboard[\\/]probe[\\/]wafer-data\\.csv$' } | Select-Object -First 1; if($hit){ Write-Output (Split-Path (Split-Path $hit.FullName -Parent) -Parent); break } }"`) do (
  if exist "%%~I\" set "OD_ROOT=%%~I"
)

:have_root
if not defined OD_ROOT (
  echo.
  echo Could not find synced folder: wafer dashboard
  echo.
  echo Setup once on this PC:
  echo   1. Open the SharePoint probe / bin-analysis folder links
  echo      ^(see onedrive-data.config.json^)
  echo   2. Click "Add shortcut to My files" ^(or Sync^)
  echo   3. Wait for OneDrive to finish syncing
  echo   4. Edit onedrive-data.config.json:
  echo        "localSyncFolder": "C:/Users/%USERNAME%/OneDrive - Altera/wafer dashboard"
  echo   5. Re-run this file
  echo.
  echo Or for this window only:
  echo   set WAFER_ONEDRIVE_FOLDER=C:\Users\%USERNAME%\OneDrive - Altera\wafer dashboard
  exit /b 1
)

echo OneDrive folder: %OD_ROOT%

set "PROBE_REL=probe\wafer-data.csv"
set "CLASS_REL=bin-analysis\class-units.csv"
if exist "%CFG%" (
  for /f "usebackq tokens=1,2 delims=|" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='%CFG%'; $c=Get-Content -Raw -LiteralPath $p | ConvertFrom-Json; $pr= if($c.probeRelativePath){$c.probeRelativePath}else{'probe/wafer-data.csv'}; $cr= if($c.classRelativePath){$c.classRelativePath}else{'bin-analysis/class-units.csv'}; Write-Output ((($pr -replace '/','\')) + '|' + (($cr -replace '/', '\')))"`) do (
    set "PROBE_REL=%%A"
    set "CLASS_REL=%%B"
  )
)

set "SRC_PROBE=%OD_ROOT%\%PROBE_REL%"
set "SRC_CLASS=%OD_ROOT%\%CLASS_REL%"
set "DST_PROBE=%~dp0data\probe\wafer-data.csv"
set "DST_CLASS=%~dp0data\bin-analysis\class-units.csv"

if not exist "%~dp0data\probe\" mkdir "%~dp0data\probe\"
if not exist "%~dp0data\bin-analysis\" mkdir "%~dp0data\bin-analysis\"

set "COPY_FAIL=0"

if exist "%SRC_PROBE%" (
  echo Copying wafer-data.csv ...
  copy /Y "%SRC_PROBE%" "%DST_PROBE%" >nul
  if errorlevel 1 (
    echo FAILED: %SRC_PROBE%
    set "COPY_FAIL=1"
  ) else (
    for %%A in ("%DST_PROBE%") do echo   OK  data\probe\wafer-data.csv  ^(%%~zA bytes^)
  )
) else (
  echo MISSING: %SRC_PROBE%
  set "COPY_FAIL=1"
)

if exist "%SRC_CLASS%" (
  echo Copying class-units.csv ...
  copy /Y "%SRC_CLASS%" "%DST_CLASS%" >nul
  if errorlevel 1 (
    echo FAILED: %SRC_CLASS%
    set "COPY_FAIL=1"
  ) else (
    for %%A in ("%DST_CLASS%") do echo   OK  data\bin-analysis\class-units.csv  ^(%%~zA bytes^)
  )
) else (
  echo MISSING: %SRC_CLASS%
  set "COPY_FAIL=1"
)

if "%COPY_FAIL%"=="1" (
  echo.
  echo CSV sync incomplete.
  exit /b 1
)

echo.
echo CSV sync OK.
exit /b 0
