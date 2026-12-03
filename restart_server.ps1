# Хуучин серверүүдийг зогсоогоод шинэ кодоор нэг сервер асаана.
# Ажиллуулах: powershell -ExecutionPolicy Bypass -File .\restart_server.ps1
Set-Location $PSScriptRoot
$old = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($id in $old) {
    Write-Host "Хуучин сервер зогсоож байна (pid $id)"
    Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2
Write-Host "Шинэ сервер асааж байна..."
& powershell -ExecutionPolicy Bypass -File "$PSScriptRoot\start_lan.ps1"
