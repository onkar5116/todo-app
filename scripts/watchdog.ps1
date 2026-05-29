$AppDir = Split-Path -Parent $PSScriptRoot
$LogFile = Join-Path $PSScriptRoot "watchdog.log"
$Port = if ($env:PORT) { $env:PORT } else { "8080" }
$CheckIntervalSec = 30
$RestartDelaySec = 5

function Write-Log {
  param([string]$Message)
  $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"
  Add-Content -Path $LogFile -Value $line -ErrorAction SilentlyContinue
  Write-Host $line
}

function Ensure-NodePath {
  $nodePath = "C:\Program Files\nodejs"
  if ((Test-Path $nodePath) -and ($env:Path -notlike "*$nodePath*")) {
    $env:Path = "$nodePath;$env:Path"
  }
}

function Stop-ServerOnPort {
  Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
    ForEach-Object {
      Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

function Start-Server {
  Ensure-NodePath
  $env:DB_DRIVER = if ($env:DB_DRIVER) { $env:DB_DRIVER } else { "json" }
  $env:PORT = $Port

  return Start-Process `
    -FilePath "node" `
    -ArgumentList "server.js" `
    -WorkingDirectory $AppDir `
    -PassThru `
    -WindowStyle Hidden
}

function Test-ServerHealth {
  try {
    $response = Invoke-WebRequest -Uri "http://localhost:$Port/health" -TimeoutSec 5 -UseBasicParsing
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

Write-Log "Watchdog started (port $Port, app: $AppDir)"

while ($true) {
  Stop-ServerOnPort
  Start-Sleep -Seconds 1

  $process = Start-Server
  Write-Log "Server started (PID $($process.Id))"

  Start-Sleep -Seconds 3

  $needsRestart = $false

  while (-not $process.HasExited) {
    if (-not (Test-ServerHealth)) {
      Write-Log "Health check failed — restarting server..."
      $needsRestart = $true
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
      break
    }
    Start-Sleep -Seconds $CheckIntervalSec
  }

  if (-not $needsRestart -and $process.HasExited) {
    Write-Log "Server stopped (exit code $($process.ExitCode)) — restarting..."
  }

  Start-Sleep -Seconds $RestartDelaySec
}
