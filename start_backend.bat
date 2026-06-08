@echo off
chcp 65001 >nul
echo ========================================
echo  Система управления складом - Backend
echo ========================================

cd /d "%~dp0backend"

if not exist "venv" (
    echo Создание виртуального окружения...
    py -m venv venv
)

call venv\Scripts\activate.bat
pip install -r requirements.txt -q

echo.
echo Запуск сервера на http://127.0.0.1:8000
echo Документация API: http://127.0.0.1:8000/docs
echo.
venv\Scripts\python.exe main.py
