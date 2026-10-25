@echo off
setlocal
title Atlas of Influence
cd /d "%~dp0"
where pwsh.exe >nul 2>nul
if errorlevel 1 (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\run.ps1" %*
) else (
  pwsh.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\run.ps1" %*
)
if errorlevel 1 (
  echo.
  echo Nao foi possivel iniciar. A mensagem acima explica o erro.
  pause
  exit /b 1
)
endlocal
