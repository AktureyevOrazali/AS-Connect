$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$statePath = Join-Path $projectRoot 'work/local/https/process.json'
if (-not (Test-Path -LiteralPath $statePath)) { Write-Output 'No managed LAN server'; exit 0 }
$state = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
$process = Get-CimInstance Win32_Process -Filter "ProcessId=$($state.processId)"
if ($process -and $process.CommandLine.Contains((Join-Path $projectRoot 'frontend/node_modules/vite/bin/vite.js'))) {
  Stop-Process -Id $state.processId -Force
}
Remove-Item -LiteralPath $statePath
