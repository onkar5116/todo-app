@echo off
cd /d "%~dp0"
echo Starting Todo App (no auto-restart)...
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\run-local.ps1"
pause
