# TFTeardopolis

Ayudante de comps para Teamfight Tactics (gratis, no toca el juego): lee la tienda y el panel de sinergias
de la pantalla y te muestra qué comps te convienen, qué te falta, qué ítems armar y el camino nivel por nivel.

## ⬇️ [BAJAR EL PROGRAMA (TFTeardopolis.zip, 127 MB)](https://github.com/Farvi-1986/tft-proyecto/releases/latest/download/TFTeardopolis.zip)

> El botón verde "Code → Download ZIP" baja el código, **no el programa** (ahí no está el .exe).

## Para instalarlo (no hace falta instalar nada más)
1. Bajá `TFTeardopolis.zip` con el link de arriba (o desde **[Releases](https://github.com/Farvi-1986/tft-proyecto/releases/latest)**).
2. Descomprimilo en una carpeta (no lo abras desde adentro del zip) y abrí `TFTeardopolis.exe`.
   Si Windows dice "Windows protegió su PC": "Más información" → "Ejecutar de todas formas" (es casero, no está firmado).
3. La primera vez: **Ajustes → Calibrar tienda / sinergias / tablero** con una partida abierta.
   TFT en **modo ventana** y con el cliente **en español**.

Al actualizar: bajá el zip nuevo y reemplazá la carpeta, pero guardá tu `config.json` (ahí está tu calibración).
Si algo falla, mandá `registro\errores.txt`.

## Para desarrollar
`pip install -r requirements.txt` y `python tft_helper.py`. `ARMAR_EXE.bat` arma el zip.
No lee la memoria del juego ni hace clics (Vanguard / reglas de Riot) y no usa datos de aumentos.
