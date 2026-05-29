@echo off
cd /d "%~dp0"
echo Starting Todo App with auto-restart watchdog...
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\watchdog.ps1"
pause
