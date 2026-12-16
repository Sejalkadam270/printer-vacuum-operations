# Makes the print helper start by itself when you log in to Windows (no terminal window).
# Run once, from the print-helper folder:
#   powershell -ExecutionPolicy Bypass -File .\install-autostart.ps1 -Origins "https://YOUR-SITE.vercel.app"
# To remove it later: powershell -ExecutionPolicy Bypass -File .\uninstall-autostart.ps1
param(
  [Parameter(Mandatory = $true)][string]$Origins   # your live site, e.g. https://your-site.vercel.app (comma-separate several)
)

$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction Stop).Source
if (-not (Test-Path (Join-Path $dir 'node_modules'))) { throw 'Run "npm install" in this folder first.' }

# Always allow the local dev site too.
$clean = ($Origins -split ',' | ForEach-Object { $_.Trim().TrimEnd('/') } | Where-Object { $_ }) -join ','
$allowed = "http://localhost:5173,$clean"

# Small launcher that sets the allowed sites and starts the helper, logging to helper.log.
$launcher = Join-Path $dir 'start-helper.cmd'
@"
@echo off
cd /d "$dir"
set ALLOWED_ORIGINS=$allowed
set PRINT_LANGUAGE=
"$node" server.js >> helper.log 2>&1
"@ | Set-Content -Path $launcher -Encoding ASCII

# Scheduled task: at log-on, run the launcher hidden, restart if it stops.
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"& '$launcher'`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'SeznikPrintHelper' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null

Start-ScheduledTask -TaskName 'SeznikPrintHelper'
Write-Host "Done. The print helper now starts at every log-in (allowed sites: $allowed)."
Write-Host "Check: open http://127.0.0.1:5055/status in your browser. Log file: $dir\helper.log"
