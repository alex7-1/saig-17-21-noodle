@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
rem Node 24: use HTTPS_PROXY when the system has one (Claude for owner text)
set "NODE_USE_ENV_PROXY=1"
if exist "runtime\node.exe" (
  "runtime\node.exe" "tools\start-local.mjs" %*
) else (
  node "tools\start-local.mjs" %*
)
if errorlevel 1 pause
endlocal
