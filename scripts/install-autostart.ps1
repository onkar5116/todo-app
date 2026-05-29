# Run once to auto-start the app when you log in to Windows.
# Requires PowerShell run as Administrator for best results.

$TaskName = "TodoApp-Watchdog"
$AppDir = Split-Path -Parent $PSScriptRoot
$WatchdogScript = Join-Path $PSScriptRoot "watchdog.ps1"

if (-not (Test-Path $WatchdogScript)) {
  Write-Error "watchdog.ps1 not found at $WatchdogScript"
  exit 1
}

$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

$Action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$WatchdogScript`"" `
  -WorkingDirectory $AppDir

$Trigger = New-ScheduledTaskTrigger -AtLogOn

$Settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger $Trigger `
  -Settings $Settings `
  -Description "Auto-start and auto-restart Todo App on localhost" `
  -RunLevel Highest | Out-Null

Write-Host ""
Write-Host "Auto-start installed successfully!"
Write-Host ""
Write-Host "  Task name:  $TaskName"
Write-Host "  Triggers:   At Windows logon"
Write-Host "  Behavior:   Starts app + restarts if it crashes"
Write-Host "  URL:        http://localhost:8080"
Write-Host "  Logs:       $AppDir\scripts\watchdog.log"
Write-Host ""
Write-Host "To start now without rebooting:"
Write-Host "  powershell -ExecutionPolicy Bypass -File `"$WatchdogScript`""
Write-Host ""
Write-Host "To remove auto-start:"
Write-Host "  powershell -ExecutionPolicy Bypass -File `"$PSScriptRoot\uninstall-autostart.ps1`""
Write-Host ""
