# Baja el arte de las cartas de la tienda (el mismo dibujo que se ve en el juego, 256x152) de Data Dragon (Riot)
# -> ui/arte/<clave>.png. La tarjetita que sale al pasar el mouse usa este arte; si no está, el ícono cuadrado.
# Correr: .\.venv\Scripts\python bajar_arte.py
import json, os, re, sys, unicodedata, urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
DD = "https://ddragon.leagueoflegends.com"
# como key() de app.js: sin tildes, solo letras
clave = lambda s: re.sub("[^a-z]", "", unicodedata.normalize("NFD", s).lower())
key = lambda s: clave(s.replace("&", "y"))


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def main():
    v = json.loads(get(DD + "/api/versions.json"))[0]
    data = json.loads(get(f"{DD}/cdn/{v}/data/es_MX/tft-champion.json"))["data"]
    txt = open(os.path.join(BASE, "ui", "datos.js"), encoding="utf-8").read()
    champs = json.loads(re.search(r'"champs":\s*(\{.*?\n \})', txt, re.S).group(1))
    por = {}
    for k, d in data.items():
        por.setdefault(key(d["name"]), []).append(k)
    out = os.path.join(BASE, "ui", "arte")
    os.makedirs(out, exist_ok=True)
    falta = []
    for n in champs:
        ks = por.get(key(n), [])
        if not ks:
            falta.append(n); continue
        ks.sort(key=lambda k: ("KDA" not in k, k))  # Akali: la de K/DA
        img = data[ks[0]]["image"]["full"]
        dest = os.path.join(out, clave(n) + ".png")
        try:
            open(dest, "wb").write(get(f"{DD}/cdn/{v}/img/tft-champion/{img}"))
        except Exception as e:
            falta.append(f"{n} ({e})")
    print(f"Data Dragon {v}: {len(champs) - len(falta)} de {len(champs)}", "· faltan: " + ", ".join(falta) if falta else "")


if __name__ == "__main__":
    sys.exit(main())
