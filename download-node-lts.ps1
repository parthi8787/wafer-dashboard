# Downloads portable Node.js LTS (win-x64 zip) into .\runtime\node
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Runtime = Join-Path $Root 'runtime'
$NodeDir = Join-Path $Runtime 'node'
$ZipPath = Join-Path $Runtime 'node-lts-win-x64.zip'
$Extract = Join-Path $Runtime '_extract'

New-Item -ItemType Directory -Force -Path $Runtime | Out-Null
if (Test-Path $Extract) { Remove-Item -Recurse -Force $Extract }

Write-Host 'Fetching latest LTS version from https://nodejs.org/dist/index.json ...'
$index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
$lts = $index | Where-Object { $_.lts -ne $false } | Select-Object -First 1
if (-not $lts) { throw 'Could not find an LTS release on nodejs.org' }

$ver = $lts.version   # e.g. v22.14.0
$folder = "node-$ver-win-x64"
$url = "https://nodejs.org/dist/$ver/$folder.zip"
Write-Host "Downloading $url"
Invoke-WebRequest -Uri $url -OutFile $ZipPath -UseBasicParsing

Write-Host 'Extracting...'
Expand-Archive -Path $ZipPath -DestinationPath $Extract -Force

$src = Join-Path $Extract $folder
if (-not (Test-Path (Join-Path $src 'node.exe'))) {
  throw "node.exe not found in extracted folder $src"
}

if (Test-Path $NodeDir) { Remove-Item -Recurse -Force $NodeDir }
Move-Item -Path $src -Destination $NodeDir

Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $Extract -ErrorAction SilentlyContinue

Write-Host "Installed portable Node to $NodeDir"
& (Join-Path $NodeDir 'node.exe') -v
