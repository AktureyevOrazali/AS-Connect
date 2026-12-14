$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$stateFile = Join-Path $projectRoot 'work/local/processes.json'
if (-not (Test-Path -LiteralPath $stateFile)) { Write-Output 'No managed servers'; exit 0 }
$state = Get-Content -Raw -LiteralPath $stateFile | ConvertFrom-Json
function Stop-ProcessTree([int]$targetProcessId) {
  $children = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$targetProcessId")
  foreach ($child in $children) { Stop-ProcessTree $child.ProcessId }
  Stop-Process -Id $targetProcessId -Force -ErrorAction SilentlyContinue
}
foreach ($property in $state.PSObject.Properties) {
  $targetProcessId = [int]$property.Value
  $process = Get-CimInstance Win32_Process -Filter "ProcessId=$targetProcessId"
  if ($process -and $process.CommandLine -and $process.CommandLine.Contains($projectRoot)) {
    Stop-ProcessTree $targetProcessId
    Write-Output "Stopped $($property.Name)"
  }
}
Remove-Item -LiteralPath $stateFile
