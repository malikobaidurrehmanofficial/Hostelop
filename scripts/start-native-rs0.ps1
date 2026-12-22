param([int]$Port = 27018)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeRoot = Join-Path $projectRoot '.local-mongodb'
$dataRoot = Join-Path $runtimeRoot 'data'
$logRoot = Join-Path $runtimeRoot 'logs'
$pidFile = Join-Path $runtimeRoot 'mongod.pid'
$mongod = 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe'
if (-not (Test-Path -LiteralPath $mongod)) { throw "mongod.exe not found at $mongod" }
if (-not (Get-Command mongosh -ErrorAction SilentlyContinue)) { throw 'mongosh is required.' }
New-Item -ItemType Directory -Force -Path $dataRoot,$logRoot | Out-Null
$existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  $hello = mongosh "mongodb://localhost:$Port/?directConnection=true" --quiet --eval 'JSON.stringify(db.hello())'
  if ($hello -match '"setName"\s*:\s*"rs0"') { Write-Host "Dedicated rs0 is already listening on port $Port."; exit 0 }
  throw "Port $Port is already occupied by a non-rs0 process; refusing to interfere."
}
$logPath = Join-Path $logRoot 'mongod.log'
$arguments = "--dbpath `"$dataRoot`" --logpath `"$logPath`" --logappend --port $Port --bind_ip localhost --replSet rs0"
$process = Start-Process -FilePath $mongod -ArgumentList $arguments -WindowStyle Hidden -PassThru
$process.Id | Set-Content -LiteralPath $pidFile -Encoding ascii
for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; try { $hello = mongosh "mongodb://localhost:$Port/?directConnection=true" --quiet --eval 'JSON.stringify(db.hello())' 2>$null } catch { $hello = '' }; if ($hello -match '"setName"\s*:\s*"rs0"') { break } }
if ($hello -match '"setName"\s*:\s*"rs0"') { Write-Host "Dedicated rs0 is already initialized on port $Port."; exit 0 }
try { $status = mongosh "mongodb://localhost:$Port/?directConnection=true" --quiet --eval 'try { JSON.stringify(rs.status()) } catch (e) { JSON.stringify({codeName:e.codeName}) }' } catch { $status = '' }
if ($status -match 'NoReplicationEnabled') { throw 'Dedicated mongod did not start with --replSet rs0.' }
$configured = mongosh "mongodb://localhost:$Port/?directConnection=true" --quiet --eval 'try { rs.status().ok } catch (e) { if (e.codeName === "NotYetInitialized") { rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27018"}]}); "initiated" } else { throw e } }'
Write-Host $configured
for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; try { $hello = mongosh "mongodb://localhost:$Port/?replicaSet=rs0" --quiet --eval 'JSON.stringify(db.hello())' 2>$null } catch { $hello = '' }; if ($hello -match '"isWritablePrimary"\s*:\s*true') { Write-Host "Dedicated rs0 is writable on localhost:$Port"; exit 0 } }
throw 'Dedicated rs0 started but did not become writable within 30 seconds.'
