"""Suma a ui/opgg.js las stats de OP.GG (posición media, top 4, victorias, partidas, ítems por campeón).
Uso: python opgg_a_js.py <dump.json> <datos.js> <opgg.js> [<opgg.js anterior>]
El 4.º (opcional) es el opgg.js de la versión anterior (respaldo/meta_<dd-mm>/opgg.js). Si no se pasa, se usa el opgg.js
que se va a pisar. De ahí se RESCATAN los ítems por campeón que OP.GG dejó de mandar (26/12: su "itemPriority" vino con
core/important/optional vacíos y solo artefactos; se perdieron los ítems de 340 campeones sin que nadie lo notara)."""
import json, sys, re, unicodedata, collections
src, datos_js, opgg_js = sys.argv[1:4]
raw = json.load(open(src, encoding="utf-8"))
txt = raw[0]["text"] if isinstance(raw, list) else raw
N = json.loads(txt.split("\n\n(captured")[0])
if isinstance(N, str):
    N = json.loads(N)
t = open(datos_js, encoding="utf-8").read()
D = json.loads(t[t.index("{"):t.rindex("}") + 1])
o = open(sys.argv[4] if len(sys.argv) > 4 else opgg_js, encoding="utf-8").read()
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
        for grp, lst in (("core", p["core"]), ("imp", p["imp"]), ("opt", p["opt"]), ("art", p.get("art") or [])):
            for k, hold, delta in lst:
                if k and "CHANGEME" not in k: its.append([item(k), r3(hold), delta, grp])
        us[n] = {"uso": r3(p["n"] / total) if total and p["n"] is not None else None, "n": p["n"] or 0, "it": its}
    for nm, star, dep in c["dstar"]:
        n = champ(nm)
        if n in us: us[n]["star"] = star
    for n, s in stars.items():
        if n and n in us and "star" not in us[n]: us[n]["star"] = s
    sit = [[champ(nm), r3(share), cnt, r3(avg)] for nm, share, cnt, avg in c["sit"] if champ(nm)]
    # comp de aumento heroico: SIN pos. media / top 4 / victoria (sería el win rate de un aumento: regla de Riot)
    if c.get("hero"): st, total = {}, 0
    comps.append({"id": c["id"], **({"hero": 1} if c.get("hero") else {}), "name": c["name"], "level": c["level"], "reroll": c["isReroll"], "diff": c["difficulty"],
                  "tier": c["tier"], "units": units, "carries": [x for x in carries if x], "items": items, "roles": roles, "pos": pos,
                  "st": {"avg": st.get("avg"), "top4": r3(st.get("top4")), "win": r3(st.get("win")), "pick": r3(st.get("pick")), "n": total},
                  "us": us, "sit": sit})
# ---- rescate (26/12): campeón sin ítems NORMALES (solo emblemas / artefactos, o nada) → los de la versión anterior ----
normal = lambda it: [i for i in it if i[0] and "Emblem" not in i[0] and "Artifact" not in i[0] and not i[0].startswith("Tactician")]
jac0 = lambda a, b: len(set(a) & set(b)) / max(1, len(set(a) | set(b)))
viejo_id = {c["id"]: c for c in OLD["comps"]}
viejo_nom = {c["name"]: c for c in OLD["comps"]}
resc, sin, tot = 0, 0, 0
for c in comps:
    v = viejo_id.get(c["id"]) or viejo_nom.get(c["name"])
    if not v:
        mej = max(OLD["comps"], key=lambda x: jac0(x["units"], c["units"]), default=None)
        if mej and jac0(mej["units"], c["units"]) >= 0.7: v = mej
    for n in c["units"]:
        tot += 1
        e = c["us"].get(n)
        if e and len(normal(e["it"])) >= 3 and e.get("n"): continue
        ve = (v or {}).get("us", {}).get(n)
        if ve and len(normal(ve["it"])) >= 3:
            extra = [i for i in (e or {}).get("it", []) if i[0] not in {x[0] for x in ve["it"]}]   # lo nuevo (emblemas / artefactos) se suma
            c["us"][n] = {**ve, "it": ve["it"] + extra, "viejo": 1}
            resc += 1
        else:
            sin += 1
            if e and not normal(e["it"]): c["us"].pop(n, None)   # sin ítems normales: la app usa los de todas las partidas
print(f"ítems por campeón: {tot - resc - sin} nuevos de OP.GG, {resc} rescatados de la versión anterior, {sin} sin datos (la app usa todas las partidas)")
if (tot - resc - sin) < tot * 0.5:
    print("ALERTA: OP.GG mandó ítems para menos de la mitad de los campeones: puede que haya cambiado su página. Revisar bajar_opgg.py.")

# dos comps distintas con el mismo nombre (Prodigio Malzahar): a la segunda se le agrega la unidad que la distingue
porn = {}
for c in comps:
    if c["name"] in porn:
        otra = porn[c["name"]]
        dif = [u for u in c["carries"] + c["units"] if u not in otra["units"]]
        if set(c["units"]) != set(otra["units"]) and dif: c["name"] += f" y {dif[0]}"
    porn.setdefault(c["name"], c)
nuevos = {c["id"] for c in comps}
jac = lambda a, b: len(set(a) & set(b)) / max(1, len(set(a) | set(b)))
viejos = [c for c in OLD["comps"] if c["id"] not in nuevos and max(jac(c["units"], n["units"]) for n in comps) < 0.7]
viejos = []  # parche nuevo: solo lo que lista OP.GG hoy
cnt = collections.defaultdict(collections.Counter)
for c in comps:
    for n, cell in c["pos"].items(): cnt[n][cell] += 1
celda = {n: v.most_common(1)[0][0] for n, v in cnt.items()}
open(opgg_js, "w", encoding="utf-8").write(
    "// Bajado de OP.GG (op.gg/es/tft/meta-trends/comps) el 25/12/2026, parche 19.2b.\n"
    "// pos: casillero 0-27 (fila 0 = adelante). st: stats de la comp. us: por campeón (uso, estrellas, ítems [clave, % uso, Δ posición, grupo]).\n"
    "window.OPGG = " + json.dumps({"comps": comps, "celda": celda}, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(comps), "comps;", len(nuevos), "con stats;", len(viejos), "viejas sin stats")
print("ítems no estándar:", collections.Counter(i[0] for c in comps for u in c.get("us", {}).values() for i in u["it"] if not i[0][0].isupper() or "_" in i[0]).most_common(15))
