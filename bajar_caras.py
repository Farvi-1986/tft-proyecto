# Caras de los campeones CON LA SKIN DEL SET 19 (12/12/2026, prueba): tactics.tools tiene el arte del set recortado en la
# cara (ap.tft.tools/img/s99/face/da_<campeon>19.jpg, 600x600). Las baja a 128 px -> ui/iconos/<clave>.png.
# Respaldo de los íconos de antes (Data Dragon / los que pasó el usuario): respaldo/iconos_antes_caras.
# Correr: .\.venv\Scripts\python bajar_caras.py
import io, json, os, re, sys, unicodedata, urllib.request
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))
URL = "https://ap.tft.tools/img/s99/face/{}.jpg?w=256"
clave = lambda s: re.sub("[^a-z]", "", unicodedata.normalize("NFD", s.replace("&", "y")).lower())
# nombres que en tactics.tools van distinto (se prueban en orden)
EXTRA = {"Akali": ["da_akali19", "da_akalikda19"], "Baron Nashor": ["da_baron19", "da_baronnashor19"],
         "Kobuko": ["da_kobuko19"], "Renata Glasc": ["da_renata19", "da_renataglasc19"], "Kog'Maw": ["da_kogmaw19"],
         "Tahm Kench": ["da_tahmkench19"], "Twisted Fate": ["da_twistedfate19"], "Miss Fortune": ["da_missfortune19"],
         "Wukong": ["da_wukong19", "da_monkeyking19"], "Nunu & Willump": ["da_nunu19"],
         "Ahri": ["da_19_ahri"], "Seraphine": ["da_seraphine19_indie"], "Bardo": ["da_bard19"]}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def main():
    txt = open(os.path.join(BASE, "ui", "datos.js"), encoding="utf-8").read()
    champs = json.loads(re.search(r'"champs":\s*(\{.*?\n \})', txt, re.S).group(1))
    out = os.path.join(BASE, "ui", "iconos")
    falta = []
    for n in champs:
        ok = False
        for c in EXTRA.get(n, []) + [f"da_{clave(n)}19"]:
            try:
                im = Image.open(io.BytesIO(get(URL.format(c)))).convert("RGB")
            except Exception:
                continue
            im.resize((128, 128), Image.LANCZOS).save(os.path.join(out, clave(n) + ".png"), optimize=True)
            ok = True; break
        if not ok:
            falta.append(n)
    print(f"{len(champs) - len(falta)} de {len(champs)} caras del Set 19", "· sin cara (quedan las de antes): " + ", ".join(falta) if falta else "")


if __name__ == "__main__":
    sys.exit(main())
