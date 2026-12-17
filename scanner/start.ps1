$ErrorActionPreference = "Stop"
$secure = Get-Content -LiteralPath "$PSScriptRoot\worker.key" | ConvertTo-SecureString
$credential = New-Object System.Net.NetworkCredential("worker", $secure)
$credential.Password | & "$PSScriptRoot\Scripts\python.exe" -I "$PSScriptRoot\worker.py"

