@echo off
setlocal
rem Always run from this file's folder, even when launched by a desktop shortcut.
cd /d "%~dp0"
title Command Center
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required for this source-code launcher. Install the LTS version from nodejs.org, then reopen this file.
  pause
  exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js LTS, then reopen this file.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First-time setup: downloading app dependencies. Internet access is required.
  call npm.cmd install
  if errorlevel 1 goto failed
)
rem The desktop command rebuilds before launching so source changes are included.
echo Preparing and opening Command Center. Please leave this window open.
call npm.cmd run desktop
if errorlevel 1 goto failed
exit /b 0
:failed
echo.
echo Command Center could not start. Please share the error lines above.
pause
exit /b 1
