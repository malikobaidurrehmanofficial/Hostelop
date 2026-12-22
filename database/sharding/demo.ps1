$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$lab = Join-Path (Split-Path -Parent $root) '.local-mongodb\ads-sharding-lab'
$mongod = 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe'
$mongos = 'C:\Program Files\MongoDB\Server\8.0\bin\mongos.exe'
$mongosh = (Get-Command mongosh).Source
$processes = @()
function Wait-Mongo([int]$port) {
  for ($i = 0; $i -lt 30; $i++) {
    try { $probe = & $mongosh "mongodb://localhost:$port/?directConnection=true" --quiet --eval 'db.hello().ok' 2>$null } catch { $probe = '' }
    if ([string]$probe -match '1|true') { return }
    Start-Sleep -Seconds 1
  }
  throw "MongoDB lab member on port $port did not become reachable."
}
function Wait-Primary([int]$port) {
  for ($i = 0; $i -lt 30; $i++) {
    try { $probe = & $mongosh "mongodb://localhost:$port/?directConnection=true" --quiet --eval 'db.hello().isWritablePrimary' 2>$null } catch { $probe = '' }
    if ([string]$probe -match 'true') { return }
    Start-Sleep -Seconds 1
  }
  throw "MongoDB lab member on port $port did not become primary."
}
try {
  New-Item -ItemType Directory -Force -Path $lab | Out-Null
  $configData = Join-Path $lab 'config'; New-Item -ItemType Directory -Force -Path $configData | Out-Null
  $configArgs = "--dbpath `"$configData`" --logpath `"$(Join-Path $lab 'config.log')`" --logappend --port 27201 --bind_ip localhost --configsvr --replSet cfgRs"
  $processes += Start-Process -FilePath $mongod -ArgumentList $configArgs -WindowStyle Hidden -PassThru
  foreach ($spec in @(@('shardA', 27211), @('shardB', 27221))) {
    $name = [string]$spec[0]; $port = [int]$spec[1]
    $data = Join-Path $lab $name; New-Item -ItemType Directory -Force -Path $data | Out-Null
    $args = "--dbpath `"$data`" --logpath `"$(Join-Path $lab ($name + '.log'))`" --logappend --port $port --bind_ip localhost --shardsvr --replSet $name"
    $processes += Start-Process -FilePath $mongod -ArgumentList $args -WindowStyle Hidden -PassThru
  }
  Wait-Mongo 27201; Wait-Mongo 27211; Wait-Mongo 27221
  & $mongosh 'mongodb://localhost:27201/?directConnection=true' --quiet --file (Join-Path $root 'sharding\config-init.js') | Out-Host
  & $mongosh 'mongodb://localhost:27211/?directConnection=true' --quiet --file (Join-Path $root 'sharding\shard-a-init.js') | Out-Host
  & $mongosh 'mongodb://localhost:27221/?directConnection=true' --quiet --file (Join-Path $root 'sharding\shard-b-init.js') | Out-Host
  Wait-Primary 27201; Wait-Primary 27211; Wait-Primary 27221
  $routerArgs = "--configdb cfgRs/localhost:27201 --bind_ip localhost --port 27300 --logpath `"$(Join-Path $lab 'mongos.log')`" --logappend"
  $processes += Start-Process -FilePath $mongos -ArgumentList $routerArgs -WindowStyle Hidden -PassThru
  Wait-Mongo 27300
  & $mongosh 'mongodb://localhost:27300/?directConnection=true' --quiet --file (Join-Path $root 'sharding\configure.js') | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Sharding configuration failed.' }
  & $mongosh 'mongodb://localhost:27300/ads_shard_lab?directConnection=true' --quiet --file (Join-Path $root 'sharding\seed.js') | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Sharding synthetic data load failed.' }
  Write-Host 'Sharding demonstration completed with synthetic records only.'
} finally {
  foreach ($process in $processes) { if (Get-Process -Id $process.Id -ErrorAction SilentlyContinue) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue } }
  if (Test-Path -LiteralPath $lab) { Remove-Item -LiteralPath $lab -Force -Recurse -ErrorAction SilentlyContinue }
}
