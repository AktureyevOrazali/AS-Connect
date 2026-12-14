param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskPrefix = $taskRoot.TrimEnd('\') + '\'
$taskStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$taskArchive = Join-Path $taskRoot "archives/cleanup-$taskStamp"
$taskPlan = @()
foreach ($taskFile in Get-ChildItem -LiteralPath $taskRoot -File) {
  if ($taskFile.Name -match '^(people\d*|records\d*|summary\d*|sync_result\d*)\.json$' -or $taskFile.Extension -eq '.dump') {
    $taskPlan += [pscustomobject]@{ Source=$taskFile.FullName; Target=(Join-Path $taskRoot ('archives/local-data/' + $taskFile.Name)) }
  } elseif ($taskFile.Extension -in @('.png','.csv') -or $taskFile.Name -like 'tmp_kazakhstan*') {
    $taskPlan += [pscustomobject]@{ Source=$taskFile.FullName; Target=(Join-Path $taskArchive ('root-artifacts/' + $taskFile.Name)) }
  }
}
foreach ($taskFile in Get-ChildItem -LiteralPath (Join-Path $taskRoot 'work') -File) {
  $taskPlan += [pscustomobject]@{ Source=$taskFile.FullName; Target=(Join-Path $taskArchive ('work/' + $taskFile.Name)) }
}
# Runtime directories, database installations, raw SKUD input and delivered outputs stay in place.
if (-not $Apply) { $taskPlan | Select-Object @{Name='Source';Expression={$_.Source.Substring($taskPrefix.Length)}},@{Name='Target';Expression={$_.Target.Substring($taskPrefix.Length)}}; return }
New-Item -ItemType Directory -Path $taskArchive -Force | Out-Null
$taskManifest = @()
foreach ($taskEntry in $taskPlan) {
  $taskSource = (Resolve-Path -LiteralPath $taskEntry.Source).Path
  $taskTarget = [IO.Path]::GetFullPath($taskEntry.Target)
  if (-not $taskSource.StartsWith($taskPrefix, [StringComparison]::OrdinalIgnoreCase) -or -not $taskTarget.StartsWith((Join-Path $taskRoot 'archives\'), [StringComparison]::OrdinalIgnoreCase)) { throw 'Archive path outside workspace' }
  if ((Get-Item -LiteralPath $taskSource).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Reparse point: $taskSource" }
  if (Test-Path -LiteralPath $taskTarget) { throw "Archive already exists: $taskTarget" }
  $taskHash = (Get-FileHash -LiteralPath $taskSource -Algorithm SHA256).Hash
  $taskBytes = (Get-Item -LiteralPath $taskSource).Length
  New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($taskTarget)) -Force | Out-Null
  Move-Item -LiteralPath $taskSource -Destination $taskTarget
  if ((Get-FileHash -LiteralPath $taskTarget -Algorithm SHA256).Hash -ne $taskHash) { throw "Hash mismatch: $taskTarget" }
  $taskManifest += [pscustomobject]@{ Source=$taskSource.Substring($taskPrefix.Length); Archived=$taskTarget.Substring($taskPrefix.Length); SHA256=$taskHash; Bytes=$taskBytes }
  $taskManifest | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $taskArchive 'manifest.json') -Encoding UTF8
}
[pscustomobject]@{ Archive=$taskArchive; Files=$taskManifest.Count; MB=[math]::Round(($taskManifest | Measure-Object Bytes -Sum).Sum/1MB,2) } | ConvertTo-Json
