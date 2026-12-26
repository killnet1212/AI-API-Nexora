# Nexora AI — Windows launcher (portable, no installer needed)
# Double-click Start-Nexora.bat
$ErrorActionPreference = 'Stop'

$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# --- 1) Node.js: locate, or offer to auto-install into .node/ ---
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js не найден в PATH.' -ForegroundColor Yellow
  $dir = Join-Path $AppDir '.node'
  $zip = Join-Path $AppDir '_node-download.zip'
  $pick = Read-Host 'Скачать Node.js LTS в эту папку? (Y/N)'
  if ($pick -match '^(y|Y|д|Д|да|yes)') {
    $ver = 'v22.14.0'
    $url = "https://nodejs.org/dist/$ver/node-$ver-win-x64.zip"
    Write-Host "Скачиваю Node.js $ver (~30 МБ)..."
    try {
      Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
      New-Item -ItemType Directory -Force -Path $dir | Out-Null
      Expand-Archive -Path $zip -DestinationPath $dir -Force
      Remove-Item $zip -Force
      $env:PATH = "$dir\node-$ver-win-x64\bin;$env:PATH"
      Write-Host 'Node.js установлен локально.' -ForegroundColor Green
    } catch {
      Write-Host "Не удалось скачать Node.js: $($_.Exception.Message)" -ForegroundColor Red
      Write-Host 'Установите Node.js LTS с https://nodejs.org и запустите снова.' -ForegroundColor Red
      Read-Host 'Нажмите Enter для выхода'
      exit 1
    }
  } else {
    Write-Host 'Установите Node.js LTS с https://nodejs.org и запустите снова.' -ForegroundColor Red
    Read-Host 'Нажмите Enter для выхода'
    exit 1
  }
}

# --- 2) prepare dirs/env ---
$DataDir = Join-Path $AppDir 'data'
$Workspace = Join-Path $AppDir 'workspace'
New-Item -ItemType Directory -Force -Path $DataDir, $Workspace | Out-Null
$env:NEXORA_ROOT = $AppDir
$env:NEXORA_DATA_DIR = $DataDir
$env:NEXORA_WORKSPACE = $Workspace
$env:PORT = if ($env:NEXORA_PORT) { $env:NEXORA_PORT } else { '3001' }
$port = [int]$env:PORT

# --- 3) start server (hidden, logs to run.log) ---
$proc = Start-Process -FilePath 'node' -ArgumentList 'server.bundle.mjs', '--prod' -WorkingDirectory $AppDir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $AppDir 'run.log') -RedirectStandardError (Join-Path $AppDir 'run.err.log')

# --- 4) wait for health ---
$healthy = $false
for ($i = 0; $i -lt 90; $i++) {
  if ($proc.HasExited) { break }
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 2 -UseBasicParsing
    if ($r.StatusCode -eq 200) { $healthy = $true; break }
  } catch { Start-Sleep -Milliseconds 500 }
}

if (-not $healthy) {
  Write-Host 'Сервер не ответил за 45 секунд.' -ForegroundColor Red
  Write-Host '--- run.log (последние 20 строк) ---'
  Get-Content (Join-Path $AppDir 'run.log') -ErrorAction SilentlyContinue | Select-Object -Last 20
  Write-Host '--- run.err.log (последние 20 строк) ---'
  Get-Content (Join-Path $AppDir 'run.err.log') -ErrorAction SilentlyContinue | Select-Object -Last 20
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  Read-Host 'Нажмите Enter для выхода'
  exit 1
}

# --- 5) open browser, keep app running ---
Start-Process "http://127.0.0.1:$port/"
Write-Host ""
Write-Host "  Nexora AI запущена:  http://127.0.0.1:$port/" -ForegroundColor Green
Write-Host "  Остановить: Ctrl+C или закройте это окно"
Write-Host ""

try {
  while (-not $proc.HasExited) { Start-Sleep -Seconds 1 }
} finally {
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  Write-Host 'Сервер остановлен.'
}
