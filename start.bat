@echo off
setlocal
cd /d "%~dp0"

if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 22.13+ LTS from https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo Created .env from .env.example
  )
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "public\icons\icon-192.png" (
  node scripts/generate-icons.js
)

chcp 65001 >nul
echo Starting Private AI Messenger (BETA 0.2)...
node --no-warnings=ExperimentalWarning server/index.js
if errorlevel 1 (
  echo.
  echo Server exited with an error.
  pause
)
