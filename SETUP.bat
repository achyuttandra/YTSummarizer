@echo off
echo ============================================
echo   YT Summarizer - Setup Script
echo ============================================
echo.

:: Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo ERROR: Node.js is not installed!
    echo Download it from: https://nodejs.org
    echo Install the LTS version, then run this script again.
    pause
    exit /b 1
)

echo [1/3] Node.js found:
node --version
echo.

:: Install dependencies
echo [2/3] Installing dependencies...
cd /d "%~dp0backend"
call npm install
if %ERRORLEVEL% neq 0 (
    echo ERROR: npm install failed. Check your internet connection.
    pause
    exit /b 1
)
echo.

:: Check if .env has been configured
findstr /C:"sk-ant-your-api-key-here" .env >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [3/3] IMPORTANT: You need to add your API key!
    echo.
    echo   1. Open this file in a text editor:
    echo      %cd%\.env
    echo.
    echo   2. Replace "sk-ant-your-api-key-here" with your real Anthropic API key
    echo      Get one at: https://console.anthropic.com/settings/keys
    echo.
    echo   3. Then come back and run START.bat
    echo.
    start notepad .env
) else (
    echo [3/3] API key already configured!
    echo.
    echo Setup complete! Run START.bat to launch the server.
)

echo.
pause
