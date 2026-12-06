$ErrorActionPreference = 'Stop'
# Run only when the Windows Memurai service cannot be started by this account.
# This local instance keeps its own persistent data; it does not overwrite the service data.
$redisDirectory = Join-Path (Split-Path -Parent $PSScriptRoot) '.local\redis'
$redisExecutable = 'C:\Program Files\Memurai\memurai.exe'
function Test-RedisPort {
  $redisSocket = New-Object System.Net.Sockets.TcpClient
  try { return $redisSocket.ConnectAsync('127.0.0.1', 6379).Wait(500) -and $redisSocket.Connected }
  catch { return $false }
  finally { $redisSocket.Dispose() }
}
if (!(Test-Path -LiteralPath $redisExecutable)) { throw 'Memurai is not installed.' }
if (Test-RedisPort) {
  Write-Output 'Redis is already listening on port 6379.'
  exit 0
}
New-Item -ItemType Directory -Path $redisDirectory -Force | Out-Null
$redisSnapshot = Join-Path $redisDirectory 'dump.rdb'
if (!(Test-Path -LiteralPath $redisSnapshot) -and (Test-Path -LiteralPath 'C:\Program Files\Memurai\dump.rdb')) {
  Copy-Item -LiteralPath 'C:\Program Files\Memurai\dump.rdb' -Destination $redisSnapshot
}
$redisAppendOnly = if (Test-Path -LiteralPath (Join-Path $redisDirectory 'appendonlydir')) { 'yes' } else { 'no' }
$redisProcess = Start-Process -FilePath $redisExecutable -WorkingDirectory $redisDirectory -WindowStyle Hidden -PassThru -ArgumentList "--bind 127.0.0.1 --port 6379 --winlog-level off --logfile memurai.log --dbfilename dump.rdb --appendonly $redisAppendOnly"
$redisClient = 'C:\Program Files\Memurai\memurai-cli.exe'
$redisReady = $false
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  Start-Sleep -Milliseconds 500
  if (Test-RedisPort) { $redisReady = $true; break }
  if ($redisProcess.HasExited) { throw 'Memurai exited; inspect api/.local/redis/memurai.log.' }
}
if (!$redisReady) { throw 'Memurai did not start listening; inspect api/.local/redis/memurai.log.' }
if ($redisAppendOnly -eq 'no') { & $redisClient -h 127.0.0.1 CONFIG SET appendonly yes | Out-Null }
Write-Output "Local Redis started (PID $($redisProcess.Id)). Data: $redisDirectory"
