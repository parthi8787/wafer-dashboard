# Detect OneDrive "wafer dashboard" path (and current app folder),
# then write/update onedrive-data.config.json.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$CfgPath = Join-Path $Root 'onedrive-data.config.json'
$FolderName = 'wafer dashboard'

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

function Find-WaferDashboardFolder {
  if ($env:WAFER_ONEDRIVE_FOLDER -and (Test-Path -LiteralPath $env:WAFER_ONEDRIVE_FOLDER)) {
    return (Resolve-Path -LiteralPath $env:WAFER_ONEDRIVE_FOLDER).Path
  }

  foreach ($r in (Get-OneDriveRoots)) {
    $c = Join-Path $r $FolderName
    if (Test-Path -LiteralPath $c) {
      return (Resolve-Path -LiteralPath $c).Path
    }
  }

  foreach ($r in (Get-OneDriveRoots)) {
    $hit = Get-ChildItem -LiteralPath $r -Directory -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -eq $FolderName } |
      Select-Object -First 1
    if ($hit) { return $hit.FullName }
  }

  # Prefer a path that already contains the expected CSVs
  foreach ($r in (Get-OneDriveRoots)) {
    $probe = Get-ChildItem -LiteralPath $r -Filter 'wafer-data.csv' -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '[\\/]probe[\\/]wafer-data\.csv$' } |
      Select-Object -First 1
    if ($probe) {
      return (Split-Path (Split-Path $probe.FullName -Parent) -Parent)
    }
  }

  # Last resort: construct expected path under first OneDrive root (even if not synced yet)
  foreach ($r in (Get-OneDriveRoots)) {
    return (Join-Path $r $FolderName)
  }
  return $null
}

Write-Host ''
Write-Host '=== Ensure onedrive-data.config.json ==='
Write-Host ("App folder (current): {0}" -f $Root)

$cfg = [ordered]@{
  localSyncFolder               = ''
  oneDriveFolder                = $FolderName
  driveUser                     = 'parthiban.parumjothee@altera.com'
  probeRelativePath             = 'probe/wafer-data.csv'
  classRelativePath             = 'bin-analysis/class-units.csv'
  idvpRelativePath              = 'probe/idvp-data.csv'
  idvpCsvUrl                    = ''
  probeCsvUrl                   = 'https://github.com/parthi8787/wafer-dashboard/releases/download/portable-latest/wafer-data.csv'
  classCsvUrl                   = 'https://github.com/parthi8787/wafer-dashboard/releases/download/portable-latest/class-units.csv'
  sharePointProbeFolder         = 'https://altera-my.sharepoint.com/my?id=%2Fpersonal%2Fparthiban%5Fparumjothee%5Faltera%5Fcom%2FDocuments%2Fwafer%20dashboard%2Fprobe&viewid=50512479%2Dc164%2D4c78%2D8330%2D3b463eba4ce9'
  sharePointBinAnalysisFolder   = 'https://altera-my.sharepoint.com/personal/parthiban_parumjothee_altera_com/Documents/wafer%20dashboard/bin-analysis?web=1'
  appFolder                     = ($Root -replace '\\', '/')
  _comment                      = 'localSyncFolder is auto-filled by start_dashboard.bat when possible. You can also set probeCsvUrl/classCsvUrl FILE share links.'
}

if (Test-Path -LiteralPath $CfgPath) {
  try {
    $existing = Get-Content -Raw -LiteralPath $CfgPath | ConvertFrom-Json
    foreach ($p in $existing.PSObject.Properties) {
      $cfg[$p.Name] = $p.Value
    }
  } catch {
    Write-Host "Existing config unreadable - recreating. ($($_.Exception.Message))"
  }
}

# Older configs have empty CSV URLs; fill them with the release defaults
$relBase = 'https://github.com/parthi8787/wafer-dashboard/releases/download/portable-latest/'
if (-not $cfg['probeCsvUrl']) { $cfg['probeCsvUrl'] = $relBase + 'wafer-data.csv' }
if (-not $cfg['classCsvUrl']) { $cfg['classCsvUrl'] = $relBase + 'class-units.csv' }

# Always refresh appFolder to the folder that launched the bat
$cfg['appFolder'] = ($Root -replace '\\', '/')

$existingSync = ''
if ($cfg.localSyncFolder) {
  $existingSync = ([string]$cfg.localSyncFolder -replace '/', '\').TrimEnd('\')
}

$needDetect = $true
if ($existingSync -and (Test-Path -LiteralPath $existingSync)) {
  Write-Host "Keeping localSyncFolder: $existingSync"
  $needDetect = $false
}

if ($needDetect) {
  $found = Find-WaferDashboardFolder
  if ($found) {
    $cfg['localSyncFolder'] = ($found -replace '\\', '/')
    Write-Host "Detected / set localSyncFolder: $($cfg.localSyncFolder)"
  } else {
    Write-Host 'Could not detect OneDrive "wafer dashboard" folder.'
    Write-Host 'Set localSyncFolder manually after OneDrive sync is available.'
  }
}

$cfg['oneDriveFolder'] = $FolderName
$json = $cfg | ConvertTo-Json -Depth 6
Set-Content -LiteralPath $CfgPath -Value $json -Encoding UTF8
Write-Host "Wrote: $CfgPath"
Write-Host ''
exit 0
