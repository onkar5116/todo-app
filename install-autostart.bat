@echo off
cd /d "%~dp0"
echo.
echo Installing Todo App auto-start on Windows login...
echo (Run this file ONCE - you won't need start.bat after reboot anymore)
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\install-autostart.ps1"
echo.
pause
