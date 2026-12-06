$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root 'data\server.pid'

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
