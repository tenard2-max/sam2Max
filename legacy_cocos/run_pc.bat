@echo off
setlocal EnableExtensions
rem Sam2Ex PC runner (web-desktop). ASCII-only for cmd.exe encoding safety.
rem Usage:
rem   run_pc.bat           Build, patch, serve, open browser
rem   run_pc.bat serve     Serve existing build\web-desktop only
rem   run_pc.bat verify    Run Playwright runtime check (server must be up)

cd /d "%~dp0"
if errorlevel 1 (
  echo [ERROR] Cannot cd to project root: %~dp0
  exit /b 1
)

set "MODE=%~1"
if "%MODE%"=="" set "MODE=build"
set "PORT=7456"
set "OUTDIR=%CD%\build\web-desktop"
set "LOGDIR=%CD%\build\logs"

if /I "%MODE%"=="help" goto :help
if /I "%MODE%"=="-h" goto :help
if /I "%MODE%"=="/?" goto :help
if /I "%MODE%"=="serve" goto :serve
if /I "%MODE%"=="verify" goto :verify
if /I "%MODE%"=="build" goto :build

echo [ERROR] Unknown mode: %MODE%
goto :help

:build
echo [Sam2Ex] Stopping old server on port %PORT% if any...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort %PORT% -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 1"
echo [Sam2Ex] Building web-desktop...
powershell -NoProfile -ExecutionPolicy Bypass -File "%CD%\tools\build_web_desktop.ps1"
if errorlevel 1 (
  echo [ERROR] build_web_desktop.ps1 failed with code %ERRORLEVEL%
  exit /b %ERRORLEVEL%
)
echo [Sam2Ex] Build done. Browser should open at http://127.0.0.1:%PORT%/
echo [Sam2Ex] Logs: %LOGDIR%\web-desktop-build.log
exit /b 0

:serve
if not exist "%OUTDIR%\index.html" (
  echo [ERROR] Missing %OUTDIR%\index.html
  echo [ERROR] Run: run_pc.bat build
  exit /b 2
)
echo [Sam2Ex] Patching cc exports...
python "%CD%\tools\patch_web_desktop_cc_exports.py"
if errorlevel 1 (
  echo [ERROR] patch_web_desktop_cc_exports.py failed
  exit /b 35
)
echo [Sam2Ex] Freeing port %PORT% if needed...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort %PORT% -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
echo [Sam2Ex] Starting server http://127.0.0.1:%PORT%/
start "Sam2Ex-web-desktop" /MIN cmd /c "cd /d \"%OUTDIR%\" && python -m http.server %PORT%"
timeout /t 1 /nobreak >nul
start "" "http://127.0.0.1:%PORT%/"
echo [Sam2Ex] Server started.
exit /b 0

:verify
echo [Sam2Ex] Running PC runtime verify...
if not exist "%LOGDIR%" mkdir "%LOGDIR%"
python "%CD%\tools\pc_runtime_verify.py"
if errorlevel 1 (
  echo [ERROR] pc_runtime_verify.py failed with code %ERRORLEVEL%
  exit /b %ERRORLEVEL%
)
echo [Sam2Ex] Verify done. See %LOGDIR%\pc-runtime-test.log
exit /b 0

:help
echo Sam2Ex PC runner ^(web-desktop^)
echo.
echo   run_pc.bat           Build, patch, serve, open browser
echo   run_pc.bat serve     Serve existing build only
echo   run_pc.bat verify    Playwright runtime check
echo   run_pc.bat help      Show this help
exit /b 0
