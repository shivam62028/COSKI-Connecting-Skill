$ErrorActionPreference = "Stop"
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
$secure = Get-Content -LiteralPath "$PSScriptRoot\worker.key" | ConvertTo-SecureString
$credential = New-Object System.Net.NetworkCredential("worker", $secure)
$credential.Password | & "$PSScriptRoot\Scripts\python.exe" -I "$PSScriptRoot\worker.py"

