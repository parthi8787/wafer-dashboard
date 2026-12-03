# Sync wafer-data.csv + class-units.csv into .\data\
# Order: local OneDrive copy -> filename search -> probeCsvUrl/classCsvUrl -> Graph (optional secrets)
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

function Read-JsonFile([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  return (Get-Content -Raw -LiteralPath $Path | ConvertFrom-Json)
}

$cfg = Read-JsonFile (Join-Path $Root 'onedrive-data.config.json')
if (-not $cfg) { $cfg = Read-JsonFile (Join-Path $Root 'onedrive-publish.config.json') }
$secrets = Read-JsonFile (Join-Path $Root 'onedrive-secrets.json')

$probeRel = if ($cfg.probeRelativePath) { $cfg.probeRelativePath -replace '/', '\' } else { 'probe\wafer-data.csv' }
$classRel = if ($cfg.classRelativePath) { $cfg.classRelativePath -replace '/', '\' } else { 'bin-analysis\class-units.csv' }
$probeUrl = if ($cfg.probeCsvUrl) { [string]$cfg.probeCsvUrl } else { '' }
$classUrl = if ($cfg.classCsvUrl) { [string]$cfg.classCsvUrl } else { '' }
$driveUser = 'parthiban.parumjothee@altera.com'
if ($cfg -and $cfg.driveUser) { $driveUser = [string]$cfg.driveUser }
if ($secrets -and $secrets.driveUser) { $driveUser = [string]$secrets.driveUser }
$folderName = 'wafer dashboard'
if ($cfg -and $cfg.oneDriveFolder) { $folderName = [string]$cfg.oneDriveFolder }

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

function Find-OdRoot {
  if ($env:WAFER_ONEDRIVE_FOLDER -and (Test-Path -LiteralPath $env:WAFER_ONEDRIVE_FOLDER)) {
    return $env:WAFER_ONEDRIVE_FOLDER.TrimEnd('\')
  }
  if ($cfg.localSyncFolder) {
    $p = ($cfg.localSyncFolder -replace '/', '\').TrimEnd('\')
    if (Test-Path -LiteralPath $p) { return $p }
  }
  foreach ($r in (Get-OneDriveRoots)) {
    $c = Join-Path $r 'wafer dashboard'
    if (Test-Path -LiteralPath $c) { return $c }
  }
  Write-Host 'Searching OneDrive for folder named "wafer dashboard" ...'
  foreach ($r in (Get-OneDriveRoots)) {
    $hit = Get-ChildItem -LiteralPath $r -Directory -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -eq 'wafer dashboard' } |
      Select-Object -First 1
    if ($hit) { return $hit.FullName }
  }
  return $null
}

function Find-FileByName([string]$FileName) {
  foreach ($r in (Get-OneDriveRoots)) {
    $hit = Get-ChildItem -LiteralPath $r -Filter $FileName -Recurse -ErrorAction SilentlyContinue |
      Select-Object -First 1
    if ($hit) { return $hit.FullName }
  }
  return $null
}

function Copy-One([string]$Src, [string]$Dst, [string]$Label) {
  if (-not $Src -or -not (Test-Path -LiteralPath $Src)) {
    Write-Host "MISSING: $Src"
    return $false
  }
  Write-Host "Copying $Label ..."
  Write-Host "  from $Src"
  Copy-Item -LiteralPath $Src -Destination $Dst -Force
  $len = (Get-Item -LiteralPath $Dst).Length
  Write-Host ("  OK  ({0:N0} bytes)" -f $len)
  return $true
}

function Download-One([string]$Url, [string]$Dst, [string]$Label) {
  if (-not $Url) { return $false }
  Write-Host "Downloading $Label ..."
  Write-Host "  $Url"
  $u = $Url
  if ($u -match '(sharepoint\.com|1drv\.ms|onedrive\.live\.com)' -and $u -notmatch '[?&]download=1') {
    if ($u -match '\?') { $u = "$u&download=1" } else { $u = "$u?download=1" }
  }
  try {
    Invoke-WebRequest -Uri $u -OutFile $Dst -UseBasicParsing
    $len = (Get-Item -LiteralPath $Dst).Length
    if ($len -lt 64) { throw "Downloaded file too small ($len bytes) - link may need browser login" }
    Write-Host ("  OK  ({0:N0} bytes)" -f $len)
    return $true
  } catch {
    Write-Host "  FAILED: $($_.Exception.Message)"
    return $false
  }
}

function Get-GraphToken {
  $tenant = $env:AZURE_TENANT_ID
  $clientId = $env:AZURE_CLIENT_ID
  $clientSecret = $env:AZURE_CLIENT_SECRET
  if ($secrets) {
    if ($secrets.AZURE_TENANT_ID) { $tenant = [string]$secrets.AZURE_TENANT_ID }
    if ($secrets.AZURE_CLIENT_ID) { $clientId = [string]$secrets.AZURE_CLIENT_ID }
    if ($secrets.AZURE_CLIENT_SECRET) { $clientSecret = [string]$secrets.AZURE_CLIENT_SECRET }
  }
  if (-not $tenant -or -not $clientId -or -not $clientSecret) { return $null }

  $body = @{
    client_id     = $clientId
    client_secret = $clientSecret
    scope         = 'https://graph.microsoft.com/.default'
    grant_type    = 'client_credentials'
  }
  $res = Invoke-RestMethod -Method Post -Uri "https://login.microsoftonline.com/$tenant/oauth2/v2.0/token" -Body $body
  return $res.access_token
}

function Download-Graph([string]$RemoteRel, [string]$Dst, [string]$Label, [string]$Token) {
  if (-not $Token) { return $false }
  $remotePath = ($folderName + '/' + ($RemoteRel -replace '\\', '/')).Trim('/')
  $encoded = ($remotePath.Split('/') | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/'
  $url = "https://graph.microsoft.com/v1.0/users/$([uri]::EscapeDataString($driveUser))/drive/root:/${encoded}:/content"
  Write-Host "Downloading $Label via Microsoft Graph ..."
  Write-Host "  $remotePath"
  try {
    Invoke-WebRequest -Uri $url -Headers @{ Authorization = "Bearer $Token" } -OutFile $Dst -UseBasicParsing
    $len = (Get-Item -LiteralPath $Dst).Length
    if ($len -lt 64) { throw "Graph download too small ($len bytes)" }
    Write-Host ("  OK  ({0:N0} bytes)" -f $len)
    return $true
  } catch {
    Write-Host "  FAILED Graph: $($_.Exception.Message)"
    return $false
  }
}

$okProbe = $false
$okClass = $false

$od = Find-OdRoot
if ($od) {
  Write-Host "OneDrive folder: $od"
  $okProbe = Copy-One (Join-Path $od $probeRel) $dstProbe 'data\probe\wafer-data.csv'
  $okClass = Copy-One (Join-Path $od $classRel) $dstClass 'data\bin-analysis\class-units.csv'
} else {
  Write-Host 'No local synced "wafer dashboard" folder found.'
}

if (-not $okProbe) {
  $found = Find-FileByName 'wafer-data.csv'
  if ($found) { $okProbe = Copy-One $found $dstProbe 'data\probe\wafer-data.csv' }
}
if (-not $okClass) {
  $found = Find-FileByName 'class-units.csv'
  if ($found) { $okClass = Copy-One $found $dstClass 'data\bin-analysis\class-units.csv' }
}

if (-not $okProbe) { $okProbe = Download-One $probeUrl $dstProbe 'data\probe\wafer-data.csv' }
if (-not $okClass) { $okClass = Download-One $classUrl $dstClass 'data\bin-analysis\class-units.csv' }

if (-not $okProbe -or -not $okClass) {
  $token = $null
  try { $token = Get-GraphToken } catch { Write-Host "Graph token skipped: $($_.Exception.Message)" }
  if ($token) {
    if (-not $okProbe) { $okProbe = Download-Graph $probeRel $dstProbe 'data\probe\wafer-data.csv' $token }
    if (-not $okClass) { $okClass = Download-Graph $classRel $dstClass 'data\bin-analysis\class-units.csv' $token }
  } else {
    Write-Host 'Graph credentials not set (optional). Use env AZURE_* or onedrive-secrets.json'
  }
}

# Optional IDVP parametric CSV (Sort Bin Analysis > IDVP). Never fails the sync.
$idvpRel = if ($cfg.idvpRelativePath) { $cfg.idvpRelativePath -replace '/', '\' } else { 'probe\idvp-data.csv' }
$idvpUrl = if ($cfg.idvpCsvUrl) { [string]$cfg.idvpCsvUrl } else { '' }
$dstIdvp = Join-Path $dstProbeDir 'idvp-data.csv'
$okIdvp = $false
if ($od -and (Test-Path -LiteralPath (Join-Path $od $idvpRel))) {
  $okIdvp = Copy-One (Join-Path $od $idvpRel) $dstIdvp 'data\probe\idvp-data.csv'
}
if (-not $okIdvp -and $idvpUrl) {
  $okIdvp = Download-One $idvpUrl $dstIdvp 'data\probe\idvp-data.csv'
}
if (-not $okIdvp -and -not (Test-Path -LiteralPath $dstIdvp)) {
  Write-Host 'IDVP csv not found (optional) - IDVP tab stays empty until probe\idvp-data.csv exists.'
}

if ($okProbe -and $okClass) {
  Write-Host ''
  Write-Host 'CSV sync OK.'
  exit 0
}

Write-Host ''
Write-Host 'CSV sync incomplete.'
if (-not $okProbe) { Write-Host '  - wafer-data.csv NOT loaded' }
if (-not $okClass) { Write-Host '  - class-units.csv NOT loaded' }
Write-Host ''
Write-Host 'Fix one of these:'
Write-Host '  A) Put files under synced OneDrive: wafer dashboard\probe\ and \bin-analysis\'
Write-Host '     then set localSyncFolder in onedrive-data.config.json'
Write-Host '  B) Paste FILE share links into probeCsvUrl / classCsvUrl'
Write-Host '  C) Add onedrive-secrets.json with AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_CLIENT_SECRET'
Write-Host ''

if ($cfg.sharePointProbeFolder) {
  try { Start-Process $cfg.sharePointProbeFolder } catch {}
}
if ($cfg.sharePointBinAnalysisFolder) {
  try { Start-Process $cfg.sharePointBinAnalysisFolder } catch {}
}

exit 1
