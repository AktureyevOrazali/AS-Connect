param(
  [string]$PostgresBin = 'C:/Program Files/PostgreSQL/15/bin',
  [switch]$SkipBuild,
  [switch]$Restart
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$training = Join-Path $root 'work/training'
$postgres = Join-Path $training 'postgres'
$envFile = Join-Path $training '.env'
$processFile = Join-Path $training 'processes.json'
$node = (Get-Command node -ErrorAction Stop).Source
$pgCtl = Join-Path $PostgresBin 'pg_ctl.exe'
New-Item -ItemType Directory -Path $training -Force | Out-Null

function Assert-Exit([string]$step) {
  if ($LASTEXITCODE) { throw "$step exited with code $LASTEXITCODE" }
}

if (!(Test-Path -LiteralPath (Join-Path $postgres 'PG_VERSION'))) {
  if (Test-Path -LiteralPath $envFile) { throw 'Training environment exists without its PostgreSQL cluster.' }
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 32
  $random.GetBytes($bytes)
  $pgPassword = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  $random.GetBytes($bytes)
  $jwtSecret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  $random.Dispose()
  $passwordFile = Join-Path $training 'init-password'
  Set-Content -LiteralPath $passwordFile -Value $pgPassword -Encoding ascii
  try {
    & (Join-Path $PostgresBin 'initdb.exe') -D $postgres -U azia_training_local -A scram-sha-256 --pwfile $passwordFile --locale=C --encoding=UTF8
    Assert-Exit 'Training initdb'
  } finally {
    Remove-Item -LiteralPath $passwordFile
  }
  $organization = [Guid]::NewGuid()
  $uploads = (Join-Path $training 'uploads').Replace('\', '/')
  $trainingEnvironment = @"
DATABASE_URL=postgresql://azia_training_local:$pgPassword@127.0.0.1:55439/azia_training?schema=public
JWT_SECRET=$jwtSecret
NODE_ENV=development
HOST=127.0.0.1
PORT=3011
CORS_ORIGINS=http://127.0.0.1:5184
DEV_FREE_LOGIN=true
TEST_WORKFLOW_ORGANIZATION_ID=$organization
AZIA_TRAINING_STAND=true
AZIA_UPLOADS_ROOT="$uploads"
HIKCENTRAL_ENABLED=false
HIKCENTRAL_MOCK_MODE=true
"@
  [System.IO.File]::WriteAllText($envFile, $trainingEnvironment)
}

if (!(Test-Path -LiteralPath $envFile)) { throw 'Training environment is missing.' }
& $pgCtl -D $postgres status | Out-Null
if ($LASTEXITCODE) {
  & $pgCtl -D $postgres -l (Join-Path $training 'postgres.log') -o '-h 127.0.0.1 -p 55439' -w start
  Assert-Exit 'Training PostgreSQL'
}

$saved = if (Test-Path -LiteralPath $processFile) { Get-Content -Raw -LiteralPath $processFile | ConvertFrom-Json }
foreach ($port in @(3011, 5184)) {
  $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
  if ($listener) {
    if (!$saved -or $listener.OwningProcess -ne $saved."$port") {
      throw "Port $port is already occupied by another process."
    }
    if ($Restart) {
      $running = Get-CimInstance Win32_Process -Filter "ProcessId=$($saved."$port")"
      $entry = if ($port -eq 3011) { 'dist\main.js' } else { 'vite\bin\vite.js' }
      if (!$running -or !$running.CommandLine.Replace('/', '\').Contains($entry)) {
        throw "Process on port $port does not match the training launcher."
      }
      Stop-Process -Id $saved."$port" -ErrorAction Stop
      Wait-Process -Id $saved."$port" -ErrorAction SilentlyContinue
    }
  }
}

$env:AZIA_ENV_FILE = $envFile
$env:AZIA_FRONTEND_ENV_DIR = $training
$env:AZIA_API_TARGET = 'http://127.0.0.1:3011'
$env:VITE_TRAINING_MODE = 'true'
$env:VITE_DEMO_MODE = 'false'

$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
& $node "--env-file=$envFile" -e "const db = new URL(process.env.DATABASE_URL); if (process.env.AZIA_TRAINING_STAND !== 'true' || db.host !== '127.0.0.1:55439' || db.pathname !== '/azia_training') process.exit(1)"
Assert-Exit 'Training database configuration'
$env:PGPASSWORD = & $node "--env-file=$envFile" -e "process.stdout.write(decodeURIComponent(new URL(process.env.DATABASE_URL).password))"
try {
  $databaseExists = & (Join-Path $PostgresBin 'psql.exe') -h 127.0.0.1 -p 55439 -U azia_training_local -d postgres -tA -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_database WHERE datname = 'azia_training'"
  Assert-Exit 'Training database lookup'
  if ($databaseExists -ne '1') {
    & (Join-Path $PostgresBin 'createdb.exe') -h 127.0.0.1 -p 55439 -U azia_training_local azia_training
    Assert-Exit 'Training database creation'
  }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
& $node "--env-file=$envFile" (Join-Path $backend 'node_modules/prisma/build/index.js') migrate deploy --schema (Join-Path $backend 'prisma/schema.prisma')
Assert-Exit 'Training migrations'
Push-Location -LiteralPath $training
try {
  & $node "--env-file=$envFile" (Join-Path $backend 'scripts/seed-training.cjs')
  Assert-Exit 'Training seed'
} finally {
  Pop-Location
}

if (!$saved -or !(Get-NetTCPConnection -State Listen -LocalPort 3011 -ErrorAction SilentlyContinue)) {
  if (!$SkipBuild) {
    & npm.cmd --prefix $backend run build
    Assert-Exit 'API build'
  }
  $api = Start-Process -FilePath $node -ArgumentList @("--env-file=`"$envFile`"", "`"$(Join-Path $backend 'dist/main.js')`"") -WorkingDirectory $training -WindowStyle Hidden -RedirectStandardOutput (Join-Path $training 'api.log') -RedirectStandardError (Join-Path $training 'api-error.log') -PassThru
}
if (!$saved -or !(Get-NetTCPConnection -State Listen -LocalPort 5184 -ErrorAction SilentlyContinue)) {
  $vite = Join-Path $frontend 'node_modules/vite/bin/vite.js'
  $web = Start-Process -FilePath $node -ArgumentList @("`"$vite`"", '--host 127.0.0.1 --port 5184 --strictPort') -WorkingDirectory $frontend -WindowStyle Hidden -RedirectStandardOutput (Join-Path $training 'web.log') -RedirectStandardError (Join-Path $training 'web-error.log') -PassThru
}
@{
  '3011' = if ($api) { $api.Id } else { $saved.'3011' }
  '5184' = if ($web) { $web.Id } else { $saved.'5184' }
} | ConvertTo-Json | Set-Content -LiteralPath $processFile -Encoding utf8

$deadline = (Get-Date).AddSeconds(30)
do {
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:5184/api/health' -TimeoutSec 2
    if ($health.database -eq 'up') {
      Write-Output 'Training portal: http://127.0.0.1:5184'
      Write-Output "Training credentials: $(Join-Path $training 'access.json')"
      return
    }
  } catch {}
  Start-Sleep -Milliseconds 400
} while ((Get-Date) -lt $deadline)
throw "Training portal did not become ready. See logs in $training"
