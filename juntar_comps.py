"""Junta las comps de OP.GG (ui/opgg.js), MetaTFT, seemeta y emblemcomp (data/fuentes/*.txt) -> ui/comps.js.
La MISMA comp en varias páginas queda una sola vez, con todas sus fuentes ("srcs") y las builds distintas ("alt").
Uso: python juntar_comps.py <parche> <dd/mm/aaaa>     (los .txt se sacan con data/fuentes/leer_paginas.js)"""
import json, re, sys, unicodedata
parche, fecha = sys.argv[1:3]
key = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s or "").lower())
def js(f):
    t = open(f, encoding="utf-8").read(); i = t.index("= {") + 2 if "= {" in t else t.index("{")
    return json.loads(t[i:t.rindex("}") + 1])
D, O = js("ui/datos.js"), js("ui/opgg.js")["comps"]
CH = {key(n): n for n in D["champs"]}
for a, v in D["alias"].items(): CH.setdefault(key(a), v)
CH.update({"": "Ahri", "nunu": "Nunu & Willump"})   # en MetaTFT la imagen de Ahri es "da_19_ahri" y el nombre queda vacío
def champ(n):
    r = CH.get(key(n))
    if not r: print("  campeón desconocido:", n)
    return r
IT = {}
for l in open("opgg_a_js.py", encoding="utf-8"):
    for a, b in re.findall(r'"(\w+)":"(\w+)"', l): IT[key(a)] = b
item = lambda k: IT.get(key(k))   # None = emblema / artefacto (no se arma siempre)
TANQUE = {"Gargoyle", "Warmog", "Visage", "Crownguard", "Vow", "Steadfast", "Evenshroud", "Sunfire", "Ionic", "Bramble", "DClaw", "Adaptive"}
RASGO = {"Renegade": "Renegado", "Swiftstriker": "Golpeveloz", "Classical": "Clásica", "Juggernaut": "Coloso", "Trickshot": "Tirodiestro",
         "Bodyguard": "Guardaespaldas", "Slayer": "Verdugo", "Prodigy": "Prodigio", "Beach Pop": "Pop Playero", "Choreographer": "Coreógrafo"}
METAT = {"Sinfonía": "Clásica", "Tirotruco": "Tirodiestro", "Atacante Veloz": "Golpeveloz", "Fulminador": "Verdugo", "Coreografía": "Coreógrafo", "Vocalista": "Líder", "Arcanista": "Arcanólogo"}
def nombre(n, T):
    for a, b in T.items():
        if n.startswith(a + " "): return b + n[len(a):]
    return n
def titular(n, us):   # el primer campeón que nombra el título
    k = key(n); c = [(k.find(key(u.split(" ")[0] if u.startswith(("Nunu", "Renata", "Baron")) else u)), u) for u in us]
    c = [x for x in c if x[0] >= 0]; return min(c)[1] if c else us[0]
def plan(t):
    t = t.lower(); m = re.search(r"\d+", t)
    if "hyper" in t: return "Hyper roll"
    if "slow" in t: return "Reroll lento"
    if "nivel" in t or "roll at" in t: return f"Reroll {m.group()}"
    return f"Nivel {m.group()} rápido" if m else "Estándar"
def armar(src, n, tier, pl, dif, us):   # us: [(campeón, 3★, [ítems])]
    units, its, tres = [], {}, []
    for u, st, i in us:
        if not u or u in units: continue
        units.append(u); i = [x for x in map(item, i) if x]
        if i: its[u] = i
        if st: tres.append(u)
    h = titular(n, units)
    dano = [u for u in units if any(x not in TANQUE for x in its.get(u, []))]
    car = [h] + [u for u in dano if u != h]
    return {"src": src, "name": n, "tier": tier, "diff": dif, "plan": pl, "units": units, "carries": car[:3], "todos": set(car), "its": its, "three": tres,
            "h": h, "h2": h if h in dano or not dano else dano[0], "hero": 0}
F = []
for l in open("data/fuentes/metatft.txt", encoding="utf-8"):
    n, t, pos, pl, dif, us, sit = l.rstrip("\n").split("|")
    F.append(armar("MetaTFT", nombre(n, METAT), t, plan(pl), dif, [(champ(u.split("=")[0].strip("*")), "*" in u, u.split("=")[1].split("+") if "=" in u else []) for u in us.split(",")]))
for l in open("data/fuentes/seemeta.txt", encoding="utf-8"):
    t, n, pl, dif, us, ca = l.strip().split("|")
    c = armar("seemeta", n, "OP" if t == "S+" else t, plan(pl), dif, [(champ(u), 0, []) for u in us.split(",")])
    c["carries"] = ca.split(","); c["todos"] = set(c["carries"]); c["h"] = c["h2"] = c["carries"][0]
    if "roll" in pl.lower(): c["three"] = c["carries"][:]
    F.append(c)
for l in open("data/fuentes/emblemcomp.txt", encoding="utf-8"):
    n, t, pos, pl, us = l.rstrip("\n").split("|"); p = float(pos)
    # la página no pone la letra en cada renglón: cortes que publica (S 4.29, A 4.52, B 4.75 el 21/12)
    F.append(armar("emblemcomp", nombre(n, RASGO), "S" if p < 4.30 else "A" if p < 4.53 else "B" if p < 4.76 else "C", plan(pl), "",
                   [(champ(u.split("=")[0]), 0, u.split("=")[1].split("+") if "=" in u else []) for u in us.split(";")]))
G = []
for o in O:
    # repetida en OP.GG = mismos campeones Y mismo carry (Guardaespaldas Lillia / Jax / Kennen son los mismos 8 con otro carry)
    if any(set(o["units"]) == set(g[0]["units"]) and o["carries"][0] == g[0]["c0"] for g in G): continue
    car = [c for c in o["carries"] if c]
    dano = [u for u in car if any(x not in TANQUE for x in o["items"].get(u, []))]
    h = titular(o["name"], o["units"])
    G.append([{"src": "OP.GG", "c0": o["carries"][0], "name": o["name"], "units": o["units"], "todos": set(car), "its": o["items"], "h": h, "h2": h if h in dano or not dano else dano[0], "hero": o.get("hero", 0), "id": o["id"]}])
def punt(a, b):
    A, B = set(a["units"]), set(b["units"]); n = len(A & B); jac, ov = n / len(A | B), n / min(len(A), len(B))
    crudo, eq = a["h"] == b["h"], a["h2"] == b["h2"] or a["h"] == b["h2"] or a["h2"] == b["h"]
    if a["hero"] or b["hero"]: return jac + .5 if crudo and jac >= .5 else 0
    if eq and (jac >= .6 or ov >= .78): return jac + (.3 if crudo else .15)
    return jac if jac >= .7 and a["h2"] in b["todos"] and b["h2"] in a["todos"] else 0
for src in ("MetaTFT", "seemeta", "emblemcomp"):
    L = [c for c in F if c["src"] == src]
    pares = sorted(((max(punt(c, m) for m in g), i, j) for i, c in enumerate(L) for j, g in enumerate(G)), key=lambda x: -x[0])
    ya, ocup = {}, set()
    for s, i, j in pares:
        if s > 0 and i not in ya and j not in ocup: ya[i] = j; ocup.add(j)
    for i, c in enumerate(L):
        if i in ya: G[ya[i]].append(c)
        else: G.append([c])
SAL, nombres, UDS = [], set(), {}
for g in G:
    a = g[0]; og = a if a["src"] == "OP.GG" else None
    n = a["name"]
    if key(n) in nombres:   # misma etiqueta, otra comp: se distingue por un carry / unidad que la otra no tiene
        otra = UDS[key(n)]; dif = [u for u in a.get("carries", []) + a["units"] if u not in otra]
        n = f"{n} y {dif[0]}" if dif else f"{n} (otra)"
        while key(n) in nombres: n += " II"
    nombres.add(key(n)); UDS[key(n)] = a["units"]
    alt = {}
    base = a["its"]
    for m in g[1:]:
        for u, i in m["its"].items():
            if len(i) == 3 and u in a["units"] and sorted(i) != sorted(base.get(u, [])) and all(sorted(i) != sorted(x[1]) for x in alt.get(u, [])): alt.setdefault(u, []).append([m["src"], i])
    c = {"name": n, "srcs": [m["src"] for m in g]}
    if og: c["og"] = og["id"]
    else: c.update({k: a[k] for k in ("tier", "diff", "plan", "units", "carries")}); c["threeStar"] = a["three"]; c["its"] = a["its"]
    if not og and not c["diff"]: c["diff"] = next((m["diff"] for m in g if m["diff"]), "Media")
    if alt: c["alt"] = alt
    aka = [x for x in dict.fromkeys(m["name"] for m in g[1:]) if key(x) != key(n)]
    if aka: c["aka"] = aka   # cómo la llaman las otras páginas (la lupita también busca por esos nombres)
    SAL.append(c)
    print(("* " if og else "+ ") + n, "|", ", ".join(f"{m['src']}: {m['name']}" for m in g[1:]) if og or len(g) > 1 else a["src"])
open("ui/comps.js", "w", encoding="utf-8").write(
    f"// Comps de OP.GG, MetaTFT, seemeta y emblemcomp FUSIONADAS por juntar_comps.py ({fecha}). NO editar a mano: se reescribe.\n"
    "// og = id en opgg.js (unidades, tier, ítems y stats salen de ahí). srcs = páginas donde aparece. its = ítems. alt = otras builds: {campeón: [[página, ítems]]}.\n"
    f'window.PARCHE = {{ set: 19, v: "{parche}", fecha: "{fecha}" }};\nwindow.COMPS = [\n' + ",\n".join(json.dumps(c, ensure_ascii=False) for c in SAL) + "\n];\n")
print(len(SAL), "comps de", len(O) + len(F), "entre las cuatro páginas")
