$TaskName = "TodoApp-Watchdog"
$Port = if ($env:PORT) { $env:PORT } else { "8080" }

$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($task) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed scheduled task: $TaskName"
} else {
  Write-Host "Scheduled task not found: $TaskName"
}

Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue |
  ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
  }

Get-Process -Name "node" -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -like "*node.exe*" } |
  ForEach-Object {
    $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.Id)").CommandLine
    if ($cmd -like "*server.js*") {
      Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
  }

Write-Host "Stopped Todo App processes on port $Port"
