"""Baja de OP.GG ("Picks de Challenger", op.gg/es/tft/tier-list) la PROGRESIÓN de cada comp:
el tablero de cada nivel (4 a 10) con la posición de cada campeón, estrellas, ítems y la nota del nivel.
Guarda ui/progresion.js (window.PROG). Uso:  .venv\\Scripts\\python bajar_progresion.py

OP.GG carga el detalle de cada comp con una "server action" de Next.js (POST con el header next-action).
Ese id cambia cuando OP.GG actualiza su web: si el script dice que no encontró progresiones, hay que sacar el
id nuevo (abrir la página, tocar una comp y mirar el POST en las herramientas del navegador) y pasarlo:
    python bajar_progresion.py --accion <id>
"""
import json, os, re, sys, time, urllib.parse, urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
URL = "https://op.gg/es/tft/challenger-picks"  # 12/12: antes /tier-list (ahora redirige acá)
ACCION = "705512845752d981b8615faffd84575bd437eb168c"  # next-action del 7/12/2026
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"
ARBOL = urllib.parse.quote(json.dumps(["", {"children": [["lang", "es", "d", None], {"children": ["tft", {"children": [
    "challenger-picks", {"children": ["__PAGE__", {}, None, None, 0]}, None, None, 0]}, None, None, 0]}, None, None, 0]}, None, None, 16],
    separators=(",", ":")))


def pedir(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def flight(html):
    """Junta el texto de los self.__next_f.push([1, "..."]) de la página."""
    out = []
    for m in re.finditer(r"<script>self\.__next_f\.push\((.*?)\)</script>", html, re.S):
        try:
            a = json.loads(m.group(1))
            if isinstance(a[1], str):
                out.append(a[1])
        except Exception:
            pass
    return "".join(out)


def objetos_con(texto, clave):
    """Todos los objetos JSON que tienen esa clave (buscando las llaves que la encierran)."""
    p = 0
    while True:
        p = texto.find(clave, p + 1)
        if p < 0:
            return
        d, k = 0, p
        while k > 0:
            c = texto[k]
            if c == "}":
                d += 1
            elif c == "{":
                if d == 0:
                    break
                d -= 1
            k -= 1
        dd, e = 0, k
        while e < len(texto):
            c = texto[e]
            if c == "{":
                dd += 1
            elif c == "}":
                dd -= 1
                if dd == 0:
                    break
            e += 1
        try:
            yield json.loads(texto[k:e + 1])
        except Exception:
            pass


def progresiones(texto):
    out = []
    for o in objetos_con(texto, '"levelNotes"'):
        tableros = {}
        for nv, lista in (o.get("boards") or {}).items():
            # [campeón, fila (0 = atrás, 3 = adelante), columna, estrellas, carry, [ítems en inglés]]
            tableros[nv] = [[u.get("championKey"), (u.get("hex") or {}).get("row"), (u.get("hex") or {}).get("col"),
                             u.get("stars") or 1, 1 if u.get("carry") else 0,
                             [r.get("nameEn") for r in (u.get("resolvedItems") or []) if r.get("nameEn")]] for u in lista]
        if not any(x["n"] == o.get("name") for x in out):
            out.append({"n": o.get("name"), "no": o.get("levelNotes") or {}, "b": tableros})
    return out


def main():
    accion = sys.argv[sys.argv.index("--accion") + 1] if "--accion" in sys.argv else ACCION
    html = pedir(URL)
    texto = flight(html)
    version = (re.search(r'"(\d+\.\d+-\d{8}-\d+KST)"', texto) or re.search(r'"(\d+\.\d+-\d{8}-\d+KST)"', html))
    version = version.group(1) if version else ""
    parche = re.search(r"\(parche (\d+\.\d+\w*)\)", html)
    lista, vistos = [], set()
    for m in re.finditer(r'\{"id":(\d+),"title":"([^"]+)","tierLabel":"([^"]+)","damage_type":"[^"]*","is_reroll":(true|false)', texto):
        i = int(m.group(1))
        if i not in vistos:
            vistos.add(i)
            lista.append((i, m.group(2), m.group(3), m.group(4) == "true"))
    print(f"{len(lista)} comps en OP.GG, versión {version or '?'}")
    comps, sin = [], []
    for i, titulo, tier, rr in lista:
        cuerpo = json.dumps(["es", i, version]).encode()
        try:
            r = pedir(f"{URL}?deckId={i}", cuerpo, {"Accept": "text/x-component", "next-action": accion,
                                                    "next-router-state-tree": ARBOL, "Content-Type": "text/plain;charset=UTF-8"})
            ps = progresiones(r)
        except Exception as e:
            print("  error", i, titulo, e)
            ps = []
        if ps:
            comps.append({"id": i, "t": titulo, "tier": tier, "rr": rr, "p": ps})
        else:
            sin.append(titulo)
        time.sleep(0.4)
    if not comps:
        print("No encontré ninguna progresión: seguramente cambió el id de la acción (ver arriba del archivo).")
        sys.exit(1)
    destino = os.path.join(BASE, "ui", "progresion.js")
    with open(destino, "w", encoding="utf-8") as f:
        f.write(f"// Progresión por nivel de OP.GG (Picks de Challenger, {URL}), bajada el {time.strftime('%d/%m/%Y')}"
                f" con bajar_progresion.py. Parche {parche.group(1) if parche else '?'}.\n")
        f.write("// b: {nivel: [[campeón, fila (0 = atrás, 3 = adelante), columna, estrellas, carry, [ítems]]]}, no: nota por nivel.\n")
        f.write("window.PROG = " + json.dumps({"parche": parche.group(1) if parche else "", "comps": comps},
                                             ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{len(comps)} comps con progresión -> {destino}")
    if sin:
        print("Sin progresión en OP.GG:", ", ".join(sin))


if __name__ == "__main__":
    main()
