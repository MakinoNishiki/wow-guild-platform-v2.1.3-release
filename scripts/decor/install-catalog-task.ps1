# REQ-240. User-session offline review, no elevated principal or passwords.
[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$name = 'WoWButler-Decor-Reconcile'
$label = 'WoW Butler REQ-240 / CN decor, announcements and release reconciliation'
$old = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($old -and ($old.Description -ne $label -or $old.State -eq 'Running' -or @($old.Actions).Count -ne 1)) {
    throw 'Existing task is unrelated or running'
}
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$base = Join-Path $env:LOCALAPPDATA 'WoWButler\diagnostics\decor-sync'
$payload = Join-Path $base 'automatic'
$job = Join-Path $payload 'check.py'
$exe = Join-Path (Split-Path -Parent (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source) 'pythonw.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'Install Python with its windowless launcher' }
$settingsFile = Join-Path $payload 'reviewed.json'
# Never execute a later, unreviewed revision of the maintenance scripts unattended.
$files = @('scripts\decor\catalog-run.cjs','scripts\decor\catalog-client.cjs','scripts\decor\catalog-batch.cjs',
    'scripts\decor\catalog-reconcile.cjs','scripts\decor\offers-1217.json','design-plans\req228-collection\illusion-input.cjs')
$hashes = [ordered]@{}
foreach ($file in $files) {
    $hashes[$file]=(Get-FileHash -LiteralPath (Join-Path $root $file) -Algorithm SHA256).Hash
}
foreach ($path in @('media\manifest.json','client.json','latest.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $base $path) -PathType Leaf)) { throw "Missing baseline $path" }
}
$state = Get-Content -LiteralPath (Join-Path $base 'latest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($state.result -notin @('matched','review')) { throw 'Run and verify catalog-run.cjs before installation' }
if ($CheckOnly) { Write-Output 'OK, dependencies and baseline'; return }
if (Test-Path -LiteralPath $payload) {
    if ((Get-Item -LiteralPath $payload).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Review unexpected link' }
} else { [void][IO.Directory]::CreateDirectory($payload) }
if ((Test-Path -LiteralPath $job) -and -not $old) { throw 'Unexpected existing runner, review before installing' }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
if ($old) {
    Export-ScheduledTask -TaskName $name -TaskPath '\' | Set-Content -LiteralPath (Join-Path $payload "previous-$stamp.xml") -Encoding Unicode
    foreach ($src in @($job,$settingsFile)) {
        if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination "$src.$stamp.bak" }
    }
}
[ordered]@{ root=$root; node=$node; hashes=$hashes } | ConvertTo-Json | Set-Content -LiteralPath $settingsFile -Encoding UTF8
@'
import json, hashlib, subprocess, sys
from pathlib import Path
home = Path(__file__).parent
cfg = json.loads((home/'reviewed.json').read_text(encoding='utf-8-sig'))
root = Path(cfg['root'])
for name,expected in cfg['hashes'].items():
    src = root/name
    if not src.is_file() or hashlib.sha256(src.read_bytes()).hexdigest().upper() != expected:
        (home/'latest.json').write_text('{"result":"changed-code-review-required"}',encoding='utf-8')
        sys.exit(3)
result = subprocess.run([cfg['node'],'--max-old-space-size=6144','scripts/decor/catalog-run.cjs','--scheduled'],
                        cwd=root, creationflags=subprocess.CREATE_NO_WINDOW|subprocess.BELOW_NORMAL_PRIORITY_CLASS,
                        stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
sys.exit(result.returncode)
'@ | Set-Content -LiteralPath $job -Encoding UTF8
$action = New-ScheduledTaskAction -Execute $exe -Argument ('-I -B -X utf8 "{0}"' -f $job) -WorkingDirectory $payload
if ($old) {
    Set-ScheduledTask -TaskName $name -TaskPath '\' -Action $action | Out-Null
} else {
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddHours(6) -RepetitionInterval (New-TimeSpan -Hours 6)
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
    Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Principal $principal -Trigger $trigger -Settings $settings -Description $label | Out-Null
}
if (-not $old -or $old.Settings.Enabled) { Start-ScheduledTask -TaskName $name -TaskPath '\' }
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
