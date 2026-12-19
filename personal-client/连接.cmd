@echo off
cd /d "%~dp0"
rem Node 24: use HTTPS_PROXY when the system has one
set "NODE_USE_ENV_PROXY=1"
node link.cjs --open
if errorlevel 1 pause
