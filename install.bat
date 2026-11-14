@echo off
cd /d "%~dp0"
python scripts\prepare.py
if errorlevel 1 goto end
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\install.ps1
:end
pause
