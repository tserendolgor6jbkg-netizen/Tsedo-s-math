# Windows-д нэвтрэхэд серверийг автоматаар асаана (Task Scheduler: "Tsedo math server").
# SERVER_ASAAH.bat-тай адил: .venv байвал түүний Python-ийг хэрэглэнэ.
Set-Location -LiteralPath $PSScriptRoot
$venv = Join-Path $PSScriptRoot ".venv\Scripts"
if (Test-Path -LiteralPath $venv) { $env:PATH = "$venv;$env:PATH" }
& powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\restart_server.ps1"
