@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

if not exist "models" mkdir "models"

REM Defaults (can be customized in llm-config.env via configure.bat or [s] in server terminal)
set "LLM_HOST=127.0.0.1"
set "LLM_PORT=5001"
set "LLM_CONTEXT=12288"
set "LLM_GPULAYERS=99"
set "LLM_MODEL_PATH="
set "LLM_EXTRA_FLAGS=--quantkv q8_0"

if exist "llm-config.env" (
  for /f "usebackq eol=# tokens=1,* delims==" %%A in ("llm-config.env") do (
    set "K=%%~A"
    set "V=%%~B"
    if defined K set "!K!=!V!"
  )
)

set "KOBOLD_EXE="
if defined KOBOLDCPP_EXE (
  if exist "%KOBOLDCPP_EXE%" set "KOBOLD_EXE=%KOBOLDCPP_EXE%"
)
if not defined KOBOLD_EXE if exist "llm\koboldcpp-nocuda.exe" set "KOBOLD_EXE=%~dp0llm\koboldcpp-nocuda.exe"
if not defined KOBOLD_EXE if exist "llm\koboldcpp.exe" set "KOBOLD_EXE=%~dp0llm\koboldcpp.exe"
if not defined KOBOLD_EXE (
  for %%E in ("llm\koboldcpp*.exe") do (
    if not defined KOBOLD_EXE set "KOBOLD_EXE=%%~fE"
  )
)
if not defined KOBOLD_EXE if exist "koboldcpp-nocuda.exe" set "KOBOLD_EXE=%~dp0koboldcpp-nocuda.exe"
if not defined KOBOLD_EXE if exist "koboldcpp.exe" set "KOBOLD_EXE=%~dp0koboldcpp.exe"
if not defined KOBOLD_EXE (
  for %%E in ("koboldcpp*.exe") do (
    if not defined KOBOLD_EXE set "KOBOLD_EXE=%%~fE"
  )
)
if not defined KOBOLD_EXE (
  for /f "delims=" %%I in ('where koboldcpp-nocuda.exe 2^>nul') do (
    if not defined KOBOLD_EXE set "KOBOLD_EXE=%%I"
  )
)
if not defined KOBOLD_EXE (
  for /f "delims=" %%I in ('where koboldcpp.exe 2^>nul') do (
    if not defined KOBOLD_EXE set "KOBOLD_EXE=%%I"
  )
)

if not defined KOBOLD_EXE (
  echo [ERROR] koboldcpp.exe / koboldcpp-nocuda.exe not found.
  echo Download KoboldCpp from https://github.com/LostRuins/koboldcpp/releases
  echo Place it in .\llm\ or the project root directory.
  pause
  exit /b 1
)

set "MODEL_PATH=%~1"
if not defined MODEL_PATH (
  if defined LLM_MODEL_PATH (
    if exist "%LLM_MODEL_PATH%" set "MODEL_PATH=%LLM_MODEL_PATH%"
  )
)
if not defined MODEL_PATH (
  for %%F in ("models\*.gguf") do (
    set "FNAME=%%~nxF"
    echo !FNAME! | findstr /i "mmproj" >nul
    if errorlevel 1 (
      if not defined MODEL_PATH set "MODEL_PATH=%%~fF"
    )
  )
)

if not defined MODEL_PATH (
  echo [ERROR] No .gguf model found in .\models\
  echo Put any GGUF model into .\models\ or pass its path:
  echo   start-llm.bat "C:\path\to\model.gguf"
  echo You can also configure LLM_MODEL_PATH using configure.bat
  pause
  exit /b 1
)

set "MMPROJ_ARGS="
set "MMPROJ_PATH="
echo !MODEL_PATH! | findstr /i "gemma-3" >nul
if not errorlevel 1 (
  for %%M in ("models\*mmproj*.gguf") do (
    if not defined MMPROJ_PATH set "MMPROJ_PATH=%%~fM"
  )
  if defined MMPROJ_PATH (
    set "MMPROJ_ARGS=--mmproj "!MMPROJ_PATH!""
  )
)

echo ======================================================
echo   KoboldCpp Launcher — Private AI Messenger (BETA 0.2)
echo ======================================================
echo   EXE:     %KOBOLD_EXE%
echo   MODEL:   %MODEL_PATH%
if defined MMPROJ_PATH echo   MMPROJ:  %MMPROJ_PATH%
echo   API:     http://%LLM_HOST%:%LLM_PORT%/v1
echo   FLAGS:   --host %LLM_HOST% --port %LLM_PORT% --usevulkan --gpulayers %LLM_GPULAYERS% --contextsize %LLM_CONTEXT% !LLM_EXTRA_FLAGS!
echo ======================================================
echo.

"%KOBOLD_EXE%" --model "%MODEL_PATH%" !MMPROJ_ARGS! !LLM_EXTRA_FLAGS! --host %LLM_HOST% --port %LLM_PORT% --usevulkan --gpulayers %LLM_GPULAYERS% --contextsize %LLM_CONTEXT% --skiplauncher
if errorlevel 1 (
  echo.
  echo KoboldCpp exited with an error.
  pause
)
