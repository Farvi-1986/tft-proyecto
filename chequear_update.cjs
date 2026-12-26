// Chequeo de cada UPDATEA (26/12): compara TODO lo que se actualiza contra la versión anterior (el respaldo) y avisa si algo
// se achicó o se perdió. Nació porque OP.GG cambió su página y los ítems por campeón de las 52 comps se perdieron sin que
// ningún chequeo lo notara (Jinx en Jazz Jinx: "0 partidas" y solo un emblema).
// Uso: node chequear_update.cjs respaldo/meta_<dd-mm>
// Sale con código 1 si hay alguna ALERTA (bajó más de 20 % o quedó en 0 algo que antes tenía datos).
const fs = require("fs"), path = require("path");
const dir = process.argv[2];
if (!dir) { console.log("Uso: node chequear_update.cjs respaldo/meta_<dd-mm>"); process.exit(2); }
const cargar = f => { if (!fs.existsSync(f)) return null; global.window = {}; eval(fs.readFileSync(f, "utf8")); return window; };
const normal = it => (it || []).filter(i => i[0] && !/Emblem|Artifact|Tactician/.test(i[0]));
const medir = {
  "opgg.js": w => { const cs = w?.OPGG?.comps || []; const us = cs.flatMap(c => Object.values(c.us || {}));
    return { comps: cs.length, "comps con stats (pos/top4)": cs.filter(c => c.hero || c.st?.avg).length,
      "campeones con ítems en su comp": us.filter(u => normal(u.it).length >= 3).length,
      "campeones con cantidad de partidas": us.filter(u => u.n > 0).length,
      "  …de esos, bajados HOY (no rescatados)": us.filter(u => normal(u.it).length >= 3 && !u.viejo).length,
      "posiciones en el tablero": cs.reduce((a, c) => a + Object.keys(c.pos || {}).length, 0),
      "builds de 3 ítems (tablero final)": cs.reduce((a, c) => a + Object.values(c.items || {}).filter(x => x.length >= 3).length, 0),
      "carries marcados": cs.reduce((a, c) => a + (c.carries || []).length, 0) }; },
  "progresion.js": w => { const cs = w?.PROG?.comps || []; const ps = cs.flatMap(c => c.p || []);
    return { comps: cs.length, progresiones: ps.length, "tableros por nivel": ps.reduce((a, p) => a + Object.keys(p.b || p.lv || {}).length, 0),
      "notas por nivel": ps.reduce((a, p) => a + Object.keys(p.no || {}).length, 0) }; },
  "campeones.js": w => { const c = Object.values(w?.CAMP?.c || {});
    return { campeones: c.length, "con builds": c.filter(x => x.b?.length).length, "con ítems": c.filter(x => x.it?.length >= 5).length,
      "con stats": c.filter(x => x.avg).length }; },
  "comps.js": w => { const cs = w?.COMPS || [];
    // las que tienen par en OP.GG (og) toman unidades / carries / ítems de opgg.js en la app: acá cuentan como completas
    return { comps: cs.length, "con unidades": cs.filter(c => c.og || c.units?.length).length, "con carries": cs.filter(c => c.og || c.carries?.length).length,
      "con par en OP.GG": cs.filter(c => c.og).length, "con varias páginas (srcs ≥ 2)": cs.filter(c => (c.srcs || []).length >= 2).length }; },
};
let alertas = 0;
const fila = (que, a, b) => { const mal = a > 0 && (b === 0 || b < a * 0.8);
  if (mal) alertas++;
  console.log(`${mal ? "ALERTA " : "   ok  "} ${que.padEnd(48)} ${String(a).padStart(6)} → ${String(b).padStart(6)}`); };
for (const [f, m] of Object.entries(medir)) {
  const viejo = cargar(path.join(dir, f)), nuevo = cargar(path.join("ui", f));
  console.log(`\n${f}${viejo ? "" : "  (no hay respaldo: solo lo nuevo)"}`);
  const a = viejo ? m(viejo) : {}, b = m(nuevo);
  for (const k of Object.keys(b)) fila(k, a[k] ?? 0, b[k]);
}
console.log("\nfuentes (comps leídas de cada página)");
for (const f of ["metatft.txt", "seemeta.txt", "emblemcomp.txt"]) {
  const n = p => fs.existsSync(p) ? fs.readFileSync(p, "utf8").split(/\r?\n/).filter(Boolean).length : 0;
  fila(f, n(path.join(dir, f)), n(path.join("data/fuentes", f)));
}
console.log(alertas ? `\n${alertas} ALERTA(S): algo se achicó o se perdió. NO dar la update por buena: ver qué cambió en la página y arreglarlo (o rescatar lo anterior).`
  : "\nTodo igual o mejor que la versión anterior.");
process.exit(alertas ? 1 : 0);
