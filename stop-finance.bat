@echo off
:: Stops the services started by start-finance.bat
:: (PostgreSQL 5440 and, if we launched it, Ollama).
:: The Next.js dev server is stopped with Ctrl+C in its own window.
setlocal

echo Stopping Finance Agent services...

:: Stop our PostgreSQL instance (window titled "pg-finance")
taskkill /FI "WINDOWTITLE eq pg-finance" >nul 2>&1
:: Fallback: kill any postgres.exe using our data dir is hard; rely on the title.
timeout /t 1 >nul

:: Stop Ollama only if this launcher started it (window titled "ollama-finance")
taskkill /FI "WINDOWTITLE eq ollama-finance" >nul 2>&1

echo Done. (If the web app window is still open, press Ctrl+C there.)
