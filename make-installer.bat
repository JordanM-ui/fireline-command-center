@echo off
setlocal
cd /d "%~dp0"
title Build Command Center Setup
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Install Node.js LTS from nodejs.org, then reopen this file.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm.cmd install
  if errorlevel 1 goto failed
)
echo Building the setup wizard. Internet access is required the first time. This can take several minutes.
call npm.cmd run desktop:installer
if errorlevel 1 goto failed
explorer "%~dp0.output\installer"
echo Done. Give staff the file named Command-Center-Setup-1.0.0.exe - that one file is the whole installer.
pause
exit /b 0
:failed
echo.
echo Building the setup wizard failed. Please share the error lines above.
pause
exit /b 1
