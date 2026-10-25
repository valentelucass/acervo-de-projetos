@echo off
setlocal EnableExtensions DisableDelayedExpansion

set "SCENE_ROOT=%~dp0"

if "%~1"=="" goto :usage

set "SCENE_INPUT=%~1"
rem O PowerShell pode separar `?v=ID` em dois argumentos ao chamar um .bat.
if not "%~2"=="" set "SCENE_INPUT=%SCENE_INPUT%=%~2"
set "SCENE_PYTHON=%SCENE_ROOT%temp\venv-scene-bank\Scripts\python.exe"
set "SCENE_SCRIPT=%SCENE_ROOT%src\tools\extrair_cenas.py"
set "SCENE_OUTPUT=%SCENE_ROOT%dist\banco_cenas"

if not exist "%SCENE_PYTHON%" (
  echo ERRO: ambiente Python ausente em temp\venv-scene-bank.
  exit /b 1
)

rem O executavel pode existir, mas ainda apontar para a pasta anterior do projeto.
"%SCENE_PYTHON%" -c "import sys" >nul 2>&1
if errorlevel 1 (
  call :repair_python
  if errorlevel 1 exit /b 1
)

if not exist "%SCENE_SCRIPT%" (
  echo ERRO: extrator ausente em src\tools.
  exit /b 1
)

echo.
echo Processando: %SCENE_INPUT%
echo Saida: dist\banco_cenas\
echo.

"%SCENE_PYTHON%" "%SCENE_SCRIPT%" "%SCENE_INPUT%"
set "SCENE_EXIT=%ERRORLEVEL%"

if not "%SCENE_EXIT%"=="0" (
  echo.
  echo O processamento nao foi concluido. Consulte a mensagem acima.
  exit /b %SCENE_EXIT%
)

set "SCENE_VIEWER="
for /f "usebackq delims=" %%F in (`powershell -NoProfile -Command "$root=$env:SCENE_ROOT; $base=Join-Path $root 'dist\banco_cenas'; Get-ChildItem -LiteralPath $base -Filter visualizador.html -Recurse -File | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName"`) do set "SCENE_VIEWER=%%F"

if defined SCENE_VIEWER (
  echo.
  if defined SCENE_BANK_NO_OPEN (
    echo Concluido. O visualizador esta em: %SCENE_VIEWER%
  ) else (
    echo Abrindo visualizador: %SCENE_VIEWER%
    start "" "%SCENE_VIEWER%"
  )
) else (
  echo.
  echo Concluido. Abra a pasta dist\banco_cenas\ para ver os resultados.
)

exit /b 0

:usage
echo Uso:
echo   iniciar.bat "https://www.youtube.com/watch?v=ID_DO_VIDEO"
echo.
echo Use aspas. Nao coloque colchetes ou formatacao de link na URL.
exit /b 2

:repair_python
set "SCENE_BASE_PYTHON="
for /d %%D in ("%SCENE_ROOT%temp\scene-bank-runtime\python\cpython-3.12.*-windows-x86_64-none") do (
  if exist "%%~fD\python.exe" set "SCENE_BASE_PYTHON=%%~fD\python.exe"
)

if not defined SCENE_BASE_PYTHON (
  echo ERRO: ambiente Python invalido e runtime portatil Python 3.12 ausente.
  echo Recrie temp\venv-scene-bank conforme src\tools\scene_bank\README.md.
  exit /b 1
)

echo Ajustando o ambiente Python para a pasta atual...
"%SCENE_BASE_PYTHON%" -m venv --upgrade "%SCENE_ROOT%temp\venv-scene-bank"
if errorlevel 1 (
  echo ERRO: nao foi possivel ajustar o ambiente Python.
  exit /b 1
)

"%SCENE_PYTHON%" -c "import sys" >nul 2>&1
if errorlevel 1 (
  echo ERRO: o ambiente Python continua invalido. Consulte o README de instalacao.
  exit /b 1
)
exit /b 0
