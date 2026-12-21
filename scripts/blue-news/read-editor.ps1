# Only the Windows user who owns the enrollment key can request the metadata.
[CmdletBinding()]
param([int]$TestPort = 0)
$ErrorActionPreference = 'Stop'
$cp = New-Object System.Security.Cryptography.CspParameters(24)
$cp.KeyContainerName = 'WoWButler-BlueNews-Reader-v1'
$cp.Flags = [System.Security.Cryptography.CspProviderFlags]::UseExistingKey
$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider($cp)
try {
    $ts = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
    $msg = [Text.Encoding]::UTF8.GetBytes("wowbutler:blue-news:read:v1`n$ts")
    $signature = [Convert]::ToBase64String($rsa.SignData($msg,'SHA256'))
} finally { $rsa.Dispose() }
$origin = if ($TestPort) { "http://127.0.0.1:$TestPort" } else { 'https://wow.ddctl.com' }
$headers = @{ 'X-WB-Time'=$ts; 'X-WB-Reader'=$signature }
$response = Invoke-WebRequest -UseBasicParsing -Uri "$origin/api/blue-news/editor-snapshot" -Headers $headers -MaximumRedirection 0 -TimeoutSec 18
if ($response.StatusCode -ne 200) { throw 'Snapshot not ready' }
[Console]::WriteLine($response.Content)
