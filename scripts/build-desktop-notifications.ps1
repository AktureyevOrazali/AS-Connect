param([switch]$Test)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
  $framework = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319'
  $compiler = Join-Path $framework 'csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler)) { throw 'The Windows .NET Framework C# compiler was not found.' }

$source = Join-Path $root 'desktop/notifications'
$targetDir = Join-Path $root 'outputs'
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
$output = Join-Path $targetDir 'AS-Connect-Notifications.exe'
$references = @(
  '/reference:System.Net.Http.dll',
  '/reference:System.Web.Extensions.dll',
  '/reference:System.Drawing.dll',
  '/reference:System.Windows.Forms.dll'
)

if ($Test) {
  $scratch = Join-Path $root 'work'
  New-Item -ItemType Directory -Force -Path $scratch | Out-Null
  $testExe = Join-Path $scratch 'AS-Connect-Notifications-Test.exe'
  & $compiler /nologo /codepage:65001 /target:exe /main:NotificationTests "/out:$testExe" @references (Join-Path $source 'PortalClient.cs') (Join-Path $source 'PortalLogin.cs') (Join-Path $source 'Program.cs') (Join-Path $source 'NotificationTests.cs')
  if ($LASTEXITCODE -ne 0) { throw 'Desktop notification tests failed to compile.' }
  & $testExe
  if ($LASTEXITCODE -ne 0) { throw 'Desktop notification tests failed.' }
}

& $compiler /nologo /codepage:65001 /target:winexe /optimize+ "/out:$output" @references (Join-Path $source 'PortalClient.cs') (Join-Path $source 'PortalLogin.cs') (Join-Path $source 'Program.cs')
if ($LASTEXITCODE -ne 0) { throw 'The desktop notification client failed to compile.' }
Write-Output $output
