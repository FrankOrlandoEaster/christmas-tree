@echo off
cd /d "%~dp0"
title Christmas Tree - Local
echo.
echo   Local server: http://localhost:3210
echo   Close this window to stop it.
echo.
start "" cmd /c "timeout /t 2 >nul & start "" http://localhost:3210"
node server.js
pause