param([switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot 'work/local'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
$stateFile = Join-Path $runtimeDir 'processes.json'
$nodePath = (Get-Command node -ErrorAction Stop).Source
$oldState = if (Test-Path -LiteralPath $stateFile) { Get-Content -Raw -LiteralPath $stateFile | ConvertFrom-Json } else { $null }
$definitions = @(
  @{ Name='backend'; Port=3001; Directory='backend'; Entry='backend/node_modules/@nestjs/cli/bin/nest.js'; Arguments='start --watch --path tsconfig.dev.json'; Url='http://127.0.0.1:3001/api/health' },
  @{ Name='frontend'; Port=5174; Directory='frontend'; Entry='frontend/node_modules/vite/bin/vite.js'; Arguments=''; Url='http://127.0.0.1:5174/' }
)
$state = @{}
$launched = @{}
function Test-ProcessDescendant([int]$listenerProcessId, [int]$managedProcessId) {
  $visited = [Collections.Generic.HashSet[int]]::new()
  while ($listenerProcessId -gt 0 -and $visited.Add($listenerProcessId)) {
    if ($listenerProcessId -eq $managedProcessId) { return $true }
    $ancestor = Get-CimInstance Win32_Process -Filter "ProcessId=$listenerProcessId"
    if (-not $ancestor) { return $false }
    $listenerProcessId = $ancestor.ParentProcessId
  }
  return $false
}
try {
  foreach ($server in $definitions) {
    $entryPath = Join-Path $projectRoot $server.Entry
    if (-not (Test-Path -LiteralPath $entryPath)) { throw "Missing dependencies: npm --prefix $($server.Directory) ci" }
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $server.Port -ErrorAction SilentlyContinue)
    if ($listeners.Count) {
      $savedPid = if ($oldState) { $oldState.($server.Name) } else { $null }
      $savedProcess = if ($savedPid) { Get-CimInstance Win32_Process -Filter "ProcessId=$savedPid" } else { $null }
      if (-not $savedProcess -or -not $savedProcess.CommandLine.Contains($entryPath.Replace('/', '\'))) {
        # Paths in Node's command line can also use forward slashes.
        if (-not $savedProcess -or -not $savedProcess.CommandLine.Contains($entryPath)) {
          throw "Port $($server.Port) is occupied by an unrecognized process. It has been left running."
        }
      }
      foreach ($listener in $listeners) {
        if (-not (Test-ProcessDescendant $listener.OwningProcess $savedPid)) {
          throw "Port $($server.Port) belongs to another process. It has been left running."
        }
      }
      $state[$server.Name] = $savedPid
      continue
    }
    $process = Start-Process -FilePath $nodePath -ArgumentList ('"{0}" {1}' -f $entryPath, $server.Arguments) -WorkingDirectory (Join-Path $projectRoot $server.Directory) -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeDir "$($server.Name).stdout.log") -RedirectStandardError (Join-Path $runtimeDir "$($server.Name).stderr.log") -PassThru
    $state[$server.Name] = $process.Id
    $launched[$server.Name] = $process.Id
  }
  $state | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8
  foreach ($server in $definitions) {
    $ready = $false
    $deadline = (Get-Date).AddSeconds(45)
    while ((Get-Date) -lt $deadline) {
      try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri $server.Url -TimeoutSec 2
        if ($response.StatusCode -eq 200) { $ready = $true; break }
      } catch { }
      $serverProcess = Get-Process -Id $state[$server.Name] -ErrorAction SilentlyContinue
      if (-not $serverProcess) { break }
      Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw "$($server.Name) failed to start. See logs in $runtimeDir" }
  }
  Write-Output 'Portal: http://localhost:5174/'
  Write-Output 'API health: http://127.0.0.1:3001/api/health'
  if (-not $NoOpen) { Start-Process 'http://localhost:5174/' }
} catch {
  # Stop only processes started by this invocation, preserving reused servers.
  $launched | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8
  & (Join-Path $PSScriptRoot 'stop-local.ps1')
  if ($oldState) { $oldState | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding utf8 }
  throw
}
