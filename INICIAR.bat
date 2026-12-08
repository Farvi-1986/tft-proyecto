@echo off
cd /d "%~dp0"
if not exist .venv (
  echo Primera vez: instalando dependencias, tarda unos minutos...
  python -m venv .venv || (echo No encontre Python. Instalalo desde python.org y marca "Add python.exe to PATH". & pause & exit /b)
  .venv\Scripts\python -m pip install --upgrade pip
  .venv\Scripts\pip install -r requirements.txt || (echo Fallo la instalacion. & pause & exit /b)
)
start "" .venv\Scripts\pythonw tft_helper.py
