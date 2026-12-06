param([switch]$NoBot)
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path '.env')) {
  Write-Error 'Create .env from .env.example and set ADMIN_API_KEY. For Telegram also set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_IDS.'
  exit 1
}
Write-Host 'BolvanShop is starting. Press Ctrl+C to stop.'
npm.cmd start
