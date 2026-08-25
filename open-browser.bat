@echo off
:: Waits for the dev server on port 3000, then opens the default browser.
:: Launched in the background by start-finance.bat.
setlocal
set PORT=3000
:wait
netstat -an 2>nul | "%SystemRoot%\System32\find.exe" "%PORT%" >nul
if not errorlevel 1 (
  start "" "http://localhost:%PORT%"
  exit /b 0
)
timeout /t 1 >nul
goto wait
