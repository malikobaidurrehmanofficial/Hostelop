param([switch]$SkipInstall)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required.' }
if (-not (Get-Command mongosh -ErrorAction SilentlyContinue)) { throw 'mongosh is required.' }
& "$PSScriptRoot\start-native-rs0.ps1"
$hello = mongosh 'mongodb://localhost:27018/hostel_management?replicaSet=rs0' --quiet --eval 'db.hello().isWritablePrimary' 2>$null
if (-not ([string]$hello).Contains('true')) { throw 'Dedicated MongoDB rs0 on port 27018 is not a writable primary.' }
if (-not $SkipInstall -and -not (Test-Path (Join-Path $projectRoot 'node_modules'))) { npm install }
$env:MONGO_URI = 'mongodb://localhost:27018/hostel_management?replicaSet=rs0'
$backendPidFile = Join-Path (Join-Path $projectRoot '.local-mongodb') 'backend.pid'
if (Test-Path -LiteralPath $backendPidFile) { $oldPid = [int](Get-Content -LiteralPath $backendPidFile -Raw).Trim(); if (Get-Process -Id $oldPid -ErrorAction SilentlyContinue) { throw "Project backend is already running with PID $oldPid." } }
if ((Test-NetConnection -ComputerName localhost -Port 8080 -WarningAction SilentlyContinue).TcpTestSucceeded) { throw 'Port 8080 is already occupied. Stop the owning application manually; this script will not kill unrelated processes.' }
$backend = Start-Process -FilePath (Get-Command node).Source -ArgumentList 'backend/server.js' -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
$backend.Id | Set-Content -LiteralPath $backendPidFile -Encoding ascii
Start-Sleep -Seconds 2
try { $health = Invoke-RestMethod 'http://localhost:8080/health' -TimeoutSec 5; if ($health.service -ne 'hostel-management-backend' -or $health.database -ne 'hostel_management') { throw 'Unexpected application answered on port 8080.' } } catch { Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $backendPidFile -Force -ErrorAction SilentlyContinue; throw "Backend did not become reachable on http://localhost:8080: $($_.Exception.Message)" }
Write-Host "Smart Hostel backend started with PID $($backend.Id)."
Write-Host 'Open http://localhost:8080'
