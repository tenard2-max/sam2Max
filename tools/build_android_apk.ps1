# Sam2Ex Android APK build via Cocos Creator CLI + Gradle
$ErrorActionPreference = 'Stop'

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Creator = 'C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe'
$Sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$Ndk = Join-Path $Sdk 'ndk\23.2.8568313'
$JavaHome = 'C:\Program Files\Android\Android Studio\jbr'
$Config = Join-Path $ProjectRoot 'build-config\android.json'
$LogDir = Join-Path $ProjectRoot 'build\logs'
$BuildLog = Join-Path $LogDir 'android-build.log'
$GradleLog = Join-Path $LogDir 'gradle-assemble.log'
$ProjectLog = Join-Path $ProjectRoot 'temp\logs\project.log'
$ProjDir = Join-Path $ProjectRoot 'build\android\proj'
$GradleProps = Join-Path $ProjDir 'gradle.properties'

function Write-Section([string]$Title) { Write-Host "`n=== $Title ===" }
function Assert-Path([string]$Path, [string]$Label) {
  if (-not (Test-Path $Path)) { throw "$Label not found: $Path" }
}
function Stop-StaleCreator {
  Get-Process -Name 'CocosCreator' -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Host "Stopping CocosCreator PID=$($_.Id)"
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
  }
}
function Show-RecentErrors([string[]]$Paths) {
  foreach ($p in $Paths) {
    if (-not (Test-Path $p)) { continue }
    Write-Section "errors in $p"
    Select-String -Path $p -Pattern 'error:|Error:|FAILED|Assertion failed|Init asset worker failed|BUILD FAILED' |
      Select-Object -Last 40 | ForEach-Object { $_.Line }
  }
}

Assert-Path $Creator 'Cocos Creator'
Assert-Path $Sdk 'Android SDK'
Assert-Path $Ndk 'Android NDK'
Assert-Path $JavaHome 'JAVA_HOME'
Assert-Path $Config 'Build config'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
Stop-StaleCreator

$env:JAVA_HOME = $JavaHome
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$env:NDK_ROOT = $Ndk
$env:PATH = "$JavaHome\bin;$Sdk\cmake\3.22.1\bin;$Sdk\platform-tools;$Sdk\cmdline-tools\latest\bin;$env:PATH"

Write-Host "JAVA_HOME=$env:JAVA_HOME"
Write-Host "ANDROID_SDK_ROOT=$env:ANDROID_SDK_ROOT"
Write-Host "NDK_ROOT=$env:NDK_ROOT"

# 1) Cocos generate native project (with timeout — Creator often hangs after success)
Write-Section 'Cocos stage=build'
if (Test-Path $BuildLog) { Remove-Item -Force $BuildLog }
$buildArg = "platform=android;debug=true;configPath=$Config;stage=build;logDest=$BuildLog"
$started = Get-Date
$proc = Start-Process -FilePath $Creator -ArgumentList @('--project', $ProjectRoot, '--build', $buildArg) -PassThru -NoNewWindow
$timeoutSec = 900
$finishedMarker = $false
while (-not $proc.HasExited -and ((Get-Date) - $started).TotalSeconds -lt $timeoutSec) {
  Start-Sleep -Seconds 5
  if (Test-Path $BuildLog) {
    $tail = Get-Content $BuildLog -Tail 5 -ErrorAction SilentlyContinue | Out-String
    if ($tail -match 'build Task \(android\) Finished') {
      $finishedMarker = $true
      Write-Host 'Detected build Finished marker; stopping Creator (known CLI hang).'
      Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
      Start-Sleep -Seconds 2
      break
    }
  }
  if (Test-Path $ProjectLog) {
    $fatal = Select-String -Path $ProjectLog -Pattern 'Init asset worker failed|Layer collision' | Select-Object -First 1
    if ($fatal) {
      Write-Host 'Fatal asset-db error detected; aborting.'
      Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
      Show-RecentErrors @($ProjectLog, $BuildLog)
      exit 34
    }
  }
}
if (-not $proc.HasExited) {
  Write-Host "Creator still running after ${timeoutSec}s; killing."
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}
$elapsed = [int]((Get-Date) - $started).TotalSeconds
Write-Host "Creator elapsed=${elapsed}s finishedMarker=$finishedMarker exit=$($proc.ExitCode)"

if (-not (Test-Path (Join-Path $ProjDir 'gradlew.bat'))) {
  Write-Host 'Native Android project missing after Cocos build.'
  Show-RecentErrors @($BuildLog, $ProjectLog)
  exit 34
}

# Align SDK/build-tools with installed packages (Creator may emit 36)
if (Test-Path $GradleProps) {
  $text = Get-Content $GradleProps -Raw
  $text = $text -replace 'PROP_COMPILE_SDK_VERSION=\d+', 'PROP_COMPILE_SDK_VERSION=34'
  $text = $text -replace 'PROP_BUILD_TOOLS_VERSION=[\d.]+', 'PROP_BUILD_TOOLS_VERSION=34.0.0'
  $text = $text -replace 'PROP_TARGET_SDK_VERSION=\d+', 'PROP_TARGET_SDK_VERSION=34'
  Set-Content -Path $GradleProps -Value $text -Encoding UTF8
}

# 2) Gradle assembleDebug (faster/more reliable than Creator stage=make hang)
Write-Section 'Gradle assembleDebug'
Push-Location $ProjDir
try {
  if (Test-Path $GradleLog) { Remove-Item -Force $GradleLog }
  cmd /c "gradlew.bat assembleDebug --stacktrace" 2>&1 | Tee-Object -FilePath $GradleLog
  $gradleExit = $LASTEXITCODE
} finally {
  Pop-Location
}
Write-Host "GRADLE_EXIT=$gradleExit"
if ($gradleExit -ne 0) {
  Show-RecentErrors @($GradleLog)
  exit $gradleExit
}

Write-Section 'Looking for APK'
$apks = Get-ChildItem -Path (Join-Path $ProjectRoot 'build') -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending
if ($apks) {
  $apks | Select-Object -First 5 FullName, Length, LastWriteTime | Format-Table -AutoSize
  Write-Host "APK: $($apks[0].FullName)"
  exit 0
}
Write-Host 'No APK found.'
Show-RecentErrors @($GradleLog)
exit 2
