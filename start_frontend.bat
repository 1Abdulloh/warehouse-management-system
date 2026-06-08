@echo off
chcp 65001 >nul
echo ========================================
echo  Система управления складом - Frontend
echo ========================================

cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo Установка зависимостей...
    call npm install
)

echo.
echo Запуск приложения...
echo Откройте http://localhost:5173 в браузере
echo.
call npm run dev
