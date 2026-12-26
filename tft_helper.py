"""TFT Comp Helper (versión local y gratis).

- Mira la tienda de TFT en tu pantalla (captura + OCR), detecta qué compraste
  y te muestra las comps que encajan, en una ventanita siempre visible.
- No lee la memoria del juego, no hace clics, no usa servicios pagos.

Uso:
    python tft_helper.py            -> abre el helper
    python tft_helper.py --calibrar tienda     -> marcás dónde está la tienda
    python tft_helper.py --calibrar sinergias  -> marcás el panel de sinergias
"""
import json
import os
import subprocess
import sys
import threading
import time

# empaquetado (.exe): todo (ui, data, config.json, registro) va al lado del ejecutable
BASE = os.path.dirname(sys.executable) if getattr(sys, "frozen", False) else os.path.dirname(os.path.abspath(__file__))
CFG = os.path.join(BASE, "config.json")
INTERVALO = 0.2  # segundos entre miradas (solo se lee con OCR si la imagen cambió)


def dpi_aware():
    # Sin esto, con el escalado de Windows (125%, 150%) las coordenadas no coinciden
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            pass


def posicion_mouse():
    """Dónde está el mouse, en píxeles de pantalla (como las capturas). Solo lee la posición: no mueve nada."""
    try:
        import ctypes
        from ctypes import wintypes
        p = wintypes.POINT()
        if ctypes.windll.user32.GetPhysicalCursorPos(ctypes.byref(p)):
            return (p.x, p.y)
    except Exception:
        pass
    return None


def sobre(zona, pos, margen=20):
    """¿El punto está sobre el cartel de venta? Tapa la tienda Y los botones de XP / Rerrolear de la izquierda."""
    if not pos or not zona:
        return False
    x, y = pos
    izq = zona["width"] * 0.25
    return (zona["left"] - izq - margen <= x <= zona["left"] + zona["width"] + margen
            and zona["top"] - margen * 2 <= y <= zona["top"] + zona["height"] + margen)


_vj = [0.0, None]


_tecla_e = [0.0]  # cuándo se apretó la E (vender) con el TFT adelante


def vigilar_tecla_e():
    """Mira si apretás la E (vender la unidad que tenés abajo del mouse) mientras el TFT está adelante.
    Solo pregunta a Windows el estado de ESA tecla: no lee el juego ni toca nada."""
    import ctypes
    u = ctypes.windll.user32
    antes = False
    while True:
        time.sleep(0.03)
        try:
            ap = bool(u.GetAsyncKeyState(0x45) & 0x8001)
            if ap and not antes and _tft_adelante(u):
                _tecla_e[0] = time.time()
            antes = bool(u.GetAsyncKeyState(0x45) & 0x8000)
        except Exception:
            time.sleep(1)


def _tft_adelante(u):
    import ctypes
    h = u.GetForegroundWindow()
    t, c = ctypes.create_unicode_buffer(64), ctypes.create_unicode_buffer(64)
    u.GetWindowTextW(h, t, 64)
    u.GetClassNameW(h, c, 64)
    return t.value.strip() == "TFT" and c.value == "UnrealWindow"


def ventana_juego():
    """Igual que _ventana_juego pero pregunta a Windows como mucho una vez por segundo (se usa varias veces por vuelta)."""
    if time.time() - _vj[0] > 1.0:
        _vj[0], _vj[1] = time.time(), _ventana_juego()
    return _vj[1]


def _ventana_juego():
    """Dónde está la ventana del TFT (parte de adentro, sin bordes): [x, y, ancho, alto] en píxeles de pantalla.
    Solo pregunta la posición a Windows: no lee nada del juego."""
    try:
        import ctypes
        from ctypes import wintypes
        u = ctypes.windll.user32
        # la ventana del juego se llama "TFT  " (con espacios) y es de Unreal
        encontradas = []
        PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

        def ver(h, _):
            t, c = ctypes.create_unicode_buffer(64), ctypes.create_unicode_buffer(64)
            u.GetWindowTextW(h, t, 64)
            u.GetClassNameW(h, c, 64)
            if u.IsWindowVisible(h) and t.value.strip() == "TFT" and c.value == "UnrealWindow":
                encontradas.append(h)
            return True
        u.EnumWindows(PROC(ver), 0)
        hwnd = encontradas[0] if encontradas else None
        if not hwnd or u.IsIconic(hwnd):
            return None
        r, p = wintypes.RECT(), wintypes.POINT(0, 0)
        u.GetClientRect(hwnd, ctypes.byref(r))
        u.ClientToScreen(hwnd, ctypes.byref(p))
        if r.right < 200 or r.bottom < 200:
            return None
        return [p.x, p.y, r.right, r.bottom]
    except Exception:
        return None


def se_ve(z):
    """¿Se ve el juego en esa zona, o hay otra ventana tapándolo? (21/12: con el TFT detrás del navegador el OCR leía la
    otra ventana sin parar: 1 núcleo entero para nada, y podía leer cualquier cosa.) Solo pregunta a Windows qué ventana
    hay en 5 puntos; alcanza con que 3 sean del TFT (la ventanita del helper puede pisar una punta)."""
    try:
        import ctypes
        from ctypes import wintypes
        u = ctypes.windll.user32
        if _tft_adelante(u):
            return True
        u.WindowFromPoint.argtypes, u.WindowFromPoint.restype = [wintypes.POINT], wintypes.HWND
        u.GetAncestor.argtypes, u.GetAncestor.restype = [wintypes.HWND, wintypes.UINT], wintypes.HWND
        n = 0
        for fx, fy in ((.5, .5), (.15, .2), (.85, .2), (.15, .8), (.85, .8)):
            h = u.GetAncestor(u.WindowFromPoint(wintypes.POINT(int(z["left"] + z["width"] * fx), int(z["top"] + z["height"] * fy))), 2)
            t, c = ctypes.create_unicode_buffer(64), ctypes.create_unicode_buffer(64)
            u.GetWindowTextW(h, t, 64)
            u.GetClassNameW(h, c, 64)
            n += t.value.strip() == "TFT" and c.value == "UnrealWindow"
        return n >= 3
    except Exception:
        return True


def mouse_apretado():
    """¿Está (o estuvo recién) apretado un botón del mouse? Vender arrastrando lo necesita: sin eso no se busca el cartel."""
    try:
        import ctypes
        u = ctypes.windll.user32
        return any([u.GetAsyncKeyState(1) & 0x8001, u.GetAsyncKeyState(2) & 0x8001])
    except Exception:
        return True


def prioridad_baja():
    """Primero el juego: Windows le da a la app solo la CPU que al TFT le sobra."""
    try:
        import ctypes
        k = ctypes.windll.kernel32
        k.GetCurrentProcess.restype = ctypes.c_void_p
        k.SetPriorityClass(ctypes.c_void_p(k.GetCurrentProcess()), 0x4000)  # BELOW_NORMAL
    except Exception:
        pass


def foto_zona(sct, z):
    from PIL import Image
    s = sct.grab(z)
    return Image.frombytes("RGB", s.size, bytes(s.bgra), "raw", "BGRX")


def seguir_ventana(z):
    """La zona calibrada, movida (y escalada) si la ventana del juego se movió o cambió de tamaño."""
    if not z or not z.get("juego"):
        return z
    ahora = ventana_juego()
    if not ahora or ahora == z["juego"]:
        return z
    x0, y0, w0, h0 = z["juego"]
    x1, y1, w1, h1 = ahora
    fx, fy = w1 / w0, h1 / h0
    return {"left": round(x1 + (z["left"] - x0) * fx), "top": round(y1 + (z["top"] - y0) * fy),
            "width": round(z["width"] * fx), "height": round(z["height"] * fy), "juego": ahora}


def alargar_panel(z):
    """El panel de sinergias crece hacia abajo (hasta ~10 renglones + "+1"). Si se calibró con pocas sinergias, la zona
    queda corta y se pierden las de abajo (10/12: cortaba en "Collab", no veía Ionic Spark ni el "+1" y Ekko no entraba
    al tablero). Se lee siempre hasta el 76 % del alto del juego (arriba de la barra de nivel / tienda)."""
    if not z or not z.get("juego"):
        return z
    _x, y, _w, h = z["juego"]
    fondo = round(y + h * 0.76)
    if z["top"] + z["height"] >= fondo:
        return z
    return {**z, "height": fondo - z["top"]}


def mismo_tam(a, b):
    """Las cartas se ubican dentro de la zona: si solo se movió (mismo tamaño), siguen sirviendo."""
    return bool(a and b) and a.get("width") == b.get("width") and a.get("height") == b.get("height")


def rect(z):
    return {k: z[k] for k in ("left", "top", "width", "height")}


def captura():
    """Capturador de pantalla de mss (las versiones nuevas cambiaron mss.mss por mss.MSS)."""
    import mss
    return mss.MSS() if hasattr(mss, "MSS") else mss.mss()


_cfg = [None, None]


def leer_config():
    """config.json, releído solo si cambió el archivo (se pide en cada vuelta del bucle)."""
    try:
        t = os.path.getmtime(CFG)
    except OSError:
        return {}
    if _cfg[0] != t:
        _cfg[0], _cfg[1] = t, _leer_config()
    return json.loads(json.dumps(_cfg[1]))  # copia: quien la use puede modificarla


def _leer_config():
    try:
        with open(CFG, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def guardar_config(cfg):
    with open(CFG, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)


# ---------------------------------------------------------------- calibración
TEXTOS = {
    "tienda": "TIENDA: arrastrá un rectángulo sobre los NOMBRES de los 5 campeones (de la carta de la izquierda a la de la derecha). Esc = cancelar",
    "tablero": "TABLERO: arrastrá un rectángulo sobre TUS 4 filas de hexágonos (del borde izquierdo al derecho, de la fila de adelante a la de atrás, sin la banca). Esc = cancelar",
    "sinergias": "SINERGIAS: arrastrá un rectángulo sobre el panel de sinergias de la izquierda (todo el alto, aunque haya pocas). Esc = cancelar",
}


def calibrar(zona="tienda", espera=True):
    """Saca una foto de la pantalla y te deja arrastrar un rectángulo sobre la zona pedida."""
    dpi_aware()
    import tkinter as tk
    from PIL import Image, ImageTk, ImageEnhance

    # Desde la terminal la foto saldría de la terminal: 2 segundos para pasar al juego.
    # Desde el botón del helper el juego ya se ve: sin espera.
    if espera and "--ya" not in sys.argv and sys.stdout is not None and sys.stdout.isatty():
        print(f"Pasá al juego (Alt+Tab): saco la foto de la pantalla en...", flush=True)
        for s in range(2, 0, -1):
            print(f"  {s}", flush=True)
            time.sleep(1)

    with captura() as sct:
        mon = sct.monitors[1]
        shot = sct.grab(mon)
        img = Image.frombytes("RGB", shot.size, shot.rgb)

    root = tk.Tk()
    root.attributes("-fullscreen", True)
    root.attributes("-topmost", True)
    root.lift()
    root.focus_force()
    root.after(150, lambda: (root.lift(), root.focus_force()))  # por si la ventanita "siempre visible" quedó arriba
    cv = tk.Canvas(root, cursor="crosshair", highlightthickness=0)
    cv.pack(fill="both", expand=True)
    oscura = ImageEnhance.Brightness(img).enhance(0.55)
    foto = ImageTk.PhotoImage(oscura)
    cv.create_image(0, 0, image=foto, anchor="nw")
    cv.create_rectangle(0, 0, mon["width"], 70, fill="#111", outline="")
    cv.create_text(mon["width"] // 2, 35, fill="white", font=("Segoe UI", 16, "bold"),
                   text=TEXTOS[zona])
    sel = {"x0": 0, "y0": 0, "rect": None}

    def down(e):
        sel["x0"], sel["y0"] = e.x, e.y
        if sel["rect"]:
            cv.delete(sel["rect"])
        sel["rect"] = cv.create_rectangle(e.x, e.y, e.x, e.y, outline="#f2b632", width=3)

    def move(e):
        cv.coords(sel["rect"], sel["x0"], sel["y0"], e.x, e.y)

    def up(e):
        x0, x1 = sorted((sel["x0"], e.x))
        y0, y1 = sorted((sel["y0"], e.y))
        if x1 - x0 < 40 or y1 - y0 < 10:
            return
        cfg = leer_config()
        cfg[zona] = {"left": mon["left"] + x0, "top": mon["top"] + y0, "width": x1 - x0, "height": y1 - y0}
        juego = _ventana_juego()
        if juego:  # así la zona sigue a la ventana del juego si después la movés
            cfg[zona]["juego"] = juego
        guardar_config(cfg)
        img.crop((x0, y0, x1, y1)).save(os.path.join(BASE, f"calibracion_{zona}.png"))
        root.destroy()

    cv.bind("<ButtonPress-1>", down)
    cv.bind("<B1-Motion>", move)
    cv.bind("<ButtonRelease-1>", up)
    root.bind("<Escape>", lambda e: root.destroy())
    root.mainloop()


# ---------------------------------------------------------------- app
class Api:
    """Funciones que la ventana puede llamar (botones)."""

    def __init__(self):
        self._window = None
        self._datos = None
        self._datos_version = 0
        # OJO: todo lo que no sea un método para la página va con guion bajo (pywebview recorre lo público y se colgaba)
        self._pausado = False
        self._arriba = True
        self._calibrando = False
        self._cal = None  # calibrador ya abierto (proceso aparte, esperando): así calibrar abre al toque
        self._cal_lock = threading.Lock()

    def _poner_arriba(self, v):
        """"Siempre visible" sí/no SIN esperar a la ventana. `window.on_top = x` desde otro hilo cambia TopMost
        directo y Windows le manda un mensaje al hilo de la ventana y espera: si ese hilo estaba esperando a Python,
        se trababan los dos ("TFTeardopolis no responde" al tocar Calibrar tienda, PC del amigo 7/12)."""
        try:
            from webview.platforms.winforms import BrowserView
            from System import Func, Type
            i = BrowserView.instances.get(self._window.uid)
            if i:
                def _set():
                    i.TopMost = v
                i.BeginInvoke(Func[Type](_set))
                return
        except Exception:
            pass
        self._window.on_top = v

    def _calibrador(self):
        """Abre (o devuelve) el proceso calibrador: carga tkinter y la captura de antes y queda esperando una zona.
        Abrir el .exe de nuevo en cada calibración tardaba varios segundos."""
        with self._cal_lock:
            p = self._cal
            if p and p.poll() is None:
                return p
            yo = [sys.executable] if getattr(sys, "frozen", False) else [sys.executable, os.path.abspath(__file__)]
            p = subprocess.Popen(yo + ["--calibrador"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
                                 encoding="utf-8", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            if (p.stdout.readline() or "").strip() != "listo":
                p.kill()
                self._cal = None
                return None
            self._cal = p
            return p

    def _calibrar_rapido(self, zona):
        p = self._calibrador()
        if not p:
            return False
        p.stdin.write(zona + "\n")
        p.stdin.flush()
        return (p.stdout.readline() or "").strip() == "ok"

    def calibrar(self, zona="tienda"):
        if zona not in TEXTOS:
            return False
        if self._calibrando:
            return False  # ya hay una calibración abierta (doble clic)
        self._calibrando, self._pausado = True, True
        try:
            if self._arriba and self._window:  # que la ventana "siempre visible" no tape la pantalla de calibrar
                self._poner_arriba(False)
            ok = False
            try:
                ok = self._calibrar_rapido(zona)
            except Exception:
                anotar_error(f"calibrador {zona}")
                self._cal = None
            if not ok:  # si el calibrador no anduvo, como antes: abrir el programa de nuevo solo para calibrar
                yo = [sys.executable] if getattr(sys, "frozen", False) else [sys.executable, os.path.abspath(__file__)]
                subprocess.run(yo + ["--calibrar", zona, "--ya"], timeout=300)
        except Exception:
            anotar_error(f"calibrar {zona}")
        finally:
            self._calibrando, self._pausado = False, False
            try:
                if self._arriba and self._window:
                    self._poner_arriba(True)
            except Exception:
                pass
        return leer_config().get(zona) is not None

    def leer_prefs(self):
        """Preferencias personales de la ventana (colores, etc.), guardadas en preferencias.json al lado del programa."""
        try:
            with open(os.path.join(BASE, "preferencias.json"), encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}

    def guardar_prefs(self, prefs):
        try:
            with open(os.path.join(BASE, "preferencias.json"), "w", encoding="utf-8") as f:
                json.dump(prefs or {}, f, ensure_ascii=False, indent=1)
            return True
        except Exception as e:
            anotar_error("guardar_prefs")
            return False

    def fijar_arriba(self):
        self._arriba = not self._arriba
        self._poner_arriba(self._arriba)
        return self._arriba

    def pausar(self):
        self._pausado = not self._pausado
        return self._pausado

    def explorar(self, si=True):
        """Modo "explorar rivales": las sinergias que se lean van a la lista de rivales, no a tu tablero."""
        self._explorando = bool(si)
        reg = getattr(self, "_reg", None)
        if reg:
            reg.log("explorar rivales:", "empieza" if si else "termina")
        return self._explorando

    def nueva_partida(self):
        """Botón "Nueva partida": el registro sigue en otra carpeta."""
        reg = getattr(self, "_reg", None)
        if reg:
            reg.log("ventana: nueva partida (botón)")
            reg.nueva()
            reg.log("ventana: nueva partida (botón)")
        return True

    def registrar(self, texto):
        """La ventana avisa qué puso en tablero / banca (queda en el registro de la partida)."""
        reg = getattr(self, "_reg", None)
        if reg:
            reg.log("ventana:", texto)
        return True


def js(api, code):
    # el mismo aviso repetido (ej. "falta calibrar" 5 veces por segundo) no se vuelve a mandar: cada evaluate_js
    # espera a que la ventana conteste, y en una PC lenta eso la trababa
    estado = code.startswith("window.onEstado")
    if estado and getattr(api, "_ult_estado", None) == code:
        return
    try:
        api._window.evaluate_js(code)
        if estado:
            api._ult_estado = code
    except Exception:
        pass


def anotar_error(donde):
    """Sin consola (el .exe) los errores no se ven: quedan en registro/errores.txt para mandarlos."""
    import traceback
    try:
        os.makedirs(os.path.join(BASE, "registro"), exist_ok=True)
        with open(os.path.join(BASE, "registro", "errores.txt"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + donde + "\n" + traceback.format_exc() + "\n")
    except Exception:
        pass


def enviar_datos(api, forzar=False):
    """Carga datos del juego (internet o guardados) y se los pasa a la ventana y al lector."""
    import datos_juego
    js(api, "window.onEstado && onEstado('datos')")
    datos, msg = datos_juego.cargar(forzar)
    print(msg)
    api._aprendiz = datos_juego.Aprendiz(datos)
    api._msg = msg
    publicar_datos(api)
    threading.Thread(target=bajar_iconos, args=(api,), daemon=True).start()


def publicar_datos(api):
    """Datos + lo aprendido de las cartas -> lectores y ventana."""
    api._datos = api._aprendiz.datos()
    api._datos_version += 1
    js(api, f"window.onDatos && onDatos({json.dumps(api._datos, ensure_ascii=False)}, {json.dumps(api._msg, ensure_ascii=False)})")


def bajar_iconos(api):
    import datos_juego
    try:
        n = datos_juego.bajar_iconos(api._datos["champs"])
        if n:
            print(f"bajé {n} íconos")
            js(api, "window.onIconos && onIconos()")
    except Exception as e:
        print("no pude bajar los íconos:", e)


class Registro:
    """Guarda lo que va leyendo (texto + recortes) en registro/partida_<fecha>/
    para revisar después de una partida si leyó bien. Se desactiva con --sin-registro."""

    MAX_IMGS = 600

    def __init__(self):
        self.activo = "--sin-registro" not in sys.argv
        self.n = 0
        if self.activo:
            self.dir = os.path.join(BASE, "registro", time.strftime("partida_%Y%m%d_%H%M%S"))
            os.makedirs(self.dir, exist_ok=True)
            print("registro en:", self.dir)
            threading.Thread(target=self.limpiar, kwargs={"actual": self.dir}, daemon=True).start()

    @staticmethod
    def limpiar(dejar=10, actual=None):
        """Deja solo las últimas `dejar` partidas con contenido (21/12, lo pidió el usuario: registro/ ya pesaba 1,1 GB).
        Las cortitas (abrir y cerrar la app, < 20 renglones) no cuentan y se borran. Solo toca carpetas partida_AAAAMMDD_HHMMSS."""
        import re
        import shutil
        raiz = os.path.join(BASE, "registro")
        try:
            ds = sorted((d for d in os.listdir(raiz) if re.fullmatch(r"partida_\d{8}_\d{6}", d)), reverse=True)
        except OSError:
            return
        def renglones(d):
            try:
                with open(os.path.join(raiz, d, "log.txt"), encoding="utf-8", errors="ignore") as f:
                    return sum(1 for _ in f)
            except OSError:
                return 0
        quedan = 0
        for d in ds:
            ruta = os.path.join(raiz, d)
            if ruta == actual:
                continue
            if quedan < dejar and renglones(d) >= 20:
                quedan += 1
                continue
            shutil.rmtree(ruta, ignore_errors=True)

    def nueva(self):
        if self.activo:
            self.dir = os.path.join(BASE, "registro", time.strftime("partida_%Y%m%d_%H%M%S"))
            os.makedirs(self.dir, exist_ok=True)
            self.n = 0

    def log(self, *partes):
        texto = " ".join(str(p) for p in partes)
        print(texto)
        if not self.activo:
            return
        try:
            with open(os.path.join(self.dir, "log.txt"), "a", encoding="utf-8") as f:
                f.write(time.strftime("%H:%M:%S ") + texto + "\n")
        except Exception:
            pass

    def foto(self, tipo, img):
        if not self.activo or self.n >= self.MAX_IMGS:
            return
        self.n += 1
        try:
            img.save(os.path.join(self.dir, f"{self.n:04d}_{tipo}.png"))
        except Exception:
            pass


RASGOS_DIR = os.path.join(BASE, "ui", "rasgos")


def guardar_iconos_rasgos(api, iconos, reg):
    """Guarda el ícono de cada sinergia (recortado del panel del juego) la primera vez que aparece."""
    from lector import key
    nuevos = []
    for nombre, img in (iconos or {}).items():
        ruta = os.path.join(RASGOS_DIR, key(nombre) + ".png")
        if os.path.exists(ruta):
            continue
        try:
            os.makedirs(RASGOS_DIR, exist_ok=True)
            img.resize((48, 48)).save(ruta)
            nuevos.append(nombre)
        except Exception:
            pass
    if nuevos:
        reg.log("íconos de sinergias guardados:", ", ".join(nuevos))
        js(api, "window.onIconos && onIconos()")


def bucle_lectura(api):
    from lector import LectorTienda, LectorSinergias, LectorTablero, DetectorCompras, Estabilizador, LectorOro, LectorNivel, huella, cambio

    js(api, "window.onEstado && onEstado('cargando')")
    reg = api._reg = Registro()
    enviar_datos(api)
    reg.log("datos:", (api._datos or {}).get("fuente"), "| config:", json.dumps(leer_config()))
    version = None
    lt = ls = None
    detector = DetectorCompras()
    est_sin = Estabilizador()
    lectura, h_t, enviado, ult_envio = None, None, None, 0
    sin, h_s = None, None
    venta = None  # precio del cartel de venta mientras arrastrás una unidad
    mouse_venta = None  # dónde estaba el mouse mientras se veía el cartel
    est_pos, t_p = Estabilizador(), 0  # posiciones en el tablero (barritas de vida)
    t_t = t_s = 0  # última lectura de cada zona (se relee igual cada 2 s por las dudas)
    completas = set()  # campeones cuyos rasgos ya leí en esta partida (se leen una sola vez)
    lo, oro, h_o, t_o = None, None, None, 0  # oro (para las ventas con la E)
    ln, nivel, h_n, t_n = None, None, None, 0  # tu nivel (25/12: la Progresión de la Guía se pone en tu nivel)
    e_visto, oro_e, t_venta = 0.0, None, 0.0  # E apretada: oro de antes; última venta avisada
    # Cuánto esperar entre lecturas (21/12, "que no chupe recursos"): el panel de sinergias es TRANSPARENTE y con el tablero
    # moviéndose atrás "cambiaba" siempre → se releía sin parar (1,5 s de CPU cada vez). Si relee y da lo mismo, espera más.
    esp_s, h_i = 1.5, None
    iguales_t = 0        # lecturas seguidas de la tienda que dieron lo mismo aunque la imagen "cambió"
    t_mouse = t_cartel = 0.0
    prioridad_baja()
    threading.Thread(target=vigilar_tecla_e, daemon=True).start()
    js(api, "window.onEstado && onEstado('listo')")

    with captura() as sct:
        while True:
            time.sleep(INTERVALO)
            cfg = leer_config()
            if version != api._datos_version:  # datos nuevos: rearmamos los lectores
                plano = lt.plano if lt else cfg.get("tienda_plano")
                if plano and not mismo_tam(plano.get("zona"), seguir_ventana(cfg.get("tienda"))):
                    plano = None
                lt, ls = LectorTienda(api._datos, plano=plano), LectorSinergias(api._datos)
                version = api._datos_version
                h_t = h_s = None  # forzar una lectura nueva
            if api._pausado:
                js(api, "window.onEstado && onEstado('pausa')")
                continue
            if (cfg.get("tienda") or {}).get("juego") and not ventana_juego():
                time.sleep(1.0)  # el TFT está cerrado o minimizado: no hay nada que leer, casi no gasta
                continue
            zona = seguir_ventana(cfg.get("tienda"))
            if not zona:
                js(api, "window.onEstado && onEstado('sin_calibrar')")
                continue

            if lt.plano and not mismo_tam(lt.plano.get("zona"), zona):  # recalibraron: hay que reubicar las cartas
                lt.plano, h_t = None, None
            if ventana_juego() and not se_ve(zona):  # el juego está tapado por otra ventana (navegador, escritorio…): no hay nada que leer
                time.sleep(0.5)
                continue
            if mouse_apretado():
                t_mouse = time.time()
            # ---- tienda: solo se lee si la imagen cambió ----
            try:
                img_t = foto_zona(sct, rect(zona))
                h = huella(lt.franja(img_t))
                pasaron = time.time() - t_t
                arrastra = time.time() - t_mouse < 1.0
                # tienda tapada o que "cambia" pero da siempre lo mismo: con mirar 2 veces por segundo alcanza
                calma = 0.5 if not arrastra and iguales_t >= 3 else 0
                leyo = lectura is None or (cambio(h, h_t) and pasaron >= calma) or pasaron > 4
                if leyo:
                    antes_t = lectura
                    lectura, h_t, t_t = lt.leer(img_t), h, time.time()
                    iguales_t = iguales_t + 1 if lectura == antes_t else 0
                # ---- venta: arrastrar una unidad tapa la tienda con un cartel "Vender por N" ----
                # (se busca el cartel solo si estás arrastrando algo, y cada 3 s por las dudas: es la lectura más cara)
                if leyo and lt.plano and not any(lectura) and (arrastra or time.time() - t_cartel > 3):
                    t_cartel = time.time()
                    precio = lt.cartel_venta(img_t)
                    if precio is not None and venta is None:
                        reg.log("cartel de venta, precio:", precio)
                        reg.foto("venta", img_t)
                    if precio is not None:
                        venta = precio
                if venta is not None and any(lectura):
                    # volvió la tienda. El cartel sale cada vez que arrastrás una unidad, aunque solo la muevas:
                    # es venta solo si la soltaste sobre la tienda.
                    ahora = posicion_mouse()
                    if sobre(zona, ahora) or sobre(zona, mouse_venta):
                        reg.log("venta:", venta, "| mouse:", ahora)
                        js(api, f"window.onVenta && onVenta({int(venta)})")
                        t_venta = time.time()
                    else:
                        reg.log("no era venta (la soltaste fuera de la tienda) | mouse:", ahora, mouse_venta, "| zona:", rect(zona))
                    venta = mouse_venta = None
                if venta is not None:
                    mouse_venta = posicion_mouse() or mouse_venta
            except Exception as e:
                reg.log("error leyendo tienda:", e)
                continue
            if lt.plano and "zona" not in lt.plano:  # aprendió dónde está cada carta: lo guardamos
                lt.plano["zona"] = zona
                cfg = leer_config()
                cfg["tienda_plano"] = lt.plano
                guardar_config(cfg)
                reg.log("ubiqué las 5 cartas de la tienda:", lt.plano)
            compras, nueva = detector.actualizar(lectura)
            if nueva:
                reg.log("tienda:", lectura)
                reg.foto("tienda", img_t)
                if any(n and n not in completas for n in lectura):
                    # hay un campeón que todavía no vi en esta partida: lectura completa (~0,5 s)
                    # para aprender sus rasgos. Los ya vistos no se vuelven a leer (así no frena).
                    _, rasgos = lt.leer_completo(img_t)
                    completas.update(n for n in lectura if n)
                    if rasgos:
                        reg.log("rasgos en las cartas:", json.dumps(rasgos, ensure_ascii=False))
                    if api._aprendiz.observar(rasgos):
                        reg.log("aprendí:", json.dumps(api._aprendiz.a["trad"], ensure_ascii=False),
                                "| de esta partida:", json.dumps(api._aprendiz.extras, ensure_ascii=False))
                        publicar_datos(api)
            if lectura != enviado or time.time() - ult_envio > 1:
                js(api, f"window.onTienda && onTienda({json.dumps(lectura, ensure_ascii=False)})")
                enviado, ult_envio = lectura, time.time()
            for c in compras:
                reg.log("compra detectada:", c)
                js(api, f"window.onCompra && onCompra({json.dumps(c, ensure_ascii=False)})")
            for c in detector.canceladas:
                reg.log("no era compra (la carta volvió a la tienda):", c)
                js(api, f"window.onDescompra && onDescompra({json.dumps(c, ensure_ascii=False)})")

            # ---- oro + tecla E: vender con la E no muestra el cartel sobre la tienda (10/12) ----
            juego = ventana_juego()
            if juego:
                # primero la E: el oro de ANTES es el de la vuelta anterior (esta lectura ya puede traer la venta)
                if _tecla_e[0] > e_visto and time.time() - _tecla_e[0] < 1.5:
                    if not e_visto or oro_e is None:
                        oro_e = oro
                    e_visto = _tecla_e[0]
                elif e_visto and time.time() - e_visto > 2.5:
                    e_visto, oro_e = 0.0, None  # apretaste E pero el oro no subió: no vendiste nada
                try:
                    img_o = foto_zona(sct, LectorOro.zona(juego))
                    h = huella(img_o)
                    if oro is None or cambio(h, h_o) or time.time() - t_o > 10:
                        lo = lo or LectorOro()
                        h_o, t_o = h, time.time()
                        o = lo.leer(img_o)
                        if o is not None:
                            if e_visto and oro_e is not None and o > oro_e and time.time() - t_venta > 2:
                                reg.log("venta con la E:", o - oro_e, "de oro (", oro_e, "→", o, ")")
                                js(api, f"window.onVenta && onVenta({int(o - oro_e)})")
                                t_venta, e_visto = time.time(), 0.0
                            oro = o
                except Exception as e:
                    reg.log("error leyendo el oro:", e)

            # ---- tu nivel ("Nv. 4"): cada 2 s, y solo OCR si cambió la imagen ----
            if juego and time.time() - t_n > 2:
                t_n = time.time()
                try:
                    img_n = foto_zona(sct, LectorNivel.zona(juego))
                    h = huella(img_n)
                    if nivel is None or cambio(h, h_n):
                        ln = ln or LectorNivel()
                        h_n = h
                        nv_l = ln.leer(img_n)
                        if nv_l and nv_l != nivel:
                            nivel = nv_l
                            reg.log("nivel:", nv_l)
                            js(api, f"window.onNivel && onNivel({nv_l})")
                except Exception as e:
                    reg.log("error leyendo el nivel:", e)

            # ---- panel de sinergias (si está calibrado), también solo si cambió ----
            zs = alargar_panel(seguir_ventana(cfg.get("sinergias")))
            if zs:
                try:
                    img_s = foto_zona(sct, rect(zs))
                    h = huella(img_s)
                    # la columna de los íconos casi no deja ver el fondo: si cambia ella, entró / salió / subió una sinergia
                    ico = h[:, int(h.shape[1] * .03):int(h.shape[1] * .2)]
                    pasaron = time.time() - t_s
                    if getattr(api, "_explorando", False):
                        esp_s = 0.5  # recorriendo rivales: rápido
                    if (sin is None or (cambio(ico, h_i, 8, .06) and pasaron >= 0.6)
                            or (cambio(h, h_s) and pasaron >= esp_s) or pasaron > 10):
                        antes_s = sin
                        sin, h_s, h_i, t_s = ls.leer(img_s), h, ico, time.time()
                        esp_s = min(4.0, esp_s * 1.6) if sin == antes_s else 1.5
                except Exception as e:
                    reg.log("error leyendo sinergias:", e)
                    continue
                guardar_iconos_rasgos(api, getattr(ls, "iconos", {}), reg)
                if est_sin.actualizar(sin):
                    reg.foto("sinergias", img_s)
                    if getattr(api, "_explorando", False):
                        # mirando otra arena: son las sinergias de un rival (no tocan tu tablero)
                        reg.log("rival:", sin)
                        js(api, f"window.onRival && onRival({json.dumps(sin, ensure_ascii=False)})")
                    else:
                        reg.log("sinergias:", sin)
                        js(api, f"window.onSinergias && onSinergias({json.dumps(sin, ensure_ascii=False)})")

            # ---- tablero: qué casilleros están ocupados (barritas verdes de vida), 1 vez por segundo ----
            zt = seguir_ventana(cfg.get("tablero"))
            if zt and time.time() - t_p > 1.0 and not getattr(api, "_explorando", False):  # en otra arena no es tu tablero
                t_p = time.time()
                try:
                    lp = LectorTablero(zt)
                    pos = lp.leer(foto_zona(sct, lp.zona_captura()))
                except Exception as e:
                    reg.log("error leyendo tablero:", e)
                    continue
                if est_pos.actualizar(pos):
                    reg.log("posiciones:", pos)
                    js(api, f"window.onPosiciones && onPosiciones({json.dumps(pos)})")


class SalidaSinBloqueo:
    """print() va a una cola y lo escribe otro hilo. Si hacés clic en la consola negra, Windows la deja
    "seleccionando" y frena todo lo que se escribe: sin esto la ventana del helper se colgaba ("No responde")."""

    def __init__(self, real):
        import queue
        self.real, self.q = real, queue.Queue(maxsize=5000)
        threading.Thread(target=self._escribir, daemon=True).start()

    def write(self, s):
        try:
            self.q.put_nowait(s)
        except Exception:
            pass
        return len(s)

    def flush(self):
        pass

    def _escribir(self):
        while True:
            s = self.q.get()
            try:
                self.real.write(s)
                self.real.flush()
            except Exception:
                pass

    def __getattr__(self, nombre):
        return getattr(self.real, nombre)


def calibrador():
    """--calibrador: queda abierto esperando zonas (una por línea) y abre la pantalla de calibrar al toque."""
    dpi_aware()
    import tkinter  # noqa: F401  (carga lo pesado antes de que lo pidan)
    from PIL import Image, ImageTk, ImageEnhance  # noqa: F401
    ent = sys.stdin or open(0, encoding="utf-8")
    sal = sys.stdout or open(1, "w", encoding="utf-8")
    sal.write("listo\n")
    sal.flush()
    for linea in ent:  # se termina solo cuando se cierra el programa (fin de la entrada)
        zona = linea.strip()
        if zona not in TEXTOS:
            continue
        try:
            calibrar(zona, espera=False)
            res = "ok"
        except Exception:
            anotar_error("pantalla de calibrar (calibrador)")
            res = "error"
        sal.write(res + "\n")
        sal.flush()


def ubicar_ventana(ancho=503, titulo="TFTeardopolis"):
    """12/12: la ventana arranca pegada a la izquierda, con 503 px de ancho y todo el alto (sin tapar la barra de tareas).
    Usa el área de trabajo de Windows y descuenta los bordes invisibles de Windows 10 (DwmGetWindowAttribute), así queda
    justo en el borde. ctypes suelta el GIL, y SWP_ASYNCWINDOWPOS no espera al hilo de la ventana (ver la traba de on_top)."""
    try:
        import ctypes
        from ctypes import wintypes
        u = ctypes.windll.user32
        hwnd = 0
        for _ in range(100):
            hwnd = u.FindWindowW(None, titulo)
            if hwnd:
                break
            time.sleep(0.1)
        if not hwnd:
            return
        trab, wr, fr = wintypes.RECT(), wintypes.RECT(), wintypes.RECT()
        u.SystemParametersInfoW(0x30, 0, ctypes.byref(trab), 0)  # SPI_GETWORKAREA
        u.GetWindowRect(hwnd, ctypes.byref(wr))
        l = t = r = b = 0
        if ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(fr), ctypes.sizeof(fr)) == 0:  # EXTENDED_FRAME_BOUNDS
            l, t, r, b = fr.left - wr.left, fr.top - wr.top, wr.right - fr.right, wr.bottom - fr.bottom
        esc = (u.GetDpiForWindow(hwnd) or 96) / 96
        w = round(ancho * esc)
        u.SetWindowPos(hwnd, 0, trab.left - l, trab.top - t, w + l + r, (trab.bottom - trab.top) + t + b, 0x4000 | 0x0010 | 0x0004)
    except Exception:
        anotar_error("ubicar la ventana")


def main():
    if "--calibrador" in sys.argv:
        try:
            calibrador()
        except Exception:
            anotar_error("calibrador")
        return
    if "--calibrar" in sys.argv:
        i = sys.argv.index("--calibrar")
        try:
            calibrar(sys.argv[i + 1] if len(sys.argv) > i + 1 else "tienda")
        except Exception:
            anotar_error("pantalla de calibrar")
        return
    if sys.stdout:
        sys.stdout = SalidaSinBloqueo(sys.stdout)
    if sys.stderr:
        sys.stderr = SalidaSinBloqueo(sys.stderr)
    try:  # si se cierra de golpe, queda el motivo en registro/errores.txt
        import faulthandler
        os.makedirs(os.path.join(BASE, "registro"), exist_ok=True)
        faulthandler.enable(open(os.path.join(BASE, "registro", "errores.txt"), "a"))
    except Exception:
        pass
    dpi_aware()
    if not getattr(sys, "frozen", False):  # sin esto Windows la junta con Python en la barra de tareas (el .exe ya es propio)
        try:
            import ctypes
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("TFTeardopolis.App")
        except Exception:
            pass
    import webview

    api = Api()
    api._window = webview.create_window(
        "TFTeardopolis",
        url=os.path.join(BASE, "ui", "index.html"),
        js_api=api,
        width=503, height=1000, x=0, y=0,
        on_top=True,
        background_color="#0d0e12",
    )
    def lector_seguro():
        try:
            bucle_lectura(api)
        except Exception:
            anotar_error("lector de pantalla")
            js(api, "window.onEstado && onEstado('error')")

    def arrancar():
        threading.Thread(target=ubicar_ventana, daemon=True).start()
        threading.Thread(target=lector_seguro, daemon=True).start()
        # el calibrador se abre ya (queda esperando) para que "Calibrar" no tarde
        threading.Thread(target=lambda: api._calibrador(), daemon=True).start()

    # pywebview 6 arranca en modo privado: al cerrar se borraba el localStorage (lo que tenés, posiciones, preferencias)
    # y al reabrir la ventana quedaba vacía (9/12). Se guarda en data/ventana.
    ventana = os.path.join(BASE, "data", "ventana")
    # al guardar el localStorage también queda la caché de la página: después de actualizar seguía mostrando el app.js /
    # extra.js viejos (10/12, la tabla de chances sin los niveles nuevos). Se borra la caché al arrancar (lo guardado queda).
    import shutil
    for c in ("Cache", "Code Cache", "GPUCache"):
        shutil.rmtree(os.path.join(ventana, "EBWebView", "Default", c), ignore_errors=True)
    webview.start(arrancar, private_mode=False, storage_path=ventana, icon=os.path.join(BASE, "ui", "icon.ico"))


if __name__ == "__main__":
    main()
