#Requires -RunAsAdministrator
param([string]$Address)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $projectRoot 'work/local/https/config.json'
if (-not $Address) { $Address = (Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json).address }
if (-not (Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -eq $Address)) { throw 'The address does not belong to this computer.' }
$nodePath = (Get-Command node).Source
$backupPath = Join-Path $projectRoot 'work/local/https/firewall-before.json'
$rules = @(Get-NetFirewallApplicationFilter -Program $nodePath -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Allow' -and $_.Enabled -eq 'True' })
$changes = @()
foreach ($rule in $rules) {
  $port = $rule | Get-NetFirewallPortFilter
  if ($port.Protocol -ne 'TCP' -or $port.LocalPort -ne 'Any') { continue }
  $addressFilter = $rule | Get-NetFirewallAddressFilter
  $changes += [pscustomobject]@{ name=$rule.Name; localPort=$port.LocalPort; localAddress=$addressFilter.LocalAddress; remoteAddress=$addressFilter.RemoteAddress; edgeTraversalPolicy=$rule.EdgeTraversalPolicy.ToString() }
}
if ($changes.Count -and -not (Test-Path -LiteralPath $backupPath)) { $changes | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $backupPath -Encoding utf8 }
foreach ($change in $changes) {
  $rule = Get-NetFirewallRule -Name $change.name
  $rule | Set-NetFirewallRule -EdgeTraversalPolicy Block | Out-Null
  $rule | Get-NetFirewallPortFilter | Set-NetFirewallPortFilter -LocalPort 5175 | Out-Null
  $rule | Get-NetFirewallAddressFilter | Set-NetFirewallAddressFilter -LocalAddress $Address -RemoteAddress LocalSubnet | Out-Null
}
$name = 'AS-Connect-LAN-HTTPS-5175'
$existing = Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue
if ($existing) {
  $existing | Set-NetFirewallRule -Enabled True -Action Allow -Direction Inbound -Profile Any | Out-Null
  $existing | Get-NetFirewallPortFilter | Set-NetFirewallPortFilter -Protocol TCP -LocalPort 5175 | Out-Null
  $existing | Get-NetFirewallAddressFilter | Set-NetFirewallAddressFilter -LocalAddress $Address -RemoteAddress LocalSubnet | Out-Null
} else {
  New-NetFirewallRule -Name $name -DisplayName 'AS-Connect HTTPS (local subnet only)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5175 -Program $nodePath -LocalAddress $Address -RemoteAddress LocalSubnet -Profile Any | Out-Null
}
Write-Output "Allowed TCP 5175 on $Address from LocalSubnet; no public Internet access was added."
