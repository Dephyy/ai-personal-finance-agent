@echo off
:: One-click launcher for the AI Personal Finance Agent.
:: Double-click this file. It starts PostgreSQL (5440), Ollama (if needed),
:: and the Next.js dev server. Press Ctrl+C in this window to stop the web app.
setlocal

set "NODEDIR=C:\Users\mhyre\AppData\Local\hermes\node"
set "APPDIR=C:\Users\mhyre\Desktop\hermes\finance-agent"
set "PGDIR=C:\Program Files\PostgreSQL\17\bin"
set "PGDATA=C:\Users\mhyre\Desktop\hermes\pg17"
set "OLLAMADIR=C:\Users\mhyre\AppData\Local\Programs\Ollama"

:: Make node / npm available to this script
set "PATH=%NODEDIR%;%PATH%"

echo ============================================
echo   AI Personal Finance Agent - starting up
echo ============================================

:: 1) PostgreSQL on port 5440 (if not already listening)
netstat -an 2>nul | "C:\Windows\System32\find.exe" "5440" >nul
if errorlevel 1 (
  echo [1/3] Starting PostgreSQL on port 5440...
  if not exist "%PGDATA%\PG_VERSION" (
    "%PGDIR%\initdb.exe" -D "%PGDATA%" -U postgres --auth=trust -E UTF8
  )
  start "pg-finance" "%PGDIR%\postgres.exe" -D "%PGDATA%" -p 5440 -c listen_addresses=127.0.0.1
  timeout /t 3 >nul
) else (
  echo [1/3] PostgreSQL already running on 5440.
)

:: 2) Ollama on port 11434 (if not already listening)
netstat -an 2>nul | "C:\Windows\System32\find.exe" "11434" >nul
if errorlevel 1 (
  echo [2/3] Starting Ollama...
  start "ollama-finance" "%OLLAMADIR%\ollama.exe" serve
  timeout /t 3 >nul
) else (
  echo [2/3] Ollama already running on 11434.
)

:: 3) Next.js dev server (foreground - Ctrl+C to stop)
cd /d "%APPDIR%"
echo [3/3] Starting Next.js dev server at http://localhost:3000
echo       (keep this window open; press Ctrl+C to stop the web app)
call npm run dev
