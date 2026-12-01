# Sam2Ex PC verification build (web-desktop) + local static server
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Creator = 'C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe'
$Config = Join-Path $ProjectRoot 'build-config\web-desktop.json'
$LogDir = Join-Path $ProjectRoot 'build\logs'
$BuildLog = Join-Path $LogDir 'web-desktop-build.log'
$OutDir = Join-Path $ProjectRoot 'build\web-desktop'
$Port = 7456

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Get-Process -Name CocosCreator -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

# Free local static server before deleting OutDir (python -m http.server locks the folder).
Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name = 'python.exe' OR Name = 'pythonw.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -match "http\.server\s+$Port" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

if (Test-Path $BuildLog) { Remove-Item -Force $BuildLog }
if (Test-Path $OutDir) {
  $removed = $false
  for ($i = 0; $i -lt 8; $i++) {
    try {
      Remove-Item -Recurse -Force $OutDir -ErrorAction Stop
      $removed = $true
      break
    } catch {
      Write-Host "OutDir busy; retry $($i + 1)/8: $OutDir"
      Start-Sleep -Seconds 1
      Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    }
  }
  if (-not $removed -and (Test-Path $OutDir)) {
    Write-Host "Failed to remove locked OutDir: $OutDir"
    Write-Host 'Close the browser tab / stop python http.server on port 7456, then retry.'
    exit 33
  }
}

$buildArg = "platform=web-desktop;debug=true;configPath=$Config;stage=build;logDest=$BuildLog"
Write-Host "CocosCreator --project $ProjectRoot --build `"$buildArg`""
$proc = Start-Process -FilePath $Creator -ArgumentList @('--project', $ProjectRoot, '--build', $buildArg) -PassThru -NoNewWindow
$started = Get-Date
$timeoutSec = 600
$sawStart = $false
while (-not $proc.HasExited -and ((Get-Date) - $started).TotalSeconds -lt $timeoutSec) {
  Start-Sleep -Seconds 4
  if (-not (Test-Path $BuildLog)) { continue }
  $tail = Get-Content $BuildLog -Tail 12 -ErrorAction SilentlyContinue | Out-String
  if ($tail -match 'build task\(web-desktop\)|Build script|onBeforeBuild') {
    $sawStart = $true
  }
  if ($sawStart -and $tail -match 'build Task \(web-desktop\) Finished') {
    Write-Host 'Detected Finished; stopping Creator.'
    Start-Sleep -Seconds 2
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    break
  }
}
if (-not $proc.HasExited) {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}

$index = Join-Path $OutDir 'index.html'
if (-not (Test-Path $index)) {
  Write-Host 'web-desktop index.html missing'
  if (Test-Path $BuildLog) { Get-Content $BuildLog -Tail 60 }
  exit 34
}

# Creator web builds omit core named exports from cocos-js/cc.js; patch required for boot.
$patchScript = Join-Path $ProjectRoot 'tools\patch_web_desktop_cc_exports.py'
Write-Host "Patching web-desktop cc exports: $patchScript"
python $patchScript
if ($LASTEXITCODE -ne 0) {
  Write-Host "cc export patch failed with code $LASTEXITCODE"
  exit 35
}

Write-Host "PC build ready: $index"
Write-Host "Starting local server http://127.0.0.1:$Port/"
# Prefer python http.server from out dir
# Kill prior listener on this port if present
Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Set-Location $OutDir
Start-Process -FilePath 'python' -ArgumentList @('-m', 'http.server', "$Port") -WindowStyle Hidden
Start-Sleep -Seconds 1
Start-Process "http://127.0.0.1:$Port/"
Write-Host 'Open browser and verify: world buttons visible (not black), select world -> map markers.'
