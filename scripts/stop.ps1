$root = Split-Path -Parent $PSScriptRoot
$port = 22008
$envFile = Join-Path $root '.env'
if (Test-Path -LiteralPath $envFile) {
  $portLine = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^PORT=\d+$' } | Select-Object -First 1
  if ($portLine) { $port = [int]($portLine -replace '^PORT=', '') }
}
$pidFile = Join-Path $root "data\server-$port.pid"

if (-not (Test-Path -LiteralPath $pidFile)) {
  Write-Host 'Файл PID не найден. Возможно, BolvanShop уже остановлен.'
  exit 0
}

$serverPid = [int](Get-Content -LiteralPath $pidFile -Raw)
$process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
if (-not $process) {
  Remove-Item -LiteralPath $pidFile -Force
  Write-Host 'Процесс уже остановлен.'
  exit 0
}

Stop-Process -Id $serverPid
Write-Host "BolvanShop остановлен (PID $serverPid)."
