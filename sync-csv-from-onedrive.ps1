# Sync wafer-data.csv + class-units.csv into .\data\
# 1) Copy from synced OneDrive "wafer dashboard" folder
# 2) Else download from probeCsvUrl / classCsvUrl in onedrive-data.config.json
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$CfgPath = Join-Path $Root 'onedrive-data.config.json'
if (-not (Test-Path -LiteralPath $CfgPath)) {
  $CfgPath = Join-Path $Root 'onedrive-publish.config.json'
}

$cfg = $null
if (Test-Path -LiteralPath $CfgPath) {
  $cfg = Get-Content -Raw -LiteralPath $CfgPath | ConvertFrom-Json
}

$probeRel = if ($cfg.probeRelativePath) { $cfg.probeRelativePath -replace '/', '\' } else { 'probe\wafer-data.csv' }
$classRel = if ($cfg.classRelativePath) { $cfg.classRelativePath -replace '/', '\' } else { 'bin-analysis\class-units.csv' }
$probeUrl = if ($cfg.probeCsvUrl) { [string]$cfg.probeCsvUrl } else { '' }
$classUrl = if ($cfg.classCsvUrl) { [string]$cfg.classCsvUrl } else { '' }

$dstProbeDir = Join-Path $Root 'data\probe'
$dstClassDir = Join-Path $Root 'data\bin-analysis'
New-Item -ItemType Directory -Force -Path $dstProbeDir | Out-Null
New-Item -ItemType Directory -Force -Path $dstClassDir | Out-Null
$dstProbe = Join-Path $dstProbeDir 'wafer-data.csv'
$dstClass = Join-Path $dstClassDir 'class-units.csv'

Write-Host ''
Write-Host '=== Sync CSVs from OneDrive ==='
Write-Host "  $probeRel  -> data\probe\wafer-data.csv"
Write-Host "  $classRel  -> data\bin-analysis\class-units.csv"
Write-Host ''

function Find-OdRoot {
  if ($env:WAFER_ONEDRIVE_FOLDER -and (Test-Path -LiteralPath $env:WAFER_ONEDRIVE_FOLDER)) {
    return $env:WAFER_ONEDRIVE_FOLDER.TrimEnd('\')
  }
  if ($cfg.localSyncFolder) {
    $p = ($cfg.localSyncFolder -replace '/', '\').TrimEnd('\')
    if (Test-Path -LiteralPath $p) { return $p }
  }
  $candidates = @()
  foreach ($e in @($env:OneDriveCommercial, $env:OneDrive)) {
    if ($e) { $candidates += (Join-Path $e 'wafer dashboard') }
  }
  $candidates += @(
    (Join-Path $env:USERPROFILE 'OneDrive - Altera\wafer dashboard'),
    (Join-Path $env:USERPROFILE 'OneDrive - Intel Corporation\wafer dashboard'),
    (Join-Path $env:USERPROFILE 'OneDrive\wafer dashboard')
  )
  foreach ($c in ($candidates | Select-Object -Unique)) {
    if ($c -and (Test-Path -LiteralPath $c)) { return $c }
  }

  Write-Host 'Searching OneDrive for wafer dashboard\probe\wafer-data.csv ...'
  $roots = @()
  foreach ($e in @($env:OneDriveCommercial, $env:OneDrive,
      (Join-Path $env:USERPROFILE 'OneDrive - Altera'),
      (Join-Path $env:USERPROFILE 'OneDrive - Intel Corporation'),
      (Join-Path $env:USERPROFILE 'OneDrive'))) {
    if ($e -and (Test-Path -LiteralPath $e)) { $roots += $e }
  }
  foreach ($r in ($roots | Select-Object -Unique)) {
    $hit = Get-ChildItem -LiteralPath $r -Filter 'wafer-data.csv' -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '[\\/]wafer dashboard[\\/]probe[\\/]wafer-data\.csv$' } |
      Select-Object -First 1
    if ($hit) {
      return (Split-Path (Split-Path $hit.FullName -Parent) -Parent)
    }
  }
  return $null
}

function Copy-One {
  param($Src, $Dst, $Label)
  if (-not (Test-Path -LiteralPath $Src)) {
    Write-Host "MISSING: $Src"
    return $false
  }
  Write-Host "Copying $Label ..."
  Copy-Item -LiteralPath $Src -Destination $Dst -Force
  $len = (Get-Item -LiteralPath $Dst).Length
  Write-Host ("  OK  {0}  ({1} bytes)" -f $Label, $len)
  return $true
}

function Download-One {
  param($Url, $Dst, $Label)
  if (-not $Url) { return $false }
  Write-Host "Downloading $Label ..."
  Write-Host "  $Url"
  # SharePoint share links often need download=1
  $u = $Url
  if ($u -notmatch '[?&]download=1') {
    if ($u -match '\?') { $u = "$u&download=1" } else { $u = "$u?download=1" }
  }
  try {
    Invoke-WebRequest -Uri $u -OutFile $Dst -UseBasicParsing
    $len = (Get-Item -LiteralPath $Dst).Length
    if ($len -lt 64) { throw "Downloaded file too small ($len bytes) — link may require browser SSO" }
    Write-Host ("  OK  {0}  ({1} bytes)" -f $Label, $len)
    return $true
  } catch {
    Write-Host "  FAILED download: $($_.Exception.Message)"
    return $false
  }
}

$od = Find-OdRoot
$okProbe = $false
$okClass = $false

if ($od) {
  Write-Host "OneDrive folder: $od"
  $okProbe = Copy-One (Join-Path $od $probeRel) $dstProbe 'data\probe\wafer-data.csv'
  $okClass = Copy-One (Join-Path $od $classRel) $dstClass 'data\bin-analysis\class-units.csv'
} else {
  Write-Host 'No local synced "wafer dashboard" folder found.'
}

if (-not $okProbe) { $okProbe = Download-One $probeUrl $dstProbe 'data\probe\wafer-data.csv' }
if (-not $okClass) { $okClass = Download-One $classUrl $dstClass 'data\bin-analysis\class-units.csv' }

if ($okProbe -and $okClass) {
  Write-Host ''
  Write-Host 'CSV sync OK.'
  exit 0
}

Write-Host ''
Write-Host 'CSV sync incomplete.'
Write-Host ''
Write-Host 'Fix one of these:'
Write-Host '  A) Sync / Add shortcut to My files for "wafer dashboard", then set localSyncFolder'
Write-Host '     in onedrive-data.config.json, e.g.:'
Write-Host ('       "localSyncFolder": "C:/Users/{0}/OneDrive - Altera/wafer dashboard"' -f $env:USERNAME)
Write-Host '  B) Paste SharePoint "anyone in org" FILE share links into onedrive-data.config.json:'
Write-Host '       "probeCsvUrl": "https://...."'
Write-Host '       "classCsvUrl": "https://...."'
Write-Host ''

if ($cfg.sharePointProbeFolder) {
  Write-Host 'Opening SharePoint folders in your browser...'
  try { Start-Process $cfg.sharePointProbeFolder } catch {}
}
if ($cfg.sharePointBinAnalysisFolder) {
  try { Start-Process $cfg.sharePointBinAnalysisFolder } catch {}
}

exit 1
