@echo off
echo Starting Kidney Diet Plan App...
echo.

echo [1/2] Starting Backend...
start "Diet Plan Backend" cmd /k "cd /d "%~dp0backend" && node server.js"

timeout /t 2 /nobreak > nul

echo [2/2] Starting Frontend...
start "Diet Plan Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo App is starting up!
echo Backend:  http://localhost:3001
echo Frontend: http://localhost:3000
echo.
echo Opening in browser...
timeout /t 4 /nobreak > nul
start http://localhost:3000
