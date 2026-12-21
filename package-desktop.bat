@echo off
setlocal
cd /d "%~dp0"
title Package Command Center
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
echo Creating the standalone app. Internet access is required to download Electron.
call npm.cmd run desktop:package
if errorlevel 1 goto failed
explorer "%~dp0.output\desktop"
echo Open the generated folder and double-click Command Center.exe.
echo Keep ALL the files in that folder together when moving it to another PC.
pause
exit /b 0
:failed
echo.
echo Packaging failed. Please share the error lines above.
pause
exit /b 1
