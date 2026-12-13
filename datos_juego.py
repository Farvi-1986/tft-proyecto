"""Datos del juego: campeones, costos, sinergias e íconos.

1. Arranca con los datos incluidos (ui/datos.js).
2. Si hay internet, baja los oficiales de Community Dragon (en español) y los guarda
   en data/juego.json. Se vuelven a bajar una vez por día, así siguen los parches solos.
"""
import json
import os
import re
import sys
import time
import urllib.request

# empaquetado (.exe): todo (ui, data, config.json, registro) va al lado del ejecutable
BASE = os.path.dirname(sys.executable) if getattr(sys, "frozen", False) else os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(BASE, "data", "juego.json")
URL = "https://raw.communitydragon.org/latest/cdragon/tft/{}.json"
ICONOS = "https://raw.communitydragon.org/latest/game/"
IDIOMAS = ["es_ar", "es_mx", "es_es", "en_us"]


INTENTO = os.path.join(BASE, "data", "ultimo_intento.json")


class SetViejo(Exception):
    """Los datos de internet son de un set anterior: no sirven, y los otros idiomas tampoco."""


def datos_incluidos():
    with open(os.path.join(BASE, "ui", "datos.js"), encoding="utf-8") as f:
        txt = f.read()
    return json.loads(txt[txt.index("{"): txt.rindex("}") + 1])


def _icono(ruta):
    if not ruta:
        return None
    return ICONOS + ruta.lower().replace(".tex", ".png").replace(".dds", ".png")


def _clave(n):
    import unicodedata
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", str(n)).lower())


def convertir_cdragon(d, idioma):
    """Pasa el JSON de Community Dragon al formato del helper."""
    sets = [s for s in d.get("setData", []) if re.fullmatch(r"TFTSet\d+", str(s.get("mutator", "")))]
    if not sets:
        raise ValueError("no encontré sets en el archivo")
    s = max(sets, key=lambda x: int(x.get("number", 0)))
    n = int(s["number"])
    set_incluido = int(datos_incluidos().get("set", 0))
    if n < set_incluido:
        # Community Dragon dejó de actualizar TFT con el cliente nuevo (quedó en el Set 18)
        raise SetViejo(f"Community Dragon tiene el Set {n} y el juego está en el Set {set_incluido}")
    champs, alias, nombres_trait = {}, {}, set()
    for c in s.get("champions", []):
        api, nombre, costo = c.get("apiName", ""), c.get("name"), c.get("cost")
        traits = [t for t in (c.get("traits") or []) if t]
        if not (api.startswith(f"TFT{n}_") and nombre and traits and isinstance(costo, int) and 1 <= costo <= 7):
            continue
        if nombre in champs:  # variantes (ej. dos Akali): sumamos sinergias
            champs[nombre]["t"] = sorted(set(champs[nombre]["t"]) | set(traits))
            continue
        champs[nombre] = {"c": costo, "t": traits, "i": _icono(c.get("tileIcon") or c.get("squareIcon") or c.get("icon"))}
        alias[_clave(api.split("_", 1)[1])] = nombre  # TFT19_Bard -> "bard" -> "Bardo"
        nombres_trait.update(traits)
    if len(champs) < 30:
        raise ValueError(f"muy pocos campeones ({len(champs)})")
    iconos_trait = {}
    for t in s.get("traits", []):
        if t.get("name") in nombres_trait:
            iconos_trait[t["name"]] = _icono(t.get("icon"))
    base = datos_incluidos()
    alias.update({k: v for k, v in base.get("alias", {}).items() if v in champs})
    return {
        "fuente": f"Community Dragon ({idioma}), Set {n}",
        "set": n,
        "champs": champs,
        "alias": alias,
        "traitIconos": iconos_trait,
        "bajado": time.time(),
    }


def bajar():
    ultimo_error = None
    for idioma in IDIOMAS:
        try:
            req = urllib.request.Request(URL.format(idioma), headers={"User-Agent": "tft-comp-helper"})
            with urllib.request.urlopen(req, timeout=40) as r:
                d = json.loads(r.read().decode("utf-8"))
            datos = convertir_cdragon(d, idioma)
            os.makedirs(os.path.dirname(CACHE), exist_ok=True)
            with open(CACHE, "w", encoding="utf-8") as f:
                json.dump(datos, f, ensure_ascii=False)
            return datos
        except SetViejo:
            raise  # todos los idiomas vienen del mismo parche: no tiene sentido seguir
        except Exception as e:  # probamos el próximo idioma
            ultimo_error = e
    raise RuntimeError(f"no pude bajar los datos: {ultimo_error}")


def cargar(forzar=False):
    """Devuelve (datos, mensaje). Nunca falla: si no hay internet usa lo guardado o lo incluido."""
    cache = None
    try:
        with open(CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    except Exception:
        pass
    try:
        with open(INTENTO, encoding="utf-8") as f:
            intento = json.load(f)
    except Exception:
        intento = {}
    # si el cache es de un set anterior al incluido, no lo usamos
    if cache and int(cache.get("set", 0)) < int(datos_incluidos().get("set", 0)):
        cache = None
    viejo = not cache or time.time() - cache.get("bajado", 0) > 24 * 3600
    reciente = time.time() - intento.get("cuando", 0) < 24 * 3600
    if not forzar and viejo and not cache and reciente:
        return datos_incluidos(), f"Uso los datos incluidos ({intento.get('motivo', 'sin datos nuevos en internet')})."
    if forzar or viejo:
        try:
            d = bajar()
            return d, f"Datos actualizados: {d['fuente']}"
        except Exception as e:
            try:
                os.makedirs(os.path.dirname(INTENTO), exist_ok=True)
                with open(INTENTO, "w", encoding="utf-8") as f:
                    json.dump({"cuando": time.time(), "motivo": str(e)}, f, ensure_ascii=False)
            except Exception:
                pass
            if cache:
                return cache, f"Sin conexión, uso los datos guardados ({cache['fuente']})."
            return datos_incluidos(), f"Uso los datos incluidos (no pude bajar los oficiales: {e})"
    return cache, f"Datos: {cache['fuente']}"


# ---------------------------------------------------------------- aprender del juego
# Las cartas de la tienda muestran los rasgos de cada campeón en el idioma del cliente.
# Si un campeón tiene un rasgo que no conocemos en lugar de uno de los datos (ej. Sett:
# "Vocalista" en vez de "Frontman"), es la traducción: la guardamos en data/aprendido.json.
# Si aparece un rasgo DE MÁS (ej. "Collab", que cambia en cada partida), vale solo para esta partida.
APRENDIDO = os.path.join(BASE, "data", "aprendido.json")
VECES_PARA_CREER = 2  # una traducción se guarda recién cuando se vio 2 veces


def _leer_aprendido():
    try:
        with open(APRENDIDO, encoding="utf-8") as f:
            a = json.load(f)
    except Exception:
        a = {}
    a.setdefault("trad", {})
    a.setdefault("pend", {})
    # vistas en el juego en español aunque no se hayan aprendido de una carta (9/12: "Compositor" en el panel, Malzahar
    # no entraba al tablero porque en los datos estaba "Composer")
    for en, es in TRAD_VISTAS.items():
        a["trad"].setdefault(en, es)
    # traducciones aprendidas de un nombre CORTADO ("Pop Playero" = "Playe", 10/12): no sirven, se borran
    for en, es in list(a["trad"].items()):
        if _cortado(es, en):
            del a["trad"][en]
    return a


def _cortado(leido, nombre):
    """¿'leido' es un pedazo de 'nombre' (cortado por el borde de la carta)? 'Playe' de 'Pop Playero', 'Guarda'…"""
    k, n = _clave(leido), _clave(nombre)
    return bool(k) and k != n and k in n


TRAD_VISTAS = {"Composer": "Compositor", "Indie": "Estrella emergente", "Melodic Heart": "Corazón Melódico"}


class Aprendiz:
    def __init__(self, base):
        self.base = base
        self.a = _leer_aprendido()
        self.extras = {}  # rasgos de más en ESTA partida: {campeón: [rasgos]}

    def _tr(self, t):
        return self.a["trad"].get(t, t)

    def datos(self):
        """Los datos base con las traducciones aprendidas y los rasgos de esta partida."""
        d = json.loads(json.dumps(self.base))
        for n, c in d["champs"].items():
            c["t"] = [self._tr(t) for t in c["t"]]
            if self.extras.get(n):
                c["x"] = list(self.extras[n])
                c["t"] = c["t"] + [t for t in self.extras[n] if t not in c["t"]]
        ta = d.setdefault("traitAlias", {})
        for en, es in self.a["trad"].items():
            viejos = ta.pop(en, [])
            ta.setdefault(es, [])
            for o in [en] + viejos:
                if o != es and o not in ta[es]:
                    ta[es].append(o)
        return d

    def observar(self, rasgos):
        """rasgos: {campeón: [rasgos leídos en su carta]}. Devuelve True si cambió algo."""
        cambio = False
        conocidos = {_clave(self._tr(t)) for c in self.base["champs"].values() for t in c["t"]}
        conocidos |= {_clave(t) for t in self.a["trad"]}
        for champ, vistos in rasgos.items():
            c = self.base["champs"].get(champ)
            if not c or not vistos:
                continue
            esperados = c["t"]
            kv = {_clave(t) for t in vistos}
            ke = {_clave(self._tr(t)) for t in esperados}
            faltan = [t for t in esperados if _clave(self._tr(t)) not in kv]
            sobran = [t for t in vistos if _clave(t) not in ke]
            # no aprender nombres cortados: si lo leído es un pedazo de un rasgo que ya conozco, es ese rasgo mal leído
            cortado = any(_cortado(sobran[0], t) for t in self._nombres()) if len(sobran) == 1 else False
            if len(faltan) == 1 and len(sobran) == 1 and _clave(sobran[0]) not in conocidos and not cortado:
                par = f"{faltan[0]}|{sobran[0]}"
                self.a["pend"][par] = self.a["pend"].get(par, 0) + 1
                if self.a["pend"][par] >= VECES_PARA_CREER:
                    self.a["trad"][faltan[0]] = sobran[0]
                    del self.a["pend"][par]
                    cambio = True
                self._guardar()
            elif not faltan and sobran and sorted(sobran) != sorted(self.extras.get(champ, [])):
                self.extras[champ] = sobran
                cambio = True
        return cambio

    def _nombres(self):
        ns = set(self.a["trad"]) | set(self.a["trad"].values())
        for c in self.base["champs"].values():
            ns |= set(c["t"]) | {self._tr(t) for t in c["t"]}
        for es, ens in (self.base.get("traitAlias") or {}).items():
            ns |= {es, *ens}
        return ns

    def _guardar(self):
        try:
            os.makedirs(os.path.dirname(APRENDIDO), exist_ok=True)
            with open(APRENDIDO, "w", encoding="utf-8") as f:
                json.dump(self.a, f, ensure_ascii=False, indent=1)
        except Exception:
            pass


# ---------------------------------------------------------------- íconos
# Las caras de los campeones salen de Data Dragon (Riot, oficial y gratis) y se guardan en
# ui/iconos/<nombre>.png para que anden sin internet. Los que no son campeones de LoL
# (ej. Kobuko, Smeech) quedan con las iniciales.
ICONOS_DIR = os.path.join(BASE, "ui", "iconos")
DDRAGON = "https://ddragon.leagueoflegends.com"


def _bajar_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "tft-comp-helper"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def bajar_iconos(champs):
    """Baja los íconos que falten. Devuelve cuántos bajó (0 si ya estaban todos)."""
    os.makedirs(ICONOS_DIR, exist_ok=True)
    faltan = [n for n in champs if not os.path.exists(os.path.join(ICONOS_DIR, _clave(n) + ".png"))]
    marca = os.path.join(ICONOS_DIR, "_sin_icono.json")
    try:
        with open(marca, encoding="utf-8") as f:
            sin = json.load(f)
    except Exception:
        sin = {}
    if time.time() - sin.get("cuando", 0) < 7 * 24 * 3600:
        faltan = [n for n in faltan if n not in sin.get("nombres", [])]
    if not faltan:
        return 0
    version = _bajar_json(f"{DDRAGON}/api/versions.json")[0]
    ids = {}
    for idioma in ("en_US", "es_AR"):
        try:
            for c in _bajar_json(f"{DDRAGON}/cdn/{version}/data/{idioma}/champion.json")["data"].values():
                ids[_clave(c["name"])] = c["id"]
                ids.setdefault(_clave(c["id"]), c["id"])
        except Exception:
            pass
    bajados, no = 0, []
    for n in faltan:
        cid = ids.get(_clave(n)) or ids.get(_clave(n.split(" ")[0]))
        if not cid:
            no.append(n)
            continue
        try:
            req = urllib.request.Request(f"{DDRAGON}/cdn/{version}/img/champion/{cid}.png", headers={"User-Agent": "tft-comp-helper"})
            with urllib.request.urlopen(req, timeout=20) as r:
                datos = r.read()
            with open(os.path.join(ICONOS_DIR, _clave(n) + ".png"), "wb") as f:
                f.write(datos)
            bajados += 1
        except Exception:
            no.append(n)
    with open(marca, "w", encoding="utf-8") as f:
        json.dump({"cuando": time.time(), "nombres": no}, f, ensure_ascii=False)
    return bajados
