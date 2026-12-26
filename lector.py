"""Lee la pantalla de TFT: la tienda (nombres y rasgos de los campeones) y el panel de sinergias.

No toca el juego: solo mira píxeles de la pantalla, igual que si le sacaras una foto.

Velocidad:
- Lectura COMPLETA (busca todo el texto, ~0,5 s): la primera vez y cada vez que cambia la tienda.
  Con eso aprende dónde está cada carta y qué rasgos tiene cada campeón.
- Lectura RÁPIDA (~0,07 s): ya sabiendo dónde está cada carta, lee solo los 5 nombres.
- Si la imagen no cambió, no se lee nada (se reusa lo anterior).
"""
import difflib
import time
import re
import unicodedata

import numpy as np


def key(n):
    n = unicodedata.normalize("NFD", str(n))
    return re.sub(r"[^a-z]", "", n.lower())


def _ocr_liviano():
    """El OCR (onnxruntime) usa por defecto TODOS los núcleos y los deja "girando" en espera después de cada
    lectura: gasta ~3 veces más CPU para ir igual de rápido (y calienta la PC mientras jugás). Con 2 hilos y sin
    girar tarda lo mismo. Medido con capturas reales: sinergias 2,6 s de CPU → 0,8 s; tienda 0,45 → 0,15."""
    try:
        from rapidocr.inference_engine.onnxruntime import main as m
        if getattr(m.OrtInferSession, "_liviano", False):
            return
        orig = m.OrtInferSession._init_sess_opts

        def opciones(cfg):
            o = orig(cfg)
            o.intra_op_num_threads, o.inter_op_num_threads = 2, 1
            o.add_session_config_entry("session.intra_op.allow_spinning", "0")
            o.add_session_config_entry("session.inter_op.allow_spinning", "0")
            return o
        m.OrtInferSession._init_sess_opts = staticmethod(opciones)
        m.OrtInferSession._liviano = True
    except Exception:
        pass


class Motor:
    """Envoltorio del OCR (anda con la librería nueva o la vieja)."""
    _instancia = None

    def __init__(self):
        try:
            from rapidocr import RapidOCR
            _ocr_liviano()
            import logging
            logging.getLogger("RapidOCR").setLevel(logging.ERROR)  # avisaba en la consola en cada lectura vacía
            self.nueva = True
            # sin esto agranda la imagen a 736 px de alto y tarda 5 veces más
            self.ocr = RapidOCR(params={"Det.limit_type": "max", "Det.limit_side_len": 1700})
        except ImportError:
            from rapidocr_onnxruntime import RapidOCR
            self.nueva = False
            self.ocr = RapidOCR()

    @classmethod
    def get(cls):
        if cls._instancia is None:
            cls._instancia = Motor()
        return cls._instancia

    def __call__(self, arr):
        """Busca y lee todo el texto. Devuelve [(caja, texto, confianza), ...]."""
        if self.nueva:
            r = self.ocr(arr, use_det=True, use_cls=False, use_rec=True)  # explícito: si no, recuerda el modo anterior
            if r is None or getattr(r, "boxes", None) is None:
                return []
            return list(zip(r.boxes.tolist(), r.txts, r.scores))
        res, _ = self.ocr(arr, use_cls=False)
        return res or []

    def renglon(self, arr):
        """Lee un recorte que tiene UN renglón de texto (sin buscar dónde está: rapidísimo)."""
        if self.nueva:
            r = self.ocr(arr, use_det=False, use_cls=False, use_rec=True)
            return "".join(r.txts or []) if r is not None else ""
        res, _ = self.ocr(arr, use_det=False, use_cls=False, use_rec=True)
        return "".join(x[0] for x in (res or []) if x)


class Diccionario:
    """Reconoce un texto leído (con errores) como uno de una lista de nombres."""

    def __init__(self, nombres, alias=None, corte=0.72):
        self.nombres = {key(n): n for n in nombres}
        for k, v in (alias or {}).items():
            if v in nombres or key(v) in self.nombres:
                self.nombres.setdefault(key(k), self.nombres.get(key(v), v))
        self.corte = corte
        self.corte_corto = False  # sinergias: "Comp" (cortado por el borde) también vale si es el comienzo de una sola

    def reconocer(self, texto):
        r = self._reconocer(texto)
        # el OCR confunde la I mayúscula con una l ("lonic S" = Ionic Spark, 9/12): probar con i
        if not r[0] and re.match(r"\s*l", texto or ""):
            r = self._reconocer(re.sub(r"^(\s*)l", r"\1i", texto))
        return r

    def _reconocer(self, texto):
        k = key(texto)
        if k in self.nombres:  # exacto (incluye nombres cortos como "Vi")
            return self.nombres[k], 1.0
        if len(k) < 4:
            return None, 0.0
        m = difflib.get_close_matches(k, self.nombres.keys(), n=1, cutoff=self.corte)
        if not m and len(k) >= (4 if self.corte_corto else 5):
            # nombre cortado por el borde de la zona ("Atacant" → Atacante Veloz): vale si es el comienzo de uno solo
            pre = [n for n in self.nombres if n.startswith(k) or (len(k) >= 6 and n.startswith(k[:-1]))]
            if len({self.nombres[n] for n in pre}) == 1:
                return self.nombres[pre[0]], 0.8
            # cortado por los dos lados ("Playe" de "Pop Playero"): vale si está adentro de uno solo
            if self.corte_corto and len(k) >= 5:
                den = [n for n in self.nombres if k in n]
                if len({self.nombres[n] for n in den}) == 1:
                    return self.nombres[den[0]], 0.75
        if not m:
            return None, 0.0
        return self.nombres[m[0]], difflib.SequenceMatcher(None, k, m[0]).ratio()


def _caja(c):
    xs = [p[0] for p in c]
    ys = [p[1] for p in c]
    return min(xs), min(ys), max(xs), max(ys)


def huella(img):
    """Miniatura en grises para saber rápido si la imagen cambió."""
    from PIL import Image
    w, h = img.size
    return np.asarray(img.convert("L").resize((max(8, w // 6), max(4, h // 6)), Image.BILINEAR), dtype=np.int16)


def cambio(a, b, umbral=4.0, parte=0.005):
    """¿Cambió la imagen? Mira el promedio Y si cambió un pedacito fuerte (ej. una sinergia
    nueva en el panel cambia solo un 2 % de la imagen y el promedio casi no se mueve)."""
    if a is None or b is None or a.shape != b.shape:
        return True
    df = np.abs(a - b)
    return float(df.mean()) > umbral or float((df > 25).mean()) > parte


def rasgos_conocidos(datos):
    """Todos los nombres de rasgos que conocemos (de los datos + alias en inglés)."""
    traits = {t for c in datos["champs"].values() for t in c["t"]}
    alias = {}
    for canon, otros in (datos.get("traitAlias") or {}).items():
        for o in otros:
            alias[o] = canon
    return traits, alias


_LIMPIAR = re.compile(r"[^A-Za-zÁÉÍÓÚÜáéíóúüÑñ/&' -]")
NO_RASGOS = {key(x) for x in ("Comprar XP", "Comprar", "Rerrolear", "Refrescar", "Nv")}


class LectorTienda:
    """Lee los 5 casilleros de la tienda.

    La zona calibrada puede ser solo la franja de nombres o las cartas enteras (mejor:
    así también lee los rasgos), y no importa si incluye los botones de XP / Rerrolear.
    """

    def __init__(self, datos, plano=None, slots=5):
        self.ocr = Motor.get()
        self.slots = slots
        self.dic = Diccionario(list(datos["champs"].keys()), datos.get("alias"))
        traits, alias = rasgos_conocidos(datos)
        self.tdic = Diccionario(sorted(traits), alias, corte=0.75)
        self.plano = plano  # dónde está cada carta: {"tam":[w,h], "x":[...], "y0", "y1", "paso"}

    # ---------- lectura completa ----------
    def leer_completo(self, img):
        """Devuelve (nombres[5], rasgos {campeón: [rasgos]})."""
        arr = np.asarray(img.convert("RGB"))
        cajas = []
        for c, txt, _conf in self.ocr(arr):
            x0, y0, x1, y1 = _caja(c)
            cajas.append((x0, y0, x1, y1, txt.strip()))
        # nombres de campeones (fila de más abajo)
        cand = []
        for x0, y0, x1, y1, t in cajas:
            n, sc = self.dic.reconocer(t)
            if n and sc >= 0.78:
                cand.append((x0, y0, x1, y1, n))
        if not cand:
            return [None] * self.slots, {}
        ybajo = max((c[1] + c[3]) / 2 for c in cand)
        alto = max(c[3] - c[1] for c in cand)
        nombres_cajas = sorted([c for c in cand if abs((c[1] + c[3]) / 2 - ybajo) < alto], key=lambda c: c[0])

        w, h = img.size
        if len(nombres_cajas) == self.slots and not self.plano_valido(img):
            xs = [c[0] for c in nombres_cajas]
            pasos = [b - a for a, b in zip(xs, xs[1:])]
            paso = sum(pasos) / len(pasos)
            if max(pasos) - min(pasos) < paso * 0.15:  # cartas parejas: aprendemos el plano
                self.plano = {
                    "tam": [w, h], "x": [round(x, 1) for x in xs], "paso": round(paso, 1),
                    "y0": max(0, min(c[1] for c in nombres_cajas) - 3),
                    "y1": min(h, max(c[3] for c in nombres_cajas) + 3),
                }

        nombres = [None] * self.slots
        if self.plano_valido(img):
            for c in nombres_cajas:
                i = min(range(self.slots), key=lambda j: abs(self.plano["x"][j] - c[0]))
                nombres[i] = c[4]
        else:  # todavía no sé dónde está cada carta: por orden
            for i, c in enumerate(nombres_cajas[: self.slots]):
                nombres[i] = c[4]

        # rasgos escritos en cada carta (arriba del nombre)
        paso = self.plano["paso"] if self.plano_valido(img) else None
        rasgos = {}
        for k, c in enumerate(nombres_cajas):
            xn = c[0]
            fin = xn + paso if paso else (nombres_cajas[k + 1][0] if k + 1 < len(nombres_cajas) else w)
            # (la caja del texto a veces incluye el íconito del rasgo: arranca un poco antes que el nombre)
            mios = sorted([b for b in cajas if b[3] <= c[1] + 2 and xn - 14 <= b[0] < fin - 14 and c[1] - b[3] < (c[3] - c[1]) * 5],
                          key=lambda b: (b[1], b[0]))
            ts = []
            for b in mios:
                limpio = re.sub(r"\s+", " ", _LIMPIAR.sub("", b[4])).strip(" -")
                if not limpio or key(limpio) in NO_RASGOS:
                    continue
                t, sc = self.tdic.reconocer(limpio)
                if t:
                    ts.append(t)
                elif len(key(limpio)) >= 4 and sum(ch.isalpha() for ch in limpio) >= len(limpio) * 0.8:
                    ts.append(limpio)  # rasgo que todavía no conocemos (ej. en español)
            ts = list(dict.fromkeys(ts))
            # pedazos sueltos ("Atacante" + "Veloz" leídos por separado): fuera los que son parte de otro
            ts = [t for t in ts if not any(o != t and key(t) in key(o) for o in ts)]
            if ts and c[4] not in rasgos:
                rasgos[c[4]] = ts
        return nombres, rasgos

    # ---------- lectura rápida ----------
    def plano_valido(self, img):
        return bool(self.plano) and list(self.plano.get("tam", [])) == list(img.size)

    def leer_rapido(self, img):
        p = self.plano
        w, h = img.size
        nombres = []
        for x in p["x"]:
            recorte = img.crop((max(0, int(x - 4)), int(p["y0"]), min(w, int(x + p["paso"] - 30)), int(p["y1"])))
            n, sc = self.dic.reconocer(self.ocr.renglon(np.asarray(recorte.convert("RGB"))))
            nombres.append(n if sc >= 0.72 else None)
        return nombres

    def franja(self, img):
        """La tira de los nombres: lo único que mira leer_rapido (los dibujos de las cartas se mueven y no importan)."""
        if not self.plano_valido(img):
            return img
        return img.crop((0, int(self.plano["y0"]), img.size[0], int(self.plano["y1"])))

    def leer(self, img):
        if self.plano_valido(img):
            return self.leer_rapido(img)
        return self.leer_completo(img)[0]

    def cartel_venta(self, img):
        """Cuando arrastrás una unidad para venderla, la tienda se tapa con un cartel tipo
        'Vender por 2'. Devuelve el precio (0 si no se lee el número) o None si no hay cartel."""
        cajas = []
        for c, txt, _conf in self.ocr(np.asarray(img.convert("RGB"))):
            x0, y0, x1, y1 = _caja(c)
            cajas.append((x0, y0, x1, y1, txt.strip()))
        cartel = [b for b in cajas if re.search(r"vend|sell", key(b[4]))]
        if not cartel:
            return None
        x0, y0, x1, y1, t = cartel[0]
        m = re.search(r"(\d{1,3})", t)
        if m:
            return int(m.group(1))
        # el número suele estar al lado (a la derecha) del texto, en el mismo renglón
        alto = y1 - y0
        cerca = sorted((b[0] - x1, int(re.sub(r"\D", "", b[4]))) for b in cajas
                       if re.fullmatch(r"\D{0,2}\d{1,3}\D{0,2}", b[4]) and abs((b[1] + b[3]) / 2 - (y0 + y1) / 2) < alto
                       and b[0] >= x1 - 5)
        return cerca[0][1] if cerca else 0


class LectorSinergias:
    """Lee el panel de la izquierda: 'Guardaespaldas 1/2', 'K/DA 1★/3★', '4 K/DA 3★/5★', ...
    Devuelve {sinergia: cantidad} (solo cuenta lo que está en el TABLERO)."""

    def __init__(self, datos):
        self.ocr = Motor.get()
        traits, alias = rasgos_conocidos(datos)
        self.dic = Diccionario(sorted(traits), alias, corte=0.75)
        self.dic.corte_corto = True

    def leer(self, img):
        """Devuelve {sinergia: cantidad}. Además deja en self.iconos el ícono de cada sinergia
        recortado del panel ({nombre: imagen}), para mostrarlo en la ventana."""
        img = img.convert("RGB")
        orig = img
        self.iconos = {}
        w, h = img.size
        f = 1
        if h < 700:  # al doble lee bien el número grande de las sinergias activas
            from PIL import Image
            f = 2
            img = img.resize((w * 2, h * 2), Image.LANCZOS)
        arr = np.asarray(img)
        cajas = []
        for c, texto, _conf in self.ocr(arr):
            x0, y0, x1, y1 = _caja(c)
            cajas.append((x0, y0, x1, y1, texto.strip()))
        nombres, numeros, raros = [], [], []
        for x0, y0, x1, y1, t in cajas:
            nombre, _ = self.dic.reconocer(re.sub(r"[\d/|★☆*]+", " ", t))
            num = self._contador(t)
            if nombre:  # a veces el OCR junta nombre y número: "Rock 2/4"
                nombres.append((nombre, x0, y0, y1, num))
            elif num is None and len(re.sub(r"[^A-Za-zÁÉÍÓÚáéíóúñÑ]", "", t)) >= 4:
                raros.append((x0, y0, y1))  # un nombre que no conozco (sinergia nueva o sin traducir)
            elif num is not None:
                numeros.append((x0, x1, (y0 + y1) / 2, num, bool(re.fullmatch(r"\d{1,2}", re.sub(r"\s", "", t)))))
        res = {}
        altos = sorted(y1 - y0 for _n, _x, y0, y1, _m in nombres)
        a_med = altos[len(altos) // 2] / f if altos else 0  # alto típico del renglón (mismo recorte para todos)
        for nombre, x0, y0, y1, num in nombres:
            yc, alto = (y0 + y1) / 2, y1 - y0
            # sinergia activa: número grande a la IZQUIERDA del nombre (ese es el que cuenta)
            # (bien a la altura del nombre: con 1.2 se le pegaba el "5" de la fila de abajo a "Maestro del Ritmo 1/1")
            # el MÁS PEGADO al nombre (9/12: "83" del ícono, más a la izquierda, daba "Prodigio 8" en vez de 2)
            izq = sorted([(x0 - nx1, n, nx0) for nx0, nx1, ny, n, solo in numeros
                          if solo and nx1 <= x0 + 2 and x0 - nx1 < alto * 2.5 and abs(ny - yc) < alto * 0.8])
            # ícono hexagonal: a la izquierda del nombre (o del número grande si está activa),
            # centrado entre el renglón del nombre y el del contador
            xr = (min(izq)[2] if izq else x0) / f - 3
            a = a_med or alto / f
            s = round(a * 2.0)
            yi = (y0 + y1) / 2 / f + a * 0.45
            if xr - s >= 0 and s >= 8:
                self.iconos.setdefault(nombre, orig.crop((int(xr - s), int(yi - s / 2), int(xr), int(yi + s / 2))))
            if izq:
                num = min(izq)[1]
            elif num is None:
                # inactiva: "1/2" debajo del nombre (o al lado)
                cand = [(abs(ny - yc), n) for nx0, nx1, ny, n, solo in numeros
                        if -alto * 0.6 <= ny - yc <= alto * 2.6 and nx0 >= x0 - alto]
                num = min(cand)[1] if cand else 1
            if 0 < num <= 10:
                res[nombre] = max(res.get(nombre, 0), num)
        # "+1" abajo de todo: sinergias que no entran en el panel (inactivas). La ventana lo usa para no descartar
        # campeones que tienen una de esas
        ocultas = [int(m.group(1)) for *_c, t in cajas for m in [re.fullmatch(r"\+\s*(\d)", t.replace(" ", ""))] if m]
        # renglones con un nombre que no reconozco pero con su contador abajo ("Compositor 1/1"): también son sinergias
        # que la ventana no puede ver → cuentan como escondidas (así no descarta al campeón que la tiene)
        def tiene_contador(x0, y0, y1):
            alto = y1 - y0
            return any(-alto * 0.6 <= ny - (y0 + y1) / 2 <= alto * 2.6 and nx0 >= x0 - alto for nx0, _nx1, ny, _n, _s in numeros)
        desconocidas = sum(1 for x0, y0, y1 in raros if tiene_contador(x0, y0, y1))
        if res and (ocultas or desconocidas):
            res["__ocultas"] = (max(ocultas) if ocultas else 0) + desconocidas
        return res


def _contador_txt(t):
    """'1/2' -> 1, '1★/3★' -> 1, '173' / '112' (la barra leída como 7 o 1) -> 1, '12' -> 1, '3' -> 3."""
    t = re.sub(r"[\s★☆*•]+", "", t)
    t = re.sub(r"(?<![A-Za-z])[iIl](?=[/|])", "1", t)  # "i/1", "i/" = "1/1" (el 1 leído como i)
    m = re.search(r"(\d{1,2})[/|\\Il](\d{1,2})", t) or re.fullmatch(r"(\d)[/|]", t)
    if m:
        return int(m.group(1))
    if re.search(r"[A-Za-z]{3,}", t):
        return None
    d = re.sub(r"\D", "", t)
    if not d:
        return None
    if len(d) in (3, 4):  # "173", "112", "2714": la barra se leyó como número
        return int(d[0])
    if len(d) == 2:
        v = int(d)
        return v if v <= 10 else int(d[0])  # "12" = "1/2" sin la barra
    return int(d)


LectorSinergias._contador = staticmethod(_contador_txt)


class LectorOro:
    """El oro de abajo, en el medio (al lado de la monedita). Sirve para saber cuánto te dieron por una venta con la E
    (10/12: vender con E no muestra el cartel sobre la tienda y la app seguía con Olaf / Taric vendidos)."""
    # parte de adentro de la ventana del juego, sin la monedita (la leía como 0 / 8). Probado en 3 capturas (0, 3, 9)
    X0, X1, Y0, Y1 = 0.527, 0.571, 0.812, 0.85

    def __init__(self):
        self.ocr = Motor.get()

    @classmethod
    def zona(cls, juego):
        x, y, w, h = juego
        return {"left": round(x + w * cls.X0), "top": round(y + h * cls.Y0),
                "width": max(8, round(w * (cls.X1 - cls.X0))), "height": max(8, round(h * (cls.Y1 - cls.Y0)))}

    def leer(self, img):
        from PIL import Image
        w, h = img.size
        img = img.convert("RGB").resize((w * 3, h * 3), Image.LANCZOS)
        ts = [re.sub(r"\s", "", t) for _c, t, _ in self.ocr(np.asarray(img))]
        ts = [t.replace("O", "0").replace("o", "0") for t in ts]
        nums = [int(t) for t in ts if re.fullmatch(r"\d{1,3}", t)]
        return nums[0] if len(nums) == 1 else None


class LectorNivel:
    """Tu nivel ("Nv. 4" abajo a la izquierda, arriba de Comprar XP). 25/12: con eso la Progresión de la Guía se pone sola
    en tu nivel. Probado en vivo: lee "Nv.4"."""
    X0, X1, Y0, Y1 = 0.09, 0.15, 0.81, 0.85

    def __init__(self):
        self.ocr = Motor.get()

    zona = classmethod(LectorOro.zona.__func__)

    def leer(self, img):
        from PIL import Image
        w, h = img.size
        img = img.convert("RGB").resize((w * 3, h * 3), Image.LANCZOS)
        for _c, t, _ in self.ocr(np.asarray(img)):
            m = re.search(r"[Nn][vV]\W*(\d{1,2})", re.sub(r"\s", "", t))
            if m and 1 <= int(m.group(1)) <= 10:
                return int(m.group(1))
        return None


class Estabilizador:
    """Solo le cree a una lectura si sale igual dos veces seguidas (evita parpadeos)."""

    def __init__(self):
        self.ultima = None
        self.estable = None

    def actualizar(self, lectura):
        if lectura != self.ultima:
            self.ultima = lectura
            return False
        if lectura == self.estable:
            return False
        self.estable = lectura
        return True


class DetectorCompras:
    """Compara lecturas sucesivas de la tienda y deduce qué compraste.

    - Un casillero que tenía campeón y queda vacío (y el resto igual) = compra.
    - Si cambian varios casilleros a otros campeones = refresco / nueva ronda.
    - Si quedan todos vacíos = la tienda se cerró, se ignora.
    """

    def __init__(self):
        self.est = Estabilizador()
        self.prev = None
        self.crudas = []  # lecturas sueltas (sin confirmar) desde la última tienda confirmada
        # casilleros ya comprados en esta tienda: si la carta "vuelve" un segundo (carrusel, mirar otra arena,
        # animaciones) y se vuelve a ir, no es otra compra. Se borra cuando la tienda cambia (rerrol / ronda nueva).
        self.compradas = {}
        self.prev_t = 0  # desde cuándo se ve la tienda confirmada
        self.antes_compra = None  # (tienda antes de la última compra, cuándo) para deshacer compras falsas
        self.canceladas = []  # compras deshechas en la última lectura

    @staticmethod
    def _vaciados(antes, despues):
        """Si 'despues' es 'antes' con algunos casilleros vaciados, devuelve cuáles; si no, None."""
        if antes is None or len(antes) != len(despues):
            return None
        idx = []
        for i, (a, d) in enumerate(zip(antes, despues)):
            if a == d:
                continue
            if a is not None and d is None:
                idx.append(i)
            else:
                return None
        return idx or None

    def actualizar(self, lectura):
        compras = []
        self.canceladas = []
        if any(lectura) and (not self.crudas or self.crudas[-1] != lectura):
            self.crudas = (self.crudas + [list(lectura)])[-30:]
        if not self.est.actualizar(lectura):
            return compras, False
        if all(x is None for x in lectura):
            return compras, False  # tienda oculta: no tocar el estado
        # ¿De qué tienda anterior sale esta, vaciando casilleros? Miramos la última confirmada y
        # también las lecturas sueltas (si rerroleaste y compraste enseguida, la tienda nueva se
        # vio una sola vez). Gana la más completa y, entre esas, la más reciente.
        mejor = None
        seq = ([self.prev] if self.prev is not None else []) + self.crudas
        hay_prev = self.prev is not None
        for k, c in enumerate(seq):
            # la tienda de antes tiene que haberse visto bien: 3+ cartas, o la confirmada por más de 1 s
            # (en el carrusel / otra arena a veces se lee una carta suelta un instante)
            llenas = sum(x is not None for x in c)
            if llenas < 3 and not (hay_prev and k == 0 and time.time() - self.prev_t >= 1.0):
                continue
            v = self._vaciados(c, lectura)
            if v:
                orden = (sum(x is not None for x in c), k)
                if mejor is None or orden > mejor[0]:
                    mejor = (orden, c, v)
        # ¿volvió la carta que "compraste" hace poco, con el resto de la tienda igual? Entonces no era compra:
        # la tienda se vio a medias un momento (inicio de partida, carrusel, otra arena). Se deshace.
        self.canceladas = []
        if self.antes_compra and time.time() - self.antes_compra[1] < 20:
            antes = self.antes_compra[0]
            if len(antes) == len(lectura) and all(x is None or x == antes[j] for j, x in enumerate(lectura)):
                for i, n in list(self.compradas.items()):
                    if lectura[i] == n:
                        self.canceladas.append(n)
                        del self.compradas[i]
        # ¿tienda nueva? (aparece en algún casillero un campeón distinto al que había o al que ya compré ahí)
        if self.prev is not None and any(x is not None and x != (self.prev[i] or self.compradas.get(i))
                                         for i, x in enumerate(lectura)):
            self.compradas = {}
        if mejor and len(mejor[2]) <= 4:
            for i in mejor[2]:
                n = mejor[1][i]
                if self.compradas.get(i) == n:
                    continue  # esa carta ya la compraste: solo volvió a verse un momento
                compras.append(n)
                self.compradas[i] = n
            if compras:
                self.antes_compra = (list(mejor[1]), time.time())
        if lectura != self.prev:
            self.prev_t = time.time()
        self.prev = lectura
        self.crudas = [list(lectura)]
        return compras, True


class LectorTablero:
    """Dónde están tus unidades: busca las barritas VERDES de vida (las tuyas; las enemigas son rojas).
    No sabe QUIÉN es cada uno: solo qué casilleros están ocupados.
    (25/12) La geometría sale de la VENTANA DEL JUEGO (medida en una partida real con fichas en las esquinas
    adelante-izquierda y atrás-derecha), no del rectángulo calibrado: el calibrado solía agarrar parte del lado del rival
    y corría las filas. Las barritas de la fila de adelante quedan al 33,6 % del alto, cada fila 6,9 % más abajo; las
    filas de atrás son más anchas (perspectiva) y las impares (1 y 3, contando desde adelante) van corridas medio
    hexágono a la derecha. La barrita de la Leyenda (el muñequito) es más ancha y tiene el nivel al costado: no cuenta."""

    FILAS, COLS = 4, 7
    Y0, DY = 0.3356, 0.0686        # barrita de la fila de adelante / distancia entre filas (fracción del alto)
    CX, W0, DW = 0.4667, 0.0667, 0.00465   # centro del tablero, ancho de un hexágono adelante y cuánto crece por fila
    BY, BX0, BDX = 0.638, 0.1854, 0.0694   # banca: altura de las barritas, centro del casillero 0, paso

    def __init__(self, zona):
        self.z = zona
        j = zona.get("juego")
        if j:
            jx, jy, jw, jh = j
        else:  # zona vieja sin "juego": se supone que el rectángulo es más o menos la ventana
            jx, jy, jw, jh = zona["left"], zona["top"], zona["width"], zona["height"]
        self.j = (jx, jy, jw, jh)
        self.cap = {"left": round(jx + jw * 0.10), "top": round(jy + jh * 0.27),
                    "width": round(jw * 0.78), "height": round(jh * 0.42)}
        self.hexw = jw * self.W0

    def zona_captura(self):
        return dict(self.cap)

    def barras(self, img):
        a = np.asarray(img.convert("RGB"))
        R, G, B = a[..., 0], a[..., 1], a[..., 2]
        g = G - 60                                  # (donde G > 140 no da vuelta: se puede en 8 bits, 5 veces más rápido)
        m = (G > 140) & (R < g) & (B < g)
        jw = self.j[2]
        wmin, wmax = jw * 0.025, jw * 0.047         # barrita de campeón ~52 px en 1440; la de la Leyenda ~85
        tramos = []
        for y in np.nonzero(m.any(axis=1))[0]:
            fila = np.concatenate(([0], m[y].astype(np.int8), [0]))
            d = np.diff(fila)
            for x0, x1 in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
                if x1 - x0 >= wmin * 0.6:
                    tramos.append((int(y), int(x0), int(x1)))
        barras = []
        for y, x0, x1 in tramos:  # juntar las líneas de una misma barrita
            for b in barras:
                if y - b[3] <= 2 and abs(b[1] - x0) < 8 and abs(b[2] - x1) < 8:
                    b[1], b[2], b[3] = min(b[1], x0), max(b[2], x1), y
                    break
            else:
                barras.append([y, x0, x1, y])
        return [b for b in barras if wmin <= b[2] - b[1] <= wmax]

    def leer(self, img):
        """-> {"t": casilleros del tablero (0-27, fila 0 = adelante), "b": casilleros de la banca (0-8)}"""
        jx, jy, jw, jh = self.j
        ox, oy = self.cap["left"] - jx, self.cap["top"] - jy
        tab, banca = set(), set()
        for y0, x0, x1, _ in self.barras(img):
            x, y = (ox + (x0 + x1) / 2) / jw, (oy + y0) / jh   # centro de la barrita, en fracción de la ventana
            if abs(y - self.BY) < 0.03:
                banca.add(min(8, max(0, round((x - self.BX0) / self.BDX))))
                continue
            f = (y - self.Y0) / self.DY
            fila = round(f)
            if not (0 <= fila < self.FILAS) or abs(f - fila) > 0.45:
                continue
            w = self.W0 + fila * self.DW
            col = round((x - self.CX - (fila % 2) * w / 2) / w) + 3
            if 0 <= col < self.COLS:
                tab.add(fila * self.COLS + col)
        return {"t": sorted(tab), "b": sorted(banca)}
