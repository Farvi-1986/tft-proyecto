"""Baja de OP.GG (meta-trends/comps) todas las comps con ítems, posiciones y stats -> dump para opgg_stats.py.
Uso: python opgg_bajar.py <salida.json>"""
import json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"
BASE = "https://op.gg/es/tft/meta-trends/comps"

def pedir(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "es"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")

def flight(html):
    out = []
    for m in re.finditer(r"<script>self\.__next_f\.push\((.*?)\)</script>", html, re.S):
        try:
            a = json.loads(m.group(1))
            if isinstance(a[1], str): out.append(a[1])
        except Exception: pass
    return "".join(out)

def parse(html):
    t = flight(html)
    rows = {}
    for r in re.split(r"\n(?=[0-9a-f]{1,4}:)", t):
        i = r.find(":")
        if i > 0: rows[r[:i]] = r[i + 1:]
    cache = {}
    def row(k):
        if k not in cache:
            try: cache[k] = json.loads(rows[k])
            except Exception: cache[k] = None
        return cache[k]
    def step(o, x):
        if isinstance(o, list) and o and o[0] == "$" and x == "props": return o[3]
        if isinstance(o, list):
            try: return o[int(x)]
            except Exception: return None
        return o.get(x) if isinstance(o, dict) else None
    def R(v):
        for _ in range(6):
            if not (isinstance(v, str) and re.match(r"^\$[0-9a-f]+(:|$)", v)): break
            p = v.split(":"); o = row(p[0][1:])
            for x in p[1:]: o = R(step(o, x))
            v = o
        return v
    found = [None]
    def walk(o):
        if found[0] is not None or not isinstance(o, (dict, list)): return
        if isinstance(o, dict):
            if o.get("initialDetail"): found[0] = R(o["initialDetail"]); return
            vals = o.values()
        else: vals = o
        for x in vals: walk(x)
    for k in rows:
        if found[0] is None and '"initialDetail"' in rows[k]: walk(row(k))
    return found[0], R

def una(i, q):
    h = pedir(f"{BASE}?deckId={i}&{q}" + ("&heroAugment=1" if i in heroicas else ""))
    f, R = parse(h)
    d = R(f["data"]); g = R(d.get("guide")) or {}; c = R(d["comp"])
    un = lambda u: (R(u) or {}).get("name")
    it = lambda x: (R(x) or {}).get("key")
    def items(l):
        res = []
        for e in R(l) or []:
            e = R(e); res.append([it(e.get("item")), round(e.get("holdRate") or 0, 3), None if e.get("delta") is None else round(e["delta"], 2)])
        return res
    st = R(c.get("stats")) or {}
    units = []
    for u in R(c["units"]):
        u = R(u); units.append({"n": u.get("name"), "k": u.get("key"), "it": [it(x) for x in (R(u.get("items")) or [])], "r": u.get("role"), "p": u.get("priority"), "s": u.get("star")})
    pos = [[un(R(p).get("unit")), R(p).get("cell")] for p in (R((R(g.get("positioning")) or {}).get("units")) or [])]
    ip = []
    for p in R(g.get("itemPriority")) or []:
        p = R(p); ip.append({"u": un(p.get("unit")), "dep": p.get("dependency"), "n": p.get("count"), "core": items(p.get("core")), "imp": items(p.get("important")), "opt": items(p.get("optional")), "art": items(p.get("artifact"))})
    dstar = [[un(R(p).get("unit")), R(p).get("targetStar"), R(p).get("dependency")] for p in (R((R(g.get("dependencies")) or {}).get("stars")) or [])]
    sit = [[(R(R(s).get("unit")) or {}).get("name"), R(s).get("share"), R(s).get("count"), R(s).get("avgPlacement")] for s in (R(g.get("situationalUnits")) or [])]
    return {"id": i, "hero": i in heroicas, "name": c.get("name"), "level": c.get("level"), "isReroll": c.get("isReroll"), "difficulty": c.get("difficulty"), "tier": st.get("tier"),
            "units": units, "pos": pos, "st": {"avg": st.get("avgPlacement"), "top4": st.get("top4Rate"), "win": st.get("winRate"), "pick": st.get("pickRate"), "n": st.get("count")},
            "ip": ip, "dstar": dstar, "sit": sit}

# 21/12: la página esconde las comps de AUMENTO HEROICO (Guardaespaldas Lillia, Ionic Spark Annie…) si no se tilda
# "Aumentos heroicos" (heroAugment=1), y cada filtro de rango / días lista alguna distinta: se juntan todas.
# FILTRO = el que mira el usuario en la página (Plata, 3 días; captura del 21/12): así los tiers coinciden con lo que ve.
# Otros: ALL, GOLD, GOLD%2B, PLATINUM%2B, DIAMOND%2B, MASTER%2B. Las que no están en ese filtro se piden con el suyo.
FILTRO = "region=global&tier=SILVER&window=72"
IDS = lambda h: list(dict.fromkeys(re.findall(r"deckId=([0-9a-f]{32})", h)))
lista = pedir(f"{BASE}?{FILTRO}")
ver = re.search(r"parche (\d+\.\d+\w?)", lista)
VISTAS = [f"region=global&tier={t}&window={w}" for t in ("SILVER", "PLATINUM%2B", "ALL", "DIAMOND%2B", "MASTER%2B") for w in (72, 24)]
with ThreadPoolExecutor(8) as ex:
    con = [IDS(h) for h in ex.map(lambda q: pedir(f"{BASE}?{q}&heroAugment=1"), VISTAS)]
    sin = [IDS(h) for h in ex.map(lambda q: pedir(f"{BASE}?{q}"), VISTAS)]
normales = set(IDS(lista)).union(*sin)
ids = list(dict.fromkeys(IDS(lista) + [i for l in con + sin for i in l]))
heroicas = set(ids) - normales
donde = {}
for q, a, b in zip(VISTAS, con, sin):
    for i in a + b: donde.setdefault(i, q)
print("parche", ver and ver.group(1), "-", len(ids), "comps;", len(heroicas), "de aumento heroico")
out, errs = [], []
def seguro(i):
    for intento in range(3):
        try: return una(i, donde.get(i, FILTRO) if intento else FILTRO)
        except Exception as e:
            err = e; time.sleep(0.5)
    errs.append(f"{i}: {err}")
with ThreadPoolExecutor(8) as ex:
    for r in ex.map(seguro, ids):
        if r: out.append(r)
json.dump(json.dumps(out, ensure_ascii=False), open(sys.argv[1], "w", encoding="utf-8"), ensure_ascii=False)
print(len(out), "ok;", "errores:", errs[:5])
