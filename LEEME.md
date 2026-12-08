# TFT Comp Helper — versión local y gratis

Una ventanita que queda arriba del juego, **lee la tienda de TFT de tu pantalla**,
detecta qué campeón compraste y te muestra las comps que encajan con lo que tenés.
No usa Overwolf, no paga nada, no lee la memoria del juego y no hace clics.

## Instalación (una sola vez)
1. Instalá **Python 3.11 o más nuevo** desde python.org.
   En el instalador marcá la casilla **"Add python.exe to PATH"**.
2. Doble clic en **INICIAR.bat**. La primera vez instala lo que necesita
   (unos minutos, baja ~100 MB). Las siguientes abre al toque.

## Antes de jugar
- Poné TFT en **ventana sin bordes** (Configuración → Video → Modo de ventana:
  "Sin bordes"). En pantalla completa exclusiva la ventanita no se ve arriba del juego.

## Novedades v2
- **Tablero y banca separados**: el helper lee el panel de sinergias de la izquierda
  (que solo cuenta lo que está en el tablero) y deduce qué está en el tablero.
  Si aparece algo que no compraste (ej. la unidad gratis del inicio), lo agrega solo
  con la etiqueta "auto".
- **Muchas más comps**: 38 comps del parche juntadas de OP.GG, MetaTFT, seemeta y
  emblemcomp, más comps "por sinergia" que arma solo (ej. con Gnar: Pentakill y Tirotruco).
- **Datos oficiales automáticos**: si hay internet, baja de Community Dragon los
  campeones, sinergias (en español) e íconos. Se actualiza solo una vez por día.
- **Buscador** para agregar cualquier campeón a mano.

## Calibrar (una vez por resolución)
Ahora son dos zonas, desde el botón **Ajustes**:
- **Calibrar tienda**: los nombres de los 5 campeones de la tienda.
- **Calibrar sinergias**: el panel de la izquierda (Guardaespaldas 1/2, etc.).
  Marcalo de arriba hasta abajo, todo el alto que ocupa cuando tenés muchas sinergias.

1. Entrá a una partida (sirve cualquier modo) y que se vea la tienda.
2. En el helper: **Ajustes → Calibrar tienda** (o doble clic en CALIBRAR.bat).
3. La pantalla se oscurece: arrastrá un rectángulo que cubra **los nombres de los
   5 campeones de la tienda**, de punta a punta, bien ajustado a esa franja de texto.
4. Listo. Se guarda en `config.json` y una foto del recorte en `calibracion_tienda.png`
   (abrila para ver que quedaron los 5 nombres adentro).

## Cómo se usa
- El **puntito verde** al lado del título = está leyendo la tienda.
- Comprás en el juego → aparece en "Tenés" y se filtran las comps.
- **Si se le escapa algo**: tocá el campeón en la "Tienda" del helper para sumarlo a mano.
- **Si vendés algo**: tocá la ficha en "Tenés" para sacarla.
- 3 copias = 2★, 9 copias = 3★.
- **Pausa** frena la lectura; **Fijada** mantiene la ventana arriba de todo.

## Si algo no anda
- **Puntito gris en partida:** recalibrá. Mirá `calibracion_tienda.png`: tienen que verse los 5 nombres.
- **Lee mal un nombre:** probá calibrar un rectángulo un poco más alto.
  Si el cliente está en español y un nombre difiere del inglés (ej. "Bardo"),
  agregalo en `ui/comps.js` con el nombre como aparece en tu tienda.
- **Detecta compras de más al cerrar la tienda:** sacala de "Tenés" con un clic.
  Avisame y ajusto el detector.

## Cambiar comps
Todo en `ui/comps.js`. Los costos son los reales del Set 19 (parche 19.1b).

## Probar sin el juego
Abrí `ui/index.html` en el navegador: aparece una tienda simulada.
