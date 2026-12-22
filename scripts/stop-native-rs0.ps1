$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path (Join-Path $projectRoot '.local-mongodb') 'mongod.pid'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Host 'No project-specific mongod PID file found; nothing stopped.'; exit 0 }
$processId = [int](Get-Content -LiteralPath $pidFile -Raw).Trim()
$process = Get-Process -Id $processId -ErrorAction SilentlyContinue
if (-not $process) { Remove-Item -LiteralPath $pidFile -Force; Write-Host 'Project mongod is not running.'; exit 0 }
try { $path = $process.MainModule.FileName } catch { throw 'Could not verify the process executable; refusing to stop it.' }
if ($path -ne 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe') { throw "PID $processId is not the expected MongoDB executable; refusing to stop it." }
Stop-Process -Id $processId
Remove-Item -LiteralPath $pidFile -Force
Write-Host "Stopped project-specific MongoDB process $processId. The original MongoDB Windows service was not touched."
