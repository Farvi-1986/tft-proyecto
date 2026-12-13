"""Suma a ui/opgg.js las stats de OP.GG (posición media, top 4, victorias, partidas, ítems por campeón).
Uso: python opgg_stats.py <dump.txt> <datos.js> <opgg.js>"""
import json, sys, re, unicodedata, collections
src, datos_js, opgg_js = sys.argv[1:4]
raw = json.load(open(src, encoding="utf-8"))
txt = raw[0]["text"] if isinstance(raw, list) else raw
N = json.loads(txt.split("\n\n(captured")[0])
if isinstance(N, str):
    N = json.loads(N)
t = open(datos_js, encoding="utf-8").read()
D = json.loads(t[t.index("{"):t.rindex("}") + 1])
o = open(opgg_js, encoding="utf-8").read()
OLD = json.loads(o[o.index("window.OPGG = ") + 14:o.rindex(";")])

key = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s or "").lower())
names = {key(n): n for n in D["champs"]}
for a, v in D.get("alias", {}).items():
    names.setdefault(key(a), v)
def champ(nm, k=""):
    return names.get(key(nm)) or names.get(key(re.sub(r"^DA_|19.*$", "", k or "")))
ITEM = {
 "InfinityEdge":"IE","KrakensFury":"Kraken","StrikersFlail":"Flail","SteadfastHeart":"Steadfast","SpiritVisage":"Visage","Evenshroud":"Evenshroud",
 "VoidStaff":"Void","GuinsoosRageblade":"Guinsoo","JeweledGauntlet":"JG","GargoyleStoneplate":"Gargoyle","WarmogsArmor":"Warmog","SpearOfShojin":"Shojin",
 "NashorsTooth":"Nashor","TitansResolve":"Titan","LastWhisper":"LW","RedBuff":"RedBuff","HandOfJustice":"HoJ","ProtectorsVow":"Vow","AdaptiveHelm":"Adaptive",
 "Crownguard":"Crownguard","IonicSpark":"Ionic","Morellonomicon":"Morello","ArchangelsStaff":"Archangel","RabadonsDeathcap":"Deathcap","BlueBuff":"BlueBuff",
 "BrambleVest":"Bramble","SunfireCape":"Sunfire","DragonsClaw":"DClaw","Quicksilver":"QSS","ThiefsGloves":"Thief","Deathblade":"Deathblade","GiantSlayer":"GS",
 "HextechGunblade":"Gunblade","EdgeOfNight":"EoN","Bloodthirster":"BT","SteraksGage":"Sterak"}
def item(k):
    k = (k or "").replace("DA_", "")
    return ITEM.get(k, k)  # si no es estándar queda la clave de Riot (emblemas, artefactos)
r3 = lambda x: None if x is None else round(x, 3)

comps = []
for c in N:
    units, items, roles = [], {}, {}
    for u in c["units"]:
        n = champ(u["n"], u["k"])
        if not n: continue
        units.append(n)
        its = [ITEM[i.replace("DA_", "")] for i in u["it"] if i and i.replace("DA_", "") in ITEM]
        if its: items[n] = its
        if u["r"] in ("carry", "tank", "cap"): roles[n] = u["r"]
    pos = {}
    for nm, cell in c["pos"]:
        n = champ(nm)
        if n and cell is not None and n in units: pos[n] = cell
    carries = [champ(u["n"], u["k"]) for u in sorted([u for u in c["units"] if u.get("p")], key=lambda u: u["p"])]
    st = c.get("st") or {}
    total = st.get("n") or 0
    us = {}
    stars = {champ(u["n"], u["k"]): u.get("s") for u in c["units"]}
    for p in c["ip"]:
        n = champ(p["u"])
        if not n: continue
        its = []
        for grp, lst in (("core", p["core"]), ("imp", p["imp"]), ("opt", p["opt"])):
            for k, hold, delta in lst:
                if k and "CHANGEME" not in k: its.append([item(k), r3(hold), delta, grp])
        us[n] = {"uso": r3(p["n"] / total) if total else None, "n": p["n"], "it": its}
    for nm, star, dep in c["dstar"]:
        n = champ(nm)
        if n in us: us[n]["star"] = star
    for n, s in stars.items():
        if n and n in us and "star" not in us[n]: us[n]["star"] = s
    sit = [[champ(nm), r3(share), cnt, r3(avg)] for nm, share, cnt, avg in c["sit"] if champ(nm)]
    comps.append({"id": c["id"], "name": c["name"], "level": c["level"], "reroll": c["isReroll"], "diff": c["difficulty"],
                  "tier": c["tier"], "units": units, "carries": [x for x in carries if x], "items": items, "roles": roles, "pos": pos,
                  "st": {"avg": st.get("avg"), "top4": r3(st.get("top4")), "win": r3(st.get("win")), "pick": r3(st.get("pick")), "n": total},
                  "us": us, "sit": sit})
nuevos = {c["id"] for c in comps}
jac = lambda a, b: len(set(a) & set(b)) / max(1, len(set(a) | set(b)))
viejos = [c for c in OLD["comps"] if c["id"] not in nuevos and max(jac(c["units"], n["units"]) for n in comps) < 0.7]
viejos = []  # parche nuevo: solo lo que lista OP.GG hoy
cnt = collections.defaultdict(collections.Counter)
for c in comps:
    for n, cell in c["pos"].items(): cnt[n][cell] += 1
celda = {n: v.most_common(1)[0][0] for n, v in cnt.items()}
open(opgg_js, "w", encoding="utf-8").write(
    "// Bajado de OP.GG (op.gg/es/tft/meta-trends/comps) el 13/12/2026, parche 19.1c.\n"
    "// pos: casillero 0-27 (fila 0 = adelante). st: stats de la comp. us: por campeón (uso, estrellas, ítems [clave, % uso, Δ posición, grupo]).\n"
    "window.OPGG = " + json.dumps({"comps": comps, "celda": celda}, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(comps), "comps;", len(nuevos), "con stats;", len(viejos), "viejas sin stats")
print("ítems no estándar:", collections.Counter(i[0] for c in comps for u in c.get("us", {}).values() for i in u["it"] if not i[0][0].isupper() or "_" in i[0]).most_common(15))
