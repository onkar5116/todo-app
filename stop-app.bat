@echo off
cd /d "%~dp0"
echo.
echo Removing Todo App auto-start and stopping the server...
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\uninstall-autostart.ps1"
echo.
pause
