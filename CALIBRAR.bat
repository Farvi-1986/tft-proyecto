@echo off
cd /d "%~dp0"
if not exist .venv (echo Primero ejecuta INICIAR.bat & pause & exit /b)
echo 1 = tienda   2 = sinergias
set /p z=Que queres calibrar? 
if "%z%"=="2" (.venv\Scripts\python tft_helper.py --calibrar sinergias) else (.venv\Scripts\python tft_helper.py --calibrar tienda)
