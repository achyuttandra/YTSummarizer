@echo off
echo ============================================
echo   YT Summarizer - Starting Server
echo ============================================
echo.

:: Check if node_modules exists
if not exist "%~dp0backend\node_modules" (
    echo Dependencies not installed. Run SETUP.bat first!
    pause
    exit /b 1
)

:: Check if .env is configured
cd /d "%~dp0backend"
findstr /C:"sk-ant-your-api-key-here" .env >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo WARNING: You haven't added your Anthropic API key yet!
    echo Edit backend\.env and replace the placeholder key.
    echo.
    echo Opening .env in Notepad...
    start notepad .env
    pause
    exit /b 1
)

echo Starting backend server...
echo.
echo   Server: http://localhost:3456
echo   Press Ctrl+C to stop
echo.
echo ============================================
echo.

node server.js
pause
