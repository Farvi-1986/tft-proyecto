@echo off
rem Arma dist\TFTeardopolis.zip para pasarle a otro (no lleva tu config.json ni tus registros).
cd /d "%~dp0"
.venv\Scripts\python -m PyInstaller --noconfirm --onedir --windowed --name TFTeardopolis --icon "%~dp0ui\icon.png" --collect-all rapidocr --hidden-import lector --hidden-import datos_juego --workpath build --specpath build --distpath dist tft_helper.py || (echo Fallo PyInstaller & pause & exit /b)
set D=dist\TFTeardopolis
xcopy /e /i /y ui "%D%\ui" >nul
if not exist "%D%\data" mkdir "%D%\data"
copy /y data\aprendido.json "%D%\data\" >nul
copy /y LEEME_amigo.txt "%D%\LEEME.txt" >nul
if exist "%D%\registro" rmdir /s /q "%D%\registro"
if exist "%D%\config.json" del "%D%\config.json"
powershell -NoProfile -Command "Compress-Archive -Path '%D%' -DestinationPath 'dist\TFTeardopolis.zip' -Force"
echo Listo: dist\TFTeardopolis.zip
pause
