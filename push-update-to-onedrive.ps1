# Download the latest portable build from GitHub and put it in the synced
# OneDrive "wafer dashboard" folder so other users can run UPDATE-DASHBOARD.bat.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$zipUrl = 'https://github.com/parthi8787/wafer-dashboard/releases/download/portable-latest/wafer-dashboard-portable.zip'
$zipName = 'wafer-dashboard-portable.zip'
$folderName = 'wafer dashboard'

function Get-OneDriveRoots {
  $roots = @()
  foreach ($e in @($env:OneDriveCommercial, $env:OneDrive,
      (Join-Path $env:USERPROFILE 'OneDrive - Altera'),
      (Join-Path $env:USERPROFILE 'OneDrive - Intel Corporation'),
      (Join-Path $env:USERPROFILE 'OneDrive'))) {
    if ($e -and (Test-Path -LiteralPath $e)) { $roots += $e }
  }
  return ($roots | Select-Object -Unique)
}

$target = $null
$cfgPath = Join-Path $Root 'onedrive-data.config.json'
if (Test-Path -LiteralPath $cfgPath) {
  try {
    $cfg = Get-Content -Raw -LiteralPath $cfgPath | ConvertFrom-Json
    if ($cfg.localSyncFolder) {
      $p = ([string]$cfg.localSyncFolder -replace '/', '\').TrimEnd('\')
      if (Test-Path -LiteralPath $p) { $target = $p }
    }
  } catch {}
}
if (-not $target) {
  foreach ($r in (Get-OneDriveRoots)) {
    $c = Join-Path $r $folderName
    if (Test-Path -LiteralPath $c) { $target = $c; break }
  }
}
if (-not $target) {
  Write-Host 'Could not find a synced OneDrive folder named "wafer dashboard" on this PC.'
  Write-Host 'Sync it first (SharePoint > Add shortcut / Sync), or set localSyncFolder'
  Write-Host 'in onedrive-data.config.json, then run this again.'
  exit 1
}

$tmp = Join-Path $env:TEMP ('wafer-update-' + [guid]::NewGuid().ToString('N') + '.zip')
Write-Host "Downloading latest build ..."
Write-Host "  $zipUrl"
Invoke-WebRequest -Uri $zipUrl -OutFile $tmp -UseBasicParsing
$len = (Get-Item -LiteralPath $tmp).Length
if ($len -lt 1MB) { throw "Download too small ($len bytes)" }

$dest = Join-Path $target $zipName
Copy-Item -LiteralPath $tmp -Destination $dest -Force
Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
Write-Host ("Copied to: {0}  ({1:N1} MB)" -f $dest, ($len / 1MB))
Write-Host 'Let OneDrive finish syncing, then users run UPDATE-DASHBOARD.bat.'
exit 0
