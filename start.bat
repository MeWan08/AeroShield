@echo off
:: AeroShield — Windows Quick Start
:: Run this from the project root

echo.
echo  ═══════════════════════════════════════════
echo       AEROSHIELD — Starting Services
echo  ═══════════════════════════════════════════
echo.

:: Start backend in new window
start "AeroShield Backend" cmd /k "cd backend && python main.py"

:: Wait 3 seconds for backend to load
timeout /t 3 /nobreak >nul

:: Start frontend in new window
start "AeroShield Frontend" cmd /k "cd frontend && npm run dev"

echo  [OK] Backend  → http://localhost:8000
echo  [OK] Frontend → http://localhost:5173
echo  [OK] API Docs → http://localhost:8000/docs
echo.
echo  Press any key to open in browser...
pause >nul
start http://localhost:5173
