"""Baja de OP.GG las stats y builds GLOBALES de cada campeón (op.gg/tft/meta-trends/champion/<clave>.md, la versión en texto
de la página) -> ui/campeones.js (window.CAMP). Uso:  .venv\\Scripts\\python bajar_campeones.py

Por campeón: n (partidas), avg (posición media), top4, win, b = builds de 3 ítems más jugadas [[k1,k2,k3], % partidas, pos. media],
it = ítems más usados [[clave, % partidas, pos. media]]. Las claves de ítems son las de ui/extra.js (o la de Riot si no hay).
"""
import json, os, re, subprocess, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"
LISTA = "https://op.gg/es/tft/meta-trends/champion"


def pedir(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")


def cargar_js(ruta, var):
    """Lee un window.X = {...} de la carpeta ui con node (extra.js no es JSON puro)."""
    code = (f"global.window={{COMPS:[]}};eval(require('fs').readFileSync({json.dumps(ruta)},'utf8'));"
            f"process.stdout.write(JSON.stringify(window.{var}))")
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, encoding="utf-8", check=True).stdout)


key = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s or "").lower())
num = lambda s: float(s.replace(",", "").replace("%", "").strip() or 0)


def tabla(md, titulo):
    """Filas de la tabla que sigue al encabezado ## titulo."""
    i = md.find("## " + titulo)
    if i < 0:
        return []
    filas = []
    for ln in md[i:].splitlines()[1:]:
        if ln.startswith("## "):
            break
        if ln.startswith("|") and not ln.startswith("| ---"):
            filas.append([x.strip() for x in ln.strip("|").split("|")])
    return filas[1:]  # sin el encabezado


def main():
    extra = cargar_js(os.path.join(BASE, "ui", "extra.js"), "EXTRA")
    datos = cargar_js(os.path.join(BASE, "ui", "datos.js"), "DATOS")
    item_en = {key(v[0]): k for k, v in extra["nombres"].items()}
    nombres = {key(n): n for n in datos["champs"]}
    for a, v in (datos.get("alias") or {}).items():
        nombres.setdefault(key(a), v)
    html = pedir(LISTA)
    claves = sorted(set(re.findall(r"/tft/meta-trends/champion/(DA_[A-Za-z0-9_]+)", html)))
    parche = (re.search(r"parche (\d+\.\d+\w?)", html) or [None, "?"])[1]
    print(f"{len(claves)} campeones en OP.GG, parche {parche}")
    raros = set()

    def item(nom):
        k = item_en.get(key(nom))
        if not k:
            raros.add(nom)
        return k or nom

    def uno(c):
        for _ in range(3):
            try:
                md = pedir(f"https://op.gg/tft/meta-trends/champion/{c}.md")
                break
            except Exception:
                time.sleep(2)
        else:
            return c, None
        t = re.search(r"^# (.+?) Stats", md, re.M) or re.search(r"^## (.+)$", md, re.M)
        n = nombres.get(key(t.group(1))) if t else None
        if not n:
            return c, None
        fila = (tabla(md, n) or tabla(md, t.group(1)) or [[]])[0]
        d = {}
        if len(fila) >= 7:
            d = {"avg": num(fila[3]), "top4": round(num(fila[4]) / 100, 3), "win": round(num(fila[5]) / 100, 3), "n": int(num(fila[6]))}
        d["b"] = [[[item(x) for x in f[0].split(" + ")], round(num(f[1]) / 100, 3), num(f[2])] for f in tabla(md, "Most played 3-item builds")[:5]]
        d["it"] = [[item(f[0]), round(num(f[1]) / 100, 3), num(f[2])] for f in tabla(md, "Most used items")[:10]]
        return n, d

    out, fallas = {}, []
    with ThreadPoolExecutor(4) as ex:
        for n, d in ex.map(uno, claves):
            if d:
                out[n] = d
            else:
                fallas.append(n)
    destino = os.path.join(BASE, "ui", "campeones.js")
    with open(destino, "w", encoding="utf-8") as f:
        f.write(f"// Stats y builds globales por campeón de OP.GG (op.gg/tft/meta-trends/champion), bajadas el {time.strftime('%d/%m/%Y')} "
                f"con bajar_campeones.py. Parche {parche}.\n")
        f.write("// avg: posición media, top4/win: tasas, n: partidas, b: builds de 3 ítems [[ítems], % partidas, pos. media], "
                "it: ítems [clave, % partidas, pos. media].\n")
        f.write("window.CAMP = " + json.dumps({"parche": parche, "c": out}, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{len(out)} campeones -> {destino}")
    if fallas:
        print("sin datos:", fallas)
    if raros:
        print("ítems sin clave nuestra:", sorted(raros))


if __name__ == "__main__":
    main()
