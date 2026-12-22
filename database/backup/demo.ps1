$ErrorActionPreference = 'Stop'
if (-not (Get-Command mongodump -ErrorAction SilentlyContinue) -or -not (Get-Command mongorestore -ErrorAction SilentlyContinue)) {
  throw 'MongoDB Database Tools are required. Install the Windows x86_64 ZIP from https://www.mongodb.com/docs/database-tools/installation/ and add its bin directory to PATH.'
}
$backup = Join-Path $PSScriptRoot 'dump'
mongodump --uri 'mongodb://localhost:27018/hostel_management?replicaSet=rs0' --out $backup
mongorestore --uri 'mongodb://localhost:27018/hostel_management_backup_lab?replicaSet=rs0' --nsFrom 'hostel_management.*' --nsTo 'hostel_management_backup_lab.*' $backup
