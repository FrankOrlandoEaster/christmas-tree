@echo off
cd /d "%~dp0"
title Christmas Tree - Stop
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "_tools\stop.ps1"
echo.
pause