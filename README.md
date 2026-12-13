# TFTeardopolis

Ayudante **gratis** para Teamfight Tactics. Mira la pantalla del juego, ve qué compraste y qué sinergias tenés, y te dice:

- qué comps te convienen;
- qué te falta;
- a quién darle los ítems;
- qué hacer en cada nivel.

No toca el juego: no lee su memoria, no hace clics por vos y no usa datos de aumentos (las reglas de Riot lo prohíben).

---

## ⬇️ [BAJAR EL PROGRAMA (TFTeardopolis.zip, ~145 MB)](https://github.com/Farvi-1986/tft-proyecto/releases/latest/download/TFTeardopolis.zip)

> ⚠️ El botón verde **"Code → Download ZIP"** de esta página baja el código, **NO el programa**. Usá el link de arriba
> (o la página de **[Releases](https://github.com/Farvi-1986/tft-proyecto/releases/latest)** → `TFTeardopolis.zip`).

---

## Instalación (5 minutos, una sola vez)

**Necesitás:** Windows 10 u 11. No hace falta instalar Python ni nada más.

### 1. Bajar y descomprimir
1. Bajá `TFTeardopolis.zip` con el link de arriba.
2. Andá a la carpeta **Descargas**, hacé **clic derecho** sobre el zip → **"Extraer todo…"** → **Extraer**.
   - Mejor si lo ponés en una carpeta tuya, por ejemplo `Documentos\TFTeardopolis`.
   - ❌ **No lo abras desde adentro del zip** (con doble clic sobre el zip). Así no guarda la calibración y no anda bien.
3. Adentro de la carpeta queda `TFTeardopolis.exe`, junto con las carpetas `ui`, `data` y `_internal`.
   **No las separes**: el .exe necesita las otras para funcionar.

### 2. Abrirlo
1. Doble clic en **`TFTeardopolis.exe`**.
2. Si aparece **"Windows protegió su PC"**, tocá **"Más información"** → **"Ejecutar de todas formas"**.
   Sale porque el programa es casero y no está firmado. Pasa solo la primera vez.
3. Se abre una ventana angosta pegada a la izquierda de la pantalla, que queda siempre arriba de todo.

> Si no se abre nada o dice que falta **WebView2**, instalalo desde
> [Microsoft (Evergreen Bootstrapper)](https://developer.microsoft.com/microsoft-edge/webview2/) y volvé a abrir el programa.
> Casi todas las PC con Windows 10/11 ya lo tienen.

### 3. Preparar el juego
- Poné TFT en **modo VENTANA**: en las opciones de video del juego, el modo de pantalla tiene que ser **Ventana**.
  Ni "Pantalla completa" ni "Sin bordes".
- El cliente del juego tiene que estar **en español**, porque el programa lee los nombres en español.

### 4. Calibrar (una sola vez)
El programa tiene que saber en qué parte de la pantalla está cada cosa. Entrá a una partida (sirve una normal o
el modo práctica) y, en la fase de planificación (con la tienda a la vista):

| En la app tocá | Qué marcar en la pantalla (arrastrando el mouse) |
|---|---|
| **Ajustes → Calibrar tienda** | Un rectángulo sobre los **nombres de las 5 cartas** de la tienda, de la primera a la última |
| **Ajustes → Calibrar sinergias** | Un rectángulo sobre el **panel de sinergias** de la izquierda, de arriba hasta abajo |
| **Ajustes → Calibrar tablero** *(opcional)* | Un rectángulo sobre **tus 4 filas de hexágonos** (sin la banca) |

- **Esc** cancela si te equivocaste; lo podés repetir las veces que quieras.
- Si después movés o agrandás la ventana del juego, las zonas lo siguen solas. Solo hay que recalibrar si cambiás la resolución.

### 5. ¡Listo! Para comprobar que anda
Comprá un campeón en la tienda: en unos segundos tiene que aparecer en la app, en **Tablero** o **Banca**.
Arriba se ven tus sinergias, y abajo las comps que encajan.

---

## Cómo se usa en cada partida
1. Abrí el programa (antes o durante la partida, da igual).
2. Al empezar una partida nueva: **Ajustes → Nueva partida**, así borra lo de la anterior.
3. Tocá una comp de la lista para elegirla. Se abre la **Guía**: qué hacer en cada nivel y a quién darle los ítems.
4. Si algo no lo detectó (por ejemplo, un campeón que te dio un aumento), agregalo a mano con el **+** al lado de "Tablero".

## Actualizar a una versión nueva
1. Bajá el zip nuevo con el mismo link de arriba.
2. Antes de borrar la carpeta vieja, **copiá el archivo `config.json`**: ahí está tu calibración.
3. Descomprimí la versión nueva y pegá ahí tu `config.json`. Así no tenés que calibrar de nuevo.

Las comps y las builds se actualizan con cada versión nueva, más o menos una vez por parche.

## Desinstalar
Borrá la carpeta. No deja nada instalado en Windows.

## Problemas comunes
| Pasa esto | Probá esto |
|---|---|
| No detecta las compras | Revisá que el juego esté en **modo Ventana** y en **español**, y volvé a **Calibrar tienda** |
| Pone campeones raros en el tablero | Volvé a **Calibrar sinergias** abarcando todo el panel, y tocá **Nueva partida** |
| El antivirus lo borra o lo bloquea | Es un falso positivo: el .exe no está firmado. Agregá la carpeta como excepción |
| Se cierra o se traba | Mandá el archivo **`registro\errores.txt`** (está adentro de la carpeta del programa) |

---

## Para desarrollar (solo si querés tocar el código)
- Necesita Python 3.11 o más nuevo.
- Instalar lo necesario: `pip install -r requirements.txt`.
- Abrir el programa: `python tft_helper.py`, o doble clic en `INICIAR.bat`.
- Armar el zip para compartir: `ARMAR_EXE.bat`.
