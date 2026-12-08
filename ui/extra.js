// Datos extra para ítems, tablero, comps por sinergias y guías (Set 19, parche 19.1b, juntado el 4/12/2026).
// Fuentes: tft.ninja, tftacademy.com, op.gg, bunnymuffins.lol. Íconos de objetos: Data Dragon (Riot).
// Las recetas son las estándar de TFT: si Riot cambió alguna en este set, corregila acá.
window.EXTRA = {
  // componentes (se combinan) y objetos completos: clave -> [inglés, español]
  comp: ["BF", "Bow", "Rod", "Tear", "Vest", "Cloak", "Belt", "Gloves", "Spatula", "Pan"],
  nombres: {
    BF: ["B.F. Sword", "Espadón"], Bow: ["Recurve Bow", "Arco Recurvado"], Rod: ["Needlessly Large Rod", "Vara Innecesariamente Grande"],
    Tear: ["Tear of the Goddess", "Lágrima de la Diosa"], Vest: ["Chain Vest", "Cota de Malla"], Cloak: ["Negatron Cloak", "Capa de Negatrones"],
    Belt: ["Giant's Belt", "Cinturón de Gigante"], Gloves: ["Sparring Gloves", "Guantes de Combate"], Spatula: ["Spatula", "Espátula"], Pan: ["Frying Pan", "Sartén"],
    IE: ["Infinity Edge", "Filo del Infinito"], Kraken: ["Kraken's Fury", "Furia del Kraken"], Flail: ["Striker's Flail", "Mangual del Guerrero"],
    Steadfast: ["Steadfast Heart", "Espíritu Firme"], Visage: ["Spirit Visage", "Apariencia Espiritual"], Evenshroud: ["Evenshroud", "Manto del Ocaso"],
    Void: ["Void Staff", "Báculo del Vacío"], Guinsoo: ["Guinsoo's Rageblade", "Espadafuria de Guinsoo"], JG: ["Jeweled Gauntlet", "Guantelete Deslumbrante"],
    Gargoyle: ["Gargoyle Stoneplate", "Armadura Pétrea"], Warmog: ["Warmog's Armor", "Armadura de Warmog"], Shojin: ["Spear of Shojin", "Lanza de Shojin"],
    Nashor: ["Nashor's Tooth", "Diente de Nashor"], Titan: ["Titan's Resolve", "Valor del Titán"], LW: ["Last Whisper", "Último Suspiro"],
    RedBuff: ["Red Buff", "Mejora Roja"], HoJ: ["Hand of Justice", "Mano de la Justicia"], Vow: ["Protector's Vow", "Juramento del Protector"],
    Adaptive: ["Adaptive Helm", "Yelmo Adaptable"], Crownguard: ["Crownguard", "Guardia de la Corona"], Ionic: ["Ionic Spark", "Chispa Iónica"],
    Morello: ["Morellonomicon", "Morellonomicón"], Archangel: ["Archangel's Staff", "Báculo del Arcángel"], Deathcap: ["Rabadon's Deathcap", "Sombrero Mortífero de Rabadon"],
    BlueBuff: ["Blue Buff", "Mejora Azul"], Bramble: ["Bramble Vest", "Vesta Espinosa"], Sunfire: ["Sunfire Cape", "Capa de Fuego Solar"],
    DClaw: ["Dragon's Claw", "Garra de Dragón"], QSS: ["Quicksilver", "Capa Mercurial"], Thief: ["Thief's Gloves", "Guantes de Ladrón"],
    Deathblade: ["Deathblade", "Filo de la Muerte"], GS: ["Giant Slayer", "Verdugo de Gigantes"], Gunblade: ["Hextech Gunblade", "Sablepistola Hextech"],
    EoN: ["Edge of Night", "Filo de la Noche"], BT: ["Bloodthirster", "La Sanguinaria"], Sterak: ["Sterak's Gage", "Guantelete de Sterak"],
    // emblemas (Espátula / Sartén + componente) y los de estratega (Set 19, mobalytics.gg/tft/items/recipes, 6/12/2026)
    EmBeachPop: ["Beach Pop Emblem", "Emblema de Pop Playero"], EmClassical: ["Classical Emblem", "Emblema de Sinfonía"], EmHeartsteel: ["Heartsteel Emblem", "Emblema de Heartsteel"],
    EmIllbeats: ["Illbeats Emblem", "Emblema de Illbeats"], EmIonicSpark: ["Ionic Spark Emblem", "Emblema de Ionic Spark"], EmKDA: ["K/DA Emblem", "Emblema de K/DA"],
    EmPentakill: ["Pentakill Emblem", "Emblema de Pentakill"], EmRock: ["Rock Emblem", "Emblema de Rock"], EmArcanist: ["Arcanist Emblem", "Emblema de Arcanista"],
    EmBodyguard: ["Bodyguard Emblem", "Emblema de Guardaespaldas"], EmFrontman: ["Frontman Emblem", "Emblema de Vocalista"], EmHitmaker: ["Hitmaker Emblem", "Emblema de Hitmaker"],
    EmProdigy: ["Prodigy Emblem", "Emblema de Prodigio"], EmRenegade: ["Renegade Emblem", "Emblema de Renegado"], EmSlayer: ["Slayer Emblem", "Emblema de Fulminador"],
    EmSwiftstriker: ["Swiftstriker Emblem", "Emblema de Atacante Veloz"],
    TactCape: ["Tactician's Cape", "Capa del Estratega"], TactCrown: ["Tactician's Crown", "Corona del Estratega"], TactShield: ["Tactician's Shield", "Escudo del Estratega"],
  },
  // recetas estándar: objeto -> [componente, componente]
  receta: {
    Deathblade: ["BF", "BF"], GS: ["BF", "Bow"], Gunblade: ["BF", "Rod"], Shojin: ["BF", "Tear"], EoN: ["BF", "Vest"], BT: ["BF", "Cloak"], Sterak: ["BF", "Belt"], IE: ["BF", "Gloves"],
    RedBuff: ["Bow", "Bow"], Guinsoo: ["Bow", "Rod"], Void: ["Bow", "Tear"], Titan: ["Bow", "Vest"], Kraken: ["Bow", "Cloak"], Nashor: ["Bow", "Belt"], LW: ["Bow", "Gloves"],
    Deathcap: ["Rod", "Rod"], Archangel: ["Rod", "Tear"], Crownguard: ["Rod", "Vest"], Ionic: ["Rod", "Cloak"], Morello: ["Rod", "Belt"], JG: ["Rod", "Gloves"],
    BlueBuff: ["Tear", "Tear"], Vow: ["Tear", "Vest"], Adaptive: ["Tear", "Cloak"], Visage: ["Tear", "Belt"], HoJ: ["Tear", "Gloves"],
    Bramble: ["Vest", "Vest"], Gargoyle: ["Vest", "Cloak"], Sunfire: ["Vest", "Belt"], Steadfast: ["Vest", "Gloves"],
    DClaw: ["Cloak", "Cloak"], Evenshroud: ["Cloak", "Belt"], QSS: ["Cloak", "Gloves"],
    Warmog: ["Belt", "Belt"], Flail: ["Belt", "Gloves"], Thief: ["Gloves", "Gloves"],
    EmBeachPop: ["Spatula", "Tear"], EmClassical: ["Spatula", "Bow"], EmHeartsteel: ["Spatula", "Vest"], EmIllbeats: ["Spatula", "Belt"],
    EmIonicSpark: ["Spatula", "Cloak"], EmKDA: ["Spatula", "Rod"], EmPentakill: ["Spatula", "BF"], EmRock: ["Spatula", "Gloves"],
    EmArcanist: ["Pan", "Rod"], EmBodyguard: ["Pan", "Vest"], EmFrontman: ["Pan", "Belt"], EmHitmaker: ["Pan", "BF"],
    EmProdigy: ["Pan", "Tear"], EmRenegade: ["Pan", "Gloves"], EmSlayer: ["Pan", "Cloak"], EmSwiftstriker: ["Pan", "Bow"],
    TactCape: ["Spatula", "Pan"], TactCrown: ["Spatula", "Spatula"], TactShield: ["Pan", "Pan"],
  },
  // emblema -> sinergia que da (nombre en inglés; la app la busca también por su nombre en español)
  emblema: { EmBeachPop: "Beach Pop", EmClassical: "Classical", EmHeartsteel: "Heartsteel", EmIllbeats: "Illbeats", EmIonicSpark: "Ionic Spark",
    EmKDA: "K/DA", EmPentakill: "Pentakill", EmRock: "Rock", EmArcanist: "Arcanist", EmBodyguard: "Bodyguard", EmFrontman: "Frontman",
    EmHitmaker: "Hitmaker", EmProdigy: "Prodigy", EmRenegade: "Renegade", EmSlayer: "Slayer", EmSwiftstriker: "Swiftstriker" },
  estratega: ["TactCape", "TactCrown", "TactShield"],
  // tipo de objeto (para ubicar en el tablero: tanques adelante, carries atrás)
  tanque: ["Gargoyle", "Warmog", "Visage", "Crownguard", "Bramble", "Sunfire", "DClaw", "Evenshroud", "Steadfast", "Vow", "Adaptive"],

  // ítems recomendados por campeón (de las guías de las comps; en orden de importancia)
  items: {
    "Ahri": ["JG", "Shojin", "Deathcap"], "Alune": ["Morello", "Shojin", "JG"], "Garen": ["Gargoyle", "Sterak", "Warmog"],
    "Sona": ["Adaptive", "BlueBuff", "JG"], "Rakan": ["Morello", "Void", "Vow"], "Leona": ["Warmog", "Crownguard", "Gargoyle"],
    "Vayne": ["Guinsoo", "Kraken", "LW"], "Graves": ["Sterak", "HoJ", "LW"], "Zac": ["Gargoyle", "Crownguard", "Warmog"],
    "Zeri": ["Shojin", "IE", "LW"], "Vi": ["Sterak", "BT", "Titan"], "Dr. Mundo": ["Warmog", "DClaw", "Gargoyle"],
    "Nunu & Willump": ["Morello", "Ionic", "Adaptive"], "Smeech": ["Sterak", "BT", "Titan"], "Mel": ["Void", "Morello", "Shojin"],
    "Kobuko": ["Gargoyle", "Warmog", "Visage"], "Teemo": ["JG", "Shojin", "Guinsoo"], "Tristana": ["IE", "Deathblade", "Guinsoo"],
    "Yuumi": ["BlueBuff", "JG", "Deathcap"], "Seraphine": ["Void", "Morello", "Shojin"], "Gragas": ["Gargoyle", "Warmog", "Visage"],
    "Neeko": ["JG", "Shojin", "Flail"], "Akali": ["EoN", "HoJ", "BT"], "Ziggs": ["Guinsoo", "JG", "Flail"],
    "Renata Glasc": ["Archangel", "Gunblade", "BlueBuff"], "Jax": ["Titan", "BT", "Shojin"], "Nasus": ["Sunfire", "Warmog", "Ionic"],
    "Renekton": ["Sterak", "IE", "HoJ"], "Ashe": ["Guinsoo", "LW", "RedBuff"], "Taliyah": ["JG", "Shojin", "Deathcap"],
    "Jhin": ["IE", "LW", "Deathblade"], "Thresh": ["Gargoyle", "Visage", "Crownguard"], "Vladimir": ["Morello", "BlueBuff", "Adaptive"],
    "Viego": ["IE", "HoJ", "EoN"], "Briar": ["Titan", "BT", "Sterak"], "Amumu": ["Gargoyle", "Warmog", "Evenshroud"],
    "Yone": ["Titan", "LW", "BT"], "Jinx": ["Guinsoo", "IE", "LW"], "Shyvana": ["Gargoyle", "Warmog", "Crownguard"],
  },

  // sinergias que van adelante / atrás (por nombre en inglés o español)
  adelante: ["Bodyguard", "Guardaespaldas", "Juggernaut", "Coloso", "Frontman", "Vocalista"],
  atras: ["Trickshot", "Tirotruco", "Arcanist", "Arcanista"],

  // cortes de cada sinergia (tft.ninja, parche 19.1). Clave = nombre en inglés.
  cortes: {
    "Arcanist": [2, 4, 6], "Beach Pop": [3, 5, 7], "Bodyguard": [2, 4, 6], "Choreographer": [2, 3, 4, 5], "Classical": [2, 4, 6],
    "EDM": [2], "Encore": [2, 4], "Frontman": [2, 4, 6], "Gu Feng": [2, 3, 4], "Heartsteel": [1, 3, 5, 7], "Hitmaker": [2, 4],
    "Hyperpop": [2, 3, 4, 5], "Illbeats": [2, 3, 4], "Ionic Spark": [3, 5, 7, 10], "Jazz": [2, 3, 4], "Juggernaut": [2, 4, 6],
    "K/DA": [3, 5, 7], "Manager": [2, 3, 4], "Pentakill": [3, 5, 7], "Prodigy": [2, 3, 4, 5], "R&B": [1, 2], "Renegade": [2, 3, 4, 5],
    "Rock": [3, 4, 5, 7], "Slayer": [2, 4, 6], "Swiftstriker": [2, 3, 4, 5], "Trickshot": [2, 3, 4], "True Damage": [3, 5, 7], "Collab": [3, 5],
  },

  // probabilidades de la tienda por nivel (1/2/3/4/5 de costo, en %)
  odds: { 7: [16, 30, 43, 10, 1], 8: [15, 20, 32, 30, 3], 9: [10, 17, 25, 33, 15], 10: [5, 10, 20, 40, 25] },

  // guías genéricas según el plan de la comp
  guias: {
    reroll: { titulo: "Reroll (subir a 3★ los baratos)", pasos: [
      ["Etapa 2", "Armá lo más fuerte que tengas y juntá pares de tus carries. Nivel 4 en 2-1 si venís ganando."],
      ["Economía", "No rolees: llegá a 50 de oro (interés máximo, +5 por ronda). Guardá las copias de tus carries en la banca."],
      ["Cuándo rolear", "Comps de 1 costo: rolea en 3-1 quedándote en nivel 5. De 2 costo: nivel 6 en 3-2 y rolea. De 3 costo: nivel 7 en 3-5 o 4-1 y rolea."],
      ["Cómo rolear", "Rolea solo lo que esté arriba de 50 de oro hasta tener los 3★; si perdés mucha vida, bajá más."],
      ["Después", "Con los 3★ listos, volvé a juntar oro y subí a 8 para cerrar la comp con unidades de 4."],
    ]},
    fast8: { titulo: "Nivel 8 rápido (rolear por unidades de 4)", pasos: [
      ["Etapa 2", "Lo más fuerte que tengas, buscá racha. Nivel 4 en 2-1 y 5 en 2-5. Armá los primeros ítems."],
      ["Etapa 3", "Nivel 6 en 3-2 y 7 en 3-5. No rolees: juntá 50 de oro."],
      ["4-1 / 4-2", "Subí a 8 y rolea (bajá hasta 10–20 de oro) buscando las de 4 de la comp a 2★."],
      ["Etapa 5", "Juntá oro de nuevo y subí a 9 en 5-1/5-2 si podés, para meter un 5 costo."],
    ]},
    fast9: { titulo: "Nivel 9 rápido (muchas de 4 y 5)", pasos: [
      ["Etapa 2", "El tablero más fuerte posible y buscá racha (ganando o perdiendo). Usá todos los componentes."],
      ["Etapa 3", "Seguí la racha. Nivel 6 en 3-1 y 7 en 3-5 solo si te mantiene fuerte. No rolees."],
      ["Etapa 4", "Subí a 8 en 4-2 sin rolear mucho. Si hace falta, sacrificá vida para juntar oro."],
      ["5-1 / 5-2", "Subí a 9 con 70+ de oro y rolea por las de 4 y 5 (en 9: 33% de 4 y 15% de 5 por casillero)."],
      ["Final", "Con oro de sobra, nivel 10 (40% de 4, 25% de 5) para los 5 costo a 2★."],
    ]},
  },
  // nivel al que conviene estar en cada ronda si venís bien
  niveles: [["2-1", 4], ["2-5", 5], ["3-2", 6], ["3-5", 7], ["4-2", 8], ["5-2", 9]],

  // guías propias de algunas comps (se suman a la genérica)
  guiaComp: {
    "HEARTSTEEL Ahri/Alune": ["Arrancá con AP: Lillia, Neeko, Gragas, Ekko.", "Etapa 3: sumá Arcanistas.", "Etapa 4: nivel 8 y rolea por Ahri 2★, Alune 2★ y un tanque 2★. Después 9 para Dr. Mundo."],
    "Choreographer Ahri & Alune": ["Arrancá con AP: Lillia, Neeko, Gragas, Ekko.", "Etapa 4: nivel 8 y rolea por Ahri 2★ y un tanque 2★."],
    "Tirodiestro Vayne": ["Arrancá con Olaf, Taric y Gnar.", "Subí a 7 temprano para desbloquear a Vayne y después subí y rolea."],
    "Trickshot Vayne": ["Arrancá con Olaf, Taric y Gnar.", "Subí a 7 temprano para desbloquear a Vayne y después subí y rolea."],
    "Jazz Jinx": ["Etapa 2: armá los ítems de Jinx y Yuumi.", "Nivel 7 entre 3-2 y 3-5 para desbloquear a Jinx.", "4-2: nivel 8 y rolea. Etapa 5: 9 para Smeech."],
  },
};

// comps de nivel 9 (fast 9), de tftacademy y bunnymuffins
window.COMPS.push(
  { name: "Goth Baddie Zeri (nivel 9)", tier: "A", diff: "Difícil", plan: "Nivel 9 rápido", nivel9: true,
    units: ["Zeri", "Dr. Mundo", "Nunu & Willump", "Vi", "Jax", "Bardo", "Galio", "Leona", "Smeech"], carries: ["Zeri", "Dr. Mundo", "Nunu & Willump"],
    guia: ["Etapa 2: el tablero más fuerte y racha; poné los componentes de espada en Zeri.", "Etapa 4: guardá a Sett y Gragas: hacen falta para desbloquear a Smeech.", "Smeech se desbloquea en nivel 9 (Gragas + una unidad Heartsteel o R&B)."],
    src: "TFTAcademy" },
  { name: "Jazz Ahri (nivel 9)", tier: "S", diff: "Media", plan: "Nivel 9", nivel9: true,
    units: ["Ahri", "Mel", "Leona", "Ziggs", "Zoe", "Karthus", "Nunu & Willump", "Smeech", "Viego"], carries: ["Ahri", "Mel", "Leona"],
    guia: ["Etapa 1-2: arrancá con AP y cuidá la vida.", "Etapa 3: nivel 7; Alune ayuda a estabilizar.", "Etapa 4: subí y rolea por las de 4 a 2★ en nivel 8.", "Etapa 5: 9 para Smeech y Viego (en 8 va Lucian o Bardo en lugar de Viego)."],
    src: "BunnyMuffins" },
  { name: "Jazz Jinx (nivel 9)", tier: "A", diff: "Media", plan: "Nivel 9", nivel9: true,
    units: ["Jinx", "Yuumi", "Mel", "Shyvana", "Smeech", "Yunara", "Ziggs", "Lucian", "Galio"], carries: ["Jinx", "Yuumi", "Shyvana"],
    guia: ["Etapa 2: armá los ítems de Jinx y Yuumi.", "Nivel 7 entre 3-2 y 3-5: Jinx se desbloquea con un campeón Hitmaker o Ionic Spark con 3 ítems.", "4-2: nivel 8 y rolea. Etapa 5: 9 para Smeech."],
    src: "BunnyMuffins" },
);
