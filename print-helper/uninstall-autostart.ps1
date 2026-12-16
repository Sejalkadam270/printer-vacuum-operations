# Removes the auto-start of the print helper and stops it.
Stop-ScheduledTask -TaskName 'SeznikPrintHelper' -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'SeznikPrintHelper' -Confirm:$false -ErrorAction SilentlyContinue
# The helper itself is a node process listening on 5055.
Get-NetTCPConnection -LocalPort 5055 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Write-Host 'Auto-start removed and the helper stopped.'
