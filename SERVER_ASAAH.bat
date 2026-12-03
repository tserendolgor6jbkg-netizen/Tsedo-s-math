@echo off
rem Double-click to restart the web server on port 8000 with the latest code.
cd /d "%~dp0"
if exist ".venv\Scripts\activate.bat" call ".venv\Scripts\activate.bat"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\restart_server.ps1"
pause
