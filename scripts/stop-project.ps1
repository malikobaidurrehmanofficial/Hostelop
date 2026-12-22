$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$backendPidFile = Join-Path (Join-Path $projectRoot '.local-mongodb') 'backend.pid'
if (Test-Path -LiteralPath $backendPidFile) {
  $processId = [int](Get-Content -LiteralPath $backendPidFile -Raw).Trim()
  $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if ($process) {
    if ($process.ProcessName -ne 'node') { throw "PID $processId is not a Node process; refusing to stop it." }
    Stop-Process -Id $processId
    Write-Host "Stopped project backend PID $processId."
  }
  Remove-Item -LiteralPath $backendPidFile -Force
} else { Write-Host 'No project backend PID file found; no backend stopped.' }
& "$PSScriptRoot\stop-native-rs0.ps1"
Write-Host 'The original MongoDB Windows service was not touched.'
