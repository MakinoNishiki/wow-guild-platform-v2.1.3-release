# REQ-236. Run in a regular PowerShell session as the account that plays WoW.
# This installer is for the reviewed retail maintenance installation only.
[CmdletBinding()]
param(
  [string]$Retail = 'C:\Azeroth\World of Warcraft\_retail_',
  [string]$Reference = (Join-Path $env:LOCALAPPDATA 'WoWButler\preview\loot-refresh'),
  [switch]$CheckOnly,
  [switch]$ReviewOnly
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$retail = (Resolve-Path -LiteralPath $Retail).Path
$homeDir = Join-Path $env:LOCALAPPDATA 'WoWButler'
$plugin = 'WoWButlerExporter'
$addonPath = "Interface\AddOns\$plugin"
$installed = Join-Path $retail $addonPath
$taskName = 'WoWButler-WJDC-Reconcile'
$taskLabel = 'WoW Butler REQ-236 / offline loot reconciliation'
$pythonw = Join-Path (Split-Path -Parent (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source) 'pythonw.exe'
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
foreach ($file in @($pythonw, (Join-Path $retail 'Wow.exe'), (Join-Path $Reference 'raw.json'), (Join-Path $Reference 'reviewed-B.json'))) {
  if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing required file $file" }
}
if ((Get-Item -LiteralPath $installed).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Check add-on path before updating' }
$existing = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
if ($existing -and ($existing.Description -ne $taskLabel -or $existing.State -eq 'Running' -or @($existing.Actions).Count -ne 1)) { throw 'Task is unrelated or currently running' }
if ($ReviewOnly -and -not $existing) { throw 'Expected an existing review task' }
$version = '1.0.34'
function Assert-WJDCGameClosed {
  if (Get-Process -ErrorAction Stop | Where-Object { $_.ProcessName -match '^Wow(?:[BT]|-64|Classic[BT]?|Forever)?$' }) {
    throw 'Game client is running. Defer installation until it exits.'
  }
}
if (-not $CheckOnly) { Assert-WJDCGameClosed }
$pluginSource = Join-Path $repo "addon\$plugin"
$toc = Get-Content -LiteralPath (Join-Path $pluginSource "$plugin.toc") -Encoding UTF8 -Raw
if ($toc -notmatch "(?m)^## Version:\s*$([regex]::Escape($version))\s*$" -or
    $toc -notmatch '(?m)^## SavedVariables:.*\bWJDCItemEvidence\b' -or
    $toc -notmatch '(?m)^## SavedVariables:.*\bWJDCSkillEvidence\b' -or
    $toc -notmatch '(?m)^## SavedVariables:.*\bWJDCMechanicEvidence\b' -or
    $toc -notmatch '(?m)^MechanicTargets\.lua\s*$' -or
    $toc -notmatch '(?m)^WoWButlerExporter_Mechanics\.lua\s*$' -or
    $toc -notmatch '(?m)^WoWButlerExporter_Auto\.lua\s*$' -or
    $toc -notmatch '(?m)^SkillLevelTargets\.lua\s*$' -or
    $toc -notmatch '(?m)^WoWButlerExporter_Skills\.lua\s*$') { throw 'Missing evidence support in the add-on manifest' }
# Known runtime files from the reviewed 1.0.29 and 1.0.30 installations.
$old = @{
  'WoWButlerExporter.lua' = @('85721FDF99F20DD82D20B988A4818DD78D5316B2350807E990A0F9604C9133F3',
                             '18600429984F60FAC7200AC9FFAD17D510CAD5F2A95837F3D0553F92AEFCB44E')
  'WoWButlerExporter.toc' = @('BA037C25FBB3F67728B8FECC1E7E87155B585F65537DE360E1978166606934DA',
                             '917D3E681F6B79E3FAEB3552EE161B8E0690C5991BDD0145423A37E31C591E20')
  'WoWButlerExporter_Probe.lua' = 'B7AA968E5C76A1608CE462F7F4635DF1465D22061C59F979AF478555EABE5E1A'
  'WoWButlerExporter_Auto.lua' = 'CE3FB50150A96438CDF519325BFA55CC12F81580B7DA030D083715C790983EA3'
}
$files = @('WoWButlerExporter.lua','WoWButlerExporter_Probe.lua','WoWButlerExporter_Auto.lua','SkillLevelTargets.lua','WoWButlerExporter_Skills.lua','MechanicTargets.lua','WoWButlerExporter_Mechanics.lua','WoWButlerExporter.toc')
$runtimeFiles = @('scripts\wjdc\skill_review.py','scripts\wjdc\skill-level-targets.json','scripts\wjdc\auto_review.py','scripts\wjdc\run_when_idle.py','scripts\wjdc\review_latest.py',
    'scripts\wjdc\mechanic-targets.json','scripts\wjdc\mechanic_fields.py','scripts\wjdc\mechanic_review.py',
    'scripts\wjdc\check-sample.cjs','scripts\validate-export.js','scripts\check-loot-release.cjs',
    'scripts\wjdc_convert.py','data\loot-checks-s2.json','scripts\wjdc\check-upgrade-effects.cjs','js\lootUpgradeEffects.js')
function Get-WJDCFileHash([string]$Path) {
  return (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash
}
function Copy-WJDCVerified([string]$Source, [string]$Destination) {
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Destination))
  Copy-Item -LiteralPath $Source -Destination $Destination -Force
  if ((Get-WJDCFileHash $Source) -ne (Get-WJDCFileHash $Destination)) { throw "Copy mismatch: $Destination" }
}
# A restored task can still point to an old runner even when all add-on files match.
function Assert-WJDCReviewTask($Task, [string]$ExpectedRuntime) {
  if (-not $Task -or $Task.Description -ne $taskLabel -or @($Task.Actions).Count -ne 1) {
    throw 'Expected one managed offline review action'
  }
  $active = $Task.Actions[0]
  $directory = $active.WorkingDirectory
  if (-not $directory -or (Split-Path -Parent $directory) -ne (Join-Path $homeDir 'wjdc') -or
      (Split-Path -Leaf $directory) -notlike "$version-*" -or
      ($ExpectedRuntime -and $directory -ne $ExpectedRuntime)) {
    throw "Offline task runtime mismatch. Expected $version. Re-run -ReviewOnly after closing WoW."
  }
  $entry = Join-Path $directory 'scripts\wjdc\run_when_idle.py'
  $expected = '-I -B -X utf8 "{0}" "{1}" "{2}"' -f $entry,$node,$retail
  if ($active.Execute -ne $pythonw -or $active.Arguments -ne $expected -or
      -not (Test-Path -LiteralPath $entry -PathType Leaf) -or
      -not (Test-Path -LiteralPath (Join-Path $directory 'scripts\wjdc\mechanic_review.py') -PathType Leaf)) {
    throw 'Offline task action or runner mismatch. Re-run -ReviewOnly after closing WoW.'
  }
  Write-Output "Verified offline task action for $version"
}
$changed = @()
$installedHashes = @{}
foreach ($name in $files) {
  $srcHash = Get-WJDCFileHash (Join-Path $repo "addon\$plugin\$name")
  $dest = Join-Path $installed $name
  if (Test-Path -LiteralPath $dest) {
    if ((Get-Item -LiteralPath $dest).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected link: $name" }
    $hash = Get-WJDCFileHash $dest
    $installedHashes[$name] = $hash
    if ($hash -eq $srcHash) { continue }
    if ($old[$name] -notcontains $hash) {
      # For a subsequent maintenance update, also accept an exact match with
      # the previously installed, versioned copy of our own add-on.
      $last = if ($existing) { $existing.Actions.WorkingDirectory }
      if (-not $last -or (Split-Path -Parent $last) -ne (Join-Path $homeDir 'wjdc') -or
          $hash -ne (Get-WJDCFileHash (Join-Path $last "addon\$plugin\$name"))) {
        throw "Preserving unknown local edit: $name"
      }
    }
  }
  $changed += $name
}
if ($ReviewOnly -and $changed.Count) { throw 'Review-only update cannot change game files' }
foreach ($relative in $runtimeFiles) { [void](Get-WJDCFileHash (Join-Path $repo $relative)) }
& $node (Join-Path $repo 'scripts\check-loot-release.cjs') --snapshot (Join-Path $Reference 'reviewed-B.json')
if ($LASTEXITCODE -ne 0) { throw 'The approved snapshot does not match' }
$python = Join-Path (Split-Path -Parent $pythonw) 'python.exe'
& $python -I -B -X utf8 -c 'import sys; sys.path.insert(0,sys.argv[1]); import skill_review, mechanic_review; skill_review.targets(); mechanic_review.targets()' $PSScriptRoot
if ($LASTEXITCODE -ne 0) { throw 'Skill target data do not match the approved manifests' }
Write-Output "Verified local installation, changed plugin files: $($changed.Count)"
if ($CheckOnly) {
  # A normal upgrade preflight can still have the previous add-on and runner.
  if ($existing -and -not $changed.Count) { Assert-WJDCReviewTask $existing }
  return
}
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$runtime = Join-Path $homeDir "wjdc\$version-$stamp"
$backup = Join-Path $homeDir "addon-backups\Exporter-before-$stamp"
if ((Test-Path -LiteralPath $runtime) -or (Test-Path -LiteralPath $backup)) { throw 'Runtime or backup already exists' }
foreach ($relative in $runtimeFiles) { Copy-WJDCVerified (Join-Path $repo $relative) (Join-Path $runtime $relative) }
foreach ($file in @('raw.json','reviewed-B.json')) {
  Copy-WJDCVerified (Join-Path $Reference $file) (Join-Path $runtime "reference\$file")
}
foreach ($name in $files) {
  Copy-WJDCVerified (Join-Path $repo "addon\$plugin\$name") (Join-Path $runtime "addon\$plugin\$name")
  if (Test-Path -LiteralPath (Join-Path $installed $name)) {
    Copy-WJDCVerified (Join-Path $installed $name) (Join-Path $backup $name)
    if ((Get-WJDCFileHash (Join-Path $backup $name)) -ne $installedHashes[$name]) { throw "Installation changed during backup: $name" }
  } elseif ($installedHashes.ContainsKey($name)) {
    throw "File removed during backup: $name"
  }
}
$runner = Join-Path $runtime 'scripts\wjdc\run_when_idle.py'
$arguments = '-I -B -X utf8 "{0}" "{1}" "{2}"' -f $runner,$node,$retail
$action = New-ScheduledTaskAction -Execute $pythonw -Argument $arguments -WorkingDirectory $runtime
if ($existing) {
  Export-ScheduledTask -TaskName $taskName -TaskPath '\' | Set-Content -LiteralPath (Join-Path $backup 'previous-task.xml') -Encoding Unicode
  foreach ($report in @('latest.json','latest.md','skills-latest.md','skills-latest.json','mechanics-latest.md','mechanics-latest.json')) {
    $localReport = Join-Path $homeDir "loot-reviews\$report"
    if (Test-Path -LiteralPath $localReport -PathType Leaf) { Copy-WJDCVerified $localReport (Join-Path $backup $report) }
  }
  $current = Get-ScheduledTask -TaskName $taskName -TaskPath '\'
  if ($current.State -eq 'Running' -or $current.Description -ne $taskLabel -or
      $current.Actions.WorkingDirectory -ne $existing.Actions.WorkingDirectory) { throw 'Task changed or started during backup' }
} else {
  $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes 5)
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 3)
}
Assert-WJDCGameClosed
try {
  foreach ($name in $changed) {
    Copy-WJDCVerified (Join-Path $runtime "addon\$plugin\$name") (Join-Path $installed $name)
  }
  if ($existing) {
    # Updating just the action keeps the existing account, trigger and enabled state.
    Set-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action | Out-Null
  } else {
    Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action -Settings $settings -Trigger $trigger -Principal $principal -Description $taskLabel | Out-Null
  }
} catch {
  foreach ($name in $changed) {
    $original = Join-Path $backup $name
    if (Test-Path -LiteralPath $original) {
      Copy-WJDCVerified $original (Join-Path $installed $name)
    } elseif (-not $installedHashes.ContainsKey($name)) {
      # Only roll back a new file that still matches the copy made by this invocation.
      $dest = Join-Path $installed $name
      if ((Test-Path -LiteralPath $dest -PathType Leaf) -and
          (Get-WJDCFileHash $dest) -eq (Get-WJDCFileHash (Join-Path $runtime "addon\$plugin\$name"))) {
        Remove-Item -LiteralPath $dest
      }
    }
  }
  throw
}
Assert-WJDCReviewTask (Get-ScheduledTask -TaskName $taskName -TaskPath '\') $runtime
Write-Output "Runtime: $runtime"
Write-Output "Backup: $backup"
if (-not $existing -or $current.Settings.Enabled) { Start-ScheduledTask -TaskName $taskName -TaskPath '\' }
