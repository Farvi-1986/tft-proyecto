// Compara dos opgg.js (viejo y nuevo) y escribe un JSON con los cambios de comps y builds,
// para la pestaña "Updates" de Ajustes.  Uso: node comparar_meta.cjs viejo/opgg.js ui/opgg.js salida.json
const fs = require("fs");
const leer = f => { const w = {}; new Function("window", fs.readFileSync(f, "utf8"))(w); return w.OPGG.comps; };
const [, , fv, fn, fo] = process.argv;
const V = leer(fv), N = leer(fn);
const porNombre = L => Object.fromEntries(L.map(c => [c.name, c]));
const v = porNombre(V), n = porNombre(N);
const out = { nuevas: [], salen: [], tier: [], unidades: [], builds: [] };
for (const c of N) if (!v[c.name]) out.nuevas.push([c.name, c.tier]);
for (const c of V) if (!n[c.name]) out.salen.push([c.name, c.tier]);
const visto = new Set();
for (const c of N) { if (visto.has(c.name)) continue; visto.add(c.name);
  const o = v[c.name]; if (!o) continue;
  if (o.tier !== c.tier) out.tier.push([c.name, o.tier, c.tier]);
  const ent = c.units.filter(u => !o.units.includes(u)), sal = o.units.filter(u => !c.units.includes(u));
  if (ent.length || sal.length) out.unidades.push([c.name, ent, sal]);
  for (const [k, it] of Object.entries(c.items || {})) {
    const a = (o.items || {})[k]; if (!a) continue;
    if ([...a].sort().join() !== [...it].sort().join()) out.builds.push([c.name, k, a, it]);
  }
}
fs.writeFileSync(fo, JSON.stringify(out, null, 1));
console.log(`nuevas ${out.nuevas.length}, salen ${out.salen.length}, tier ${out.tier.length}, unidades ${out.unidades.length}, builds ${out.builds.length}`);
