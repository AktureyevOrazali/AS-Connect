param([string]$Address, [switch]$LoopbackOnly)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot 'work/local/https'
$outputDir = Join-Path $projectRoot 'outputs/lan'
New-Item -ItemType Directory -Path $runtimeDir, $outputDir -Force | Out-Null
if (-not $Address) {
  $Address = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress } | Select-Object -First 1
}
$parsedAddress = $null
if (-not [Net.IPAddress]::TryParse($Address, [ref]$parsedAddress) -or $parsedAddress.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork) { throw 'Specify a local IPv4 address with -Address.' }
if (-not (Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -eq $Address)) { throw 'The address does not belong to this computer.' }
$configPath = Join-Path $runtimeDir 'config.json'
$statePath = Join-Path $runtimeDir 'process.json'
$config = if (Test-Path -LiteralPath $configPath) { Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json } else { $null }
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort 5175 -ErrorAction SilentlyContinue)
$bindAddress = if ($LoopbackOnly) { '127.0.0.1' } else { '0.0.0.0' }
$needsCertificate = -not $config -or $config.address -ne $Address -or [DateTime]::Parse($config.expires) -lt (Get-Date)
if ($needsCertificate -and $listeners.Count) { throw 'Stop the managed LAN server before reissuing its TLS certificate (npm run stop:lan).' }
if ($needsCertificate) {
  $opensslCommand = Get-Command openssl -ErrorAction SilentlyContinue
  $opensslPath = if ($opensslCommand) { $opensslCommand.Source } else { Join-Path $env:ProgramFiles 'Git/usr/bin/openssl.exe' }
  if (-not (Test-Path -LiteralPath $opensslPath)) { throw 'OpenSSL is required (included with Git for Windows).' }
  $rootKey = Join-Path $runtimeDir 'root.key'
  $rootPem = Join-Path $outputDir 'AS-Connect-Local-CA.pem'
  $hasRootKey = Test-Path -LiteralPath $rootKey
  $hasRootCert = Test-Path -LiteralPath $rootPem
  if (($hasRootKey -ne $hasRootCert) -or ($config -and -not $hasRootKey)) {
    throw 'The existing local certificate authority is incomplete. Restore its key and public certificate before reissuing.'
  }
  $leafDir = Join-Path $runtimeDir ('leaf-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $leafDir | Out-Null
  $serverKey = Join-Path $leafDir 'portal.key'
  $serverCsr = Join-Path $leafDir 'portal.csr'
  $serverCert = Join-Path $leafDir 'portal.pem'
  $extensions = Join-Path $leafDir 'portal.ext'
  @("subjectAltName=DNS:localhost,IP:127.0.0.1,IP:$Address", 'extendedKeyUsage=serverAuth', 'keyUsage=digitalSignature,keyEncipherment', 'basicConstraints=critical,CA:FALSE') | Set-Content -LiteralPath $extensions -Encoding ascii
  function Invoke-OpenSsl([string[]]$Arguments) {
    $logPath = Join-Path $runtimeDir 'certificate.log'
    $previousPreference = $ErrorActionPreference
    try { $ErrorActionPreference = 'Continue'; & $opensslPath @Arguments *>> $logPath; $result = $LASTEXITCODE }
    finally { $ErrorActionPreference = $previousPreference }
    if ($result -ne 0) { throw "Certificate generation failed. See $logPath" }
  }
  if (-not $hasRootKey) {
    Invoke-OpenSsl @('genrsa', '-out', $rootKey, '2048')
    Invoke-OpenSsl @('req', '-x509', '-new', '-key', $rootKey, '-sha256', '-days', '730', '-subj', '/CN=AS-Connect Local CA', '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0', '-addext', 'keyUsage=critical,keyCertSign,cRLSign', '-out', $rootPem)
  }
  Invoke-OpenSsl @('x509', '-in', $rootPem, '-checkend', '0', '-noout')
  Invoke-OpenSsl @('genrsa', '-out', $serverKey, '2048')
  Invoke-OpenSsl @('req', '-new', '-key', $serverKey, '-subj', '/CN=AS-Connect Local Portal', '-out', $serverCsr)
  Invoke-OpenSsl @('x509', '-req', '-in', $serverCsr, '-CA', $rootPem, '-CAkey', $rootKey, '-set_serial', ('0x' + [Guid]::NewGuid().ToString('N')), '-days', '365', '-sha256', '-extfile', $extensions, '-out', $serverCert)
  Invoke-OpenSsl @('x509', '-in', $rootPem, '-outform', 'DER', '-out', (Join-Path $outputDir 'AS-Connect-Local-CA.cer'))
  $passphrase = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
  $pfxPath = Join-Path $leafDir 'portal.pfx'
  try { $env:AZIA_CERT_PASSWORD = $passphrase; Invoke-OpenSsl @('pkcs12', '-export', '-out', $pfxPath, '-inkey', $serverKey, '-in', $serverCert, '-certfile', $rootPem, '-passout', 'env:AZIA_CERT_PASSWORD') }
  finally { Remove-Item Env:AZIA_CERT_PASSWORD -ErrorAction SilentlyContinue }
  $config = @{ address=$Address; pfxPath=$pfxPath; passphrase=$passphrase; expires=(Get-Date).AddDays(364).ToString('o') }
  $config | ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding utf8
}
& (Join-Path $PSScriptRoot 'start-local.ps1') -NoOpen
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort 5175 -ErrorAction SilentlyContinue)
if ($listeners.Count) {
  $state = if (Test-Path -LiteralPath $statePath) { Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json } else { $null }
  $managed = if ($state) { Get-CimInstance Win32_Process -Filter "ProcessId=$($state.processId)" } else { $null }
  if (-not $managed -or -not $managed.CommandLine.Contains($projectRoot) -or @($listeners | Where-Object OwningProcess -ne $state.processId).Count) { throw 'Port 5175 belongs to another process; it has been left running.' }
  if (@($listeners | Where-Object LocalAddress -eq $bindAddress).Count -eq 0) { throw 'Stop the managed HTTPS server before switching its listening address (npm run stop:lan).' }
} else {
  $nodePath = (Get-Command node).Source
  $vitePath = Join-Path $projectRoot 'frontend/node_modules/vite/bin/vite.js'
  $previousConfig = $env:AZIA_HTTPS_CONFIG
  try {
    $env:AZIA_HTTPS_CONFIG = $configPath
    $process = Start-Process -FilePath $nodePath -ArgumentList ('"{0}" --host {1} --port 5175 --strictPort' -f $vitePath, $bindAddress) -WorkingDirectory (Join-Path $projectRoot 'frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeDir 'stdout.log') -RedirectStandardError (Join-Path $runtimeDir 'stderr.log') -PassThru
    @{ processId=$process.Id } | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding utf8
  } finally { $env:AZIA_HTTPS_CONFIG = $previousConfig }
}
$probe = Join-Path $PSScriptRoot 'verify-lan.mjs'
$probeAddress = if ($LoopbackOnly) { 'localhost' } else { $Address }
& node $probe $probeAddress
if ($LASTEXITCODE -ne 0) { throw 'HTTPS did not become ready. See work/local/https logs.' }
Write-Output "HTTPS portal: https://${probeAddress}:5175/"
Write-Output 'Client certificate: outputs/lan/AS-Connect-Local-CA.cer (install and trust on each calling device).'
Write-Output 'No certificate was added to trusted roots and no firewall rule was changed.'
