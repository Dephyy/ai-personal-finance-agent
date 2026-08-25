@echo off
:: One-click launcher for the AI Personal Finance Agent.
:: Starts PostgreSQL (5440), Ollama (if present), and the Next.js dev server.
:: Press Ctrl+C in this window to stop the web app.
::
:: Portable: auto-detects node + PostgreSQL so it works on a fresh clone too.
:: Override the Postgres data dir with:  set FINANCE_PGDATA=C:\path\to\pgdata
setlocal EnableDelayedExpansion

set "APPDIR=%~dp0"

:: ---- 1. Locate node/npm ----
set "NODEDIR="
if exist "%LOCALAPPDATA%\hermes\node" set "NODEDIR=%LOCALAPPDATA%\hermes\node"
if not defined NODEDIR (
  for %%p in (node npm) do set "%%p_FOUND=%%~$PATH:p"
)
if not defined NODEDIR (
  where node >nul 2>&1 && set "NODEDIR=" || (
    echo [ERROR] Node.js not found. Install Node 22+ and re-run.
    pause
    exit /b 1
  )
)
if defined NODEDIR set "PATH=%NODEDIR%;%PATH%"

:: ---- 2. Locate PostgreSQL binaries ----
set "PGDIR="
if exist "%ProgramFiles%\PostgreSQL\17\bin" set "PGDIR=%ProgramFiles%\PostgreSQL\17\bin"
if not defined PGDIR if exist "%ProgramFiles%\PostgreSQL\16\bin" set "PGDIR=%ProgramFiles%\PostgreSQL\16\bin"
if not defined PGDIR if exist "%ProgramFiles%\PostgreSQL\15\bin" set "PGDIR=%ProgramFiles%\PostgreSQL\15\bin"
if not defined PGDIR (
  for %%i in (17 16 15 14) do (
    if not defined PGDIR (
      for /f "delims=" %%p in ('where pg_ctl 2^>nul') do (
        set "PGDIR=%%~dpp"
      )
    )
  )
)
if not defined PGDIR (
  echo [ERROR] PostgreSQL not found. Install PostgreSQL 14+ or set PGDIR in this script.
  pause
  exit /b 1
)

:: ---- 3. Postgres data dir (override with FINANCE_PGDATA) ----
if not defined FINANCE_PGDATA set "FINANCE_PGDATA=%APPDIR%pgdata"
set "PGDATA=%FINANCE_PGDATA%"

set "OLLAMADIR=%LOCALAPPDATA%\Programs\Ollama"

echo ============================================
echo   AI Personal Finance Agent - starting up
echo ============================================
echo   node:    %NODEDIR%
echo   postgres: %PGDIR%
echo   pgdata:   %PGDATA%

:: 1) PostgreSQL on port 5440 (if not already listening)
netstat -an 2>nul | "%SystemRoot%\System32\find.exe" "5440" >nul
if errorlevel 1 (
  echo [1/3] Starting PostgreSQL on port 5440...
  if not exist "%PGDATA%\PG_VERSION" (
    echo        initializing cluster at %PGDATA% ...
    "%PGDIR%\initdb.exe" -D "%PGDATA%" -U postgres --auth=trust -E UTF8
  )
  start "pg-finance" "%PGDIR%\postgres.exe" -D "%PGDATA%" -p 5440 -c listen_addresses=127.0.0.1
  timeout /t 3 >nul
) else (
  echo [1/3] PostgreSQL already running on 5440.
)

:: 2) Ollama on port 11434 (if not already listening)
netstat -an 2>nul | "%SystemRoot%\System32\find.exe" "11434" >nul
if errorlevel 1 (
  if exist "%OLLAMADIR%\ollama.exe" (
    echo [2/3] Starting Ollama...
    start "ollama-finance" "%OLLAMADIR%\ollama.exe" serve
    timeout /t 3 >nul
  ) else (
    echo [2/3] Ollama not installed - skipping; rule engine works without it.
  )
) else (
  echo [2/3] Ollama already running on 11434.
)

:: 3) Next.js dev server (foreground, so this window stays open & Ctrl+C works),
::    and a background helper opens the browser once the server is ready.
cd /d "%APPDIR%"
echo [3/3] Starting Next.js dev server at http://localhost:3000
echo       (keep this window open; press Ctrl+C to stop the web app)
:: background helper waits for port 3000 then opens the browser
start "finance-open" cmd /c "%APPDIR%open-browser.bat"
call npm run dev
