$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$lab = Join-Path (Split-Path -Parent $root) '.local-mongodb\ads-replication-lab'
$mongod = 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe'
$mongosh = (Get-Command mongosh).Source
$ports = @(27101, 27102, 27103)
$processes = @()
try {
  New-Item -ItemType Directory -Force -Path $lab | Out-Null
  foreach ($port in $ports) {
    $data = Join-Path $lab "data-$port"; $log = Join-Path $lab "mongod-$port.log"
    New-Item -ItemType Directory -Force -Path $data | Out-Null
    $args = "--dbpath `"$data`" --logpath `"$log`" --logappend --port $port --bind_ip localhost --replSet adsRs --oplogSize 128"
    $processes += Start-Process -FilePath $mongod -ArgumentList $args -WindowStyle Hidden -PassThru
  }
  Start-Sleep -Seconds 5
  & $mongosh 'mongodb://localhost:27101/?directConnection=true' --quiet --file (Join-Path $root 'replication\init.js') | Out-Host
  Start-Sleep -Seconds 8
  & $mongosh 'mongodb://localhost:27101/?replicaSet=adsRs' --quiet --file (Join-Path $root 'replication\write.js') | Out-Host
  & $mongosh 'mongodb://localhost:27102/?replicaSet=adsRs' --quiet --file (Join-Path $root 'replication\read.js') | Out-Host
  $primary = $processes[0]; Stop-Process -Id $primary.Id -Force
  Start-Sleep -Seconds 15
  Write-Host 'After primary failure:'
  & $mongosh 'mongodb://localhost:27102/?directConnection=true' --quiet --file (Join-Path $root 'replication\read.js') | Out-Host
  Write-Host 'Replication and primary-election demonstration completed.'
} finally {
  foreach ($process in $processes) { if (Get-Process -Id $process.Id -ErrorAction SilentlyContinue) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue } }
  if (Test-Path -LiteralPath $lab) { Remove-Item -LiteralPath $lab -Force -Recurse -ErrorAction SilentlyContinue }
}
