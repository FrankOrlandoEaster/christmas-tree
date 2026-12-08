@echo off
cd /d "%~dp0"
title Christmas Tree - Public Share
echo.
echo   ==========================================
echo      Christmas Tree  /  Public Share
echo   ==========================================
echo.
where node >nul 2>nul
if errorlevel 1 goto NONODE
if not exist "_tools" mkdir "_tools"
if not exist "_tools\cloudflared.exe" goto DOWNLOAD
"_tools\cloudflared.exe" --version >nul 2>&1
if not errorlevel 1 goto HAVECF
del /q "_tools\cloudflared.exe"
:DOWNLOAD
powershell -NoProfile -ExecutionPolicy Bypass -File "_tools\download-cf.ps1"
:HAVECF
if not exist "_tools\cloudflared.exe" goto NOCF
powershell -NoProfile -ExecutionPolicy Bypass -File "_tools\share.ps1"
if exist "current-url.txt" copy /y "current-url.txt" "????.txt" >nul 2>nul
echo.
pause
exit /b
:NONODE
echo   [!] Node.js not found, please install it first: https://nodejs.org
pause
exit /b
:NOCF
echo   [!] cloudflared is missing in _tools folder.
echo       Download: https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
pause
exit /b