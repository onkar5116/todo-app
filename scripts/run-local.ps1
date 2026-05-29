$AppDir = Split-Path -Parent $PSScriptRoot
Set-Location $AppDir

if (-not $env:DB_DRIVER) { $env:DB_DRIVER = "json" }
if (-not $env:PORT) { $env:PORT = "8080" }

$nodePath = "C:\Program Files\nodejs"
if (Test-Path $nodePath) {
  $env:Path = "$nodePath;$env:Path"
}

Write-Host "Starting Todo App..."
Write-Host "  URL:      http://localhost:$($env:PORT)"
Write-Host "  Database: $($env:DB_DRIVER)"
Write-Host "Press Ctrl+C to stop."
Write-Host ""

& node server.js
