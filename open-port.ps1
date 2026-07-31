# Requires -RunAsAdministrator
# Разрешает входящие подключения к локальному серверу QyzmetFlow на порту 8001

$RuleName = "QyzmetFlow Dev Server (port 8001)"
$Existing = Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue

if ($Existing) {
    Write-Host "Правило брандмауэра '$RuleName' уже существует."
} else {
    New-NetFirewallRule `
        -DisplayName $RuleName `
        -Direction Inbound `
        -Protocol TCP `
        -LocalPort 8001 `
        -Action Allow `
        -Profile Any `
        -Description "Разрешает доступ к локальному серверу QyzmetFlow из локальной сети."
    Write-Host "Правило брандмауэра '$RuleName' создано. Порт 8001 открыт для входящих подключений."
}
