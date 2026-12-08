import re, unicodedata, urllib.request, os
nombres = ["8-Bit","Hitmaker","Beach Pop","Swiftstriker","Renegade","Frontman","Choreographer","Encore","Juggernaut","Arcanist","Beat Master","R&B","Boy Band","Classical","Slayer","Bodyguard","Trickshot","Composer","Prodigy","Country","Disco","EDM","Emo","Freestyle","True Damage","Goth","Gu Feng","Windblessed","Heartsteel","Manager","Producer","Collab","Hype Man","Hyperpop","Illbeats","Indie","Ionic Spark","Melodic Heart","Jazz","K/DA","Mariachi","One Monster Band","Pentakill","Rock","Record Mogul","Rising Star","Superstar","Synthwave","Tango"]
alias = {"Bodyguard":["Guardaespaldas"],"Trickshot":["Tirotruco"],"Swiftstriker":["Atacante Veloz"],"Juggernaut":["Coloso"],"Arcanist":["Arcanista","Arcanólogo"],
 "Beach Pop":["Pop Playero"],"Frontman":["Vocalista"],"Slayer":["Fulminador","Verdugo"],"Prodigy":["Prodigio"],"Classical":["Sinfonía","Clásica"],"Renegade":["Renegado"],
 "Hitmaker":["Hitazos"],"Choreographer":["Coreografía","Coreógrafo"],"Manager":["Representante"],"Goth":["Gótico"],"Beat Master":["Maestro del Ritmo"],
 "Melodic Heart":["Corazón Melódico"],"Record Mogul":["Magnate Discográfico"],"Rising Star":["Estrella en Ascenso"],"Superstar":["Superestrella"],
 "Producer":["Productor"],"Composer":["Compositor"],"Boy Band":["Banda de Chicos"],"Hype Man":["Animador"],"Windblessed":["Bendecido por el Viento"],"Country":["Country"]}
key = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s).lower())
slug = lambda s: {"R&B": "rnb", "K/DA": "kda"}.get(s) or re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
n = 0
for nm in nombres:
    url = f"https://cdn.mobalytics.gg/assets/common/icons/tft-synergies-set19/24-{slug(nm)}.svg"
    data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20).read()
    assert data.lstrip().startswith(b"<svg"), nm
    for k in {key(x) for x in [nm] + alias.get(nm, [])}:
        open(f"ui/rasgos/{k}.svg", "wb").write(data); n += 1
print(n, "archivos")
