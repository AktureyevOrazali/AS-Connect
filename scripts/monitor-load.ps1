param([int]$ApiProcessId, [string]$OutputPath, [string]$StopPath)
$ErrorActionPreference = 'Stop'
$previous = @{}
$last = Get-Date
while (-not (Test-Path -LiteralPath $StopPath)) {
  $now = Get-Date
  $elapsed = ($now - $last).TotalSeconds
  $rows = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Id -eq $ApiProcessId -or $_.ProcessName -eq 'postgres' } | ForEach-Object {
    $key = [string]$_.Id
    $delta = if ($previous.ContainsKey($key) -and $elapsed -gt 0) { ($_.CPU - $previous[$key]) / $elapsed * 100 } else { 0 }
    $previous[$key] = $_.CPU
    @{ id=$_.Id; name=$_.ProcessName; cpuCorePercent=[Math]::Round($delta,1); workingSetMB=[Math]::Round($_.WorkingSet64 / 1MB,1); privateMB=[Math]::Round($_.PrivateMemorySize64 / 1MB,1) }
  })
  $os = Get-CimInstance Win32_OperatingSystem
  @{ time=$now.ToUniversalTime().ToString('o'); freeMemoryMB=[Math]::Round($os.FreePhysicalMemory/1024); processes=$rows } | ConvertTo-Json -Compress -Depth 4 | Add-Content -LiteralPath $OutputPath -Encoding utf8
  $last=$now
  Start-Sleep -Seconds 5
}
