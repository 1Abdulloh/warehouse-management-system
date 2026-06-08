@echo off
chcp 65001 >nul
echo ========================================
echo  Система управления складом
echo  Запуск Backend + Frontend
echo ========================================

start "Backend" cmd /k "%~dp0start_backend.bat"
timeout /t 3 /nobreak >nul
start "Frontend" cmd /k "%~dp0start_frontend.bat"

echo.
echo Оба сервера запускаются в отдельных окнах.
echo Frontend: http://localhost:5173
echo Backend API: http://127.0.0.1:8000
pause
