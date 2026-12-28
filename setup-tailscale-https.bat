@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "TS_EXE="
if exist "C:\Program Files\Tailscale\tailscale.exe" set "TS_EXE=C:\Program Files\Tailscale\tailscale.exe"
if not defined TS_EXE if exist "C:\Program Files (x86)\Tailscale\tailscale.exe" set "TS_EXE=C:\Program Files (x86)\Tailscale\tailscale.exe"
if not defined TS_EXE (
  for /f "delims=" %%I in ('where tailscale.exe 2^>nul') do (
    if not defined TS_EXE set "TS_EXE=%%I"
  )
)

if not defined TS_EXE (
  echo [ERROR] tailscale.exe not found.
  echo Install Tailscale from https://tailscale.com/download
  pause
  exit /b 1
)

echo Checking Tailscale status...
"%TS_EXE%" status >nul 2>&1
if errorlevel 1 (
  echo [INFO] Tailscale is not connected yet.
  echo Opening Tailscale login... Sign in with your account in the browser.
  "%TS_EXE%" up
  if errorlevel 1 (
    echo [ERROR] Tailscale login was cancelled or failed.
    pause
    exit /b 1
  )
)

echo.
echo Enabling trusted Tailscale HTTPS proxy to http://127.0.0.1:3000 ...
"%TS_EXE%" serve --bg http://127.0.0.1:3000
if errorlevel 1 (
  echo.
  echo [NOTE] If Tailscale says HTTPS / Serve is not enabled:
  echo Open https://login.tailscale.com/admin/dns and enable HTTPS Certificates,
  echo then run this script again.
  pause
  exit /b 1
)

echo.
echo ======================================================
echo   Tailscale HTTPS is ready!
echo ======================================================
"%TS_EXE%" serve status
echo.
echo Open the https://...ts.net link above on your phone.
echo To disable later: tailscale serve --https=443 off
pause
