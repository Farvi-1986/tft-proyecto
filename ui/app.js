{
// =====================================================================
//  TFT Comp Helper · ventana
//  Recibe del programa (Python): onDatos, onTienda, onCompra, onSinergias, onEstado
// =====================================================================
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const key = n => String(n).normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
const TIER = { OP: 0, "S+": 0, S: 1, A: 2, B: 3, C: 4, D: 5, T: 6 };
const TIER_COL = { OP: "var(--op)", S: "var(--s)", A: "#2a8cf0", B: "#22b14c", C: "#9aa0ab", D: "#6b7080", T: "#3a3f4d" };

// ---------------- datos del juego ----------------
let D = window.DATOS, NAMES = {};
function indexar() {
  NAMES = {};
  for (const n of Object.keys(D.champs)) NAMES[key(n)] = n;
  for (const [k, v] of Object.entries(D.alias || {})) if (D.champs[v]) NAMES[key(k)] ??= v;
}
indexar();
const pretty = n => NAMES[key(n)] || n;
const info = n => D.champs[pretty(n)] || { c: 1, t: [] };
const cost = n => info(n).c;
const traitsOf = n => info(n).t || [];

// ---------------- estado ----------------
// copias por campeón: 1 = 1★, 3 = 2★, 9 = 3★
const S = {
  copies: {}, shop: [null, null, null, null, null], lastShop: 0, estado: "",
  syn: null,          // {sinergia: cantidad} leído del panel (null = sin calibrar)
  board: new Set(),   // quiénes están en el tablero (deducido de las sinergias)
  detected: new Set(),// agregados solos (ej. la unidad gratis del inicio)
  filtro: "todas", ver: 10, fuente: "", fc: { tier: null, dif: null, niv: null },
};
const stars = c => (c >= 9 ? 3 : c >= 3 ? 2 : 1);
const COPIAS = { 1: 1, 2: 3, 3: 9 };
// copias -> unidades sueltas, de la mejor a la peor: 7 copias = [2★, 2★, 1★]
const unidades = n => { let c = S.copies[n] || 0; const u = []; for (const st of [3, 2, 1]) while (c >= COPIAS[st]) { u.push(st); c -= COPIAS[st]; } return u; };
const owned = () => Object.keys(S.copies).filter(n => S.copies[n] > 0);

// ---------------- fichas ----------------
const mono = n => { const w = pretty(n).replace(/[^A-Za-z ]/g, " ").trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).replace(/^./, c => c.toUpperCase()); };
let ICV = 0; // sube cuando el programa termina de bajar íconos (para volver a pedirlos)
const icono = n => info(n).i || `iconos/${key(pretty(n))}.png${ICV ? `?v=${ICV}` : ""}`;
// ícono de una sinergia: recortado del panel del juego la primera vez que aparece (ui/rasgos/)
// (los que no existen se recuerdan, para no pedirlos de nuevo en cada dibujo)
window.RI_MAL = new Set();
// primero el ícono de Mobalytics (ui/rasgos/<clave>.svg, blanco); si no está, el recortado del juego (.png)
const iconoRasgo = t => {
  const svg = `rasgos/${key(t)}.svg`, png = D.traitIconos?.[t] || `rasgos/${key(t)}.png${ICV ? `?v=${ICV}` : ""}`;
  const s = !RI_MAL.has(svg) ? svg : !RI_MAL.has(png) ? png : "";
  return s ? `<img class="ri" src="${esc(s)}" alt="" onerror="RI_MAL.add(this.getAttribute('src'));if(this.src.endsWith('.svg')&&!RI_MAL.has('${esc(png)}'))this.src='${esc(png)}';else this.remove()">` : ""; };
function tile(n, o = {}) {
  const inf = info(n), ul = inf.u;
  const tit = `${pretty(n)} · ${cost(n)} de oro · ${traitsOf(n).join(", ")}${ul ? ` · DESBLOQUEABLE: ${ul}` : ""}`;
  // o.big: ficha grande con los rasgos abajo (tablero, banca, tienda)
  const rasgos = o.big ? `<span class="tr">${traitsOf(n).map(t => `<i class="${(inf.x || []).includes(t) ? "xt" : ""}">${iconoRasgo(t)}${esc(t)}</i>`).join("")}</span>` : "";
  return `<div class="t ${o.big ? "g " : ""}${ul ? "ul " : ""}${o.cls || ""}" ${o.attr || ""} style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}">
    ${o.stars ? `<span class="st">${"★".repeat(o.stars)}</span>` : ""}
    <div class="p">${esc(mono(n))}<img src="${esc(icono(n))}" alt="" loading="lazy" onerror="this.remove()"></div>
    ${o.k ? `<span class="k">${o.k}</span>` : ""}${o.mk ? `<span class="mks">${o.mk.map(m => `<i class="mk ${m}">${{ fijo: "✓", tmp: "−", nvo: "+" }[m]}</i>`).join("")}</span>` : ""}${o.lock ? `<span class="lk"></span>` : ul ? `<span class="lk u"></span>` : ""}
    ${o.cnt ? `<span class="cnt">${o.cnt}</span>` : `<span class="ok"></span>`}
    <span class="n">${esc(pretty(n))}</span>${rasgos}</div>`;
}

// ---------------- tablero: deducido del panel de sinergias ----------------
// El panel solo cuenta unidades del TABLERO. Buscamos qué combinación de lo que
// tenés explica esas sinergias; si sobra algo (ej. la unidad gratis de la 1-1),
// buscamos qué campeón lo explica y lo agregamos solo.
function contar(units) {
  const c = {};
  for (const u of units) for (const t of traitsOf(u)) c[t] = (c[t] || 0) + 1;
  return c;
}
function inferirTablero(T0) {
  const tk = new Set(Object.keys(T0));
  // "+1" abajo del panel (9/12): hay sinergias inactivas que no se ven. Cada una es un comodín "__oc": un campeón con
  // UNA sinergia que no está en el panel puede estar igual (antes Annie, con Ionic Spark sin leer, nunca entraba)
  const oc = S.ocultas || 0, T = oc ? { ...T0, __oc: oc } : T0;
  // "Collab" cambia de campeones cada partida y el panel a veces no la muestra: si no está, no descarta a nadie
  // (antes Gnar con Collab no entraba nunca al tablero: 8/12, el usuario vio que no tomaba lo que ponía)
  const trs0 = n => traitsOf(n).filter(t => t !== "Collab" || tk.has("Collab"));
  const trs = n => { const ts = trs0(n).map(t => tk.has(t) ? t : "__oc"); return ts.filter(t => t === "__oc").length > 1 ? ["__no"] : ts; };
  const contar = us => { const c = {}; for (const u of us) for (const t of trs(u)) c[t] = (c[t] || 0) + 1; return c; };
  const cand = owned().filter(u => trs(u).length && trs(u).every(t => T[t] > 0)).slice(0, 14);
  let best = [], bestScore = -1;
  // Campeones con las MISMAS sinergias (Kayn y Yone: Heartsteel + Fulminador) dan el mismo panel: no hay forma de
  // saber cuál está en el tablero. Desempate: el que elegiste vos ("Es X") > el más fuerte (estrellas, costo) > el que ya estaba.
  const pref = new Set(Object.values(S.gemelo || {})), antesB = new Set(S.board);
  const peso = n => (pref.has(n) ? 200 : 0) + (unidades(n)[0] || 1) * 10 + cost(n) + (antesB.has(n) ? 1 : 0);
  for (let m = 0; m < 1 << cand.length; m++) {
    const sub = cand.filter((_, i) => m & (1 << i));
    const c = contar(sub);
    if (Object.entries(c).some(([t, v]) => v > (T[t] || 0))) continue;
    const sc = Object.entries(c).reduce((a, [t, v]) => a + (t === "__oc" ? 0 : v), 0) * 10 + sub.length + sub.reduce((a, n) => a + peso(n), 0) / 4000;
    if (sc > bestScore) { bestScore = sc; best = sub; }
  }
  const used = contar(best), R = {};
  for (const [t, v] of Object.entries(T)) if (v - (used[t] || 0) > 0) R[t] = v - (used[t] || 0);
  // K/DA cuenta ESTRELLAS ("2★/3★"), no campeones: con Neeko 2★ el panel dice 2 y no falta nadie. Si ya hay uno en el
  // tablero no se buscan más para "explicarla" (10/12: metía a Gragas en lugar de Ekko)
  for (const t of Object.keys(R)) if (/^k\/?da$/i.test(t) && used[t]) delete R[t];
  // Lo que sobra lo explican unidades que no compraste en la tienda (la gratis de la 1-1, aumentos que dan
  // campeones, carrusel, orbes). Buscamos las que expliquen lo MÁS posible del resto, aunque no cierre exacto
  // (ej. "Collab" cambia de campeones cada partida y puede quedar sin explicar).
  let extra = [];
  if (Object.keys(R).length) {
    const mine = new Set(owned()), antes = new Set(S.detected);
    // sin desbloqueables, salvo que ya estén desbloqueados: los viste en tu tienda, los compraste o ya los había detectado
    // los desbloqueables también: un aumento te los puede dar aunque no estén libres (10/12, Renata = Coreografía + Sinfonía).
    // Van al final y solo entran si explican MÁS que los libres (en empate gana el libre)
    const libre = n => !info(n).u || antes.has(n) || S.vistos?.has(n) || S.compraT?.[n];
    const pool = Object.keys(D.champs).filter(n => !mine.has(n) && !S.veto?.has(n) && trs(n).length && trs(n).every(t => R[t] > 0))
      .sort((a, b) => libre(b) - libre(a) || antes.has(b) - antes.has(a) || trs(b).length - trs(a).length || cost(a) - cost(b));
    const total = Object.entries(R).reduce((a, [t, v]) => a + (t === "__oc" ? 0 : v), 0), maxU = Math.max(0, 10 - best.length);
    const rem = { ...R }, combo = [];
    let mejor = { pts: 0, combo: [], ant: 0, sc: 0 }, pasos = 0;
    // explicado (más) > unidades (menos) > ya detectadas antes (más: no cambia a cada rato) > más baratas
    // un desbloqueable cuenta como 2 unidades: con lo mismo explicado, ganan los libres
    const largo = l => l.length + l.filter(n => !libre(n)).length;
    const mejorQue = (pts, ant, sc) => { const a = largo(combo), b = largo(mejor.combo); return pts > mejor.pts || (pts === mejor.pts && (a < b ||
      (a === b && (ant > mejor.ant || (ant === mejor.ant && sc < mejor.sc))))); };
    const probar = (start, pts, ant, sc) => {
      if (++pasos > 300000) return;
      if (pts && mejorQue(pts, ant, sc)) mejor = { pts, combo: combo.slice(), ant, sc };
      if (pts === total || combo.length >= maxU) return;
      if (mejor.pts === total && combo.length + 1 > mejor.combo.length) return; // ya hay una exacta más corta
      for (let i = start; i < pool.length; i++) {
        const n = pool[i], ts = trs(n);
        if (ts.some(t => !(rem[t] > 0))) continue;
        ts.forEach(t => rem[t]--); combo.push(n);
        probar(i + 1, pts + ts.filter(t => t !== "__oc").length, ant + (antes.has(n) ? 1 : 0), sc + cost(n));
        combo.pop(); ts.forEach(t => rem[t]++);
        if (pasos > 300000) return;
      }
    };
    probar(0, 0, 0, 0);
    extra = mejor.combo;
  }
  // las "auto" de recién (menos de 20 s) que ya no hacen falta eran un error de lectura: se sacan
  const ahora = Date.now(); S.detT = S.detT || {};
  for (const x of [...S.detected]) if (!extra.includes(x) && !best.includes(x) && ahora - (S.detT[x] || 0) < 20000 && S.copies[x] === 1) { delete S.copies[x]; S.detected.delete(x); }
  for (const x of extra) { if (!S.copies[x]) { S.copies[x] = 1; S.detT[x] = ahora; } S.detected.add(x); }
  S.board = new Set([...best, ...extra]);
}

// ---------------- comps ----------------
// 21/12: comps.js trae TODAS las comps de las 4 páginas ya fusionadas (juntar_comps.py). Las que están en OP.GG llevan
// "og" (id en opgg.js) y de ahí salen unidades, tier, plan e ítems; las demás traen lo suyo ("its" = ítems por campeón).
let WEB = null;
function compsWeb() {
  if (WEB) return WEB;
  const O = new Map(((window.OPGG && window.OPGG.comps) || []).map(o => [o.id, o])), un = l => [...new Set((l || []).map(pretty))];
  const deOg = o => ({ tier: o.tier || "B", diff: ["", "Fácil", "Media", "Difícil"][o.diff] || "", plan: o.reroll ? `Reroll ${o.level}` : `Nivel ${o.level} rápido`,
    nivel9: o.level >= 9 && !o.reroll, units: un(o.units), carries: un(o.carries).slice(0, 3), og: o, hero: !!o.hero });
  const r = [], vistas = new Set();
  for (const c of window.COMPS || []) {
    const o = c.og && O.get(c.og);
    if (c.og && !o) continue; // opgg.js más nuevo que comps.js: esa ya no está
    if (o) vistas.add(o.id);
    r.push({ ...c, ...(o ? deOg(o) : { units: un(c.units), carries: un(c.carries), og: undefined }), threeStar: un(c.threeStar), locked: un(c.locked), srcs: c.srcs || [c.src], tipo: "web" });
  }
  // por si se actualizó opgg.js sin volver a correr juntar_comps.py
  const igual = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  for (const o of O.values()) if (!vistas.has(o.id)) { const d = deOg(o); if (!r.some(c => key(c.name) === key(o.name) || (c.carries[0] === d.carries[0] && igual(c.units, d.units)))) r.push({ name: o.name, ...d, threeStar: [], locked: [], srcs: ["OP.GG"], tipo: "web" }); }
  return (WEB = r);
}
function compsSinergia(units) {
  const traits = new Set();
  for (const u of units) traitsOf(u).forEach(t => traits.add(t));
  if (S.syn) Object.keys(S.syn).forEach(t => traits.add(t));
  const out = [];
  for (const t of traits) {
    const miembros = Object.keys(D.champs).filter(n => traitsOf(n).includes(t) && !(info(n).x || []).includes(t))
      .sort((a, b) => !!info(a).u - !!info(b).u || cost(a) - cost(b));
    if (miembros.length < 2) continue;
    out.push({ name: t, tier: "T", diff: `${miembros.length} campeones`, plan: "Sinergia", units: miembros.slice(0, 10), carries: [], tipo: "sinergia" });
  }
  return out;
}
function analizar() {
  const mine = owned(), ok = new Set(mine.map(key));
  S.propia = nSel() ? armarPorSinergias(S.elegidos, S.nivel) : null;
  let list = [...(S.propia ? [S.propia] : []), ...compsWeb(), ...(mine.length ? compsSinergia(mine) : [])].map(c => {
    const own = c.units.filter(u => ok.has(key(u)));
    // cuánto encaja: cada unidad 1 + los carries que ya tenés (el principal 1,5, los otros 0,75) + sus copias de más.
    // Así pesa más tener al carry de la comp que unidades de relleno que comparten muchas (Nasus, K'Sante...)
    const cs = (c.carries || []).map(pretty), pts = own.length + own.reduce((a, u) => { const i = cs.indexOf(pretty(u));
      return a + (i < 0 ? 0 : (i === 0 ? 1.5 : .75) + Math.min(2, ((S.copies[pretty(u)] || 1) - 1) / 3)); }, 0);
    return { ...c, own, pts, miss: c.units.filter(u => !ok.has(key(u))) };
  });
  const todas = list;
  // con campeones ya NO se esconden las comps que no usan ninguno: van abajo, en "Otras comps" (el amigo soltó la
  // comp para pasarse a otra y no la encontraba, ni con la lupita)
  list.sort((a, b) => b.pts - a.pts || b.own.length - a.own.length || (a.tipo === b.tipo ? 0 : a.tipo === "web" ? -1 : 1) || (TIER[a.tier] ?? 9) - (TIER[b.tier] ?? 9) || b.own.length / b.units.length - a.own.length / a.units.length);
  list = list.filter(c => c.tipo !== "propia"); // la propia solo se usa si la elegís
  const top = list.filter(c => c.tipo === "web").slice(0, 8);
  const freq = {};
  if (mine.length) for (const c of top) for (const u of c.miss) freq[u] = (freq[u] || 0) + 1;
  // los desbloqueables van al final: no salen en la tienda hasta cumplir su condición
  let adds = Object.entries(freq).sort((a, b) => !!info(a[0]).u - !!info(b[0]).u || b[1] - a[1] || cost(a[0]) - cost(b[0]));
  // comp elegida (tocaste una comp): "Sumá" muestra lo que te falta de ESA comp, y va primera
  // si no elegiste ninguna, queda elegida sola la que más encaja (la primera de la web)
  // "Mi tablero": no seguís ninguna comp; el panel de la comp usa lo que tenés en el tablero en tiempo real
  if (S.fija === MIO) return { list, adds, fija: miComp(), auto: false };
  let fija = S.fija && todas.find(c => c.name === S.fija);
  if (!fija) S.fija = null;
  const auto = !fija;
  // la sugerida no salta de comp por una compra: solo cambia si otra te sirve claramente más (2+ unidades más)
  if (!fija && mine.length) {
    const mejor = list.find(c => c.tipo === "web") || list[0], antes = S.sugAnt && list.find(c => c.name === S.sugAnt);
    fija = antes && mejor && antes.pts > mejor.pts - 2 ? antes : mejor;
    S.sugAnt = fija?.name;
  }
  if (fija) {
    list = [fija, ...list.filter(c => c !== fija)];
    adds = fija.miss.map(u => [u, 0]).sort((a, b) => !!info(a[0]).u - !!info(b[0]).u || cost(a[0]) - cost(b[0]));
  }
  return { list, adds, fija, auto };
}

const MIO = "__mio__";
function miComp() {
  const mine = owned(), units = (S.syn !== null && S.board.size ? mine.filter(n => S.board.has(n)) : mine).slice(0, 10);
  const est = n => unidades(n)[0] || 1;
  const carries = units.filter(n => rol(n) !== "frente").sort((a, b) => est(b) - est(a) || cost(b) - cost(a)).slice(0, 2);
  const tanque = units.filter(n => rol(n) === "frente").sort((a, b) => est(b) - est(a) || cost(b) - cost(a))[0];
  if (tanque) carries.push(tanque);
  return { name: "Mi tablero", tipo: "mio", tier: "T", plan: "", units, carries, own: units, miss: [] };
}

function recortarBanca(fija) {
  const enComp = new Set(fija ? fija.units : []), sacados = [];
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    const mine = owned(), boardN = mine.filter(n => S.board.has(n));
    const bench = mine.flatMap(n => (boardN.includes(n) ? unidades(n).slice(1) : unidades(n)).map(st => [n, st]));
    if (bench.length <= 9) break;
    // primero: las que no son de tu comp, las compradas hace más tiempo, las de menos estrellas
    bench.sort(([a, sa], [b, sb]) => enComp.has(a) - enComp.has(b) || (S.compraT?.[a] || 0) - (S.compraT?.[b] || 0) || sa - sb || cost(a) - cost(b));
    const [n, st] = bench[0];
    S.copies[n] -= COPIAS[st]; if (S.copies[n] <= 0) { delete S.copies[n]; S.detected.delete(n); }
    sacados.push(n + (st > 1 ? ` ${st}★` : ""));
  }
  if (sacados.length) api()?.registrar("banca llena: saqué " + sacados.join(", "));
}

// ---------------- dibujar ----------------
// lo que tenés se guarda: si cerrás y abrís el helper en la misma partida (menos de 45 min) no se pierde
try { const g = JSON.parse(localStorage.getItem("tft_partida")); if (g && Date.now() - g.t < 45 * 60000) S.copies = g.copies || {}; } catch {}
let guardadoCopias = "";
function render() {
  const cs = JSON.stringify(S.copies);
  if (cs !== guardadoCopias) { guardadoCopias = cs; try { localStorage.setItem("tft_partida", JSON.stringify({ t: Date.now(), copies: S.copies })); } catch {} }
  const mine = owned();
  const { list, adds, fija: fijaP, auto } = analizar();
  const mio = fijaP?.tipo === "mio", fija = mio ? null : fijaP; // con "Mi tablero" no hay comp que seguir
  // en dorado en la tienda: SOLO los de la comp elegida (los que faltan y copias para subir estrellas)
  const want = new Set(fija ? fija.units.map(key) : [...adds.map(a => key(a[0])), ...mine.map(key)]);
  const conSyn = S.syn !== null;
  // cada copia suelta es una ficha: 6 Olaf = dos Olaf 2★ (uno en el tablero y otro en la banca)
  const ficha = ([n, st]) => tile(n, { big: true, stars: st > 1 ? st : 0,
    cls: (S.detected.has(n) ? "det " : "") + (S.venta?.cand?.has(n + "|" + st) ? "cand" : ""), attr: `data-sell="${esc(n)}" data-k="${COPIAS[st]}"` });
  dibujarVenta();

  // la banca tiene 9 lugares: si sobran, son ventas que no vi (ej. con la tecla E) → saco las que menos sirven
  if (conSyn && Object.keys(S.syn).length) recortarBanca(fija);
  // tablero / banca (el panel cuenta cada campeón UNA vez: la mejor copia va al tablero, el resto a la banca)
  const boardN = conSyn ? mine.filter(n => S.board.has(n)) : [];
  const board = boardN.map(n => [n, unidades(n)[0]]);
  const bench = mine.flatMap(n => (boardN.includes(n) ? unidades(n).slice(1) : unidades(n)).map(st => [n, st]));
  $("board").parentElement.querySelector(".lbl").hidden = $("board").hidden = !conSyn;
  $("boardN").textContent = conSyn ? `${board.length} ${board.length === 1 ? "unidad" : "unidades"}` : "";
  // tablero: hexágonos con tus unidades (la app no ve dónde están en el juego: las ubica sola y las movés vos)
  $("board").className = board.length ? "" : "units";
  // gemelos: uno en el tablero y otro (con las mismas sinergias) solo en la banca → no sé cuál pusiste, que lo diga el usuario
  const firma = n => traitsOf(n).slice().sort().join("|");
  const gem = boardN.flatMap(a => mine.filter(b => b !== a && !boardN.includes(b) && traitsOf(b).length && firma(b) === firma(a)).map(b => [a, b]));
  const htmlGem = gem.map(([a, b]) => `<div class="hint gem">${esc(pretty(a))} y ${esc(pretty(b))} dan las mismas sinergias: no sé cuál pusiste.
    <button class="pill" data-gemelo="${esc(b)}">Es ${esc(pretty(b))}</button></div>`).join("");
  $("board").innerHTML = board.length ? htmlTablero(miComp()) + htmlGem + `<div class="hint">${S.posJuego ? "" : "Posiciones aproximadas: Ajustes → Calibrar tablero. "}Clic derecho en una unidad para sacarla.</div>`
    : `<div class="hint">Nada en el tablero todavía.</div>`;
  $("bench").previousElementSibling.firstChild.textContent = conSyn ? "Banca " : "Tenés ";
  // banca como en el juego: 9 casilleros de piedra, cada campeón en el suyo con su barrita y estrellas
  const casillero = ([n, st]) => { const sv = S.venta?.cand?.has(n + "|" + st);
    return `<div class="cas u${S.detected.has(n) ? " det" : ""}${sv ? " cand" : ""}" data-sell="${esc(n)}" data-k="${COPIAS[st]}" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}">
      <div class="vida"><i class="nv">${"★".repeat(st)}</i><i class="bar"></i></div>
      <div class="cara"><span>${esc(mono(n))}</span><img src="${esc(icono(n))}" alt="" onerror="this.remove()"></div>
      <span class="nm">${esc(pretty(n))}</span></div>`; };
  $("bench").className = "banca9";
  const slots = S.posJuego?.b || [];
  // unidades en la banca que no salieron de la tienda (aumentos, orbes, regalos): el juego tiene más casilleros ocupados
  // que los que conozco → "?" en los que sobran; tocándolo decís quién es (buscador de "Agregar campeón")
  const bj = conSyn && S.bancaJ ? S.bancaJ.b : null;
  const nq = bj ? Math.min(9 - bench.length, bj.length - bench.length) : 0;
  const preg = `<div class="cas quien" data-quien="1" title="Hay una unidad en tu banca que no vi comprar (aumento, orbe…). Tocá y decime quién es."><span>?</span></div>`;
  if (nq > 0) {
    const cas = Array(9).fill(`<div class="cas"></div>`), lug = bj.slice().sort((a, b) => a - b);
    [...bench.map(casillero), ...Array(nq).fill(preg)].forEach((h, i) => { cas[lug[i] ?? i] = h; });
    $("bench").innerHTML = cas.join("");
  } else if (slots.length === bench.length && bench.length) {   // el juego dice qué casilleros de la banca están ocupados
    const cas = Array(9).fill(`<div class="cas"></div>`);
    bench.forEach((u, i) => { cas[slots[i]] = casillero(u); });
    $("bench").innerHTML = cas.join("");
  } else $("bench").innerHTML = bench.map(casillero).join("") + `<div class="cas"></div>`.repeat(Math.max(0, 9 - bench.length));

  // sinergias activas
  const syn = Object.entries(S.syn || {}).sort((a, b) => b[1] - a[1]);
  $("synL").hidden = $("syn").hidden = !syn.length;
  // activas (llegan a su primer corte) y abajo, en gris, las que todavía no (9/12: "no tengo todas esas activas")
  const act = ([t, v]) => { const bp = cortesDe(t); return !bp || v >= bp[0]; };
  const sig = (t, v) => { const bp = cortesDe(t); return bp ? bp.find(b => b > v) : null; };
  const inact = syn.filter(x => !act(x));
  $("syn").innerHTML = syn.filter(act).map(([t, v]) => `<span class="syn">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("")
    + (inact.length ? `<div class="syninact"><small>Sin activar</small>${inact.map(([t, v]) => `<span class="syn off" title="Tenés ${v}; se activa con ${sig(t, v) ?? "?"}">${iconoRasgo(t)}${esc(t)} <b>${v}/${sig(t, v) ?? "?"}</b></span>`).join("")}</div>` : "");

  // tienda
  // carta como la del juego: imagen, rasgos arriba a la izquierda, nombre y costo abajo
  $("shop").innerHTML = S.shop.map((n, i) => {
    if (!n) return `<div class="carta vacia"></div>`;
    const inf = info(n), cls = mine.length && want.has(key(n)) ? " fit" : mine.length ? " miss" : "";
    return `<div class="carta${cls}" data-buy="${i}" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}">
      <div class="arte"><span class="mono">${esc(mono(n))}</span><img class="sp" src="arte/${key(pretty(n))}.png" alt="" onerror="this.onerror=()=>this.remove();this.className='';this.src='${esc(icono(n))}'"></div>
      <div class="rg">${traitsOf(n).map(t => `<i class="${(inf.x || []).includes(t) ? "xt" : ""}">${iconoRasgo(t)}<span>${esc(t)}</span></i>`).join("")}</div>
      <div class="pie"><b>${esc(pretty(n))}</b><span class="oro">${cost(n)}</span></div></div>`;
  }).join("");

  // dejar constancia en el registro de la partida de qué puso en tablero / banca
  const txt = l => l.map(([n, st]) => n + (st > 1 ? ` ${st}★` : "")).join(", ") || "-";
  const resumen = `tablero: ${txt(board)} | banca: ${txt(bench)}${S.detected.size ? ` | auto: ${[...S.detected].join(", ")}` : ""}`;
  if (resumen !== S.ultResumen) { S.ultResumen = resumen; if (api()?.registrar) api().registrar(resumen); }

  // sumá
  $("armando").hidden = $("addsL").hidden = $("adds").hidden = !mine.length && !fija;
  $("addsL").innerHTML = fija
    ? `<span class="fijaT"><small>${auto ? "Comp sugerida" : "Tu comp"}</small><b>${esc(fija.name)}</b><em>${fija.own.length}/${fija.units.length}</em></span><span>${auto ? "" : `<button class="pill" id="soltar">Soltar</button> `}<button class="pill" id="mio" title="No seguir ninguna comp: armo la mía">Ninguna</button></span>`
    : mio ? `<span class="fijaT">Sin comp elegida</span><button class="pill" id="soltar">Recomendar comp</button>`
    : `Sumá`;
  // con comp: la comp entera (lo que tenés marcado) y abajo "Te faltan"
  const tFija = (n, cls) => { const ci = (fija.carries || []).indexOf(n); return tile(n, { k: ci >= 0 ? ci + 1 : 0, stars: (fija.threeStar || []).includes(n) ? 3 : 0, cls: cls ?? (fija.own.includes(n) ? "own" : "miss") }); };
  $("adds").className = fija ? "tucomp" : "units";
  $("adds").innerHTML = fija
    ? `<div class="units">${fija.units.map(n => tFija(n)).join("")}</div>` + (adds.length
      ? `<div class="faltan">Te faltan <b>${adds.length}</b></div><div class="units">${adds.map(([n]) => tFija(n, "")).join("")}${embTiles()}</div>`
      : `<div class="faltan ok">Tenés todas las unidades de la comp.</div><div class="units">${embTiles()}</div>`) + (auto ? htmlTambien(fija, list) : "")
    : adds.slice(0, 9).map(([n, k]) => tile(n, { cnt: k })).join("") || `<div class="hint">Completa.</div>`;

  // comps
  // filtros: tipo de plan, dificultad, tier, qué tan cerca estás
  const FILTROS = {
    reroll: c => planDe(c)?.f === "reroll", f8: c => planDe(c)?.f === "f8", f9: c => planDe(c)?.f === "f9",
    facil: c => /fácil/i.test(c.diff || ""), top: c => ["OP", "S+", "S"].includes(c.tier),
    cerca: c => c.tipo !== "sinergia" && c.miss.length <= 3, web: c => c.tipo === "web", sinergia: c => c.tipo === "sinergia",
  };
  if (["n9", "f9", "f8", "reroll", "facil", "top"].includes(S.filtro)) S.filtro = "todas";
  // lupita: busca en el nombre de la comp, sus campeones y sus sinergias (sin tildes ni mayúsculas)
  const sinT = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const qb = sinT(S.busca || "").trim();
  const coincide = c => !qb || qb.split(/\s+/).every(w => sinT([c.name, ...(c.aka || []), ...c.units.map(pretty), ...c.units.flatMap(traitsOf)].join(" | ")).includes(w));
  // filtros que se van pasando con cada toque (Tier → OP → S → … → todas otra vez); se suman al de arriba
  const CIC = {
    tier: { l: "Tier", de: c => c.tier !== "T" ? c.tier : null, orden: ["OP", "S+", "S", "A", "B", "C", "D"], et: v => "Tier " + v },
    dif: { l: "Dificultad", de: c => c.diff || null, orden: ["Fácil", "Media", "Difícil"], et: v => v },
    // nivel = el plan de la comp (reemplaza a las pestañas Reroll / Fast 8 / Fast 9, que decían lo mismo)
    niv: { l: "Nivel", de: c => planDe(c)?.et || null, orden: ["Hyper roll", "Reroll 4", "Reroll 5", "Reroll 6", "Reroll 7", "Reroll 8", "Fast 8", "Fast 9"], et: v => v },
  };
  const valores = k => { const hay = new Set(list.map(CIC[k].de).filter(v => v != null)); return [...CIC[k].orden.filter(v => hay.has(v)), ...[...hay].filter(v => !CIC[k].orden.includes(v))]; };
  for (const k in CIC) if (S.fc[k] != null && !valores(k).includes(S.fc[k])) S.fc[k] = null;
  const pasaCic = c => Object.keys(CIC).every(k => S.fc[k] == null || CIC[k].de(c) === S.fc[k]);
  const filtradas = list.filter(c => (S.filtro === "todas" || (FILTROS[S.filtro] || (() => true))(c)) && pasaCic(c) && coincide(c));
  const cuantas = f => list.filter(FILTROS[f]).length;
  const nWeb = cuantas("web");
  const PV = window.PARCHE || { v: "19.1b", set: 19 };
  $("compsT").innerHTML = !mine.length ? `Comps del parche <span>${nWeb}</span><small class="parche" title="Comps juntadas el ${esc(PV.fecha || "")}">Set ${PV.set} · ${esc(PV.v)}</small>`
    : `Comps con ${esc(mine.slice(0, 4).join(" + "))}${mine.length > 4 ? "…" : ""} <span>${list.filter(c => c.own.length).length}</span>`;
  const conCic = Object.values(S.fc).some(v => v != null);
  const ops = [["todas", "Todas", list.length, "Todas las comps (saca los filtros)"],
    ...(mine.length ? [["cerca", "Me faltan ≤3", cuantas("cerca"), "Comps a las que les faltan 3 o menos de tus campeones"],
      ["web", "De la web", nWeb, "Comps de OP.GG, MetaTFT, seemeta y emblemcomp"], ["sinergia", "Por sinergia", cuantas("sinergia"), "Armadas con tus sinergias"]] : [])];
  $("filt").innerHTML = ops.filter(([f, , n]) => f === "todas" || n || S.filtro === f)
    .map(([f, l, n, t]) => `<button class="pill${S.filtro === f && !(f === "todas" && conCic) ? " on" : ""}" data-f="${f}" title="${esc(t)}">${l}${f === "todas" ? "" : ` <span class="dim">${n}</span>`}</button>`).join("")
    + `<span class="cics">${Object.entries(CIC).map(([k, o]) => { const v = S.fc[k], vs = valores(k);
      return vs.length < 2 && v == null ? "" : `<button class="cic${v != null ? " on" : ""}" data-cic="${k}" data-vs="${esc(JSON.stringify(vs))}" title="Tocá para pasar: ${esc(vs.map(o.et).join(" → "))} → todas · clic derecho: sacar">${v != null ? `${esc(o.l)}: <b>${esc(o.et(v).replace(/^Tier /, ""))}</b>` : esc(o.l)}<i>▾</i></button>`; }).join("")}</span>`
    + `<button class="lupa${S.buscaAbierta || qb ? " on" : ""}" id="lupa" title="Buscar comp, campeón o sinergia"><svg viewBox="0 0 16 16" width="14" height="14"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`;
  $("busca").hidden = !(S.buscaAbierta || qb);
  // sin campeones las comps van por tier (como en OP.GG): un título por tier
  const porTier = !mine.length;
  let tierAnt = null;
  $("comps").innerHTML = filtradas.slice(0, S.ver).map((c, i) => {
    const pct = Math.round(c.own.length / c.units.length * 100);
    const tc = TIER_COL[c.tier] || "var(--s)";
    const d = /fácil/i.test(c.diff) ? "f" : /media/i.test(c.diff) ? "m" : /difícil/i.test(c.diff) ? "d" : "";
    const pin = fija && c.name === fija.name, pl = planDe(c);
    // sin campeones: un título por tier; con campeones: "Tu comp" / "Con lo que tenés" / "Otras comps"
    const gr = x => fija && x.name === fija.name ? "tu" : x.own.length ? "con" : "otras";
    const th = porTier ? (c.tier !== tierAnt ? `<div class="tierh" style="--tc:${tc}"><b>${c.tier === "T" ? "Otras" : "Tier " + esc(c.tier)}</b><span>${filtradas.filter(x => x.tier === c.tier).length}</span></div>` : "")
      : gr(c) !== tierAnt ? `<div class="tierh grp" style="--tc:${gr(c) === "otras" ? "#8f98a3" : "#c8aa6e"}"><b>${{ tu: auto ? "Comp sugerida" : "Tu comp", con: "Con lo que tenés", otras: "Otras comps" }[gr(c)]}</b><span>${filtradas.filter(x => gr(x) === gr(c)).length}</span></div>` : "";
    tierAnt = porTier ? c.tier : gr(c);
    return th + `<div class="comp${pin ? " pin" : ""}" data-comp="${esc(c.name)}" style="--tc:${tc}">
      <div class="ch"><div class="tier ${c.tier === "T" ? "T" : ""}">${c.tier === "T" ? "≡" : esc(c.tier)}</div>
        <div class="nm"><b>${esc(c.name)}</b><div class="tags">
          ${c.diff ? `<span class="tag ${d}">${esc(c.diff)}</span>` : ""}${pl ? `<span class="tag plan ${pl.f}" title="${esc(pl.desc)}">${esc(pl.et)}</span>` : `<span class="tag syt">${esc(c.plan || "")}</span>`}${S.rivales.length && c.tipo === "web" ? (dis => dis ? `<span class="tag disp" title="Rivales que van por algo parecido">La juegan ${dis}</span>` : `<span class="tag libre" title="Ninguno de los rivales que viste la juega">Libre</span>`)(disputa(c).length) : ""}
          ${c.hero ? `<span class="tag hero" title="Se juega con el aumento heroico de ${esc(c.carries[0] || "su carry")}. Sin stats: Riot no deja mostrar win rates de aumentos.">Aumento heroico</span>` : ""}${c.srcs?.length ? `<span class="tag src" title="${esc((c.srcs.length > 1 ? "Está en " : "Sacada de ") + c.srcs.join(", ") + (c.aka?.length ? " · también la llaman " + c.aka.join(", ") : ""))}">${c.srcs.map(f => `<img class="srci" src="fuentes/${key(f)}.png" alt="" onerror="this.remove()">`).join("")}${c.srcs.length === 1 ? `<span class="srcn">${esc(c.srcs[0])}</span>` : ""}</span>` : ""}</div>${lineaStats(c.og?.st)}</div>
        <div class="ring" style="--v:${pct}"><span>${c.own.length}/${c.units.length}</span></div></div>
      <div class="units">${c.units.map(u => {
        const ci = (c.carries || []).indexOf(u);
        return tile(u, { cls: mine.length ? (c.own.includes(u) ? "own" : "miss") : "", k: ci >= 0 ? ci + 1 : 0,
          lock: (c.locked || []).includes(u), stars: (c.threeStar || []).includes(u) ? 3 : 0 });
      }).join("")}</div></div>`;
  }).join("") + (filtradas.length > S.ver ? `<button class="more" id="more">Ver ${Math.min(10, filtradas.length - S.ver)} más (quedan ${filtradas.length - S.ver})</button>` : "")
    || `<div class="hint">${qb ? `Ninguna comp con “${esc(S.busca)}”.` : "Sin comps."}</div>`;
  $("fuente").textContent = S.fuente || `Set ${PV.set} · parche ${PV.v} · comps del ${PV.fecha || "?"}`;
  dibujarFija(fijaP, list);
  dibujarRivales(list, fijaP);
  $("armar").innerHTML = htmlArmar();
  { // cabecera de "Armar comp por sinergias" (diseño 2: íconos de muestra + título + flecha)
    $("armarP").classList.toggle("abierto", !!S.armarAbierto);
    const ics = ["Guardaespaldas", "K/DA", "Pentakill", "Coloso"].map(t => `<span>${iconoRasgo(t)}</span>`).join("");
    $("armarT").innerHTML = `<div class="ics">${ics}</div><div class="tx"><span class="at">Armar comp por sinergias</span><span class="as">Marcá las sinergias que te dieron los aumentos o emblemas</span></div><span class="chev"><svg width="10" height="10" viewBox="0 0 10 10"><path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  }
  drawStatus();
}

function drawStatus() {
  const vivo = Date.now() - S.lastShop < 3000 && S.shop.some(Boolean);
  $("live").className = "live" + (vivo ? " on" : "");
  $("live").title = vivo ? "Leyendo la tienda" : "No veo la tienda";
  const msg = {
    cargando: "Cargando el lector de pantalla…",
    datos: "Actualizando datos del juego…",
    sin_calibrar: "Falta calibrar: Ajustes → Calibrar tienda.",
    pausa: "Lectura en pausa.",
    demo: "Modo prueba (navegador): la tienda es simulada.",
  }[S.estado] || (S.estado === "listo" && !vivo ? "No veo la tienda." : "");
  const extra = S.estado === "listo" && S.syn === null ? " Calibrá las sinergias para ver el tablero." : "";
  $("status").textContent = (msg + extra).trim();
  $("status").className = "status" + (S.estado === "sin_calibrar" ? " warn" : "");
}
setInterval(drawStatus, 1000);

// =====================================================================
//  Comp elegida: tablero con posiciones, ítems y guía  ·  Armar por sinergias
// =====================================================================
const X = window.EXTRA || { comp: [], nombres: {}, receta: {}, items: {}, tanque: [], cortes: {}, odds: {}, guias: {}, niveles: [], guiaComp: {}, adelante: [], atras: [] };
const guardado = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
Object.assign(S, { itv: guardado("tft_itv", "comp"), tab: guardado("tft_tab", "items"), comp: {}, pos: guardado("tft_pos2", {}), selHex: null,
  elegidos: {}, nivel: 8, propia: null, armarAbierto: false });
const itNom = k => (X.nombres[k] || [k, k])[1];
const itIc = (k, cls = "ic") => `<img class="${cls}" src="items/${k.toLowerCase()}.png" alt="" title="${esc(itNom(k))}${X.receta[k] ? " = " + X.receta[k].map(itNom).join(" + ") : X.unico?.[k] ? " · " + { artefacto: "artefacto (yunque de artefacto / Ornn)", apoyo: "ítem de apoyo (yunque de apoyo)", pergamino: "pergamino (Heavenscale)" }[X.unico[k]] : ""}" onerror="this.style.visibility='hidden'">`;
// ítems de un campeón: los de OP.GG para esa comp si hay; si no, los de extra.js
// si la comp tiene progresión de OP.GG, la build es la de su tablero (el del nivel más alto en que ese campeón lleva
// ítems): así el cartel, Ítems y el tablero de la Guía dicen lo mismo (antes el cartel de Renekton decía otra cosa)
function itemsProg(n, c) {
  if (!c || c.tipo === "mio" || !window.PROG) return null;
  const pr = progDe(c); if (!pr) return null;
  const k = key(n);
  for (const nv of Object.keys(pr.b).map(Number).sort((a, b) => b - a)) {
    const u = pr.b[nv].find(u => key(champProg(u[0])) === k);
    if (u && (u[5] || []).length) { const l = u[5].map(itemDeEn).filter(Boolean); if (l.length) return l; }
  }
  return null;
}
// build global de OP.GG (campeones.js, todas las partidas del parche): la build de 3 ítems más jugada (12/12)
const campBuild = n => { const d = window.CAMP?.c?.[pretty(n)]; const b = (d?.b || []).find(x => x[0].every(k => X.receta[k])); return b ? b[0] : null; };
// 13/12: si el tablero de OP.GG le pone menos de 3 (Viego en "Inicio de Viego…" lleva IE + Sterak en todos los niveles),
// se completa con la build de la comp / de OP.GG en general, sin repetir
const itemsDe = (n, c) => {
  const fuentes = [itemsProg(n, c), c?.og?.items?.[pretty(n)], c?.its?.[pretty(n)], campBuild(n), X.items[pretty(n)]].filter(l => l?.length);
  const r = [...(fuentes[0] || [])];
  for (const l of fuentes.slice(1)) for (const k of l) if (r.length < 3 && !r.includes(k)) r.push(k);
  return r;
};
// ítems "de siempre" de cada campeón juntando TODAS las comps de OP.GG (lo que más se le arma), para la tarjetita
let ITG = null;
function itemsGlobal(n) {
  if (!ITG) {
    const sc = {};
    const sumar = (u, k, w) => { u = pretty(u); (sc[u] ||= {})[k] = (sc[u][k] || 0) + w; };
    for (const o of window.OPGG?.comps || []) {
      for (const [u, l] of Object.entries(o.items || {})) l.forEach((k, i) => sumar(u, k, 3 - i * 0.5));
      for (const [u, d] of Object.entries(o.us || {})) for (const it of d.it || []) if (X.receta[it[0]]) sumar(u, it[0], (it[1] || 0) / 40);
    }
    for (const [u, l] of Object.entries(X.items)) l.forEach((k, i) => sumar(u, k, 2 - i * 0.3));
    ITG = {}; for (const [u, m] of Object.entries(sc)) ITG[u] = Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }
  const cb = campBuild(n);
  return cb ? [...new Set([...cb, ...(ITG[pretty(n)] || [])])] : ITG[pretty(n)] || [];
}
// si de un campeón no hay datos en ningún lado: ítems típicos según si es tanque, mago o tirador
const MAGO = ["Arcanista", "Arcanist", "Prodigio", "Prodigy", "Vocalista", "Sinfonía", "Symphony", "Arcanólogo"];
function itemsGenericos(n, c) {
  if (rol(n, c) === "frente") return ["Warmog", "Gargoyle", "Visage"];
  return traitsOf(n).some(t => MAGO.some(m => key(m) === key(t))) ? ["JG", "Deathcap", "BlueBuff"] : ["IE", "Guinsoo", "LW"];
}
// los 3 ítems clave para mostrar: los de la comp, completados con los de siempre del campeón y, si no hay nada, los típicos
function itemsClave(n, c) {
  const out = [];
  for (const k of [...itemsDe(n, c), ...itemsGlobal(n), ...itemsGenericos(n, c)]) if (X.receta[k] && !out.includes(k) && out.length < 3) out.push(k);
  return out;
}
const CORTES = {}; for (const [t, v] of Object.entries(X.cortes)) CORTES[key(t)] = v;
const cortesDe = t => CORTES[key(t)] || (D.traitAlias?.[t] || []).map(a => CORTES[key(a)]).find(Boolean) || null;
const enLista = (t, l) => { const ks = new Set(l.map(key)); return ks.has(key(t)) || (D.traitAlias?.[t] || []).some(a => ks.has(key(a))); };

// ---------- ítems: qué podés armar con tus componentes ----------
// recorre los ítems de los carries en orden de importancia y "gasta" componentes
function repartir(holders, comp, cc) {
  const quedan = { ...comp }, plan = [];
  for (const n of holders) {
    const fila = itemsHolder(n, cc).map(k => {
      const r = X.receta[k] || [];
      const ok = r.length === 2 && (r[0] === r[1] ? (quedan[r[0]] || 0) >= 2 : (quedan[r[0]] || 0) >= 1 && (quedan[r[1]] || 0) >= 1);
      if (ok) r.forEach(c => quedan[c]--);
      return { k, ok, r };
    });
    plan.push([n, fila]);
  }
  // componentes que tenés para cada receta que no se puede armar todavía (para marcarlos)
  const tmp = { ...quedan };
  for (const [, fila] of plan) for (const f of fila) if (!f.ok) f.ten = f.r.map(c => tmp[c] > 0 ? (tmp[c]--, true) : false);
  return { plan, quedan };
}
const itemsHolder = (n, c) => itemsDe(n, c).length ? itemsDe(n, c) : (c.carries || []).includes(n) ? itemsClave(n, c) : [];
const holdersDe = c => { const h = (c.carries || []).filter(n => itemsHolder(n, c).length); for (const u of c.units) if (h.length < 4 && !h.includes(u) && itemsDe(u, c).length) h.push(u); return h; };
const nComp = () => Object.values(S.comp).reduce((a, b) => a + b, 0);

// 12/12 (rehecha): "tengo un ítem, ¿a quién se lo pongo?". Tocás componentes (salen los ítems que armás) o directamente
// un ítem / artefacto de Ornn / ítem de apoyo / emblema (los que da la forja) y cada uno muestra los campeones ORDENADOS:
// para quién es su mejor ítem (1°), su 2° ítem… (CAMP.it de OP.GG, todas las partidas). Con comp: primero los de la comp.
function rankItem(k, fija) {
  const uni = !!X.unico?.[k], out = [], deComp = new Set(fija && fija.tipo !== "mio" ? fija.units : []);
  for (const n of Object.keys(D.champs)) {
    // en la comp manda la build de la comp (su 1°, 2°, 3° ítem)
    const bc = deComp.has(n) ? itemsDe(n, fija).indexOf(k) : -1;
    const it = (window.CAMP?.c?.[pretty(n)]?.it || []).filter(x => uni ? X.unico[x[0]] : X.receta[x[0]]).sort((a, b) => b[1] - a[1]);
    const i = it.findIndex(x => x[0] === k), u = i >= 0 ? it[i][1] : 0;
    if (bc >= 0) out.push({ n, r: bc, u });
    else if (i >= 0 && u >= (uni ? 0.004 : 0.03)) out.push({ n, r: i, u });
  }
  if (uni) for (const n of X.unicoUsan?.[k] || []) if (D.champs[n] && !out.some(o => o.n === n)) out.push({ n, r: 8, u: 0 });
  if (!out.length && !uni) for (const o of usanItem(k)) out.push({ n: o.n, r: o.i, u: 0, rol: o.i >= 9 });
  return out.sort((a, b) => a.r - b.r || b.u - a.u || cost(b.n) - cost(a.n));
}
const ITCAT = [["arm", "Ítems"], ["uni", "Artefactos"], ["apo", "Apoyo"], ["emb", "Emblemas"]];
function itemsCat(cat) {
  if (cat === "arm") return Object.keys(X.receta).filter(k => !rasgoEmblema(k) && !X.estratega?.includes(k) && X.receta[k].length === 2);
  if (cat === "emb") return Object.keys(X.receta).filter(k => rasgoEmblema(k)).concat(Object.keys(X.emblema || {}).filter(k => !X.receta[k]));
  return Object.keys(X.unico || {}).filter(k => cat === "apo" ? X.unico[k] === "apoyo" : X.unico[k] !== "apoyo");
}
function htmlItems(fija) {
  S.itSel ||= []; if (!S.itCat || S.itCat === "comp") S.itCat = "arm";
  const n = S.itSel.length;
  let h = `<div class="sub itsub">¿A quién le pongo…?${n ? `<button class="pill" id="cmp0">Borrar</button>` : ""}</div>
    <div class="seg itcat">${ITCAT.map(([k, l]) => `<button class="${S.itCat === k ? "on" : ""}" data-itcat="${k}">${l}</button>`).join("")}</div>`;
  h += `<div class="comps itg">${[...new Set(itemsCat(S.itCat))].map(k => `<button class="cb${S.itSel.includes(k) ? " on" : ""}" data-its="${k}">${itIc(k)}</button>`).join("")}</div>`;
  // ítems a mostrar: los que armás con tus componentes + los que tocaste
  const comp = S.comp, arma = r => r.length === 2 && (r[0] === r[1] ? (comp[r[0]] || 0) >= 2 : (comp[r[0]] || 0) >= 1 && (comp[r[1]] || 0) >= 1);
  const deComp = []; // 12/12: se sacó "Componentes" (el usuario elige el ítem directo)
  const items = [...new Set([...S.itSel, ...deComp])];
  if (!items.length) return h + `<div class="hint">Tocá el ítem que tenés (o el que te dio la forja / Ornn) y te digo a quién le queda mejor.</div>`;
  const mios = new Set(owned()), enComp = new Set(fija && fija.tipo !== "mio" ? fija.units : []);
  const cara = o => { if (o.emb) return `<div class="rkc${mios.has(o.n) ? " mio" : ""}" data-tipb="${esc(o.n)}" data-c="${esc(enComp.has(o.n) ? fija.name : "")}" title="${esc(pretty(o.n))}: no tiene la sinergia y está en ${o.emb} comp${o.emb > 1 ? "s" : ""} que la juegan"><span class="rki c${cost(o.n)}"><img src="${esc(icono(o.n))}" alt="" onerror="this.style.visibility='hidden'"></span><small>${esc(pretty(o.n))}</small></div>`;
    const lab = o.rol ? "rol" : o.r === 8 && !o.u ? "lo usa" : `${o.r + 1}°`;
    const t = o.rol ? "le sirve por su rol" : o.r === 8 && !o.u ? "de los que más lo llevan" : `${o.r === 0 ? "es su mejor ítem" : `es su ${o.r + 1}° ítem`}${o.u ? ` · lo lleva en el ${Math.round(o.u * 100)} % de las partidas` : ""}`;
    return `<div class="rkc${mios.has(o.n) ? " mio" : ""}" data-tipb="${esc(o.n)}" data-c="${esc(enComp.has(o.n) ? fija.name : "")}" title="${esc(pretty(o.n))}: ${esc(t)}"><span class="rki c${cost(o.n)}"><img src="${esc(icono(o.n))}" alt="" onerror="this.style.visibility='hidden'">${lab === "lo usa" ? "" : `<b class="r${o.rol || o.r > 2 ? "x" : o.r + 1}">${lab}</b>`}</span><small>${esc(pretty(o.n))}</small></div>`; };
  h += items.map(k => {
    const emb = rasgoEmblema(k), est = X.estratega?.includes(k), r = X.receta[k];
    const cab = `<div class="qih">${itIc(k)}<b>${esc(itNom(k))}</b>${r ? `<span class="rc rcv" title="Cómo se arma"><i class="mas">=</i>${r.map(x => `${itIc(x, "ic ten")}<em>${esc(itNom(x))}</em>`).join(`<i class="mas">+</i>`)}</span>` : ""}${emb ? `<small class="dim">da ${iconoRasgo(emb)}${esc(emb)}</small>` : ""}${S.itSel.includes(k) ? `<button class="itx" data-its="${k}" title="Sacar">×</button>` : ""}</div>`;
    if (est) return `<div class="qi">${cab}<div class="dim">+1 unidad en el tablero: le sirve a cualquier comp.</div></div>`;
    let l = emb ? quienEmblema(k).map(u => ({ n: u.n, r: 8, u: 0, emb: u.v })) : rankItem(k, fija);
    const enC = l.filter(o => enComp.has(o.n)), otros = l.filter(o => !enComp.has(o.n));
    const grupo = (tit, xs, max) => xs.length ? `<div class="rkg">${tit ? `<span class="rkt">${tit}</span>` : ""}<div class="rkl">${xs.slice(0, max).map(cara).join("")}</div></div>` : "";
    const cuerpo = (enC.length ? grupo("En tu comp", enC, 9) + grupo("Otros", otros, 8) : grupo("", otros, 12)) || `<span class="dim">Sin datos de quién lo usa.</span>`;
    return `<div class="qi">${cab}${cuerpo}</div>`;
  }).join("");
  return h;
}
// pestaña "Builds" (12/12): TODOS los campeones con sus 3 ítems a la vista (la comp ya está en la Guía); buscador que filtra
// sin redibujar; al pasar el mouse, el cartel completo (receta, "También arma")
function buildDe(n, c) {
  let its = itemsDe(n, c);
  if (!its.length) its = itemsGlobal(n).filter(k => X.receta[k]).slice(0, 3);
  if (!its.length) its = (itemsGenericos(n, c) || []).filter(k => X.receta[k]).slice(0, 3);
  return its.slice(0, 3);
}
function htmlBuilds(fija) {
  const mios = new Set(owned()), deComp = new Set(fija.units || []);
  const sinT = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return `<div class="bhead"><input class="bq2" id="bq2" placeholder="Buscar campeón o sinergia…" autocomplete="off"><span class="bley"><i class="lm"></i>tenés<i class="lc"></i>de la comp</span></div>`
    + [...new Set(Object.keys(D.champs).map(cost))].sort((a, b) => a - b).map(k => {
      const ns = Object.keys(D.champs).filter(n => cost(n) === k).sort((a, b) => mios.has(b) - mios.has(a) || deComp.has(b) - deComp.has(a) || a.localeCompare(b));
      return `<div class="bgr c${k}"><div class="bgh"><b>${k}</b>costo<span>${ns.length}</span></div><div class="bgrid">${ns.map(n => { const c = deComp.has(n);
        return `<div class="brow${mios.has(n) ? " mio" : ""}${c ? " dc" : ""}${info(n).u ? " ul" : ""}" data-tipb="${esc(n)}" data-c="${esc(c ? fija.name : "")}" data-s="${esc(sinT([n, ...traitsOf(n)].join(" ")))}"><img src="${esc(icono(n))}" alt="" onerror="this.style.visibility='hidden'">${info(n).u ? `<span class="blk" title="Desbloqueable: ${esc(info(n).u)}"></span>` : ""}</div>`; }).join("")}</div></div>`;
    }).join("");
}
// una carita de campeón que al pasar el mouse muestra su build (#tipc.b)
function chBuild(n, comp, nombre) {
  const mio = owned().includes(n);
  return `<div class="bch c${cost(n)}${mio ? " mio" : ""}" data-tipb="${esc(n)}" data-c="${esc(comp || "")}"><img src="${esc(icono(n))}" alt="" onerror="this.style.visibility='hidden'">${nombre ? `<span>${esc(pretty(n))}</span>` : ""}</div>`;
}
// "En general" en chiquito: cada ítem que armás y a quiénes les sirve (los que tenés primero)
function htmlGeneralChico(comp) {
  const arma = r => r.length === 2 && (r[0] === r[1] ? (comp[r[0]] || 0) >= 2 : (comp[r[0]] || 0) >= 1 && (comp[r[1]] || 0) >= 1);
  const items = Object.entries(X.receta).filter(([, r]) => arma(r));
  if (!items.length) return `<div class="sub">En general</div><div class="dim">Todavía no armás nada.</div>`;
  const mios = new Set(owned());
  return `<div class="sub">En general</div><div class="sale">` + items.slice(0, 8).map(([k, r]) => {
    const quien = X.estratega?.includes(k) ? [] : rasgoEmblema(k) ? quienEmblema(k).map(u => u.n) : usanItem(k).map(u => u.n);
    return `<div class="sl">${itIc(k)}<span><b>${esc(itNom(k))}</b><small>${r.map(x => itIc(x)).join("")}${X.estratega?.includes(k) ? ` <span class="dim">· +1 unidad</span>` : ""}</small>
      <span class="gq">${quien.slice(0, 4).map(n => `<i class="${mios.has(n) ? "mio" : ""}" data-tip="${esc(pretty(n))}"><img src="${esc(icono(n))}" alt="" onerror="this.remove()"></i>`).join("")}</span></span></div>`;
  }).join("") + `</div>`;
}
// "A quién dárselos" en chiquito, para la Guía (al lado del tablero de cada nivel)
// otros ítems que arma ese campeón en OP.GG, con el % de partidas (de la comp; si no tiene datos, de la comp de OP.GG con más
// partidas de ese campeón). 10/12: el usuario quería ver más opciones al costado de la build
function itemsAlt(n, c, excl, max = 3) {
  let d = c?.og?.us?.[n];
  // sin datos en esta comp: la comp de OP.GG donde ese campeón más arma ítems (12/12: con "más partidas" salía una donde
  // Renekton iba de relleno y los % daban 2 %)
  const top = x => Math.max(0, ...(x?.it || []).map(it => it[1] || 0));
  if (!d?.it?.length && window.CAMP?.c?.[pretty(n)]?.it?.length) d = { it: window.CAMP.c[pretty(n)].it.map(([k, u, p]) => [k, u, p]) };
  if (!d?.it?.length) for (const o of window.OPGG?.comps || []) { const x = o.us?.[n]; if (x?.it?.length && (!d || top(x) > top(d))) d = x; }
  const ya = new Set(excl);
  return (d?.it || []).filter(it => X.receta[it[0]] && !ya.has(it[0]) && it[1] >= 0.05).sort((a, b) => b[1] - a[1]).slice(0, max);
}
function htmlDarItems(fija) {
  const holders = holdersDe(fija); if (!holders.length) return "";
  const { plan, quedan } = repartir(holders, S.comp, fija);
  let h = `<div class="dart">A quién dárselos</div>`;
  h += plan.map(([n, fila], i) => `<div class="carry">${tile(n, { k: (fija.carries || []).includes(n) ? (fija.carries.indexOf(n) + 1) : 0 })}
    <div class="cn">${esc(pretty(n))}<small>${{ frente: "tanque", atras: i === 0 ? "carry principal" : "carry", medio: "apoyo" }[rol(n, fija)]}</small></div>
    ${fila.map(f => `<div class="it ${f.ok ? "ya" : nComp() ? "no" : ""}">${itIc(f.k)}${f.ok ? "<em>✔</em>" : ""}<span class="rc">${f.r.map((c, j) => itIc(c, f.ok || f.ten?.[j] ? "ten" : "")).join("")}</span></div>`).join("")}
    ${(alt => alt.length ? `<span class="altsep"></span><div class="alts">${alt.map(([k, u]) => `<div class="alt" title="${esc(itNom(k))}: lo arma en el ${Math.round(u * 100)} % de las partidas">${itIc(k)}<small>${Math.round(u * 100)}%</small></div>`).join("")}</div>` : "")(itemsAlt(n, fija, fila.map(f => f.k), 2))}</div>`).join("");
  const sob = Object.entries(quedan).filter(([, v]) => v > 0);
  if (sob.length) h += `<div class="sobra">Te sobran: ${sob.map(([k, v]) => `${itIc(k)}${v > 1 ? "×" + v : ""}`).join(" ")}</div>`;
  return h;
}
// ítem → campeones a los que les sirve (entre sus 4 ítems más armados en todas las comps de OP.GG)
let USAN = null;
function usanItem(k) {
  if (!USAN) {
    USAN = {};
    for (const n of Object.keys(D.champs)) {
      const l = []; for (const x of [...itemsGlobal(n), ...(itemsGlobal(n).length ? [] : itemsGenericos(n))]) if (X.receta[x] && !l.includes(x)) l.push(x);
      l.slice(0, 4).forEach((x, i) => (USAN[x] ||= []).push({ n, i }));
    }
  }
  const mios = new Set(owned());
  // pocos lo tienen entre sus 4 más armados (Vesta Espinosa, Espíritu Firme, Capa Mercurial…): se completa con los que lo
  // arman a veces (i 4-8) y, si igual faltan, por rol: tanques para ítems de tanque, magos para AP, carries para el resto (i 9)
  let l = (USAN[k] || []).slice();
  if (l.length < 6) {
    const ya = new Set(l.map(u => u.n));
    for (const n of Object.keys(D.champs)) { const i = itemsGlobal(n).indexOf(k); if (i >= 4 && !ya.has(n)) { l.push({ n, i: Math.min(i, 8) }); ya.add(n); } }
    if (l.length < 6) {
      const r = X.receta[k] || [], tq = X.tanque.includes(k), ap = r.some(c => c === "Rod" || c === "Tear");
      const mago = n => traitsOf(n).some(t => MAGO.some(m => key(m) === key(t)));
      const pool = Object.keys(D.champs).filter(n => !ya.has(n) && !info(n).u && (tq ? rol(n) === "frente" : rol(n) !== "frente" && (ap ? mago(n) : !mago(n))));
      pool.sort((a, b) => cost(b) - cost(a)).slice(0, 8 - l.length).forEach(n => l.push({ n, i: 9 }));
    }
  }
  return l.sort((a, b) => mios.has(b.n) - mios.has(a.n) || a.i - b.i || cost(b.n) - cost(a.n));
}
// emblemas: la sinergia que da (con el nombre que usan los datos, ej. "Bodyguard" → "Guardaespaldas")
const rasgoEmblema = k => { const en = X.emblema?.[k]; if (!en) return null;
  return Object.keys(D.traitAlias || {}).find(t => D.traitAlias[t].some(a => key(a) === key(en))) || Object.keys(contar(Object.keys(D.champs))).find(t => key(t) === key(en)) || en; };
// a quién darle un emblema: los que NO tienen esa sinergia y aparecen en comps que la juegan (los carries pesan más)
function quienEmblema(k) {
  const t = rasgoEmblema(k), sc = {};
  for (const c of compsWeb()) {
    if (!Object.keys(sinComp(c)).some(x => key(x) === key(t))) continue;
    for (const n of c.units) if (D.champs[n] && !traitsOf(n).some(x => key(x) === key(t))) { const o = (sc[n] ||= { p: 0, c: 0 }); o.p += (c.carries || []).includes(n) ? 2 : 1; o.c++; }
  }
  const mios = new Set(owned());
  return Object.entries(sc).sort((a, b) => mios.has(b[0]) - mios.has(a[0]) || b[1].p - a[1].p).map(([n, o]) => ({ n, v: o.c }));
}
function htmlQuienUsa(comp) {
  const arma = r => r.length === 2 && (r[0] === r[1] ? (comp[r[0]] || 0) >= 2 : (comp[r[0]] || 0) >= 1 && (comp[r[1]] || 0) >= 1);
  let items = Object.entries(X.receta).filter(([, r]) => arma(r)), falta = false;
  // con un solo componente (o sin pares): los ítems que lo usan, marcando que falta el otro
  if (!items.length) { falta = true; items = Object.entries(X.receta).filter(([, r]) => r.length === 2 && r.some(c => comp[c])); }
  const mios = new Set(owned());
  const card = (n, k, i) => `<div class="qu${mios.has(n) ? " mio" : ""}">${tile(n, {})}<span><b>${esc(pretty(n))}</b><small>${i === 0 ? "su mejor ítem" : i < 4 ? `${i + 1}° ítem` : i < 9 ? "lo usa a veces" : "le sirve por su rol"}${mios.has(n) ? " · lo tenés" : ""}</small></span></div>`;
  return `<div class="sub">${falta ? "Con ese componente podés armar" : "Con tus componentes armás"}</div>` + items.map(([k, r]) => {
    const emb = rasgoEmblema(k), est = X.estratega?.includes(k), max = falta ? 6 : 12;
    const cuerpo = est ? `<span class="dim">+1 unidad en el tablero: armalo cuando quieras, le sirve a cualquier comp.</span>`
      : emb ? quienEmblema(k).slice(0, max).map(u => `<div class="qu${mios.has(u.n) ? " mio" : ""}">${tile(u.n, {})}<span><b>${esc(pretty(u.n))}</b><small>${mios.has(u.n) ? "lo tenés" : `en ${u.v} comp${u.v > 1 ? "s" : ""}`}</small></span></div>`).join("") || `<span class="dim">Le da ${esc(emb)} a quien no lo tenga.</span>`
      : usanItem(k).slice(0, max).map(u => card(u.n, k, u.i)).join("") || `<span class="dim">Sin datos de quién lo usa.</span>`;
    return `<div class="qi"><div class="qih">${itIc(k)}<b>${esc(itNom(k))}</b><span class="rc">${r.map(x => itIc(x, comp[x] ? "ic ten" : "ic")).join(`<i class="mas">+</i>`)}</span>${emb ? `<small class="dim">da ${iconoRasgo(emb)}${esc(emb)}</small>` : ""}${falta ? `<small class="dim">te falta ${esc(itNom(r.find(c => !comp[c]) || r[0]))}</small>` : ""}</div>
      <div class="qus">${cuerpo}</div></div>`;
  }).join("");
}
// todos los objetos que salen de lo que te sobra (aunque la comp no los use), y para quién
function htmlConLoQueSobra(quedan, c, titulo = "Con lo que te sobra armás") {
  const sale = Object.entries(X.receta).filter(([, r]) => r.length === 2 && (r[0] === r[1] ? (quedan[r[0]] || 0) >= 2 : (quedan[r[0]] || 0) >= 1 && (quedan[r[1]] || 0) >= 1));
  if (!sale.length) return "";
  const tanque = c.units.find(n => rol(n, c) === "frente"), carry = (c.carries || []).find(n => rol(n, c) !== "frente") || c.units[0];
  // todos los de la comp que usan ese ítem (ej. Rabadon → Ahri y Mel); si nadie lo usa, al carry o al tanque según el ítem
  const juega = k => { const t = rasgoEmblema(k); return t && Object.keys(sinComp(c)).some(x => key(x) === key(t)); };
  const sinRasgo = k => { const t = rasgoEmblema(k); return c.units.filter(n => !traitsOf(n).some(x => key(x) === key(t))).sort((a, b) => ((c.carries || []).includes(b)) - ((c.carries || []).includes(a))).slice(0, 3); };
  const para = k => { if (X.estratega?.includes(k)) return []; if (rasgoEmblema(k)) return juega(k) ? sinRasgo(k) : [];
    const q = c.units.filter(n => itemsDe(n, c).includes(k)); return q.length ? q : [X.tanque.includes(k) ? tanque : carry].filter(Boolean); };
  const usa = k => X.estratega?.includes(k) || (rasgoEmblema(k) ? juega(k) : c.units.some(n => itemsDe(n, c).includes(k)));
  sale.sort((a, b) => usa(b[0]) - usa(a[0])); // primero los que la comp usa de verdad
  return `<div class="sub">${titulo}</div><div class="sale">` + sale.slice(0, 8).map(([k, r]) => { const q = para(k);
    return `<div class="sl">${itIc(k)}<span><b>${esc(itNom(k))}</b><small>${r.map(x => itIc(x)).join(`<i class="mas">+</i>`)}${q.length ? ` <i class="fl">→</i> ${q.map(n => `<span class="qn"><img src="${esc(icono(n))}" alt="" onerror="this.remove()">${esc(pretty(n))}</span>`).join(`<i class="sep">/</i>`)}${usa(k) ? "" : ` <span class="dim">(la comp no lo usa)</span>`}` : X.estratega?.includes(k) ? ` <span class="dim">· +1 unidad en el tablero</span>` : rasgoEmblema(k) ? ` <span class="dim">· la comp no juega ${esc(rasgoEmblema(k))}</span>` : ""}</small></span></div>`; }).join("") + `</div>`;
}
// con los componentes que tenés, qué carry de qué comp aprovecha mejor (te sirve para elegir comp)
function htmlQueCarry(list) {
  if (nComp() < 2) return "";
  const vistos = new Set(), op = [];
  for (const c of list.filter(c => c.tipo !== "sinergia")) {
    const n = (c.carries || []).find(u => itemsDe(u, c).length && rol(u, c) !== "frente"); if (!n || vistos.has(n)) continue; vistos.add(n);
    const { plan } = repartir([n], S.comp, c), fila = plan[0][1];
    const listos = fila.filter(f => f.ok), medios = fila.filter(f => !f.ok && f.ten?.some(Boolean)), medio = medios.length;
    const sc = listos.length * 2 + medio * 0.7 + c.own.length * 0.15;
    if (listos.length || medio) op.push({ c, n, listos, medios, sc });
  }
  op.sort((a, b) => b.sc - a.sc);
  if (!op.length) return "";
  return `<div class="sub">Qué carry usar</div>` + op.slice(0, 3).map(({ c, n, listos, medios }) =>
    `<div class="sug" data-comp="${esc(c.name)}">${tile(n)}<span class="x2"><b>${esc(pretty(n))}</b> · ${esc(c.name)}<br>${listos.length ? "Armás: " + listos.map(f => esc(itNom(f.k))).join(", ") : "Te falta 1 componente para: " + medios.slice(0, 2).map(f => esc(itNom(f.k))).join(", ")}</span>${(listos.length ? listos : medios.slice(0, 2)).map(f => itIc(f.k, listos.length ? "ic" : "ic medio")).join("")}</div>`).join("");
}

// ---------- tablero con posiciones (4 filas x 7; la fila 0 es la de adelante) ----------
function rol(n, c) {
  const it = itemsDe(n, c), t = traitsOf(n), r = c?.og?.roles?.[pretty(n)];
  if (r) return r === "tank" ? "frente" : "atras"; // OP.GG dice si es tanque o carry
  if (it.length && it.filter(k => X.tanque.includes(k)).length >= 2) return "frente";
  if ((c?.carries || []).includes(n)) return "atras"; // un carry nunca va adelante
  if (t.some(x => enLista(x, X.adelante))) return "frente";
  if (it.length || t.some(x => enLista(x, X.atras))) return "atras";
  return "medio";
}
function posAuto(c) {
  const p = {}, libre = new Set([...Array(28).keys()]);
  // 1) posiciones de OP.GG para esta comp; 2) la celda más común de cada campeón en OP.GG; 3) por rol
  const og = c.og?.pos || {}, celda = window.OPGG?.celda || {};
  for (const n of c.units) { const i = og[pretty(n)]; if (i != null && libre.has(i)) { libre.delete(i); p[n] = i; } }
  for (const n of c.units) { const i = celda[pretty(n)]; if (p[n] === undefined && i != null && libre.has(i)) { libre.delete(i); p[n] = i; } }
  const poner = (n, fila, orden) => { for (const col of orden) { const i = fila * 7 + col; if (libre.has(i)) { libre.delete(i); p[n] = i; return true; } } return false; };
  const centro = [3, 2, 4, 1, 5, 0, 6], esquinas = [0, 6, 1, 5, 2, 4, 3];
  const carries = c.carries || [];
  // carries atrás en las esquinas (el principal primero), tanques adelante en el centro
  const orden = [...c.units].sort((a, b) => (carries.includes(a) ? carries.indexOf(a) : 9) - (carries.includes(b) ? carries.indexOf(b) : 9));
  for (const n of orden) {
    if (p[n] !== undefined) continue;
    const r = rol(n, c);
    if (r === "frente") poner(n, 0, centro) || poner(n, 1, centro);
    else if (r === "atras") poner(n, 3, esquinas) || poner(n, 2, esquinas);
    else poner(n, 1, centro) || poner(n, 2, centro);
  }
  for (const n of c.units) if (p[n] === undefined) poner(n, 2, centro) || poner(n, 1, centro) || poner(n, 3, centro) || poner(n, 0, centro);
  return p;
}
const posDe = c => { const g = S.pos[c.name], a = posAuto(c); if (!g) return a; const p = {}; const usado = new Set();
  for (const n of c.units) if (g[n] !== undefined && !usado.has(g[n])) { p[n] = g[n]; usado.add(g[n]); }
  for (const n of c.units) if (p[n] === undefined) { let i = a[n]; while (usado.has(i)) i = (i + 1) % 28; p[n] = i; usado.add(i); } return p; };
function htmlTablero(c) {
  const p = posDe(c), en = {}; for (const [n, i] of Object.entries(p)) en[i] = n;
  const ok = new Set(owned().map(key));
  const mio = c.tipo === "mio";
  let h = S.pos[c.name] ? `<div class="hside"><button class="pill" id="posAuto">Ubicar solo</button></div>` : "";
  h += `<div class="hexb">`;
  for (let f = 0; f < 4; f++) {
    h += `<div class="hrow${f % 2 ? " imp" : ""}">`;
    for (let col = 0; col < 7; col++) {
      const i = f * 7 + col, n = en[i];
      if (!n) { h += `<div class="hx${S.selHex !== null ? " dst" : ""}" data-hex="${i}"></div>`; continue; }
      const its = !mio && itemsDe(n, c).length && (c.og?.items?.[pretty(n)] || c.its?.[pretty(n)] || (c.carries || []).includes(n)) ? itemsDe(n, c) : [];
      const st = mio ? unidades(n)[0] || 1 : 0;
      h += `<div class="hx u${ok.has(key(n)) ? "" : " falta"}${S.selHex === i ? " sel" : ""}" data-hex="${i}" data-n="${esc(n)}" draggable="true" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}">
        <div class="in">${esc(mono(n))}<img src="${esc(icono(n))}" alt="" onerror="this.remove()"></div><span class="nm">${esc(pretty(n))}${st > 1 ? ` <b class="estr">${"★".repeat(st)}</b>` : ""}</span>
        ${its.length ? `<span class="its">${its.map(k => `<img src="items/${k.toLowerCase()}.png" alt="">`).join("")}</span>` : ""}</div>`;
    }
    h += `</div>`;
  }
  return h + `</div>`;
}
function moverHex(c, de, a) {
  if (de === a) return;
  const p = posDe(c), quien = Object.keys(p).find(n => p[n] === de), otro = Object.keys(p).find(n => p[n] === a);
  if (!quien) return;
  p[quien] = a; if (otro) p[otro] = de;
  S.pos[c.name] = p; guardar("tft_pos2", S.pos);
}

// ---------- guía ----------
const tipoPlan = c => { const p = c.tipo !== "sinergia" && planDe(c); return p ? { reroll: "reroll", f8: "fast8", f9: "fast9" }[p.f] : tipoPlanTxt(c); };
const tipoPlanTxt = c => c.nivel9 || /9|10/.test(c.plan || "") ? "fast9" : /reroll|hyper|lv\s*[5-7]/i.test(c.plan || "") ? "reroll" : "fast8";
const esNivel9 = c => c.nivel9 || /9|10/.test(c.plan || "") || c.units.filter(u => cost(u) >= 4).length >= 5;
// ---------- tipo de plan: Reroll 5/6/7, Hyper roll, Fast 8, Fast 9 (con una línea que explica cómo jugarla) ----------
// OP.GG dice el nivel y si es reroll; si no hay dato, sale del texto del plan y del costo de los carries.
const PLANC = new Map();
function planDe(c) {
  if (c.tipo === "sinergia") return null;
  if (PLANC.has(c.name)) return PLANC.get(c.name);
  const txt = c.plan || "", og = c.og;
  const ca = (c.carries || []).filter(n => cost(n) <= 5), cc = ca.length ? Math.max(...ca.slice(0, 2).map(cost)) : 4;
  let tipo, nivel;
  if (/hyper/i.test(txt)) { tipo = "hyper"; nivel = 5; }
  else if (og && og.level) { tipo = og.reroll ? "reroll" : "fast"; nivel = og.reroll ? ({ 1: 5, 2: 6, 3: 7, 4: 8 }[Math.min(4, cc)] || og.level) : Math.min(9, og.level); } // OP.GG da el nivel FINAL; en reroll se rolea según el costo de los carries
  else if (/reroll|lv\s*\d/i.test(txt)) { tipo = "reroll"; nivel = +(txt.match(/\d+/)?.[0] || 0) || ({ 1: 5, 2: 6, 3: 7 }[cc] || 7); }
  else { tipo = "fast"; nivel = /9|10/.test(txt) || c.nivel9 ? 9 : 8; }
  if (tipo === "reroll" && nivel <= 5 && cc <= 1) tipo = "hyper";
  if (tipo === "fast" && nivel < 8) tipo = "reroll"; // "nivel 7" sin reroll = slow roll en 7
  // a quién rolear: en reroll los carries baratos (para 3★); en fast los caros
  const baratos = (c.carries || []).filter(n => cost(n) <= Math.max(3, nivel - 4)).slice(0, 2).map(pretty);
  const caros = (c.carries || []).filter(n => cost(n) >= 4).slice(0, 2).map(pretty);
  const y = l => l.join(" y ");
  const p = tipo === "hyper" ? { et: "Hyper roll", f: "reroll",
      desc: `Quedate en nivel 4–5 y roleá casi todo el oro desde 2-1 hasta tener ${y(baratos) || "tus carries"} de 3★. Ganá rachas temprano y después subí.` }
    : tipo === "reroll" ? { et: `Reroll ${nivel}`, f: "reroll",
      desc: `Subí a ${nivel} en ${{ 5: "2-5 / 3-1", 6: "3-2", 7: "3-5 / 4-1", 8: "4-2" }[nivel] || "4-1"} y roleá lento (dejando 50 de oro) hasta 3★ ${y(baratos) || "tus carries"}. Con todo listo, subí de nivel para cerrar.` }
    : nivel >= 9 ? { et: "Fast 9", f: "f9",
      desc: `Economía fuerte: nivel 8 en 4-2, nivel 9 en 5-1 y recién ahí roleá por ${y(caros) || "los de 5"}. Hace falta vida: armá un tablero que aguante.` }
    : { et: "Fast 8", f: "f8",
      desc: `Ahorrá y no rolees antes de tiempo: nivel 8 en 4-1 / 4-2 y roleá por ${y(caros) || "tus carries de 4"}. Mientras tanto, los ítems a quien los lleve.` };
  p.tipo = tipo; p.nivel = nivel;
  PLANC.set(c.name, p);
  return p;
}
// ---------- camino: tableros baratos para aguantar early y mid hasta llegar a la comp final ----------
// Se arma solo: usa las sinergias de la comp final, prefiere unidades que después quedan, y solo costos que salen en ese nivel.
const AP = ["JG", "Deathcap", "Morello", "Void", "Archangel", "BlueBuff", "Adaptive", "Nashor", "Gunblade", "Ionic"];
const AD = ["IE", "LW", "Guinsoo", "Deathblade", "GS", "Kraken", "RedBuff", "BT", "Sterak", "HoJ", "Titan", "EoN", "Flail"];
const tipoDanio = (n, c) => { const it = itemsDe(n, c); const a = it.filter(k => AP.includes(k)).length, d = it.filter(k => AD.includes(k)).length; return a > d ? "AP" : d > a ? "AD" : ""; };
function armarEtapa(final, nUnits, maxCost, previo, forzar = []) {
  // NO depende de lo que tenés (9/12: con cada compra cambiaban los de relleno y el usuario veía la comp "cambiando sola",
  // con Viego / Elise que no son de la comp). Desbloqueables solo si son de la comp.
  const W = contar(final), enFinal = new Set(final), prev = new Set(previo || []), mine = new Set();
  const pool = Object.keys(D.champs).filter(n => traitsOf(n).length && cost(n) <= maxCost && (!info(n).u || enFinal.has(n)));
  // los carries del reroll van sí o sí (y no se cambian después)
  const fijos = forzar.filter(n => D.champs[n] && cost(n) <= maxCost).slice(0, nUnits);
  const extra = n => (enFinal.has(n) ? 4 : 0) + (prev.has(n) ? 3.5 : 0) + traitsOf(n).filter(t => W[t]).length * 1.2 + (mine.has(n) ? 2 : 0) + cost(n) * 0.4;
  const puntaje = us => {
    let s = 0;
    for (const [t, v] of Object.entries(contar(us))) { const bp = cortesDe(t); if (!bp) continue; const k = bp.filter(b => b <= v).length; for (let i = 1; i <= k; i++) s += 3 * (W[t] ? 1 + W[t] : 0.35) * Math.sqrt(i); } // sinergias de la comp final valen mucho más
    return s + us.reduce((a, n) => a + extra(n), 0);
  };
  const us = [...fijos];
  while (us.length < nUnits) {
    let m = null, mp = -1e9;
    for (const n of pool) if (!us.includes(n)) { const p = puntaje([...us, n]); if (p > mp) { mp = p; m = n; } }
    if (!m) break; us.push(m);
  }
  let base = puntaje(us);
  for (let v = 0; v < 3; v++) {
    let mejoro = false;
    for (let i = 0; i < us.length; i++) for (const n of pool) {
      if (us.includes(n) || fijos.includes(us[i])) continue; const pr = us.slice(); pr[i] = n;
      const p = puntaje(pr); if (p > base + 0.01) { us[i] = n; base = p; mejoro = true; }
    }
    if (!mejoro) break;
  }
  return us.sort((a, b) => cost(a) - cost(b));
}
// ---------- desbloqueables en el camino (22/12, "sin asumir que los BLOQUEADOS estén desbloqueados") ----------
// reqDe: qué pide el texto "u" de datos.js, en algo que se pueda revisar contra un tablero. Lo que depende de la partida
// (asesinatos, daño, rerrolear antes del carrusel, ganar seguidas) no se puede ver: cuenta solo lo que sí (nivel, rasgos).
const REQ = new Map();
function reqDe(n) {
  n = pretty(n); if (REQ.has(n)) return REQ.get(n);
  const u = info(n).u || "", todos = Object.keys(D.champs), lo = u.toLowerCase();
  const rasgosEn = s => [...new Set(todos.flatMap(traitsOf))].filter(t => t !== "Collab" && s.toLowerCase().includes(t.toLowerCase()));
  const alts = u.split(" · ").map(p => {
    const r = { nivel: +(p.match(/nivel\s+(\d+)/i) || [])[1] || 0 };
    let m;
    if ((m = p.match(/(\d+)\+?\s+rasgos\s+no\s+únicos/i))) r.noUnicos = +m[1];
    else if ((m = p.match(/(\d+)\s+(.+?)\s+distint/i))) r.distintos = [+m[1], rasgosEn(m[2])];
    else if ((m = p.match(/(\d*)\s*niveles de estrella(?: de)? (.+?)(?:,|$)/i))) r.estrellas = [+m[1] || 4, rasgosEn(m[2])];
    // "Rasgos A/B/C activos" (era Galio, que resultó libre: 22/12): alcanza con uno de esos rasgos
    else if ((m = p.match(/^Rasgos (.+?) activos/i))) { r.alguno = rasgosEn(m[1]); r.nivel = 0; }
    else { const ts = rasgosEn(p); if (ts.length) r[/\b(un|en un)\b/i.test(p) ? "alguno" : "activoUno"] = ts; }
    const nom = todos.filter(m2 => m2 !== n && nombraA(p, m2));
    if (nom.length) r.nombra = nom;
    return r;
  });
  REQ.set(n, alts); return alts;
}
// ¿se desbloquea n con este tablero (solo unidades que ya salen) en este nivel? estrellas: 2★ desde nivel 6
function cumple(n, us, nv) {
  const cnt = contar(us), act = t => (cnt[t] || 0) >= ((cortesDe(t) || [1])[0]), est = nv >= 6 ? 2 : 1;
  return reqDe(n).some(r => {
    if (r.nivel && nv < r.nivel) return false;
    if (r.nombra && !r.nombra.some(m => us.includes(m))) return false;
    if (r.noUnicos && activosNoUnicos(cnt).length < r.noUnicos) return false;
    if (r.distintos && us.filter(m => traitsOf(m).some(t => r.distintos[1].includes(t))).length < r.distintos[0]) return false;
    if (r.estrellas && us.filter(m => traitsOf(m).some(t => r.estrellas[1].includes(t))).length * est < r.estrellas[0]) return false;
    if (r.activos && !r.activos.every(act)) return false;
    if (r.activoUno && !r.activoUno.some(act)) return false;
    if (r.alguno && !us.some(m => traitsOf(m).some(t => r.alguno.includes(t)))) return false;
    return true;
  });
}
// recorre los pasos [{nv, us}] (el último = el Final, que NO se cambia: es la comp tal cual) y en cada uno deja solo los
// bloqueados que ya se pudieron desbloquear. Los que no: en su lugar va otro que sí sale (primero uno de la comp, después
// el que más sinergias de la comp suma). Si para desbloquearlo hace falta uno más en su lugar (Smeech: 9 sinergias con 9
// unidades), ese "primero" queda anotado en pre: [[bloqueado, el que va antes]].
function liberarPasos(c, etapas) {
  // lo que ya tenés de la comp está desbloqueado (los tuyos que no son de la comp no se usan de relleno: el camino es fijo)
  const final = c.units.map(pretty), W = contar(final), res = [];
  const ya = new Set(Object.keys(S.copies).filter(n => S.copies[n]).map(pretty).filter(n => final.includes(n)));
  const sale = m => !info(m).u || ya.has(m);
  const valor = (m, us) => (final.includes(m) ? 10 : 0) + traitsOf(m).filter(t => W[t]).length * 2 + Object.entries(contar([...us, m])).filter(([t, v]) => W[t] && v >= ((cortesDe(t) || [1])[0])).length + cost(m) * 0.3;
  etapas.forEach((e, i) => {
    const esFin = i === etapas.length - 1, cmax = (COSTO_NIVEL[e.nv] || 5) + (esFin ? 1 : 0);
    let us = e.us.map(pretty);
    // lo que se desbloqueó jugando el nivel anterior (Kobuko en nivel 4 → Tristana entra en el 5)
    if (i) { const pv = res[i - 1]; for (const x of us) if (!sale(x) && cumple(x, pv.us.filter(sale), pv.nv)) ya.add(x); }
    // los bloqueados que se van desbloqueando con lo que hay (uno puede abrir a otro: Thresh da Vocalista para Galio)
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      let cambio = false;
      for (const x of us) if (!sale(x) && cumple(x, us.filter(sale), e.nv)) { ya.add(x); cambio = true; }
      if (!cambio) break;
    }
    const pre = [], cambios = [];
    for (const x of us.filter(m => !sale(m))) {
      const base = us.filter(m => m !== x && sale(m));
      const cand = Object.keys(D.champs).filter(m => traitsOf(m).length && sale(m) && !us.includes(m) && cost(m) <= cmax + 1);
      // ¿con uno en su lugar se desbloquea? (ese va primero y después sale)
      // también otro bloqueado que ya se desbloquea con lo que hay (Tristana pide Hyperpop activo: Ziggs + Kobuko, y Kobuko sale con Ziggs)
      const cand2 = [...cand, ...Object.keys(D.champs).filter(m => info(m).u && !sale(m) && !us.includes(m) && cost(m) <= cmax + 1 && cumple(m, base, e.nv))];
      const abre = cand2.filter(m => cumple(x, [...base, m], e.nv)).sort((a, b) => !!info(a).u - !!info(b).u || valor(b, base) - valor(a, base))[0];
      // en el Final: "primero va abre y cuando sale x, lo cambiás". En los otros pasos va el que lo desbloquea y x entra
      // en el paso siguiente (así no se juntan varios "primero" en un mismo nivel)
      if (esFin) { if (abre) ya.add(x); pre.push([x, abre || null]); continue; }
      const otro = (abre && cost(abre) <= cmax ? abre : null) || cand.filter(m => cost(m) <= cmax).sort((a, b) => valor(b, base) - valor(a, base))[0];
      if (otro) { us[us.indexOf(x)] = otro; cambios.push([x, otro]); if (info(otro).u) ya.add(otro); }
    }
    res.push({ ...e, us, pre, cambios });
  });
  return res;
}
const notaPre = pre => pre.filter(([x]) => !S.copies[pretty(x)]).map(([x, m]) => m
  ? `<span class="prebl">Primero <b>${esc(m)}</b> en el lugar de ${esc(x)}: así se desbloquea ${esc(x)} (${esc(info(x).u)}); cuando salga, cambialo.</span>`
  : `<span class="prebl">${esc(x)} puede no salir con este tablero (${esc(info(x).u)}): mientras, poné otra en su lugar.</span>`).join(" ");
const CAMINO = new Map();
// costo máximo que conviene meter en cada nivel (lo que sale seguido en la tienda) y en qué ronda se sube
const COSTO_NIVEL = { 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 5, 10: 5 };
function camino(c) {
  const k = c.name + "|" + c.units.join(",") + "|" + c.units.filter(n => S.copies[pretty(n)]).join(",");
  if (CAMINO.has(k)) return CAMINO.get(k);
  const p = planDe(c) || { tipo: "fast", nivel: 8 };
  const carry = (c.carries || []).find(n => rol(n, c) !== "frente") || c.units[0], td = tipoDanio(carry, c);
  const holder = us => { if (us.includes(carry)) return carry;
    const r = us.filter(n => rol(n) !== "frente").sort((a, b) => (tipoDanio(b) === td) - (tipoDanio(a) === td) || cost(b) - cost(a)); return r[0] || us[us.length - 1]; };
  const rr = p.tipo === "reroll" || p.tipo === "hyper", N = p.nivel;
  const nFinal = Math.max(c.units.length, 4), nueve = !rr && N >= 9;
  const baratos = rr ? (c.carries || []).filter(n => cost(n) <= Math.max(3, N - 4)) : [];
  // ronda en que se sube a cada nivel según el plan
  const ronda = nv => rr
    ? (nv === N ? { 4: "2-1", 5: "2-5 / 3-1", 6: "3-2", 7: "3-5 / 4-1", 8: "4-1 / 4-2" }[nv] || "4-1"
      : nv < N ? { 3: "1-4", 4: "2-1", 5: "2-5", 6: "3-2" }[nv] || ""
      : nv === N + 1 ? "con los 3★ listos" : { 6: "3-5", 7: "4-1", 8: "4-2 / 4-5", 9: "5-1 / 5-2", 10: "6-1" }[nv] || "")
    : { 3: "1-4", 4: "2-1", 5: "2-5", 6: "3-2", 7: nueve ? "3-5 / 4-1" : "3-5", 8: nueve ? "4-2" : "4-1 / 4-2", 9: "5-1 / 5-2", 10: "6-1" }[nv] || "";
  // nivel de la comp final: el de su plan como mínimo (si la comp trae menos unidades, se completa con las que mejor suman)
  const nvFin = Math.min(10, Math.max(nFinal, N));
  // el Final es la comp tal cual: si trae menos unidades que el nivel, quedan lugares libres (antes se completaba con
  // unidades que no son de la comp, ej. Elise en Arcanólogo Mel)
  const final = c.units.slice(), libres = Math.max(0, nvFin - final.length);
  // un paso por nivel: de 4 hasta el anterior a la comp final (en reroll también los niveles después de rolear;
  // si la comp final ES el nivel de rolear, el Final es el paso de rolear)
  const ultimo = nvFin - 1;
  // lo único que cambia el camino (9/12, lo pidió el usuario): una unidad de la comp de más adelante que YA tenés entra
  // antes, en el lugar de una de relleno (la más barata). El resto del camino es fijo.
  const fin0 = new Set(final), ci = n => (c.carries || []).indexOf(n);
  const tengo = final.filter(n => S.copies[pretty(n)]).sort((a, b) => (ci(a) < 0 ? 9 : ci(a)) - (ci(b) < 0 ? 9 : ci(b)) || cost(b) - cost(a));
  const pasos = []; let prev = null, base = null;
  for (let nv = Math.min(4, ultimo); nv <= ultimo; nv++) {
    // las de la comp que ya se pueden pagar a ese nivel van sí o sí (el relleno solo completa lo que falta)
    const deLaComp = final.filter(n => cost(n) <= (COSTO_NIVEL[nv] || 2) && !baratos.includes(n)).sort((a, b) => cost(b) - cost(a));
    base = armarEtapa(final, nv, COSTO_NIVEL[nv] || 2, base, [...baratos, ...deLaComp]);
    const us = base.slice(), adel = [];
    for (const n of tengo) {
      if (us.includes(n)) continue;
      const rel = us.filter(x => !fin0.has(x)).sort((a, b) => cost(a) - cost(b))[0];
      if (!rel) break;
      us[us.indexOf(rel)] = n; adel.push([n, rel]);
    }
    us.sort((a, b) => cost(a) - cost(b));
    // el que lleva los ítems no cambia de paso en paso (salvo que llegue el carry o que salga del tablero)
    const hp = pasos[pasos.length - 1]?.h, h = hp && us.includes(hp) && !us.includes(carry) ? hp : holder(us);
    pasos.push({ nv, ronda: ronda(nv), us, adel, entran: prev ? us.filter(n => !prev.includes(n)) : [], salen: prev ? prev.filter(n => !us.includes(n)) : [], h });
    prev = us;
  }
  // 22/12: los bloqueados entran recién cuando el tablero de antes los pudo desbloquear
  const lib = liberarPasos(c, [...pasos.map(p => ({ nv: p.nv, us: p.us })), { nv: nvFin, us: final }]);
  let ant = null;
  pasos.forEach((p, i) => { const l = lib[i];
    if (l.cambios.length) { p.us = l.us.slice().sort((a, b) => cost(a) - cost(b)); p.adel = (p.adel || []).filter(([n]) => p.us.includes(n));
      if (!p.us.includes(p.h)) p.h = holder(p.us); }
    p.pre = l.pre; p.bloq = l.cambios;
    p.entran = ant ? p.us.filter(n => !ant.includes(n)) : []; p.salen = ant ? ant.filter(n => !p.us.includes(n)) : []; ant = p.us; });
  const preFin = lib[lib.length - 1].pre;
  // plan B: si no llegás al nivel de la comp final, el mejor tablero con un nivel menos (puede usar costos más altos)
  const nB = nvFin - 1, ultP = pasos[pasos.length - 1];
  let planB = null;
  if (!rr && nB >= 6) { const b = armarEtapa(final, nB, Math.min(5, (COSTO_NIVEL[nB] || 4) + 1), ultP?.us); if (!ultP || b.join() !== ultP.us.join()) planB = b; }
  const res = { armado: true, libres, rr, N, nvFin, final, baratos, pasos, planB, carry, preFin, hB: planB && holder(planB), rondaFin: ronda(nvFin), ronda };
  if (CAMINO.size > 50) CAMINO.clear();
  CAMINO.set(k, res); return res;
}
// el camino con los tableros de OP.GG (así el texto dice lo mismo que el tablero de arriba): unidades, quién lleva
// los ítems y la nota de cada nivel salen de OP.GG; la ronda y los consejos, del plan de la comp
function caminoOpgg(c, pr) {
  const cm = camino(c), nvs = Object.keys(pr.b).map(Number).sort((a, b) => a - b), pasos = []; let prev = null;
  for (const nv of nvs) {
    // mismo orden que en el paso anterior (los que siguen primero, los que entran al final): se lee como la build
    const L = pr.b[nv], todos = L.map(u => champProg(u[0]));
    const us = prev ? [...prev.filter(n => todos.includes(n)), ...todos.filter(n => !prev.includes(n))] : todos;
    // 13/12: "el que lleva los ítems" = el de los ítems de DAÑO (los de tanque no cuentan; Nasus con Gárgola + Corona
    // empataba con Kayn con IE + Deathblade y decía "Ítems en Nasus" con la nota de OP.GG "Kayn lleva los objetos")
    const TANQ = /gargoyle|warmog|bramble|dragon|sunfire|redemption|evenshroud|steadfast|crownguard|protector|thornmail|mercury|spirit visage|gaurdian|guardian|frozen heart|stoneplate/i;
    const dmg = u => (u[5] || []).filter(i => !TANQ.test(i)).length;
    const conIt = L.filter(u => (u[5] || []).length).sort((a, b) => dmg(b) - dmg(a) || b[5].length - a[5].length || b[4] - a[4]);
    let hU = conIt[0] || L.find(u => u[4]);
    // si la nota de OP.GG nombra a quien lleva los objetos, manda la nota
    const nm = (pr.no[nv] || "").match(/^(.+?) lleva(?:n)? (?:los )?objetos/i);
    if (nm) { const u = L.find(u => champProg(u[0]) === pretty(nm[1].trim()) || u[0] === nm[1].trim()); if (u) hU = u; }
    const h = hU ? champProg(hU[0]) : us[0];
    pasos.push({ nv, ronda: cm.ronda(nv), us, entran: prev ? us.filter(n => !prev.includes(n)) : [], salen: prev ? prev.filter(n => !us.includes(n)) : [], h, nota: pr.no[nv], pre: pr.pre?.[nv] || [] });
    prev = us;
  }
  const ult = pasos.pop();
  return { ...cm, pasos, final: ult.us, nvFin: ult.nv, rondaFin: ult.ronda, planB: null, notaFin: ult.nota, preFin: ult.pre };
}
function htmlCamino(c, pr, sinOtras, cmO) {
  const cm = cmO || (pr && !pr.prog ? caminoOpgg(c, pr) : camino(c)), fin = new Set(cm.final), ok = new Set(owned().map(key));
  // guía "Con tu tablero": las tuyas van con sus estrellas y una línea dice a quién reemplazan (o que ya no entran)
  const mant = cm.mant || new Set(), estr = n => "★".repeat(unidades(n)[0] || 1);
  let mantAnt = new Set();
  const notaMant = (sw, us) => { if (!mant.size) return "";
    const ahora = new Set([...mant].filter(n => us.includes(n)));
    const sale = [...mantAnt].filter(n => !ahora.has(n)); mantAnt = ahora;
    const l = sw.map(([k, x]) => `<b>${esc(k)} ${estr(k)}</b> ${x ? `en lugar de ${esc(x)}` : "en el lugar libre"}`);
    if (sale.length) l.push(`<b>${sale.map(esc).join(", ")}</b> ya no ${sale.length > 1 ? "entran" : "entra"}: ${sale.length > 1 ? "vendelas" : "vendela"}`);
    return l.length ? `<span class="mantn">${l.join(" · ")}</span>` : ""; };
  const sins = us => Object.entries(contar(us)).map(([t, v]) => { const bp = cortesDe(t); return bp && bp[0] <= v ? [t, v] : null; }).filter(Boolean).sort((a, b) => b[1] - a[1])
    .map(([t, v]) => `<span class="mini">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("");
  // cada paso lleva su nivel (data-nivp): tocándolo se ve ese nivel en la progresión de OP.GG, y el elegido se marca
  // piezas que entran en los niveles que vienen (para comprarlas/guardarlas cuando salgan en la tienda y no pasarlas de largo)
  const todos = [...cm.pasos.map(p => ({ nv: p.nv, us: p.us })), { nv: cm.nvFin, us: cm.final }];
  const proxDe = us => { const ya = new Set(us), m = new Map();
    // 13/12: también las temporales (Viego en nivel 6 no salía): van con borde punteado y "temporal" en el cartel
    // 22/12: los bloqueados no "salen" en la tienda (están en "Para desbloquear")
    for (const p of todos) for (const n of p.us) if (!ya.has(n) && !m.has(n) && p.nv > 0 && !(info(n).u && !S.copies[pretty(n)])) m.set(n, p.nv);
    return [...m].filter(([, nv]) => nv); };
  const htmlProx = (us, nv) => { const l = proxDe(us).filter(([, v]) => v > nv); if (!l.length) return "";
    // 12/12: solo caritas con el nivel en que entran (el nombre y el costo, al pasar el mouse)
    return `<div class="prox pprox"><span>Si salen, comprá también:</span>${l.map(([n, v]) => `<span class="pxn${ok.has(key(n)) ? " own" : ""}${fin.has(n) ? "" : " tmp"}" title="${esc(pretty(n))} · ${cost(n)} de oro · entra en nivel ${v}${fin.has(n) ? "" : " · temporal: después sale"}"><i class="${ok.has(key(n)) ? "own" : ""}" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}"><img src="${esc(icono(n))}" alt="" onerror="this.remove()"><em>${v}</em></i><small>${esc(pretty(n))}</small></span>`).join("")}</div>`; };
  // desbloqueables que entran en un paso y todavía no tenés: aviso (11/12, Zac entraba en nivel 7 como si saliera en la
  // tienda; el usuario vendió a Taric y nunca lo desbloqueó)
  const vistosF = new Set(); let prevF = [];
  const avisoBloq = us => {
    const nuevosB = us.filter(n => info(n).u && !vistosF.has(n) && !S.copies[pretty(n)]);
    us.forEach(n => vistosF.add(n));
    prevF = us;
    // 12/12 (mucho texto): UNA línea por paso con los nombres; el cómo está en "Para desbloquear" (tocar la línea lo abre)
    if (!nuevosB.length) return "";
    const y = l => l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : l[0];
    return `<div class="bloqav" data-verdesb="1" title="${esc(nuevosB.map(n => `${n}: ${info(n).u}`).join(" · "))}"><span class="blk"></span><span><b>${esc(y(nuevosB))}</b> no ${nuevosB.length > 1 ? "salen" : "sale"} en la tienda: ${nuevosB.length > 1 ? "hay que desbloquearlos" : "hay que desbloquearlo"}.</span><u title="Ver cómo desbloquearlos (arriba)"><svg width="11" height="11" viewBox="0 0 10 10"><path d="M5 8.5V1.8M2 4.6 5 1.6l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></u></div>`;
  };
  // 25/12: la que tenés en la BANCA (todavía no en el tablero) va a color con un iconito de banco
  const enTab = n => S.board.has(n) || S.board.has(pretty(n));
  const fila = (tit, cuando, us, nota, cls = "", nuevos = [], prox = "") => { const nvF = +(tit.match(/^(?:Nivel|Final · nivel) (\d+)/) || [])[1] || 0;
    const av = avisoBloq(us);
    return `<div class="etapa ${cls}${nvF && nvF === S.nivSel ? " act" : ""}"${nvF ? ` data-nivp="${nvF}"` : ""}><div class="eh"><b>${tit}</b><span>${cuando}</span></div>
    <div class="units">${us.map(n => tile(n, { stars: mant.has(n) ? unidades(n)[0] || 1 : 0, mk: [...(cls.includes("final") ? [] : [fin.has(n) ? "fijo" : "tmp"]), ...(nuevos.includes(n) ? ["nvo"] : [])], cls: (mant.has(n) ? "mant " : fin.has(n) ? "queda " : cm.armado ? "relleno " : "") + (ok.has(key(n)) ? (enTab(n) ? "own " : "own banca ") : ""), attr: !fin.has(n) && cm.armado ? 'title="No es de la comp: va de relleno hasta que lleguen las de la comp"' : ok.has(key(n)) && !enTab(n) ? 'title="La tenés en la banca: guardala para cuando suba a este nivel"' : "" })).join("")}</div>
    <div class="tabs">${sins(us)}</div>${nota ? `<div class="en">${nota}</div>` : ""}${av}${prox}</div>`; };
  const ba = cm.baratos.map(esc).join(", ") || esc(cm.carry);
  const ult = cm.pasos[cm.pasos.length - 1]?.us || [];
  const pasa = cm.final.filter(n => !ult.includes(n)).sort((a, b) => cost(b) - cost(a)).slice(0, 4);
  const notaPaso = (p, i) => {
    const ad = (p.adel || []).length ? `Ya tenés <b>${p.adel.map(([n]) => esc(n)).join(", ")}</b>: ${p.adel.length > 1 ? "ponelas" : "ponela"} ya, en lugar de ${p.adel.map(([, r]) => esc(r)).join(", ")}. ` : "";
    return ad + notaPre(p.pre || []) + notaPaso0(p, i);
  };
  // 12/12 (menos texto): los que entran ya van marcados con "+" en la carita; queda una línea de qué hacer y otra con ítems / salen
  const notaPaso0 = (p, i) => {
    const hp = cm.pasos[i - 1]?.h;
    const det = [hp && hp !== p.h ? `Pasale los ítems a <b>${esc(p.h)}</b>` : `Ítems en <b>${esc(p.h)}</b>`, p.salen.length ? `salen ${p.salen.map(esc).join(", ")}` : ""].filter(Boolean).join(" · ");
    const acc = cm.rr ? (p.nv === cm.N ? `<b>Roleá acá</b> (dejando 50 de oro) hasta 3★ <b>${ba}</b>` : p.nv < cm.N ? `Guardá las copias de <b>${ba}</b>, no rolees`
      : p.nv === cm.N + 1 ? "Juntá oro y subí; roleá solo para 2★ de los nuevos" : "Juntá oro y subí")
      : p.nv <= 5 ? "Jugá lo más fuerte que tengas y cuidá la racha" : p.nv <= 7 ? "No rolees: juntá 50 de oro"
      : cm.nvFin >= 9 ? "Roleá un poco si perdés mucha vida; si no, juntá para el 9" : "Roleá para completar la comp";
    // 13/12: el usuario sacó los comentarios de cada paso (Guardá las copias…, Ítems en…, nota de OP.GG); queda solo "Roleá acá"
    return ""; // (13/12) tampoco "Roleá acá"
  };
  // con la progresión arriba, el camino arranca en el nivel elegido (los de antes se esconden): así al subir de nivel
  // no hay que bajar y se sigue viendo la comp y lo que falta
  const desde = S.nivSel || 0, ocultos = cm.pasos.filter(p => p.nv < desde).length;
  let h = `<div class="sub"${S.nivSel ? ' style="margin-top:18px"' : ""}>Camino · nivel por nivel${S.nivSel ? `<span>${ocultos ? `desde nivel ${desde} · ` : ""}tocá otro nivel arriba</span>` : ""}</div>`
    + `<div class="pley cley"><i class="mk fijo">✓</i>se queda <i class="mk tmp">−</i>temporal <i class="mk nvo">+</i>entra en este nivel<span class="leyown">apagada = no la tenés · <i class="leyb"></i>en la banca</span></div>`
    + cm.pasos.map((p, i) => { const nm = notaMant(p.sw || [], p.us);
      return p.nv < desde ? "" : fila(`Nivel ${p.nv}`, p.ronda, p.us, notaPaso(p, i) + nm, "nivp" + (cm.rr && p.nv === cm.N ? " roll" : ""), p.entran, htmlProx(p.us, p.nv)); }).join("")
    + fila(`Final · nivel ${cm.nvFin}`, cm.rondaFin, cm.final,
      notaMant(cm.swFin || [], cm.final) + notaPre(cm.preFin || []) + ((r => r ?` <span class="embn">Con tu emblema: ${r.quien.map(([t, n]) => `${esc(t)} en <b>${esc(n)}</b>`).join(", ")}${r.cambios.length ? `; sacá ${r.cambios.map(([a, b]) => `<b>${esc(a)}</b> → <b>${esc(b)}</b>`).join(", ")}` : ""}.</span>` : "")(conEmblema(c, cm.final, cm.nvFin))), "final" + (cm.rr && cm.nvFin === cm.N ? " roll" : ""), cm.final.filter(n => !ult.includes(n)));
  if (cm.planB) h += `<div class="planb">` + fila(`Plan B · si no llegás a nivel ${cm.nvFin}`, `quedate en ${cm.planB.length}`, cm.planB,
    `Sin oro o sin vida para subir: armá este tablero y roleá para 2★. Ítems en <b>${esc(cm.hB)}</b>.`) + `</div>`;
  return h + (sinOtras ? "" : htmlParecidas(c, ult));
}
// comp sugerida: las otras que también encajan con lo que tenés, para elegirlas de un toque (8/12: el usuario iba por
// Clásica Jhin y la sugerida era Clásica Renata, que comparte casi todo; la de Jhin quedaba perdida en la lista)
function htmlTambien(fija, list) {
  const vistos = new Set([pretty((fija.carries || [])[0] || "")]);
  const otras = list.filter(c => c !== fija && c.tipo === "web" && c.own.length >= 3 && c.pts >= fija.pts - 4)
    .filter(c => { const k = pretty((c.carries || [])[0] || c.name); if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 3);
  if (!otras.length) return "";
  return `<div class="tambien"><span>También encajan:</span>${otras.map(c => `<button class="pill" data-comp="${esc(c.name)}" title="Usar esta comp">${tile((c.carries || c.units)[0])}${esc(c.name)} <em>${c.own.length}/${c.units.length}</em></button>`).join("")}</div>`;
}
// otras comps a las que podés pasarte con lo que ya armaste (comparten más unidades con tu mid y lo que tenés)
function htmlParecidas(c, mid) {
  const base = new Set([...mid, ...owned()]);
  const otras = compsWeb().filter(o => o.name !== c.name)
    .map(o => ({ o, n: o.units.filter(u => base.has(u)).length }))
    .filter(x => x.n >= 3).sort((a, b) => b.n - a.n || (a.o.og?.st?.avg ?? 9) - (b.o.og?.st?.avg ?? 9)).slice(0, 3);
  if (!otras.length) return htmlConLoTuyo(c);
  return `<div class="otras"><div class="otras-t">Comps en base a tu elección</div>` + otras.map(({ o, n }) =>
    `<div class="etapa par otra" data-comp="${esc(o.name)}"><div class="eh"><b>${esc(o.name)}</b><span>comparte ${n} · ${esc(planDe(o)?.et || o.plan || "")}${o.og?.st?.avg ? ` · pos. ${o.og.st.avg.toFixed(2)}` : ""}</span></div>
      <div class="units">${o.units.map(u => tile(u, { cls: base.has(u) ? "own" : "" })).join("")}</div></div>`).join("") + `</div>` + htmlConLoTuyo(c, otras.map(x => x.o.name));
}
// 13/12: caja secundaria, mismo estilo: comps que salen con lo que tenés AHORA en el tablero y la banca (sin el camino)
function htmlConLoTuyo(c, ya = []) {
  const mios = new Set(owned()); if (mios.size < 2) return "";
  const l = compsWeb().filter(o => o.name !== c.name && !ya.includes(o.name))
    .map(o => ({ o, n: o.units.filter(u => mios.has(u)).length }))
    .filter(x => x.n >= 2).sort((a, b) => b.n - a.n || (TIER[a.o.tier] ?? 9) - (TIER[b.o.tier] ?? 9) || (a.o.og?.st?.avg ?? 9) - (b.o.og?.st?.avg ?? 9)).slice(0, 3);
  if (!l.length) return "";
  return `<div class="otras mias"><div class="otras-t">Con lo que tenés ahora</div>` + l.map(({ o, n }) =>
    `<div class="etapa par otra" data-comp="${esc(o.name)}"><div class="eh"><b>${esc(o.name)}</b><span>tenés ${n} de ${o.units.length} · ${esc(planDe(o)?.et || o.plan || "")}${o.og?.st?.avg ? ` · pos. ${o.og.st.avg.toFixed(2)}` : ""}</span></div>
      <div class="units">${o.units.map(u => tile(u, { cls: mios.has(u) ? "own" : "" })).join("")}</div></div>`).join("") + `</div>`;
}

// la estrategia de ESTA comp según su plan (Hyper roll / Reroll N / Fast 8 / Fast 9), con sus carries y cuándo subir
function estrategia(c) {
  const p = planDe(c); if (!p) return null;
  const N = p.nivel, y = l => l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : l[0] || "";
  const baratos = (c.carries || []).filter(n => cost(n) <= Math.max(3, N - 4)).slice(0, 3).map(pretty);
  const caros = (c.carries || []).filter(n => cost(n) >= 4).slice(0, 2).map(pretty);
  const ba = y(baratos) || "tus carries", ca = y(caros) || "tus carries de costo 4–5";
  if (p.tipo === "hyper") return { titulo: `Hyper roll · ${ba}`, niveles: [["2-5", 5], ["4-1", 6], ["4-5", 7], ["5-1", 8]], pasos: [
    ["Etapa 2", `Comprá todas las copias de ${ba} que veas. Quedate en nivel 3–4.`],
    ["Economía", "No juntes interés: el oro es para rolear. Lo que importa es llegar rápido a los 3★."],
    ["Cuándo rolear", `Desde 2-1 / 2-5, en nivel 4–5, todo el oro hasta tener ${ba} de 3★.`],
    ["Cómo rolear", "Comprá solo copias de la comp y vendé lo demás. Si ya tenés un 3★, seguí con el otro."],
    ["Después", `Con los 3★ listos, subí a 6–7 en 4-1 y completá sinergias${caros.length ? ` con ${ca}` : ""}.`]] };
  if (p.tipo === "reroll") {
    const ronda = { 5: "2-5 / 3-1", 6: "3-2", 7: "3-5 / 4-1", 8: "4-1 / 4-2" }[N] || "4-1";
    const niv = { 5: [["2-1", 4], ["2-5", 5], ["4-1", 6], ["4-5", 7], ["5-1", 8]], 6: [["2-1", 4], ["2-5", 5], ["3-2", 6], ["4-1", 7], ["4-5", 8]],
      7: [["2-1", 4], ["2-5", 5], ["3-2", 6], ["3-5", 7], ["4-5", 8]] }[N] || [["2-1", 4], ["2-5", 5], ["3-2", 6], ["3-5", 7], ["4-1", 8], ["5-1", 9]];
    return { titulo: `Reroll ${N} · ${ba}`, niveles: niv, pasos: [
      ["Etapa 2", `Juntá pares de ${ba} en la banca y jugá el tablero más fuerte con lo que caiga. Nivel 4 en 2-1 si venís ganando.`],
      ["Economía", `No rolees antes: llegá a 50 de oro (interés máximo) para ${ronda}.`],
      ["Cuándo rolear", `Nivel ${N} en ${ronda} y roleá lento: solo lo que esté arriba de 50 de oro, hasta 3★ ${ba}.`],
      ["Cómo rolear", `Comprá copias de ${ba} y unidades de la comp; vendé lo demás. Si perdés mucha vida, bajá a 30 de oro y roleá más.`],
      ["Después", N >= 8 ? "Con los 3★ listos, volvé a juntar oro y subí a 9 para sumar unidades de 5."
        : `Con los 3★ listos, volvé a juntar oro y subí a ${N + 1}–8${caros.length ? ` para sumar ${ca}` : " para cerrar la comp con unidades de 4"}.`]] };
  }
  if (N >= 9) return { titulo: `Fast 9 · ${ca}`, niveles: [["2-1", 4], ["2-5", 5], ["3-2", 6], ["3-5", 7], ["4-2", 8], ["5-1", 9]], pasos: [
    ["Etapa 2", "Jugá lo más fuerte que tengas (2–3 costos). Racha de victorias o de derrotas, no al medio."],
    ["Economía", "Interés máximo todo el tiempo. Roleá solo lo justo para no bajar de 40 de vida."],
    ["Cuándo rolear", `Nivel 8 en 4-2 y roleá un poco para estabilizar; nivel 9 en 5-1 (4-5 si venís fuerte) y ahí roleá por ${ca}.`],
    ["Cómo rolear", `En 9 buscá ${ca}: con 2★ alcanza. Los ítems, al que los lleve mientras tanto.`],
    ["Después", "Si sobra oro, nivel 10 para meter otra legendaria o activar más sinergias."]] };
  return { titulo: `Fast 8 · ${ca}`, niveles: [["2-1", 4], ["2-5", 5], ["3-2", 6], ["3-5", 7], ["4-1", 8], ["5-1", 9]], pasos: [
    ["Etapa 2", "Jugá lo más fuerte que tengas (2–3 costos) y cuidá la vida. Racha de victorias o de derrotas, no al medio."],
    ["Economía", "Llegá a 50 de oro en 3-2 y no lo bajes: el interés te paga el nivel 8."],
    ["Cuándo rolear", `Nivel 7 en 3-5 y nivel 8 en 4-1 / 4-2: ahí roleá fuerte por ${ca}.`],
    ["Cómo rolear", `Primero ${ca} de 2★ y una línea de adelante que aguante. Los ítems, al que los lleve mientras tanto.`],
    ["Después", "Estabilizado, volvé a juntar oro y subí a 9 si podés para meter unidades de 5."]] };
}
// desbloqueables: qué hay que hacer ANTES para tenerlos, en orden (8/12: la comp de Lulu necesita a Kobuko, que sale
// poniéndole 1 objeto a un Ziggs 2★, y Hyperpop activo; eso no estaba en ningún lado). Sale del texto de "u" en datos.js:
// campeones nombrados (si están bloqueados, primero sus pasos) y rasgos "activos" (si no alcanzan los libres, los que faltan).
const nombraA = (txt, n) => { const nm = pretty(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); return new RegExp(`(^|[^\\p{L}])${nm}([^\\p{L}]|$)`, "u").test(txt); };
// pref: {campeón: orden} = los de la comp primero, después los del camino (11/12: para Galio decía "Vocalista 2: Elise +
// Sett", "Guardaespaldas 2: Kennen + Lillia"… campeones que la comp no juega; ahora usa los de la comp)
function pasosDesbloqueo(n, hechos = new Set(), prof = 0, pref = {}) {
  n = pretty(n); const u = info(n).u; if (!u || hechos.has(n) || prof > 4) return [];
  hechos.add(n);
  const pasos = [], todos = Object.keys(D.champs);
  // campeones que nombra ("Ziggs 2★ con 1 objeto", "Alune o Yone 2★"): con "o" alcanza uno libre
  const nom = todos.filter(m => m !== n && nombraA(u, m));
  const libresN = nom.filter(m => !info(m).u);
  if (!(/ o /.test(u) && libresN.length)) for (const m of nom) if (info(m).u) pasos.push(...pasosDesbloqueo(m, hechos, prof + 1, pref));
  // rasgos que tienen que estar activos
  if (/activo|Hype/i.test(u)) {
    const rasgos = [...new Set(todos.flatMap(traitsOf))].filter(t => u.toLowerCase().includes(t.toLowerCase()));
    for (const t of rasgos) {
      const nvA = +(u.match(/nivel\s+(\d+)/i) || [])[1] || 9, cmA = (COSTO_NIVEL[nvA] || 5) + 1;
      const bp = (cortesDe(t) || [1])[0], miembros = todos.filter(m => m !== n && traitsOf(m).includes(t) && cost(m) <= cmA);
      const libres = miembros.filter(m => !info(m).u || hechos.has(m));
      const orden = (a, b) => (pref[a] ?? 9) - (pref[b] ?? 9) || cost(a) - cost(b);
      const faltan = miembros.filter(m => !libres.includes(m)).sort(orden).slice(0, Math.max(0, bp - libres.length));
      for (const m of faltan) pasos.push(...pasosDesbloqueo(m, hechos, prof + 1, pref));
      const con = [...libres, ...faltan].sort(orden).slice(0, bp);
      pasos.push({ n: null, t, html: `Activá <b>${esc(t)} ${bp}</b>${con.length ? `: ${con.map(esc).join(" + ")}` : ""}` });
    }
  }
  // "5 Pop Playero o Coloso distintos, nivel 7" (11/12, Zac: el usuario vendió a Taric y no salía; la guía no decía cuáles):
  // N campeones DISTINTOS de esos rasgos en el tablero a la vez → cuáles poner (los de la comp primero)
  const md = u.match(/(\d+)\s+(.+?)\s+distint/i);
  if (md) {
    const N = +md[1], rs = [...new Set(todos.flatMap(traitsOf))].filter(t => md[2].toLowerCase().includes(t.toLowerCase()));
    const orden = (a, b) => (pref[a] ?? 9) - (pref[b] ?? 9) || cost(a) - cost(b);
    // los que se consiguen a ese nivel (en nivel 7 no un Vi de 5)
    const nv = +(u.match(/nivel\s+(\d+)/i) || [])[1] || 9, cmax = (COSTO_NIVEL[nv] || 5) + 1;
    const ms = todos.filter(m => m !== n && (!info(m).u || hechos.has(m)) && cost(m) <= cmax && traitsOf(m).some(t => rs.includes(t))).sort(orden);
    if (rs.length && ms.length >= N) {
      const deComp = ms.slice(0, N).filter(m => (pref[m] ?? 9) <= 2).length;
      pasos.push({ n: null, t: rs[0], html: `Tené <b>${N} distintos</b> de ${rs.map(esc).join(" o ")} en el tablero a la vez: ${ms.slice(0, N).map(esc).join(" + ")}`
        + (deComp < N ? ` <span class="dim">(la comp no trae ${N}: no vendas los de relleno que sirvan y sumá otros baratos)</span>` : "") });
    }
  }
  // "Nivel 9 con 9+ rasgos no únicos activos" (22/12, Smeech en Clásica Jhin: la comp sin él activa 8 y nunca salía;
  // la guía no decía que hacía falta UNA unidad más en el lugar libre para llegar a 9)
  const mr = u.match(/(\d+)\+?\s+rasgos\s+no\s+únicos/i);
  if (mr) pasos.push(pasoRasgos(n, +mr[1], +(u.match(/nivel\s+(\d+)/i) || [])[1] || 9, pref, hechos));
  pasos.push({ n, html: `<b>${esc(n)}</b>: ${esc(u)}` });
  return pasos;
}
// rasgo "único" = de un solo campeón (Magnate Discográfico): no cuenta. Activo = llega al primer corte.
const rasgoUnico = t => t !== "Collab" && Object.keys(D.champs).filter(m => enLista(t, traitsOf(m))).length <= 1;
const activosNoUnicos = cnt => Object.entries(cnt).filter(([t, v]) => !t.startsWith("__") && !rasgoUnico(t) && v >= ((cortesDe(t) || [1])[0])).map(([t]) => t);
function pasoRasgos(n, N, nv, pref, hechos) {
  const todos = Object.keys(D.champs), cmax = (COSTO_NIVEL[nv] || 5) + 1;
  const base = todos.filter(m => m !== n && (pref[m] ?? 9) === 0), act = l => activosNoUnicos(contar(l));
  const k0 = act(base).length, adds = [];
  let lista = [...base];
  // el mismo que dice el Final del Camino (liberarPasos), así no dicen dos nombres distintos
  const lp = liberarPasos({ units: [...base, n] }, [{ nv, us: [...base, n] }])[0].pre.find(([x]) => x === n);
  if (lp && lp[1] && act([...base, lp[1]]).length >= N) { adds.push(lp[1]); lista.push(lp[1]); }
  for (let lugar = lista.length; lugar < nv && act(lista).length < N; lugar++) {
    const cand = todos.filter(m => m !== n && !lista.includes(m) && (!info(m).u || hechos.has(m)) && cost(m) <= cmax);
    const mejor = cand.map(m => [m, act([...lista, m]).length]).sort((a, b) => b[1] - a[1] || (pref[a[0]] ?? 9) - (pref[b[0]] ?? 9) || cost(a[0]) - cost(b[0]))[0];
    if (!mejor || mejor[1] <= act(lista).length) break;
    adds.push(mejor[0]); lista.push(mejor[0]);
  }
  const kf = act(lista).length, nuevos = act(lista).filter(t => !act(base).includes(t));
  const ahora = S.syn && Object.keys(S.syn).length ? activosNoUnicos(S.syn).length : null;
  let h = `Llegá a <b>${N} sinergias activas</b> en nivel ${nv} (no cuentan las de un solo campeón). La comp sin ${esc(n)} activa <b>${k0}</b>`;
  if (k0 >= N) h += ": con la comp alcanza.";
  else if (adds.length && kf >= N) h += `: sumá <b>${adds.map(esc).join(" + ")}</b> en el lugar libre (activa ${nuevos.map(esc).join(", ")}) y cuando salga ${esc(n)}, sacalo${adds.length > 1 ? "s" : ""}.`;
  else h += `: con los lugares libres no llega a ${N}; un emblema o una sinergia de 1 de más ayuda.`;
  if (ahora != null) h += ` <span class="dim">Ahora tenés ${ahora} activas.</span>`;
  return { n: null, t: nuevos[0] || null, html: h };
}
function htmlDesbloqueos(c, us) {
  const bloq = [...new Set(us.map(pretty))].filter(n => info(n).u);
  if (!bloq.length) return "";
  const hechos = new Set(), pref = {}, mios = new Set(owned());
  // primero los de la comp (0), los que ya tenés (1), los del camino (2)
  us.map(pretty).forEach((n, i) => { const r = i < c.units.length ? 0 : 2; pref[n] = Math.min(pref[n] ?? 9, r); });
  for (const n of mios) pref[n] = Math.min(pref[n] ?? 9, 1);
  const grupos = bloq.sort((a, b) => cost(a) - cost(b)).map(n => [n, pasosDesbloqueo(n, hechos, 0, pref)]).filter(([, p]) => p.length);
  // 12/12: plegado por defecto (una fila con las caritas); "cómo" abre la lista
  const plano = h => h.replace(/<[^>]+>/g, "");
  const nG = grupos.length;
  const tit = (n, ps) => `${esc(n)}: ${esc(ps.map(p => plano(p.html)).join(" → "))}`;
  const chev = `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const lock = `<svg class="lk" width="12" height="12" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" rx="1.2" fill="currentColor"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
  // 13/12: diseño 2 de 5 (como las cabeceras de Armar / Rivales)
  const cab = `<div class="desbtog" id="desbtog"><span class="dlk">${lock}</span><span class="dtx"><b>Para desbloquear</b><small>${nG === 1 ? "1 campeón no sale" : nG + " campeones no salen"} en la tienda</small></span><span class="dcs">${grupos.map(([n, ps]) => `<span class="dc" title="${tit(n, ps)}"><img src="${esc(icono(n))}" alt="" onerror="this.style.visibility='hidden'"></span>`).join("")}</span><span class="dv${S.desbAb ? " ab" : ""}">${chev}</span></div>`;
  if (!S.desbAb) return `<div class="desb pleg">${cab}</div>`;
  return `<div class="desb">${cab}` +
    grupos.map(([n, ps]) => ps.length === 1 ? `<div class="desb-g"><div class="desb-h">${tile(n)}<span>${ps[0].html}</span></div></div>`
      : `<div class="desb-g"><div class="desb-h">${tile(n)}<b>${esc(n)}</b><span class="dim">· ${ps.length} pasos, en orden</span></div><ol>${ps.map(p =>
      `<li>${p.n ? `<img src="${esc(icono(p.n))}" alt="" onerror="this.remove()">` : p.t ? iconoRasgo(p.t) : ""}<span>${p.html}</span></li>`).join("")}</ol></div>`).join("") + `</div>`;
}
// Guía: el camino nivel por nivel (y a qué otras comps pasarte)
// ---------- emblema que te salió (11/12): se suma a la comp y, SOLO en ese caso, el final puede cambiar ----------
// S.emb = rasgos de los emblemas que tenés (de la partida, no de la comp: sirven si te pasás a otra)
S.emb = (() => { try { const g = JSON.parse(localStorage.getItem("tft_emb")); return g && Date.now() - g.t < 45 * 60000 ? g.r || [] : []; } catch { return []; } })();
const guardarEmb = () => { try { localStorage.setItem("tft_emb", JSON.stringify({ t: Date.now(), r: S.emb })); } catch {} };
// cuenta sinergias con los emblemas puestos (cada emblema en alguien de "us" que no tenga ese rasgo)
function contarEmb(us, embs, c) {
  const cnt = contar(us), usados = new Set(), quien = [];
  for (const t of embs) {
    const q = us.filter(n => !usados.has(n) && !traitsOf(n).includes(t))
      .sort((a, b) => ((c?.carries || []).includes(a)) - ((c?.carries || []).includes(b)) || (rol(a, c) === "frente" ? -1 : 0) - (rol(b, c) === "frente" ? -1 : 0) || cost(b) - cost(a))[0];
    if (q) { usados.add(q); cnt[t] = (cnt[t] || 0) + 1; quien.push([t, q]); }
  }
  return { cnt, quien };
}
function conEmblema(c, final, nvFin) {
  const embs = S.emb || []; if (!embs.length) return null;
  const W = contar(final), fijos = new Set((c.carries || []).map(pretty));
  const valor = us => { let s = 0;
    for (const [t, v] of Object.entries(contarEmb(us, embs, c).cnt)) { const bp = cortesDe(t); if (!bp) continue;
      const k = bp.filter(b => b <= v).length; for (let i = 1; i <= k; i++) s += (W[t] ? 1.5 : 1) * Math.sqrt(i) * (embs.includes(t) ? 1.25 : 1); }
    return s; };
  const cmax = Math.min(5, (COSTO_NIVEL[nvFin] || 4) + 1), mios = new Set(owned());
  const pool = Object.keys(D.champs).filter(n => traitsOf(n).length && cost(n) <= cmax && (!info(n).u || mios.has(n) || final.includes(n)));
  // hasta 2 cambios, solo si mejoran de verdad (cada uno +1 de valor); los carries no se tocan
  let us = final.slice(), base = valor(us); const cambios = [];
  for (let v = 0; v < 2; v++) {
    let mejor = null;
    for (let i = 0; i < us.length; i++) { if (fijos.has(us[i])) continue;
      for (const n of pool) { if (us.includes(n)) continue; const pr = us.slice(); pr[i] = n;
        const p = valor(pr) + (mios.has(n) ? 0.3 : 0) - cost(n) * 0.05; if (p > base + 1 && (!mejor || p > mejor.p)) mejor = { p, i, n }; } }
    if (!mejor) break;
    cambios.push([us[mejor.i], mejor.n]); us[mejor.i] = mejor.n; base = valor(us);
  }
  const antes = contar(final), { cnt, quien } = contarEmb(us, embs, c);
  const sube = Object.entries(cnt).filter(([t, v]) => { const bp = cortesDe(t) || []; return bp.filter(b => b <= v).length > bp.filter(b => b <= (antes[t] || 0)).length; })
    .map(([t, v]) => [t, antes[t] || 0, v]);
  // otro rumbo: comps de la web que juegan esos rasgos (con lo que tenés primero)
  const rumbo = compsWeb().filter(x => x.name !== c.name && embs.some(t => Object.keys(sinComp(x)).some(y => key(y) === key(t))))
    .map(x => ({ x, n: x.units.filter(u => mios.has(u)).length })).sort((a, b) => b.n - a.n || "OPS+SABCD".indexOf(a.x.tier) - "OPS+SABCD".indexOf(b.x.tier)).slice(0, 3);
  return { us, cambios, quien, sube, rumbo };
}
// 12/12: los emblemas de la partida como cuadraditos al final de "Te faltan" (+ uno punteado para sumar)
const embKey = t => Object.keys(X.emblema || {}).find(k => rasgoEmblema(k) === t);
function embTiles() {
  const embs = S.emb || [];
  return embs.map((t, i) => { const k = embKey(t);
    return `<div class="t embt" data-embx="${i}" title="Emblema de ${esc(t)} · tocá para sacarlo"><div class="p">${k ? itIc(k, "ic") : ""}</div><span class="n">${esc(t)}</span></div>`; }).join("")
    + (embs.length < 3 ? `<div class="t embt mas" data-embtop="1" title="¿Te salió un emblema? Sumalo a la comp"><div class="p">+</div><span class="n">Emblema</span></div>` : "")
    + (S.embPickTop ? `<div class="embpick top">${Object.keys(X.emblema || {}).map(k => `<button data-embsel="${esc(k)}" title="${esc(itNom(k))}">${itIc(k)}<span>${esc(rasgoEmblema(k))}</span></button>`).join("")}</div>` : "");
}
function htmlEmblema(c, cm) {
  // 12/12: el emblema se suma con el cuadradito de "Te faltan"; acá solo va el resultado (y nada si no hay emblema)
  const embs = S.emb || [];
  if (!embs.length) return "";
  let h = `<div class="emb"><div class="emb-h"><b>Con tu emblema</b>${embs.map(t => `<span class="embc">${iconoRasgo(t)}${esc(t)}</span>`).join("")}</div>`;
  const r = conEmblema(c, cm.final, cm.nvFin);
  if (r) {
    h += `<div class="emb-r">`;
    h += r.quien.length ? `<div>Ponéselo a ${r.quien.map(([t, n]) => `<b>${esc(n)}</b> (${esc(t)})`).join(", ")}.</div>` : `<div class="dim">Nadie de la comp puede llevarlo (todos ya son de ese rasgo).</div>`;
    if (r.sube.length) h += `<div>Sube: ${r.sube.map(([t, a, d]) => `${iconoRasgo(t)}<b>${esc(t)}</b> ${a} → ${d}`).join(" · ")}</div>`;
    h += r.cambios.length ? `<div class="emb-cam">Cambiá en el final: ${r.cambios.map(([a, b]) => `sacá <b>${esc(a)}</b>, poné <b>${esc(b)}</b>`).join("; ")}.</div><div class="units">${r.us.map(n => tile(n, { cls: r.cambios.some(([, b]) => b === n) ? "nuevo" : "" })).join("")}</div>`
      : `<div class="dim">Con el emblema no hace falta cambiar a nadie: la comp queda igual.</div>`;
    if (r.rumbo.length) h += `<div class="emb-otro"><span>Otro rumbo con ese emblema:</span>${r.rumbo.map(({ x, n }) => `<button class="pill" data-comp="${esc(x.name)}" title="Usar esta comp">${tile((x.carries || x.units)[0])}${esc(x.name)}${n ? ` <em>${n}/${x.units.length}</em>` : ""}</button>`).join("")}</div>`;
    h += `</div>`;
  }
  return h + `</div>`;
}
// ---------- Guía "Con tu tablero" (14/12, idea del usuario: "tengo una Mel 3★ y no sé cómo seguiría la comp con ella") ----------
// Dos guías: la FIJA (la comp tal cual) y otra que mete las unidades tuyas que elegís dejar (por defecto las 3★ y las 2★
// de 4-5 que no son de la comp). En cada nivel la tuya entra en lugar de la que menos suma (nunca un carry ni el que lleva
// los ítems; primero las de relleno). Si en un nivel ya no conviene, sale. Se decide por sinergias de la comp + fuerza
// (costo × estrellas: una 3★ pesa mucho).
S.guiaV = (() => { try { return localStorage.getItem("tft_guiav") || "fija"; } catch { return "fija"; } })();
S.mant = {}; // { nombre: true / false } lo que el usuario tocó (si no tocó, vale el "por defecto")
const MULT_ST = { 1: 1, 2: 2.2, 3: 5 };
// todas las tuyas (también las de la comp que entran más adelante: Mel 3★ en nivel 4 cuando la comp la suma en el 8)
function candMant(c) {
  const enComp = new Set(c.units.map(key));
  return owned().filter(n => traitsOf(n).length)
    .map(n => ({ n, st: unidades(n)[0] || 1, comp: enComp.has(key(n)) }))
    .sort((a, b) => b.st - a.st || b.comp - a.comp || cost(b.n) - cost(a.n));
}
// por defecto: TODAS las de la comp (16/12: la guía se rearma sola con lo que te sale); las otras, 3★ o 2★ de 4-5
const mantPorDefecto = u => u.comp || u.st >= 3 || (u.st >= 2 && cost(u.n) >= 4);
const mantenidas = c => candMant(c).filter(u => S.mant[u.n] ?? mantPorDefecto(u));
// una lista de un nivel → la misma con las tuyas adentro. noTocar = carries / el que lleva los ítems
function adaptarLista(c, us, nv, esFinal, keep, noTocar) {
  const W = contar(c.units), fin = new Set(c.units), carr = new Set((c.carries || []).map(pretty));
  const st = n => unidades(pretty(n))[0] || (esFinal ? 2 : 1);
  const val = L => { let s = 0;
    for (const [t, v] of Object.entries(contar(L))) { const bp = cortesDe(t); if (!bp) continue;
      const k = bp.filter(b => b <= v).length; for (let i = 1; i <= k; i++) s += (W[t] ? 1.5 : 0.6) * Math.sqrt(i); }
    return s + L.reduce((a, n) => a + 0.5 * cost(n) * MULT_ST[st(n)], 0); };
  const L = us.slice(), sw = [], ks = keep.map(u => u.n);
  for (const k of ks) {
    if (L.includes(k)) continue;
    if (L.length < nv) { L.push(k); sw.push([k, null]); continue; } // lugar libre
    const v0 = val(L); let best = null;
    // 16/12: una de la COMP que ya tenés (Syndra / Annie en nivel 4, que la comp suma en el 6) entra antes en lugar de
    // una que después sale (temporal o relleno): la que menos se pierde al sacarla. Así no se aleja de la comp original.
    if (fin.has(k) || fin.has(pretty(k))) {
      let t = null;
      for (let i = 0; i < L.length; i++) { const x = L[i];
        if (fin.has(x) || fin.has(pretty(x)) || carr.has(pretty(x)) || noTocar.has(x) || ks.includes(x)) continue;
        const pr = L.slice(); pr[i] = k; const p = val(pr);
        if (!t || p > t.p) t = { p, i }; }
      // si no hay temporales (o el temporal lleva los ítems), en lugar de otra de la comp que todavía NO tenés
      if (!t) for (let i = 0; i < L.length; i++) { const x = L[i];
        if (carr.has(pretty(x)) || noTocar.has(x) || ks.includes(x)) continue;
        const pr = L.slice(); pr[i] = k; const p = val(pr);
        if (!t || p > t.p) t = { p, i }; }
      if (t) { sw.push([k, L[t.i]]); L[t.i] = k; continue; }
    }
    for (let i = 0; i < L.length; i++) { const x = L[i];
      if (carr.has(pretty(x)) || noTocar.has(x) || ks.includes(x)) continue;
      const pr = L.slice(); pr[i] = k; const p = val(pr) + (fin.has(x) ? 0 : 0.5); // primero sale el relleno
      if (!best || p > best.p) best = { p, i }; }
    if (best && best.p >= v0) { sw.push([k, L[best.i]]); L[best.i] = k; }
  }
  return { us: L, sw };
}
// progresión (OP.GG o del programa) con las tuyas puestas en el casillero del que sale
function adaptarProg(c, pr, keep) {
  const b = {}, sw = {}, nvs = Object.keys(pr.b).map(Number).sort((a, b) => a - b), nvMax = nvs[nvs.length - 1];
  for (const nv of nvs) {
    const E = pr.b[nv], us = E.map(u => champProg(u[0]));
    const noTocar = new Set(E.filter(u => (u[5] || []).length).map(u => champProg(u[0])));
    const r = adaptarLista(c, us, nv, nv === nvMax, keep, noTocar);
    sw[nv] = r.sw;
    const L = E.map(u => { const s = r.sw.find(([, x]) => x === champProg(u[0])); return s ? [s[0], u[1], u[2], unidades(s[0])[0] || 1, 0, []] : u; });
    for (const [k, x] of r.sw) if (x === null) { // lugar libre: el casillero libre más cerca del medio
      const ocup = new Set(L.map(u => (3 - u[1]) * 7 + u[2])), pos = posAuto({ ...c, units: [...us, k] })[k];
      let cel = pos != null && !ocup.has(pos) ? pos : [...Array(28).keys()].find(i => !ocup.has(i));
      L.push([k, 3 - Math.floor(cel / 7), cel % 7, unidades(k)[0] || 1, 0, []]);
    }
    b[nv] = L;
  }
  return { ...pr, b, sw, mant: new Set(keep.map(u => u.n)) };
}
function htmlGuiaSel(c, keep) {
  const cand = candMant(c);
  let h = `<div class="seg gseg"><button class="${S.guiaV === "fija" ? "on" : ""}" data-guiav="fija" title="La guía de la comp tal cual la juegan en las páginas, sin cambios">Comp original</button><button class="${S.guiaV === "tab" ? "on" : ""}" data-guiav="tab" title="La comp con las unidades tuyas que quieras dejar en el tablero">Adaptada a tus fichas</button></div>`;
  if (S.guiaV !== "tab") return h;
  if (!cand.length) return h + `<div class="mantx dim">Todavía no tenés unidades: queda igual que la fija.</div>`;
  const ks = new Set(keep.map(u => u.n));
  return h + `<div class="mantx"><span>Dejar en el tablero:</span>${cand.map(u => `<span class="mantc${ks.has(u.n) ? " on" : ""}" data-mant="${esc(u.n)}" title="${ks.has(u.n) ? "Tocá para no usarla" : "Tocá para dejarla en el tablero"}">${tile(u.n, { stars: u.st })}</span>`).join("")}</div>`;
}
function htmlGuia(c) {
  S.nivSel = 0;
  if (c.tipo === "mio") return `<div class="hint">Elegí una comp para ver el camino nivel por nivel.</div>`;
  // sin progresión de OP.GG, el tablero de cada nivel sale del Camino del programa (ubicados solos)
  let pr = progDe(c) || progPrograma(c);
  const keep = S.guiaV === "tab" ? mantenidas(c) : [];
  // arriba el tablero de OP.GG del nivel elegido; abajo el camino nivel por nivel (texto), con ese nivel marcado
  // desbloqueables de la comp (de la comp y de todos los niveles del camino), en su caja aparte arriba
  let cm;
  S.nivDef = 0;
  if (keep.length) {
    pr = adaptarProg(c, pr, keep);
    if (!pr.prog) cm = caminoOpgg(c, pr);
    else { const c0 = camino(c), prev = [];
      const pasos = c0.pasos.map(p => { const r = adaptarLista(c, p.us, p.nv, false, keep, new Set([p.h])); return { ...p, us: r.us, sw: r.sw }; });
      const rf = adaptarLista(c, c0.final, c0.nvFin, true, keep, new Set([c0.carry]));
      cm = { ...c0, pasos, final: rf.us, libres: Math.max(0, c0.nvFin - rf.us.length), swFin: rf.sw };
      let ant = null; for (const p of pasos) { p.entran = ant ? p.us.filter(n => !ant.includes(n)) : []; p.salen = ant ? ant.filter(n => !p.us.includes(n)) : []; ant = p.us; } }
    for (const p of cm.pasos) p.sw ||= pr.sw[p.nv] || [];
    cm.swFin ||= pr.sw[cm.nvFin] || []; cm.mant = pr.mant;
    // arranca en el nivel de tu tablero
    if (S.board.size >= 4) S.nivDef = S.board.size;
  } else cm = pr && !pr.prog ? caminoOpgg(c, pr) : camino(c);
  const h = htmlProg(c, pr, htmlDarItems(c), cm);
  const us = [...c.units, ...cm.final, ...cm.pasos.flatMap(p => p.us)];
  return htmlDesbloqueos(c, us) + htmlEmblema(c, cm) + htmlGuiaSel(c, keep) + h + htmlCamino(c, pr, false, keep.length ? cm : null);
}

// ---------- progresión por nivel de OP.GG ("Picks de Challenger", ui/progresion.js, se baja con bajar_progresion.py) ----------
// tablero de cada nivel (4 a 10) con la posición de cada campeón, estrellas, ítems y una nota. Se asocia a la comp
// que más se parece (campeones del tablero más grande).
const ALIAS_PROG = { AkaliAP: "Akali", SeraphineSuperstar: "Seraphine" };
const champProg = k => pretty(ALIAS_PROG[k] || k);
let ITEM_EN = null;
const itemDeEn = en => { if (!ITEM_EN) { ITEM_EN = {}; for (const [k, [e]] of Object.entries(X.nombres)) ITEM_EN[key(e)] = k; } return ITEM_EN[key(en)]; };
const PROGC = {};
// parecido entre una comp y una progresión de OP.GG (campeones del tablero más grande)
function puntajeProg(c, oc, p) {
  const U = new Set(c.units.map(key));
  const nvs = Object.keys(p.b).map(Number).sort((a, b) => a - b), fin = p.b[nvs[nvs.length - 1]] || [];
  const F = new Set(fin.map(u => key(champProg(u[0]))));
  let n = 0; for (const x of F) if (U.has(x)) n++;
  // el carry principal de la comp tiene que estar en el tablero final de OP.GG (si no, es otra comp)
  const c1 = (c.carries || [])[0];
  // si el título de OP.GG nombra al carry ("Reroll de Jax"), mejor
  // 13/12: TODOS los carries (Coloso Karthus se llevaba "Olaf con aumento heroico", sin Seraphine: el paso a paso no la tenía)
  if ((c.carries || []).some(k => !F.has(key(k)))) return 0;
  // 14/12: si en el tablero final de OP.GG los ítems de daño (2+) los lleva alguien que NO es carry de la comp, es otra comp
  // (K/DA Neeko se llevaba "Kai'Sa Evelynn": ítems en Kai'Sa y Evelynn, con Samira y sin Seraphine; también Bodyguard Jax ←
  // Kennen, Heartsteel Aphelios ← Sett, Juggernaut Karthus ← Olaf)
  const TQ = /gargoyle|warmog|bramble|dragon|sunfire|redemption|evenshroud|steadfast|crownguard|protector|thornmail|mercury|spirit visage|gaurdian|guardian|frozen heart|stoneplate/i;
  const llevan = fin.filter(u => (u[5] || []).filter(i => !TQ.test(i)).length >= 2).map(u => key(champProg(u[0])));
  const cs = new Set((c.carries || []).map(key));
  if (llevan.length && cs.size && !llevan.some(k => cs.has(k))) return 0;
  return c1 && !F.has(key(c1)) ? 0 : n /new Set([...U, ...F]).size + (c1 && key(oc.t).includes(key(c1)) ? 0.15 : 0);
}
// cada progresión de OP.GG va a UNA sola comp (la que más se le parece, o las que son esa misma con otro nombre): antes Hyperpop Ziggs & Kobuko y
// Hyperpop Ziggs & Seraphine mostraban el mismo tablero. La que se queda sin progresión usa la del programa.
let PROGA = null;
function asignarProg() {
  PROGA = {}; const todos = [];
  for (const c of compsWeb()) for (const oc of window.PROG?.comps || []) for (const p of oc.p) {
    const sc = puntajeProg(c, oc, p); if (sc >= 0.5) todos.push({ c: c.name, oc, p, sc });
  }
  todos.sort((a, b) => b.sc - a.sc);
  // se comparte solo entre comps que son la misma con otro nombre (Clásica Jhin / Classical Jhin: 70 %+ de campeones iguales)
  const dueno = new Map(), U = Object.fromEntries(compsWeb().map(c => [c.name, new Set(c.units.map(key))]));
  const igual = (a, b) => { let n = 0; for (const x of U[a]) if (U[b].has(x)) n++; return n / new Set([...U[a], ...U[b]]).size >= 0.7; };
  for (const t of todos) {
    if (t.c in PROGA || (dueno.has(t.p) && !igual(dueno.get(t.p), t.c))) continue;
    PROGA[t.c] = { ...t.p, titulo: t.oc.t, tier: t.oc.tier }; if (!dueno.has(t.p)) dueno.set(t.p, t.c);
  }
}
function progDe(c) {
  // los tableros cambian si conseguís un bloqueado (ya está desbloqueado: entra donde lo pone OP.GG)
  const sig = Object.keys(S.copies).filter(n => S.copies[n] && info(n).u).sort().join();
  if (PROGC.__sig !== sig) { for (const k of Object.keys(PROGC)) delete PROGC[k]; PROGC.__sig = sig; }
  if (c.name in PROGC) return PROGC[c.name];
  if (!PROGA) asignarProg();
  if (c.name in PROGA || compsWeb().some(o => o.name === c.name)) { PROGC[c.name] = PROGA[c.name] || null; return (PROGC[c.name] = liberarProg(c, extenderProg(c, PROGC[c.name]))); }
  // comps que no son de la web (por sinergia): la más parecida, sin reservar
  let mejor = null, ms = 0;
  for (const oc of window.PROG?.comps || []) for (const p of oc.p) { const sc = puntajeProg(c, oc, p); if (sc > ms) { ms = sc; mejor = { ...p, titulo: oc.t, tier: oc.tier }; } }
  PROGC[c.name] = ms >= 0.5 ? mejor : null; // antes de extender: posAuto → itemsDe → progDe
  return (PROGC[c.name] = liberarProg(c, extenderProg(c, PROGC[c.name])));
}
// 13/12: el tablero de OP.GG a veces termina antes de la comp (Ionic Spark Annie: OP.GG llega a nivel 6 con 6 unidades y
// la comp es de 8, faltaban Aurora / Gwen / Shyvana). Se suman los niveles que faltan, sin saltear ninguno: cada uno con
// las de la comp que faltan (las más baratas primero, que se puedan pagar a ese nivel) y el último = la comp entera.
function extenderProg(c, p) {
  if (!p) return p;
  const nvs = Object.keys(p.b).map(Number).sort((a, b) => a - b), nv0 = nvs[nvs.length - 1], ult = p.b[nv0];
  const N = Math.min(10, c.units.length), enComp = new Set(c.units.map(key));
  const tiene = new Set(ult.map(u => key(champProg(u[0]))));
  if (c.units.every(n => tiene.has(key(n))) && ult.every(u => enComp.has(key(champProg(u[0]))))) return p;
  const b = { ...p.b }, no = { ...p.no }, carr = new Set((c.carries || []).map(key));
  // casilleros: los que ya estaban quedan donde estaban; los nuevos, donde los pondría el programa (o el más cerca libre)
  const ubicar = (L, nuevos) => {
    const ocup = new Set(L.filter(u => !nuevos.includes(u[0])).map(u => (3 - u[1]) * 7 + u[2]));
    const pos = posAuto({ ...c, units: L.map(u => champProg(u[0])) });
    for (const u of L) if (nuevos.includes(u[0])) {
      let cel = pos[champProg(u[0])] ?? 0;
      if (ocup.has(cel)) { const lib = [...Array(28).keys()].filter(i => !ocup.has(i)).sort((a, b) => Math.abs(a - cel) - Math.abs(b - cel)); cel = lib[0] ?? cel; }
      ocup.add(cel); u[1] = 3 - Math.floor(cel / 7); u[2] = cel % 7;
    }
  };
  // 14/12 ("si dice algo, que siga la comp tal cual"): OP.GG llega al nivel de la comp pero su tablero final no es la comp
  // (le faltan unidades o trae otras): el último nivel pasa a ser la comp entera y nada más (si sobra un lugar, queda libre)
  if (nv0 >= N) {
    const deComp = ult.filter(u => enComp.has(key(champProg(u[0])))).map(u => [...u]);
    const nuevos = c.units.filter(n => !tiene.has(key(n)));
    const L = [...deComp, ...nuevos.map(n => [n, 0, 0, 1, 0, []])];
    ubicar(L, nuevos); b[nv0] = L;
    return { ...p, b, no, fin: nv0 };
  }
  let prev = ult;
  for (let nv = nv0 + 1; nv <= N; nv++) {
    let L = prev.map(u => [...u]);
    const faltan = c.units.filter(n => !L.some(u => key(champProg(u[0])) === key(n)))
      .filter(n => nv === N || cost(n) <= (COSTO_NIVEL[nv] || 5) + 1)
      .sort((x, y) => carr.has(key(y)) - carr.has(key(x)) || cost(x) - cost(y));
    const nuevos = [];
    for (const n of faltan) {
      if (L.length >= nv) { // lleno: sale una que no es de la comp (la de menor costo)
        const fuera = L.filter(u => !enComp.has(key(champProg(u[0])))).sort((x, y) => cost(champProg(x[0])) - cost(champProg(y[0])))[0];
        if (!fuera) break; L = L.filter(u => u !== fuera);
      }
      L.push([n, 0, 0, 1, 0, []]); nuevos.push(n);
      if (nv < N && nuevos.length && L.length >= nv) break;
    }
    if (nv === N) { for (const n of c.units) if (!L.some(u => key(champProg(u[0])) === key(n))) { L.push([n, 0, 0, 1, 0, []]); nuevos.push(n); }
      L = L.filter(u => enComp.has(key(champProg(u[0])))); }
    ubicar(L, nuevos);
    b[nv] = L;
    prev = L;
  }
  return { ...p, b, no, ext: nv0 };
}
// 22/12: en los tableros de OP.GG los bloqueados entran recién cuando se pudieron desbloquear (mismo casillero y mismos
// ítems para el que va en su lugar); el último tablero (la comp) no se toca
function liberarProg(c, p) {
  if (!p) return p;
  const nvs = Object.keys(p.b).map(Number).sort((a, b) => a - b);
  const lib = liberarPasos(c, nvs.map(nv => ({ nv, us: p.b[nv].map(u => champProg(u[0])) })));
  const b = { ...p.b }, pre = {};
  lib.forEach((l, i) => { const nv = nvs[i]; pre[nv] = l.pre;
    if (l.cambios.length) b[nv] = p.b[nv].map(u => { const r = l.cambios.find(([x]) => x === champProg(u[0])); return r ? [r[1], ...u.slice(1)] : u; }); });
  return { ...p, b, pre };
}
// progresión armada con los pasos del Camino, en el mismo formato que la de OP.GG ([campeón, fila, col, ★, carry, ítems])
function progPrograma(c) {
  const cm = camino(c), b = {}, no = {};
  const etapas = [...cm.pasos.map(p => [p.nv, p.us, p.h]), [cm.nvFin, cm.final, cm.carry]];
  for (const [nv, us, h] of etapas) {
    const pos = posAuto({ ...c, units: us });
    b[nv] = us.map(n => [n, 3 - Math.floor(pos[n] / 7), pos[n] % 7, 1, n === h, n === h ? itemsHolder(n, c) : []]);
  }
  return { b, no, prog: true };
}
function htmlProg(c, pr, lado = "", cm = null) {
  const nvs = Object.keys(pr.b).map(Number).sort((a, b) => a - b);
  S.nivP ||= {};
  // guía "Con tu tablero": si no tocaste un nivel, arranca en el de tu tablero
  const nv = nvs.includes(S.nivP[c.name]) ? S.nivP[c.name] : ((S.nivJ || S.nivDef) && (nvs.find(n => n >= (S.nivJ || S.nivDef)) || nvs[nvs.length - 1])) || nvs[0];
  S.nivSel = nv;
  const us = pr.b[nv].map(([k, row, col, st, carry, its]) => ({ n: champProg(k), f: 3 - row, col, st, carry, its: pr.prog ? its || [] : (its || []).map(itemDeEn).filter(Boolean) }));
  const ant = nvs[nvs.indexOf(nv) - 1], antes = ant ? new Set(pr.b[ant].map(u => champProg(u[0]))) : new Set();
  const ahora = new Set(us.map(u => u.n));
  const entran = ant ? us.map(u => u.n).filter(n => !antes.has(n)) : [], salen = [...antes].filter(n => !ahora.has(n));
  const ok = new Set(owned().map(key)), hay = ok.size > 0, en = {};
  // ✓ = se queda hasta la comp final · − = temporal (sale más adelante)
  const nvMax = nvs[nvs.length - 1], fijos = new Set([...(pr.b[nvMax] || []).map(u => champProg(u[0])), ...(cm?.final || [])].map(key));
  for (const u of us) en[u.f * 7 + u.col] = u;
  let hex = `<div class="hexb">`;
  for (let f = 0; f < 4; f++) {
    hex += `<div class="hrow${f % 2 ? " imp" : ""}">`;
    for (let col = 0; col < 7; col++) {
      const u = en[f * 7 + col];
      if (!u) { hex += `<div class="hx pv"></div>`; continue; }
      hex += `<div class="hx u pv${pr.mant?.has(u.n) ? " mant" : ""}${hay && !ok.has(key(u.n)) ? " falta" : ""}${entran.includes(u.n) ? " nuevo" : ""}" style="--cc:var(--c${cost(u.n)})" data-tip="${esc(u.n)}">
        <div class="in">${esc(mono(u.n))}<img src="${esc(icono(u.n))}" alt="" onerror="this.remove()"></div>${entran.includes(u.n) ? `<span class="nvo">+</span>` : ""}${nv === nvMax ? "" : fijos.has(key(u.n)) ? `<span class="fjo" title="Se queda hasta la comp final">✓</span>` : `<span class="fjo tmp" title="Temporal: sale más adelante">−</span>`}<span class="nm">${esc(u.n)}</span>
        ${u.its.length ? `<span class="its">${u.its.map(k => `<img src="items/${k.toLowerCase()}.png" alt="">`).join("")}</span>` : ""}</div>`;
    }
    hex += `</div>`;
  }
  hex += `</div>`;
  const sins = Object.entries(contar([...ahora])).map(([t, v]) => { const bp = cortesDe(t); return bp && bp[0] <= v ? [t, v] : null; }).filter(Boolean).sort((a, b) => b[1] - a[1])
    .map(([t, v]) => `<span class="mini">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("");
  // los que llevan ítems en este nivel pero no son de los que se quedan con la build (ej. Sett en nivel 4 de Renekton):
  // los tienen prestados hasta que llegue el carry
  const duenos = new Set(holdersDe(c).map(key));
  const prest = us.filter(u => u.its.length && !duenos.has(key(u.n))).map(u => u.n);
  const falta1 = holdersDe(c).filter(n => !ahora.has(n));
  const tempo = prest.length ? `<div class="tempo"><b>${prest.map(esc).join(", ")}</b> ${prest.length > 1 ? "llevan" : "lleva"} los ítems por ahora${falta1.length ? (f2 => f2.every(n => S.copies[pretty(n)]) ? `. Ya tenés a <b>${f2.map(esc).join(" / ")}</b>: cuando entren al tablero, pasáselos` : `, hasta que tengas a <b>${f2.map(esc).join(" / ")}</b>: después se los pasás`)(falta1.slice(0, 2)) : ": después se los pasás al carry"}.</div>` : "";
  const cambio = (entran.length ? `Entran <b>${entran.map(esc).join(", ")}</b>` : "") + (salen.length ? `${entran.length ? " · " : ""}salen ${salen.map(esc).join(", ")}` : "");
  // "Progresión" con los niveles al lado (de dónde sale, solo al pasar el mouse); la nota arriba; abajo del tablero, en su
  // misma columna: quién lleva los ítems prestados, las sinergias y quién entra / sale
  const fuente = pr.prog ? "Armada por el programa (OP.GG no tiene esta comp)" : `OP.GG · ${pr.titulo}${pr.n ? ` · ${pr.n}` : ""}`;
  // 12/12: el usuario eligió el diseño "apilado" (de 5 que se probaron): tablero grande, abajo la info y abajo de todo
  // "A quién dárselos" en dos columnas
  const info = tempo + (sins ? `<div class="psins">${sins}</div>` : "") + (cambio ? `<div class="pcambio">${cambio}.</div>` : "");
  return `<div class="phead"><b title="${esc(fuente)}">Progresión</b>
    <div class="nivt">${nvs.map(n => `<button class="${n === nv ? "on" : ""}" data-nivp="${n}">Niv. ${n}</button>`).join("")}</div></div>
    ${pr.no[nv] ? `<div class="pnota">${esc(pr.no[nv])}</div>` : ""}
    ${lado ? `<div class="pgrid v1"><div class="pa-hex">${hex}</div><div class="pa-info">${info}</div><div class="pa-it pder">${lado}</div></div>` : hex + info}`;
}
// Plan: cómo se juega la comp (pasos por etapa), cuándo subir de nivel y las chances de la tienda
function htmlPlan(c) {
  const propias = c.guia || X.guiaComp[c.name] || [], est = c.tipo !== "mio" && estrategia(c);
  // 12/12 (el usuario la veía muy larga): pasos en lista compacta, "Subir de nivel" en el mismo renglón del título y la
  // tabla de chances DADA VUELTA (niveles en columnas, costos en filas: 6 filas en vez de 11)
  let h = est ? `<div class="sub">${esc(est.titulo)}</div><div class="pasos2">` + est.pasos.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("") + `</div>` : "";
  if (propias.length) h += `<div class="sub">De esta comp</div><div class="pasos2 num">` + propias.map((t, i) => `<div><b>${i + 1}.</b><span>${esc(t)}</span></div>`).join("") + `</div>`;
  h += `<div class="sub subniv">Subir de nivel<span class="nivs">${(est?.niveles || X.niveles).map(([r, n]) => `<span class="niv">${r} → <b>${n}</b></span>`).join("")}</span></div>`;
  // en qué nivel conviene rolear según el costo de los carries; la columna del nivel de rolear del plan va marcada
  const cc = [...new Set((c.carries || []).map(cost))].sort(), nivs = Object.keys(X.odds);
  // 12/12: la columna marcada es el nivel de rolear del plan; tocando otro nivel se marca ese (otra vez = vuelve al del plan)
  const nr = (S.oddsNv || {})[c.name] || +((planDe(c)?.et || "").match(/\d+/) || [])[0] || 0;
  h += `<div class="sub">Chances de la tienda <span class="dim">· % por costo en cada nivel</span></div>
    <table class="odds odds2"><tr><th></th>${nivs.map(nv => `<th class="${+nv === nr ? "rl" : ""}" data-odnv="${nv}" title="Ver nivel ${nv}">${nv}</th>`).join("")}</tr>
    ${[0, 1, 2, 3, 4].map(i => `<tr class="${cc.includes(i + 1) ? "hi" : ""}"><td><i style="background:var(--c${i + 1})"></i>${i + 1}</td>${nivs.map(nv => { const v = X.odds[nv][i] || 0;
      return `<td class="${v ? "" : "cero"}${+nv === nr ? " rl" : ""}" data-odnv="${nv}">${v || "–"}</td>`; }).join("")}</tr>`).join("")}</table>`;
  // crafteos: pasando el mouse por un componente sale con qué se combina (cartel #tipc)
  h += `<div class="sub">Crafteos <span class="dim">· pasá el mouse por un componente</span></div>
    <div class="comps crf">${X.comp.map(k => `<span class="cb on" data-tipc="${k}"><img class="ic" src="items/${k.toLowerCase()}.png" alt=""></span>`).join("")}</div>`;
  return h;
}

// ---------- stats de OP.GG (comp y cada campeón) ----------
const pc = v => v == null ? "–" : (v * 100 >= 10 ? Math.round(v * 100) : (v * 100).toFixed(1)) + "%";
const miles = n => (n || 0).toLocaleString("es-AR");
const EMB = { Renegade: "Renegado", Swiftstriker: "Atacante Veloz", Juggernaut: "Coloso", Oceansong: "Pop Playero", Bodyguard: "Guardaespaldas",
  Trickshot: "Tirotruco", Arcanist: "Arcanista", Slayer: "Fulminador", Prodigy: "Prodigio", Classical: "Sinfonía", Frontman: "Vocalista", TrueDamage: "True Damage",
  IllBeats: "Illbeats", Heartsteel: "Heartsteel", KDA: "K/DA",
  // claves internas de Riot del Set 19 (Data Dragon 16.24): Mosher = Fulminador, DemonVision = Rock, Virtuosos = Sinfonía
  Mosher: "Fulminador", DemonVision: "Rock", Virtuosos: "Sinfonía", Oceansong: "Pop Playero", Choreographer: "Coreografía", Jazz: "Jazz",
  Manager: "Mánager", Hitmaker: "Hitmaker", Pentakill: "Pentakill", IonicSpark: "Ionic Spark" };
const itNomSt = k => { const m = k.match(/^(.*?)19_Emblem$/); return m ? "Emblema " + (EMB[m[1]] || m[1]) : itNom(k); };
const lineaStats = st => st && st.n ? `<div class="stl"><span title="Posición media">Pos. <b>${st.avg?.toFixed(2)}</b></span><span>Top 4 <b>${pc(st.top4)}</b></span>
  <span>Victoria <b>${pc(st.win)}</b></span><span title="Partidas en las que se jugó">Selección <b>${pc(st.pick)}</b></span><span>Partidas <b>${miles(st.n)}</b></span></div>` : "";
function htmlStats(c) {
  // 12/12: TODOS los de la comp. Si OP.GG no trae a ese campeón en esta comp (o la comp no es de OP.GG), van sus stats
  // de todas las partidas (campeones.js: % de uso de cada ítem y mejora = pos. media del campeón − pos. con ese ítem)
  const og = c.og || {}, us = {};
  for (const n of c.units) { const o = og.us?.[pretty(n)], g = window.CAMP?.c?.[pretty(n)];
    // 26/12: solo emblemas / artefactos (sin ítems normales) o sin partidas → mejor los de todas las partidas
    if (o?.it?.some(([k]) => X.receta[k]) && o.n) us[pretty(n)] = o;
    else if (g?.it?.length) us[pretty(n)] = { n: g.n, glob: true, it: g.it.filter(([k]) => X.receta[k] || X.unico?.[k]).slice(0, 6).map(([k, u, p]) => [k, u, g.avg != null && p != null ? g.avg - p : null, null]) }; }
  const lista = [...new Set(c.units)].filter(u => us[pretty(u)]);
  if (!lista.length) return `<div class="hint">No hay stats de esta comp.</div>`;
  if (!lista.includes(S.statU)) S.statU = (c.carries || []).find(u => lista.includes(u)) || lista[0];
  const u = us[pretty(S.statU)] || { it: [] };
  let h = lineaStats(og.st) || (c.hero ? `<div class="hint" style="padding-top:0">Se juega con un aumento heroico: sin stats de la comp (Riot no deja mostrar win rates de aumentos). Abajo, los ítems de cada campeón.</div>` : "") || `<div class="hint" style="padding-top:0">OP.GG no tiene stats de la comp entera: abajo, los de cada campeón.</div>`;
  h += `<div class="stu">${lista.map(n => `<button class="stb${n === S.statU ? " on" : ""}" data-stu="${esc(n)}" title="${esc(n)}">${tile(n, {})}</button>`).join("")}</div>`;
  h += `<div class="sub">${esc(S.statU)}${u.star ? ` <span class="estr">${"★".repeat(u.star)}</span>` : ""}<span class="dim"> · ${miles(u.n)} partidas${u.glob ? " · en todas las comps" : u.viejo ? " · de la descarga anterior (OP.GG dejó de mandarlos)" : ""}</span></div>`;
  if (u.it.length) h += `<table class="stt"><tr><th>Objeto</th><th title="Partidas en las que lo llevaba">Uso</th><th title="Cuánto mejora la posición media">Mejora</th></tr>
    ${u.it.map(([k, hold, d, g]) => `<tr><td>${itIc(k)} ${esc(itNomSt(k))}${g === "core" ? ` <span class="tag">clave</span>` : ""}</td><td>${pc(hold)}</td>
      <td class="${d > 0.05 ? "up" : d < -0.05 ? "dn" : ""}">${d == null ? "–" : (d > 0 ? "+" : "") + d.toFixed(2)}</td></tr>`).join("")}</table>`;
  return h;
}

function dibujarFija(fija, list) {
  $("fijaP").hidden = !fija;
  if (!fija) return;
  // 12/12: en el orden de la partida (lo pidió el usuario): Builds, Ítems, Plan, Guía, Stats
  const tabs = [["builds", "Builds"], ["items", "Ítems"], ["plan", "Plan"], ...(fija.tipo !== "mio" ? [["guia", "Guía"], ["stats", "Stats"]] : [])];
  if (!tabs.some(([t]) => t === S.tab)) S.tab = "builds";
  $("ptabs").innerHTML = `<b>${esc(fija.name)}${fija.tipo === "mio" ? ` <i style="font-style:normal;color:var(--dim);font-weight:500">· en tiempo real</i>` : ""}</b>` + tabs.map(([t, l]) => `<button class="pill${S.tab === t ? " on" : ""}" data-tab="${t}">${l}</button>`).join("");
  $("pbody").innerHTML = S.tab === "items" ? htmlItems(fija) : S.tab === "guia" ? htmlGuia(fija) : S.tab === "plan" ? htmlPlan(fija) : S.tab === "builds" ? htmlBuilds(fija) : htmlStats(fija);
}

// ---------- armar comp con las sinergias que elegís (aumentos / emblemas) ----------
// cnt = {sinergia: cuántas te dieron} (aumentos, emblemas de Espátula/Sartén...). Cada una cuenta +1. No usa datos de aumentos.
const MAX_SEL = 8, nSel = () => Object.values(S.elegidos).reduce((a, b) => a + b, 0);
function armarPorSinergias(cnt, nivel) {
  const sel = Object.keys(cnt), mine = new Set(owned()), elegido = [];
  const pool = Object.keys(D.champs).filter(n => traitsOf(n).length && cost(n) <= 5);
  const peso = nivel >= 9 ? 0.7 : nivel === 8 ? 0.4 : 0.15;
  const ganancia = (n, c) => {
    let g = 0;
    for (const t of traitsOf(n)) {
      const bp = cortesDe(t); if (!bp) { g += 0.2; continue; }
      const w = sel.includes(t) ? 3 : 1, sig = (c[t] || 0) + 1;
      if (bp.includes(sig)) g += 4 * w * Math.sqrt(bp.indexOf(sig) + 1);
      else { // avanza hacia el próximo corte: vale más cuanto más cerca (y mucho más si es una elegida)
        const prox = bp.find(b => b > sig);
        if (prox) g += sel.includes(t) ? 4 * w * Math.sqrt(bp.indexOf(prox) + 1) / (prox - sig + 1) : 0.5;
      }
    }
    g += cost(n) * peso + (mine.has(n) ? 1.5 : 0) - (info(n).u ? 2.5 : 0);
    return g;
  };
  while (elegido.length < nivel) {
    const c = contar(elegido); for (const t of sel) c[t] = (c[t] || 0) + cnt[t];
    let mejor = null, mg = -1e9;
    for (const n of pool) if (!elegido.includes(n)) { const g = ganancia(n, c); if (g > mg) { mg = g; mejor = n; } }
    if (!mejor) break; elegido.push(mejor);
  }
  // pulido: cambiar de a una unidad si mejora el total (ej. no dejar 5/6 cuando 4/6 + otra sinergia rinde más)
  const puntaje = us => {
    const c = contar(us); for (const t of sel) c[t] = (c[t] || 0) + cnt[t];
    let s = 0;
    for (const [t, v] of Object.entries(c)) { const bp = cortesDe(t); if (!bp) continue; const k = bp.filter(b => b <= v).length; for (let i = 1; i <= k; i++) s += 4 * (sel.includes(t) ? 3 : 1) * Math.sqrt(i); }
    for (const n of us) s += cost(n) * peso + (mine.has(n) ? 1.5 : 0) - (info(n).u ? 2.5 : 0);
    return s;
  };
  let base = puntaje(elegido);
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    let mejoro = false;
    for (let i = 0; i < elegido.length; i++) for (const n of pool) {
      if (elegido.includes(n)) continue;
      const prueba = elegido.slice(); prueba[i] = n;
      const p = puntaje(prueba); if (p > base + 0.01) { elegido.splice(i, 1, n); base = p; mejoro = true; }
    }
    if (!mejoro) break;
  }
  const c = contar(elegido); for (const t of sel) c[t] = (c[t] || 0) + cnt[t];
  // carries: los más caros de las sinergias elegidas que no son tanques
  const rolS = n => { const r = rol(n); return r === "atras" && !itemsDe(n).length && !traitsOf(n).some(x => enLista(x, X.atras)) ? "medio" : r; };
  const carries = elegido.filter(n => rolS(n) !== "frente" && traitsOf(n).some(t => sel.includes(t))).sort((a, b) => cost(b) - cost(a) || !!itemsDe(b).length - !!itemsDe(a).length).slice(0, 2);
  const tanque = elegido.filter(n => rolS(n) === "frente").sort((a, b) => cost(b) - cost(a))[0];
  if (tanque) carries.push(tanque);
  return { name: `Tu comp: ${sel.map(t => cnt[t] > 1 ? `${t} ×${cnt[t]}` : t).join(" + ")}`, tier: "T", diff: "Propia", plan: nivel >= 9 ? "Nivel 9" : `Nivel ${nivel}`, nivel9: nivel >= 9,
    units: elegido, carries, tipo: "propia", conteo: c, sel: [...sel] };
}
function htmlArmar() {
  if (!S.armarAbierto) return "";
  const usadas = new Set(Object.values(D.champs).flatMap(v => v.t || []));
  const ts = [...usadas].filter(t => cortesDe(t)).sort((a, b) => a.localeCompare(b));
  let h = `<div class="chips">${ts.map(t => `<button class="chip${S.elegidos[t] ? " on" : ""}" data-sel="${esc(t)}" title="clic: +1 · clic derecho: −1">${iconoRasgo(t)}${esc(t)}${S.elegidos[t] > 1 ? ` <b>×${S.elegidos[t]}</b>` : ""}</button>`).join("")}</div>
  <div class="hint" style="padding-bottom:0">Clic +1 · clic derecho −1.${nSel() ? ` <button class="pill" id="sel0">Borrar</button>` : ""}</div>`;
  h += `<div class="sub">Nivel final <span>${[7, 8, 9, 10].map(n => `<button class="pill${S.nivel === n ? " on" : ""}" data-niv="${n}">${n}</button>`).join(" ")}</span></div>`;
  if (!nSel()) return h + `<div class="hint">Elegí sinergias.</div>`;
  const c = S.propia; if (!c) return h;
  const ok = new Set(owned().map(key));
  const act = Object.entries(c.conteo).filter(([t]) => cortesDe(t)).sort((a, b) => b[1] - a[1]);
  h += `<div class="res"><div class="units">${c.units.map(u => tile(u, { cls: owned().length ? (ok.has(key(u)) ? "own" : "miss") : "", k: c.carries.indexOf(u) + 1 || 0 })).join("")}</div>
    <div class="tabs">${act.map(([t, v]) => { const bp = cortesDe(t), on = bp.filter(b => b <= v).pop();
      return `<span class="syn${on ? "" : " off"}${c.sel.includes(t) ? " sel" : ""}" title="cortes: ${bp.join("/")}">${iconoRasgo(t)}${esc(t)} <b>${v}</b><small style="color:var(--dim)">/${bp.find(b => b > v) || bp[bp.length - 1]}</small></span>`; }).join("")}</div>
    <div class="sub" style="margin-bottom:0"><span></span><button class="pill${S.fija === c.name ? " on" : ""}" data-comp="${esc(c.name)}">${S.fija === c.name ? "Elegida" : "Usar esta comp"}</button></div></div>`;
  return h;
}

// ---------------- acciones ----------------
let pend = null;
const draw = () => { if (!pend) pend = requestAnimationFrame(() => { pend = null; render(); }); };
function buy(name) { name = pretty(name); S.veto?.delete(name); S.copies[name] = (S.copies[name] || 0) + 1; (S.compraT ||= {})[name] = Date.now(); S.ver = 10; draw(); }
function sell(name, k, solo) {
  // lo sacaste vos: que no vuelva solo como "auto". Si lo sacó el programa (venta detectada, compra falsa) NO: una
  // venta mal adivinada dejaba a Viego afuera toda la partida aunque el panel lo siguiera mostrando
  if (!solo && S.detected.has(name)) (S.veto ||= new Set()).add(name);
  S.copies[name] = (S.copies[name] || 0) - (k || S.copies[name] || 0);
  if (S.copies[name] <= 0) { delete S.copies[name]; S.detected.delete(name); S.board.delete(name); }
  if (S.venta && !S.venta.hecho) S.venta = null; // elegiste cuál vendiste: listo
  draw();
}

// ---------------- ventas (cartel "Vender por N" que se ve al arrastrar una unidad) ----------------
// precio de venta en TFT: 1★ = costo; 2★ = 3 x costo (menos 1 si cuesta 2 o más)
const precioVenta = (n, st) => { const c = cost(n); return st === 1 ? c : st === 2 ? (c === 1 ? 3 : 3 * c - 1) : (c === 1 ? 9 : 9 * c - 1); };
function candidatosVenta(precio) {
  const out = [];
  for (const n of owned()) for (const st of new Set(unidades(n))) if (!precio || precioVenta(n, st) === precio) out.push([n, st]);
  return out;
}
// 25/12: tu nivel leído del juego ("Nv. 4"). Al cambiar, la Progresión de la Guía pasa a tu nivel (se olvida el nivel
// que tocaste a mano: si después tocás otro, ese queda hasta que subas de nuevo)
window.onNivel = n => { if (!n || n === S.nivJ) return; S.nivJ = n; S.nivP = {}; draw(); };
window.onVenta = precio => {
  clearTimeout(S.ventaT);
  const cand = candidatosVenta(precio);
  if (cand.length === 1) { // un solo candidato: lo saco solo (con "Deshacer" por si no era)
    const [n, st] = cand[0];
    sell(n, COPIAS[st], true);
    S.venta = { precio, hecho: [n, st] };
  } else if (cand.length) {
    S.venta = { precio, cand: new Set(cand.map(([n, st]) => n + "|" + st)) };
  } else S.venta = null;
  S.ventaT = setTimeout(() => { S.venta = null; draw(); }, 20000);
  draw();
};
function dibujarVenta() {
  const v = S.venta, el = $("venta");
  if (!v) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = v.hecho
    ? `Saqué <b>${esc(v.hecho[0])}${v.hecho[1] > 1 ? " " + v.hecho[1] + "★" : ""}</b> (vendiste algo por ${v.precio} de oro). <button class="pill" id="deshacer">Deshacer</button>`
    : `Vendiste algo${v.precio ? ` por <b>${v.precio} de oro</b>` : ""}: <b>tocá cuál</b> (marcados). <button class="pill" id="noventa">No vendí</button>`;
}

// llamadas desde Python
// llega cada ~1 s aunque no cambie (para saber que se sigue viendo): solo se redibuja si cambió
window.onTienda = shop => { (S.vistos ||= new Set()); shop.forEach(n => n && S.vistos.add(pretty(n))); const s = shop.map(n => n && pretty(n)), igual = JSON.stringify(s) === JSON.stringify(S.shop);
  S.shop = s; S.lastShop = Date.now(); if (!igual) draw(); };
window.onCompra = name => buy(name);
// la "compra" era falsa (la carta volvió a la tienda): saco esa copia
window.onDescompra = name => { name = pretty(name); if (S.copies[name]) sell(name, 1, true); };
// casilleros ocupados en el juego (barritas de vida). La app no sabe quién es quién: el que ya estaba en un
// casillero que sigue ocupado se queda; los que se movieron van a los casilleros nuevos (tanques adelante).
window.onPosiciones = p => {
  if (Date.now() - (S.otraArenaT || 0) < 4000) return; // mirando otra arena: esas barritas no son tuyas
  S.posJuego = p;
  // banca del juego: cuántos casilleros ocupados (barritas verdes). Solo vale si se repite en 2 lecturas seguidas
  // (al arrastrar una unidad o en el carrusel cambia un instante)
  // 13/12: el programa ya manda la lectura cuando se repite 2 veces y SOLO cuando cambia: antes acá se pedía otra repetición
  // (nunca llegaba: con 2 del orbe en la banca se veía un solo "?") y vencía a los 15 s aunque la banca siguiera igual
  S.bancaJ = { b: p.b || [], t: Date.now() };
  const c = miComp(), units = c.units, cel = p.t || [];
  if (!units.length || cel.length !== units.length) return draw(); // en pelea o leyendo a medias: no tocar
  const antes = posDe(c), pos = {}, libres = new Set(cel);
  for (const n of units) if (libres.has(antes[n])) { pos[n] = antes[n]; libres.delete(antes[n]); }
  const faltan = units.filter(n => pos[n] === undefined).sort((a, b) => (rol(a) === "frente" ? 0 : 1) - (rol(b) === "frente" ? 0 : 1));
  const quedan = [...libres].sort((a, b) => a - b);
  faltan.forEach((n, i) => { pos[n] = quedan[i]; });
  const viejo = JSON.stringify(S.pos[c.name] || {});
  S.pos[c.name] = pos;
  if (JSON.stringify(pos) !== viejo) guardar("tft_pos2", S.pos);
  draw();
};
window.onIconos = () => { ICV++; draw(); };
window.onEstado = e => { S.estado = e; drawStatus(); };
// sin sinergias (entre rondas, carrusel, pantalla de aumentos) el panel no se ve: se deja el tablero como estaba
window.onSinergias = T => { T = T || {};
  if (S.sinViejo) { if (Object.keys(T).length && simil(T, S.sinViejo) >= 0.7) return; S.sinViejo = null; } // panel de la partida anterior
  S.ocultas = T.__ocultas || 0; delete T.__ocultas;
  if (Object.keys(T).length && esOtraArena(T)) return;
  if (Object.keys(T).length) { S.syn = T; inferirTablero(T); } else if (!S.board.size) S.syn = T; draw(); };
// Mirando la arena de OTRO jugador el panel de sinergias muestra las de él (9/12, partida 23:06: metía a Jax, Gnar, Kennen,
// Nasus como "auto" y, con la banca llena, sacaba a Kayn, Yunara y Qiyana que eran tuyos). Es de otro si casi no se parece
// a tu panel y tus campeones no explican ni la mitad. Si se queda así más de 30 s (cambiaste todo el tablero), se acepta.
function esOtraArena(T) {
  if (!S.syn || S.board.size < 2) return false;
  const tk = new Set(Object.keys(T)), cand = owned().filter(u => traitsOf(u).length && traitsOf(u).every(t => tk.has(t) || t === "Collab"));
  const cnt = contar(cand), total = Object.values(T).reduce((a, b) => a + b, 0);
  const expl = Object.entries(T).reduce((a, [t, v]) => a + Math.min(v, cnt[t] || 0), 0);
  if (simil(T, S.syn) >= 0.45 || expl / Math.max(1, total) >= 0.5) { S.foranea = null; return false; }
  const ahora = Date.now();
  if (!S.foranea || simil(S.foranea.T, T) < 0.8) S.foranea = { T, t0: ahora };
  S.otraArenaT = ahora;
  if (ahora - S.foranea.t0 > 30000) { S.foranea = null; return false; }
  if (!S.foranea.avisado) { S.foranea.avisado = 1; api()?.registrar?.("panel de otra arena (no es tu tablero): no lo tomo"); }
  return true;
}
window.onDatos = (d, msg) => {
  if (d && d.champs && Object.keys(d.champs).length > 30) {
    D = d; indexar();
    const c = {}; for (const [n, v] of Object.entries(S.copies)) c[pretty(n)] = v; S.copies = c; // renombrar a los nombres nuevos
  }
  S.fuente = msg || ""; draw();
};

// =====================================================================
//  Rivales: explorás las arenas (3-8 / 4-1), la app lee las sinergias de cada uno, adivina qué comp
//  juega y te dice qué está saturado en la mesa y qué comps quedan libres (con las fichas más libres).
//  Bolsa compartida del Set 19 (MetaTFT, dic 2026): copias por costo.
// =====================================================================
const COPIAS_BOLSA = { 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 };
Object.assign(S, { rivales: [], explorando: false });
const simil = (a, b) => { const ts = new Set([...Object.keys(a), ...Object.keys(b)]); let mn = 0, mx = 0;
  for (const t of ts) { mn += Math.min(a[t] || 0, b[t] || 0); mx += Math.max(a[t] || 0, b[t] || 0); } return mx ? mn / mx : 0; };
// sinergias activas de la comp final (las que llegan a su primer corte)
const SINC = new Map();
const sinComp = c => { if (SINC.has(c.name)) return SINC.get(c.name); const o = {}; for (const [t, v] of Object.entries(contar(c.units))) { const bp = cortesDe(t); if (!bp || bp[0] <= v) o[t] = v; } SINC.set(c.name, o); return o; };
// qué tanto se parece lo que tiene un rival a una comp (0 a 1)
function parecido(r, c) {
  const ct = sinComp(c); let a = 0, tot = 0;
  for (const [t, v] of Object.entries(ct)) { tot += v; a += Math.min(r.syn[t] || 0, v); }
  return tot ? a / tot : 0;
}
// la comp que más probablemente juega cada rival
const compDeRival = r => { if (r._rc !== undefined) return r._rc; let m = null, mp = 0; for (const c of compsWeb()) { const p = parecido(r, c); if (p > mp) { mp = p; m = c; } } return (r._rc = m && mp >= 0.35 ? { c: m, p: mp } : null); };
// cuántos rivales van por la misma comp (o una muy parecida)
const disputa = c => S.rivales.filter(r => parecido(r, c) >= 0.45);
window.onRival = (syn, nombre) => { if (syn) delete syn.__ocultas;
  if (!syn || Object.keys(syn).length < 2) return;
  if (S.syn && Object.keys(S.syn).length && simil(syn, S.syn) >= 0.85) return; // es tu propia arena
  nombre = (nombre || "").trim() || null;
  // con nombre (leído del juego) se junta por nombre; sin nombre, por parecido de sinergias
  const ya = (nombre && S.rivales.find(r => r.nombre === nombre)) || S.rivales.find(r => (!nombre || !r.nombre) && simil(r.syn, syn) >= 0.7);
  if (ya) { ya.syn = syn; ya.t = Date.now(); ya._rc = undefined; if (nombre) ya.nombre = nombre; }
  else if (S.rivales.length < 7) S.rivales.push({ syn, t: Date.now(), nombre });
  else { S.rivales.sort((a, b) => a.t - b.t); S.rivales[0] = { syn, t: Date.now(), nombre }; }
  draw();
};
// qué unidades tiene (probablemente) un rival en el tablero: las de su comp que explican su panel de sinergias
function unidadesRival(r) {
  const rc = compDeRival(r); if (!rc) return [];
  return rc.c.units.filter(n => D.champs[n] && traitsOf(n).filter(t => t !== "Collab").every(t => r.syn[t]));
}
// copias de un campeón que (estimamos) ya se llevaron los rivales que juegan sus sinergias
function deRivales(n) {
  let x = 0;
  for (const r of S.rivales) {
    if (!traitsOf(n).every(t => r.syn[t])) continue;
    const rc = compDeRival(r), carry = rc && (rc.c.carries || []).includes(n), rr = rc && ["reroll", "hyper"].includes(planDe(rc.c)?.tipo);
    x += carry && rr ? 7 : carry ? 3 : 2;
  }
  return Math.min(x, COPIAS_BOLSA[cost(n)] || 0);
}
// qué tan libres están las fichas de una comp (0 a 1): copias que quedan en la bolsa; los carries pesan doble
function libertad(c) {
  let a = 0, t = 0;
  for (const n of c.units) {
    if (!D.champs[n]) continue;
    const w = (c.carries || []).includes(n) ? 2 : 1, tot = COPIAS_BOLSA[cost(n)] || 1;
    a += w * (tot - deRivales(n)) / tot; t += w;
  }
  return t ? a / t : 1;
}
// sinergias que juegan 2+ rivales (activas)
function rasgosMesa() {
  const o = {};
  for (const r of S.rivales) for (const [t, v] of Object.entries(r.syn)) { const bp = cortesDe(t); if (!bp || v >= bp[0]) o[t] = (o[t] || 0) + 1; }
  return Object.entries(o).filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
}
const pct0 = p => Math.round(p * 100) + "%";
function htmlRivales(list, fija) {
  const exp = S.explorando, n = S.rivales.length;
  // cabecera como "Armar comp por sinergias": caritas + título + línea gris + botón a la derecha
  const caras = (n ? S.rivales.map(r => compDeRival(r)?.c.carries?.[0] || compDeRival(r)?.c.units?.[0]).filter(Boolean) : []).concat(["Jhin", "Viego", "Ashe", "Ahri"]);
  const vistas = [...new Set(caras)].slice(0, 4);
  const sub = exp ? "Mirá cada arena en el juego (clic en la vida de cada jugador, a la derecha). Cuando termines tocá \"Listo\"."
    : n ? `${n} rival${n > 1 ? "es" : ""} visto${n > 1 ? "s" : ""}` : "En 3-8 / 4-1 mirá las otras arenas: te digo qué está saturado y qué queda libre";
  let h = `<div class="cabx"><div class="ics${n ? "" : " gris"}">${vistas.map(u => `<span><img src="${esc(icono(u))}" alt=""></span>`).join("")}</div>
    <div class="tx"><span class="at">Rivales</span><span class="as">${sub}</span></div>
    <div class="rivbar">${n && !exp ? `<button class="pill" id="riv0">Borrar</button>` : ""}<button class="pill${exp ? " on" : ""}" id="explorar">${exp ? "Listo" : "Explorar"}</button></div></div>`;
  if (!n) return h;

  // 1) lo que se juega en la mesa
  const grupos = new Map();
  for (const r of S.rivales) { const rc = compDeRival(r), k = rc ? rc.c.name : "?"; grupos.set(k, (grupos.get(k) || 0) + 1); }
  const mia = fija && fija.tipo !== "mio" ? fija : null;
  h += htmlMesa(grupos, mia);

  // 2) tu comp
  const tuyos = mia && mia.tipo === "web" ? disputa(mia).length : S.syn && Object.keys(S.syn).length ? S.rivales.filter(r => simil(r.syn, S.syn) >= 0.5).length : 0;
  if (mia || owned().length) h += `<div class="en">${mia ? `Tu comp (<b>${esc(mia.name)}</b>)` : "Lo que estás armando"}: ${tuyos >= 2
    ? `<b class="malo">la juegan ${tuyos} más</b>, va a estar difícil conseguir las fichas. Mirá las de abajo.`
    : tuyos === 1 ? `<b class="medio">la juega 1 más</b>, se puede pero ojo.` : `<b class="bueno">nadie más la juega</b>, seguí tranquilo.`}</div>`;

  // 3) comps alternativas: libres, con las fichas libres, y mejor si ya tenés algo
  const mios = new Set(owned());
  const ops0 = compsWeb().filter(c => c !== mia && (!mia || c.name !== mia.name)).map(c => {
    const d = disputa(c).length, lib = libertad(c), own = c.units.filter(u => mios.has(u)).length;
    const sc = (d === 0 ? 0.45 : d === 1 ? 0.15 : -1) + 0.35 * lib + 0.2 * own / c.units.length + ({ S: 0.06, A: 0.03 }[c.tier] || 0);
    return { c, d, lib, own, sc };
  }).filter(o => o.d <= 1).sort((a, b) => b.sc - a.sc);
  const vistoC = new Set(); // la misma comp de dos webs (ej. "Clásica Jhin" y "Classical Jhin"): una sola
  const ops = ops0.filter(o => { const k = (o.c.carries || [])[0] || o.c.name; if (vistoC.has(k)) return false; vistoC.add(k); return true; }).slice(0, 6);
  if (ops.length) h += `<div class="sub convh">Te conviene ir por <span class="dim">· comps libres para vos</span></div>` + htmlAlt(ops);
  return h;
}
// "Lo que se juega en la mesa" (26/12): una fila por rival = nombre (leído del juego al visitar su arena) · su comp,
// y abajo las unidades que (por su panel de sinergias) tiene en el tablero. La banca no se ve (no hay nombres escritos).
function htmlMesa(grupos, mia) {
  const n = S.rivales.length;
  const cara = (u, cls = "") => `<span class="rcar ${cls}" style="--cc:var(--c${cost(u)})" data-tip="${esc(pretty(u))}"><img src="${esc(icono(u))}" alt=""></span>`;
  const filas = S.rivales.map((r, i) => {
    const rc = compDeRival(r), c = rc?.c, us = unidadesRival(r), k = c ? grupos.get(c.name) || 1 : 1;
    const car = c ? ((c.carries && c.carries.length ? c.carries : c.units)[0]) : null;
    return `<div class="mriv${k >= 2 ? " malo" : ""}${mia && c && c.name === mia.name ? " vos" : ""}"${c ? ` data-comp="${esc(c.name)}"` : ""}>
      <span class="mav" style="--cc:var(--c${car ? cost(car) : 1})">${car ? `<img src="${esc(icono(car))}" alt="">` : "?"}</span>
      <div class="mrb"><div class="mrt"><b class="mrn">${esc(r.nombre || "Rival " + (i + 1))}</b><span class="mrc">${c ? esc(c.name) : "No sé qué juega"}</span>${k >= 2 ? `<i class="mrx" title="${k} rivales juegan esta comp">×${k}</i>` : ""}</div>
      ${us.length ? `<div class="mru">${us.map(u => cara(u, (c.carries || []).includes(u) ? "ca" : "")).join("")}</div>` : `<div class="mrv">${Object.keys(r.syn).slice(0, 5).map(t => `<span class="mini">${iconoRasgo(t)}${esc(t)} ${r.syn[t]}</span>`).join("")}</div>`}</div>
    </div>`;
  }).join("");
  const rm = rasgosMesa();
  return `<div class="sub mesah">Lo que se juega en la mesa <span class="dim">· ${n} rival${n > 1 ? "es" : ""}</span></div><div class="mrivs">${filas}</div>`
    + (rm.length ? `<div class="msinA">${rm.map(([t, k]) => `<span class="${k >= 3 ? "malo" : ""}" title="${k} rivales juegan ${esc(t)}">${iconoRasgo(t)}<em>${esc(t)}</em><b>${k}</b></span>`).join("")}</div>` : "");
}
// "Te conviene ir por" (26/12): eligió el diseño 12 de 12 (arte del carry de fondo + comp entera abajo)
function htmlAlt(ops) {
  const libC = l => l >= 0.85 ? "bueno" : l >= 0.65 ? "medio" : "malo";
  const quien = d => d ? `<b class="medio">La juega 1</b>` : `<b class="bueno">Libre</b>`;
  const arte = n => `arte/${key(pretty(n))}.png`;
  const tb = c => `<i class="rtier" style="--tc:${TIER_COL[c.tier] || "var(--s)"}">${esc(c.tier === "T" ? "–" : c.tier)}</i>`;
  const car = c => (c.carries && c.carries.length ? c.carries : c.units).slice(0, 3);
  const cara = (n, cls = "") => `<span class="rcar ${cls}" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}"><img src="${esc(icono(n))}" alt=""></span>`;
  const barra = l => `<span class="rbar ${libC(l)}"><i style="width:${Math.round(l * 100)}%"></i></span>`;
  const pl = c => esc(planDe(c)?.et || "");
  const ownT = (c, own) => own ? ` · tenés ${own}/${c.units.length}` : "";
  const W = (cls, inner) => `<div class="rv rv12 ${cls}">${inner}</div>`;
  return W("", ops.map(({ c, d, lib, own }) => `<div class="ri" data-comp="${esc(c.name)}">
      <img class="rart" src="${esc(arte(car(c)[0]))}" alt="" onerror="this.remove()"><div class="rsh"></div>
      <div class="rtop">${tb(c)}<b>${esc(c.name)}</b><span class="rst">${quien(d)}<em class="${libC(lib)}">${pct0(lib)} libres</em><em>${pl(c)}</em></span></div>
      <div class="rcs todo">${c.units.map(n => cara(n, (c.carries || []).includes(n) ? "ca" : "")).join("")}</div></div>`).join(""));
}
function dibujarRivales(list, fija) { const el = $("rivP"); if (!el) return; el.innerHTML = htmlRivales(list, fija); }

document.addEventListener("click", e => {
  if (e.target.closest("[data-verdesb]")) { S.desbAb = true; draw(); setTimeout(() => document.querySelector(".desb")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30); return; }
  if (e.target.id === "explorar") { S.explorando = !S.explorando; api()?.explorar?.(S.explorando); draw();
    if (S.explorando && !api()) simularRivales(); return; }
  if (e.target.id === "riv0") { S.rivales = []; draw(); return; }
  const gm = e.target.closest("[data-gemelo]");
  if (gm) { const n = gm.dataset.gemelo; (S.gemelo ||= {})[traitsOf(n).slice().sort().join("|")] = n; if (S.syn) inferirTablero(S.syn); draw(); return; }
  const s = e.target.closest("[data-sell]"); if (s) return sell(s.dataset.sell, +s.dataset.k || 0);
  const b = e.target.closest("[data-buy]");
  if (b) { const i = +b.dataset.buy, n = S.shop[i]; if (n) { S.shop[i] = null; buy(n); } return; }
  const a = e.target.closest("[data-add]"); if (a) { buy(a.dataset.add); cajaAgregar(false); return; }
  if (e.target.closest("#masc")) { cajaAgregar($("qbox").hidden); return; }
  if (e.target.closest("[data-quien]")) { cajaAgregar(true); const q = $("q"); q.placeholder = "¿Quién está en la banca? Escribí el nombre…"; q.classList.add("preg");
    q.scrollIntoView({ block: "center" }); return; }
  if (e.target.closest("#lupa")) { S.buscaAbierta = !(S.buscaAbierta || S.busca); if (!S.buscaAbierta) { S.busca = ""; $("bq").value = ""; } draw(); if (S.buscaAbierta) setTimeout(() => $("bq").focus(), 30); return; }
  if (e.target.id === "bqx") { S.busca = ""; $("bq").value = ""; S.buscaAbierta = false; draw(); return; }
  const f = e.target.closest("[data-f]"); if (f) { S.filtro = f.dataset.f; if (S.filtro === "todas") S.fc = { tier: null, dif: null, niv: null }; S.ver = 10; draw(); return; }
  // Tier / Dificultad / Nivel: cada toque pasa al siguiente valor y después del último vuelve a "todas"
  const cc = e.target.closest("[data-cic]"); if (cc) { const k = cc.dataset.cic, vs = JSON.parse(cc.dataset.vs || "null");
    const i = vs.indexOf(S.fc[k]); S.fc[k] = i < 0 ? vs[0] : i + 1 < vs.length ? vs[i + 1] : null; S.ver = 10; draw(); return; }
  if (e.target.id === "soltar") { S.fija = null; draw(); return; }
  if (e.target.id === "mio") { S.fija = MIO; draw(); return; }
  // comp elegida: pestañas, componentes, tablero
  const su = e.target.closest("[data-stu]"); if (su) { S.statU = su.dataset.stu; draw(); return; }
  const np = e.target.closest("[data-nivp]");
  if (np) { const f = analizar().fija; if (f) (S.nivP ||= {})[f.name] = +np.dataset.nivp; draw();
    if (np.classList.contains("etapa")) setTimeout(() => document.querySelector(".nivt")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); return; }
  const iv = e.target.closest("[data-itv]"); if (iv) { S.itv = iv.dataset.itv; guardar("tft_itv", S.itv); draw(); return; }
  const od = e.target.closest("[data-odnv]");
  if (od) { const f = analizar().fija; if (f) { S.oddsNv ||= {}; const v = +od.dataset.odnv; S.oddsNv[f.name] = S.oddsNv[f.name] === v ? 0 : v; draw(); } return; }
  const gv = e.target.closest("[data-guiav]"); if (gv) { S.guiaV = gv.dataset.guiav; try { localStorage.setItem("tft_guiav", S.guiaV); } catch {} draw(); return; }
  const mt = e.target.closest("[data-mant]"); if (mt) { const n = mt.dataset.mant;
    S.mant[n] = !(S.mant[n] ?? !!document.querySelector(`.mantc.on[data-mant="${CSS.escape(n)}"]`)); draw(); return; }
  if (e.target.closest("#desbtog")) { S.desbAb = !S.desbAb; draw(); return; }
  const tb = e.target.closest("[data-tab]"); if (tb) { S.tab = tb.dataset.tab; guardar("tft_tab", S.tab); S.selHex = null; draw(); return; }
  const cm = e.target.closest("[data-cmp]"); if (cm) { S.comp[cm.dataset.cmp] = (S.comp[cm.dataset.cmp] || 0) + 1; draw(); return; }
  if (e.target.id === "cmp0") { S.comp = {}; S.itSel = []; draw(); return; }
  const ic = e.target.closest("[data-itcat]"); if (ic) { S.itCat = ic.dataset.itcat; draw(); return; }
  const isl = e.target.closest("[data-its]"); if (isl) { const k = isl.dataset.its; S.itSel ||= []; const i = S.itSel.indexOf(k); i >= 0 ? S.itSel.splice(i, 1) : S.itSel.push(k); draw(); return; }
  if (e.target.id === "posAuto") { delete S.pos[miComp().name]; guardar("tft_pos2", S.pos); S.selHex = null; draw(); return; }
  const hx = e.target.closest("[data-hex]");
  if (hx) {
    const i = +hx.dataset.hex;
    if (S.selHex === null) { if (hx.classList.contains("u")) S.selHex = i; }
    else { moverHex(miComp(), S.selHex, i); S.selHex = null; }
    draw(); return;
  }
  // armar por sinergias
  if (e.target.closest("#armarT")) { S.armarAbierto = !S.armarAbierto; draw(); return; }
  const sl = e.target.closest("[data-sel]");
  if (sl) {
    const era = S.propia && S.fija === S.propia.name, t = sl.dataset.sel;
    if (nSel() < MAX_SEL) S.elegidos[t] = Math.min(4, (S.elegidos[t] || 0) + 1);
    selCambio(era); return;
  }
  if (e.target.id === "sel0") { const era = S.propia && S.fija === S.propia.name; S.elegidos = {}; selCambio(era); return; }
  const nv = e.target.closest("[data-niv]"); if (nv) { S.nivel = +nv.dataset.niv; draw(); return; }
  if (e.target.id === "deshacer") { const [n, st] = S.venta.hecho; S.copies[n] = (S.copies[n] || 0) + COPIAS[st]; S.venta = null; draw(); return; }
  if (e.target.id === "noventa") { S.venta = null; draw(); return; }
  if (e.target.closest("[data-embadd]")) { S.embPick = !S.embPick; draw(); return; }
  if (e.target.closest("[data-embtop]")) { S.embPickTop = !S.embPickTop; draw(); return; }
  const es = e.target.closest("[data-embsel]");
  if (es) { const t = rasgoEmblema(es.dataset.embsel); if (t && S.emb.length < 3) S.emb.push(t); S.embPick = S.embPickTop = false; guardarEmb(); draw(); return; }
  const ex = e.target.closest("[data-embx]");
  if (ex) { S.emb.splice(+ex.dataset.embx, 1); guardarEmb(); draw(); return; }
  const cp = e.target.closest("[data-comp]");
  // 12/12: desde la lista de abajo el scroll "smooth" no llegaba (es largo y los redibujos del lector lo cortaban a mitad):
  // salto directo a "Tu comp", y otra vez al toque por si el redibujo movió el alto
  // 12/12: al elegir una comp se abre directo la pestaña Guía
  if (cp) { S.fija = S.fija === cp.dataset.comp ? null : cp.dataset.comp; if (S.fija) { S.tab = "guia"; guardar("tft_tab", S.tab); } draw();
    if (S.fija) { const ir = () => { const sc = document.querySelector(".scroll"), el = $("addsL"); if (sc && el && !el.hidden) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8; };
      ir(); requestAnimationFrame(ir); setTimeout(ir, 120); }
    return; }
  if (e.target.id === "more") { S.ver += 10; draw(); }
});

// si la comp propia estaba elegida, sigue elegida con el nombre nuevo
function selCambio(era) { if (era) { const p = nSel() ? armarPorSinergias(S.elegidos, S.nivel) : null; S.fija = p ? p.name : null; } draw(); }
// clic derecho en una sinergia: restar una
document.addEventListener("contextmenu", e => {
  const sl = e.target.closest("[data-sel]"); if (!sl) return;
  e.preventDefault(); const era = S.propia && S.fija === S.propia.name, t = sl.dataset.sel;
  if (S.elegidos[t] > 1) S.elegidos[t]--; else delete S.elegidos[t];
  selCambio(era);
});
// clic derecho en una unidad del tablero de arriba: sacarla (si el programa se equivocó o quedó de otra partida)
document.addEventListener("contextmenu", e => {
  const hx = e.target.closest("#board [data-n]"); if (!hx) return;
  e.preventDefault(); const n = hx.dataset.n; S.selHex = null; sell(n, COPIAS[unidades(n)[0] || 1]);
});
// clic derecho en Tier / Dificultad / Nivel: sacar ese filtro
document.addEventListener("contextmenu", e => {
  const cc = e.target.closest("[data-cic]"); if (!cc) return;
  e.preventDefault(); S.fc[cc.dataset.cic] = null; S.ver = 10; draw();
});
// clic derecho en un componente: sacar uno
document.addEventListener("contextmenu", e => {
  const cm = e.target.closest("[data-cmp]"); if (!cm) return;
  e.preventDefault(); const k = cm.dataset.cmp; if (S.comp[k]) { S.comp[k]--; if (!S.comp[k]) delete S.comp[k]; } draw();
});
// arrastrar unidades en el tablero de posiciones
document.addEventListener("dragstart", e => { const h = e.target.closest?.("[data-hex]"); if (h) { S.arr = +h.dataset.hex; e.dataTransfer.effectAllowed = "move"; } });
document.addEventListener("dragover", e => { if (S.arr != null && e.target.closest?.("[data-hex]")) e.preventDefault(); });
document.addEventListener("drop", e => {
  const h = e.target.closest?.("[data-hex]"); if (!h || S.arr == null) return;
  e.preventDefault(); moverHex(miComp(), S.arr, +h.dataset.hex); S.arr = null; S.selHex = null; draw();
});
document.addEventListener("dragend", () => { S.arr = null; });

// buscador para agregar a mano
// buscando: todas las que coinciden (antes "Arcanólogo Mel" quedaba escondida en "Ver más")
$("bq").addEventListener("input", () => { S.busca = $("bq").value; S.ver = S.busca.trim() ? 99 : 10; draw(); });
$("bq").addEventListener("keydown", e => { if (e.key === "Escape") { S.busca = ""; $("bq").value = ""; S.buscaAbierta = false; draw(); } });
const Q_PH = $("q").placeholder;
// caja para agregar a mano: escondida, se abre con el "+" de al lado de Tablero (10/12, el usuario no quería la caja siempre)
function cajaAgregar(abrir) {
  $("qbox").hidden = !abrir; $("masc").classList.toggle("on", abrir);
  if (abrir) setTimeout(() => $("q").focus(), 20);
  else { $("q").value = ""; $("found").innerHTML = ""; $("q").placeholder = Q_PH; $("q").classList.remove("preg"); }
}
$("q").addEventListener("blur", () => setTimeout(() => { if (!$("q").value && document.activeElement !== $("q")) cajaAgregar(false); }, 300));
$("q").addEventListener("input", () => {
  const q = key($("q").value);
  $("found").innerHTML = !q ? "" : Object.keys(D.champs).filter(n => key(n).includes(q)).sort((a, b) => key(a).indexOf(q) - key(b).indexOf(q) || cost(a) - cost(b)).slice(0, 10)
    .map(n => tile(n, { attr: `data-add="${esc(n)}"` })).join("") || `<div class="hint">No encontré "${esc($("q").value)}".</div>`;
});
$("q").addEventListener("keydown", e => { if (e.key === "Escape") return cajaAgregar(false); if (e.key === "Enter") { const t = $("found").querySelector("[data-add]"); if (t) t.click(); } });

const api = () => window.pywebview && window.pywebview.api;
$("aj").onclick = () => { $("ajustes").hidden = !$("ajustes").hidden; $("aj").classList.toggle("on", !$("ajustes").hidden); };
document.querySelectorAll("[data-cal]").forEach(b => b.onclick = async () => {
  if (!api()) return; const t = b.textContent; b.textContent = "…"; await api().calibrar(b.dataset.cal); b.textContent = t;
});
// "Nueva partida": borra TODO lo de la partida anterior. El panel de sinergias puede seguir mostrando el tablero viejo
// (pantalla final, otro game que ya arrancó): esas lecturas se ignoran hasta que el panel cambie de verdad.
function nuevaPartida() {
  Object.assign(S, { comp: {}, copies: {}, vistos: new Set(), compraT: {}, detT: {}, gemelo: {}, veto: new Set(), venta: null,
    posJuego: null, rivales: [], fija: null, sugAnt: null, emb: [], embPick: false, mant: {}, sinViejo: S.syn && Object.keys(S.syn).length ? S.syn : null });
  S.syn = S.syn === null ? null : {};
  S.detected.clear(); S.board.clear();
  if (S.explorando) { S.explorando = false; api()?.explorar?.(false); }
  if (S.pos) { delete S.pos["Mi tablero"]; guardar("tft_pos2", S.pos); }
  try { localStorage.removeItem("tft_partida"); } catch {}
  api()?.nueva_partida?.();
  draw();
}
$("clr").onclick = () => { nuevaPartida(); $("ajustes").hidden = true; $("aj").classList.remove("on"); };
// 12/12: se sacaron los botones Builds, Pausa y Fijada (queda solo Ajustes); la ventana sigue siempre visible

// ---------------- modo prueba (solo en navegador común) ----------------
// "Explorar rivales" sin el juego: cada 1,2 s "mira" una arena con las sinergias de una comp de la web (a veces repetida)
function simularRivales() {
  const cs = compsWeb().filter(c => c.units?.length >= 6).sort(() => Math.random() - 0.5);
  const elegidas = [cs[0], cs[1], cs[0], cs[2], cs[3], cs[4], cs[1]].filter(Boolean);
  let i = 0;
  const paso = () => { if (!S.explorando || i >= elegidas.length) return;
    const c = elegidas[i++], syn = {};
    for (const u of c.units.slice(0, 7 + (i % 2))) for (const t of traitsOf(u)) if (t !== "Collab") syn[t] = (syn[t] || 0) + 1;
    window.onRival(syn, ["Juan", "Sofi", "elTanque", "Nashe99", "Mati", "Luli", "Pepe"][i - 1]); setTimeout(paso, 1200); };
  setTimeout(paso, 800);
}
let demo = null;
function stopDemo() {
  if (!demo) return;
  clearInterval(demo); demo = null;
  $("sim").hidden = true; S.copies = {}; S.detected.clear(); S.board.clear(); S.syn = null; S.shop = [null, null, null, null, null]; S.lastShop = 0;
}
window.addEventListener("pywebviewready", stopDemo);
for (const fn of ["onTienda", "onEstado", "onSinergias", "onDatos"]) { const orig = window[fn]; window[fn] = (...a) => { stopDemo(); orig(...a); }; }
setTimeout(() => {
  if (window.pywebview || S.estado) return;
  S.estado = "demo";
  const all = Object.keys(D.champs).filter(n => cost(n) <= 5);
  const roll = () => { S.shop = Array.from({ length: 5 }, () => all[Math.floor(Math.random() * all.length)]); S.lastShop = Date.now(); };
  const sim = $("sim"); sim.hidden = false;
  sim.innerHTML = `<div class="row"><button class="btn" id="reroll">Refrescar tienda</button><button class="btn" id="tosyn">Simular sinergias</button><button class="btn" id="reset">Vaciar</button></div>`;
  $("reroll").onclick = () => { roll(); draw(); };
  // simula el panel: el primer campeón comprado + Kennen gratis están en el tablero
  $("tosyn").onclick = () => { const b = owned().slice(0, 1); const c = contar([...b, "Kennen"]); S.syn = c; inferirTablero(c); draw(); };
  $("reset").onclick = () => { S.copies = {}; S.detected.clear(); S.board.clear(); S.syn = null; roll(); draw(); };
  demo = setInterval(() => { S.lastShop = Date.now(); }, 1000);
  roll(); draw();
}, 2500);
render();

// ---------------- tarjetita al pasar el mouse por un campeón ----------------
(() => {
  const tip = document.createElement("div"); tip.id = "tip"; tip.hidden = true; document.body.appendChild(tip);
  let actual = null;
  document.addEventListener("mouseover", e => {
    const el = e.target.closest?.("[data-tip]");
    if (!el) { tip.hidden = true; actual = null; return; }
    const n = el.dataset.tip; if (n === actual && !tip.hidden) return; actual = n;
    // la comp de la ficha que tocás (si está dentro de una comp de la lista); si no, la elegida
    const a = analizar(), nc = el.closest("[data-comp]")?.dataset.comp;
    const c = (nc && (a.list.find(x => x.name === nc) || compsWeb().find(x => x.name === nc))) || a.fija;
    const inf = info(n), its = itemsClave(n, c);
    const ki = (c?.carries || []).indexOf(pretty(n)), num = ki >= 0 ? ki + 1 : 0;
    const papel = !num ? "" : rol(n, c) === "frente" ? (num === 1 ? "Tanque principal" : `Tanque · ${num}°`) : num === 1 ? "Carry principal" : `Carry · ${num}°`;
    tip.style.setProperty("--cc", `var(--c${cost(n)})`);
    tip.innerHTML = `<div class="arte"><span class="mono">${esc(mono(n))}</span><img class="sp" src="arte/${key(pretty(n))}.png" alt="" onerror="this.onerror=()=>this.remove();this.className='';this.src='${esc(icono(n))}'"></div>
      <div class="rg">${traitsOf(n).map(t => `<i>${iconoRasgo(t)}<span>${esc(t)}</span></i>`).join("")}</div>
      <div class="pie"><b>${esc(pretty(n))}</b><span class="oro">${cost(n)}</span></div>
      ${papel ? `<div class="papel"><i>${num}</i>${papel}</div>` : ""}
      ${its.length ? `<div class="its${num ? " clave" : ""}">${its.map(k => itIc(k)).join("")}</div>` : ""}
      ${inf.u ? `<div class="ul">Desbloqueable: ${esc(inf.u)}</div>` : ""}`;
    tip.hidden = false; mover(e);
  });
  const mover = e => { if (tip.hidden) return; const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + w > innerWidth - 4) x = e.clientX - w - 14; if (y + h > innerHeight - 4) y = e.clientY - h - 14;
    tip.style.left = Math.max(4, x) + "px"; tip.style.top = Math.max(4, y) + "px"; };
  document.addEventListener("mousemove", mover);
  document.addEventListener("scroll", () => { tip.hidden = true; tc.hidden = true; }, true);
  // cartel de un componente (como el del juego): con qué se combina y qué sale. Solo al pasar el mouse.
  const tc = document.createElement("div"); tc.id = "tipc"; tc.hidden = true; document.body.appendChild(tc);
  let actC = null;
  const sale = (a, b) => Object.keys(X.receta).find(k => { const r = X.receta[k]; return r.length === 2 && ((r[0] === a && r[1] === b) || (r[0] === b && r[1] === a)); });
  // cartel de la build de un campeón (pestaña Plan → Builds): sus ítems, de qué componentes salen y otros con su %
  const cartelBuild = el => {
    const n = el.dataset.tipb, c = compsWeb().find(x => x.name === el.dataset.c) || null;
    const its = buildDe(n, c), carry = (c?.carries || []).includes(n);
    const filas = its.map(k => { const r = X.receta[k] || [];
      const tengo = r.length === 2 && (r[0] === r[1] ? (S.comp[r[0]] || 0) >= 2 : (S.comp[r[0]] || 0) >= 1 && (S.comp[r[1]] || 0) >= 1);
      return `<div class="fc${tengo ? " si" : ""}">${itIc(k)}<span class="nm">${esc(itNom(k))}</span><span class="rcp">${r.map(x => itIc(x)).join('<span class="mas">+</span>')}</span></div>`; }).join("");
    const alt = itemsAlt(n, c, its, 3).filter(([k]) => !X.unico?.[k]);
    // 21/12: la misma comp en otra página le arma otra cosa: se muestra con el logo de esa página
    const otras = (c?.alt?.[pretty(n)] || []).filter(([, l]) => [...l].sort().join() !== [...its].sort().join());
    const filaO = otras.length ? `<div class="altb otb">Otras builds en esta comp:${otras.map(([f, l]) => `<span title="${esc(f)}"><img class="srci" src="fuentes/${key(f)}.png" alt="">${l.map(k => itIc(k)).join("")}</span>`).join("")}</div>` : "";
    // 12/12: artefactos / ítems de apoyo / pergaminos que le sirven (aunque se usen poco): los que arma en OP.GG (con %) y
    // los artefactos donde está entre los que más los llevan. Van aparte, con borde de otro color (no se arman: salen de yunques)
    const g0 = window.CAMP?.c?.[pretty(n)], uni = new Map();
    for (const [k, u] of g0?.it || []) if (X.unico?.[k]) uni.set(k, u);
    for (const [k, qs] of Object.entries(X.unicoUsan || {})) if (qs.includes(pretty(n)) && !uni.has(k)) uni.set(k, 0);
    const unis = [...uni].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const filaU = unis.length ? `<div class="unib"><span class="unil">Artefactos que le sirven:</span>${unis.map(([k, u]) => `<span>${itIc(k, "ic uni")}${u >= 0.005 ? Math.round(u * 100) + "%" : ""}</span>`).join("")}</div>` : "";
    return `<div class="hc"><img class="ic big" src="${esc(icono(n))}" alt=""><div class="hn"><b>${esc(n)}</b><span class="rasb">${traitsOf(n).filter(t => t !== "Collab").map(t => `<span>${iconoRasgo(t)}${esc(t)}</span>`).join("")}</span></div><span class="rolb">${carry ? "carry" : { frente: "tanque", atras: "carry", medio: "apoyo" }[rol(n, c)]}</span></div>${filas}` + filaO
      + (alt.length ? `<div class="altb">También arma:${alt.map(([k, u]) => `<span>${itIc(k)}${Math.round(u * 100)}%</span>`).join("")}</div>` : "") + filaU
      + ((g => g?.n ? `<div class="glb">En todas las partidas: pos. <b>${g.avg.toFixed(2)}</b> · top 4 <b>${Math.round(g.top4 * 100)}%</b> · ${g.n.toLocaleString("es-AR")}</div>` : "")(window.CAMP?.c?.[pretty(n)]));
  };
  document.addEventListener("mouseover", e => {
    const el = e.target.closest?.("[data-tipc],[data-tipb]");
    if (!el) { tc.hidden = true; actC = null; return; }
    if (el.dataset.tipb) { const k = "b:" + el.dataset.tipb; if (k === actC && !tc.hidden) return; actC = k;
      tc.className = "b"; tc.innerHTML = cartelBuild(el); tc.hidden = false; moverC(e); return; }
    const k = el.dataset.tipc; if (k === actC && !tc.hidden) return; actC = k;
    const filas = X.comp.map(o => [o, sale(k, o)]).filter(([, r]) => r).map(([o, r]) => {
      const tengo = o === k ? (S.comp[o] || 0) >= 2 : (S.comp[o] || 0) >= 1;
      return `<div class="fc${tengo ? " si" : ""}"><span class="mas">+</span>${itIc(o)}<span class="fl">›</span>${itIc(r)}<span class="nm">${esc(itNom(r))}</span></div>`; }).join("");
    tc.className = filas.includes('fc si') ? "f" : "";
    tc.innerHTML = `<div class="hc">${itIc(k, "ic big")}<b>${esc(itNom(k))}</b></div>${filas}`;
    tc.hidden = false; moverC(e);
  });
  const moverC = e => { if (tc.hidden) return; const w = tc.offsetWidth, h = tc.offsetHeight;
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + w > innerWidth - 4) x = e.clientX - w - 14; if (y + h > innerHeight - 4) y = e.clientY - h - 14;
    tc.style.left = Math.max(4, x) + "px"; tc.style.top = Math.max(4, y) + "px"; };
  document.addEventListener("mousemove", moverC);
})();
// ventana "Builds" (12/12): todos los campeones por costo; pasando el mouse, el cartel de su build (#tipc)
function dibujarBuilds() {
  const sinT = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = sinT($("bldq").value || "").trim(), mios = new Set(owned());
  const pasa = n => !q || q.split(/\s+/).every(w => sinT([n, ...traitsOf(n)].join(" ")).includes(w));
  const fija = S.fija ? compsWeb().find(x => x.name === S.fija) : null;
  $("bldl").innerHTML = [...new Set(Object.keys(D.champs).map(cost))].sort((a, b) => a - b).map(k => {
    const ns = Object.keys(D.champs).filter(n => cost(n) === k && pasa(n)).sort((a, b) => a.localeCompare(b));
    return ns.length ? `<div class="bldg c${k}"><div>Costo ${k}</div><div class="bldgr">${ns.map(n =>
      chBuild(n, fija && fija.units.includes(n) ? fija.name : "", true)).join("")}</div></div>` : "";
  }).join("") || `<div class="hint">No encontré "${esc($("bldq").value)}".</div>`;
}
function abrirBuilds(si) {
  $("bldv").hidden = !si;
  if (si) { dibujarBuilds(); setTimeout(() => $("bldq").focus(), 20); } else { const t = document.getElementById("tipc"); if (t) t.hidden = true; }
}
$("bldx").addEventListener("click", () => abrirBuilds(false));
$("bldq").addEventListener("input", dibujarBuilds);
document.addEventListener("input", e => { if (e.target.id !== "bq2") return;
  const q = e.target.value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  for (const r of document.querySelectorAll("#pbody .brow")) r.hidden = !q.every(w => r.dataset.s.includes(w));
  for (const g of document.querySelectorAll("#pbody .bgr")) g.hidden = !g.querySelector(".brow:not([hidden])"); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("bldv").hidden) abrirBuilds(false); });
// ---------- Updates (19/12): cambios del parche y de las builds, de ui/updates.js (el más nuevo primero) ----------
function htmlUpdates() {
  const U = window.UPDATES || [];
  if (!U.length) return `<div class="hint">Todavía no hay updates.</div>`;
  const cara = n => `<img class="t" src="${icono(n)}" alt="" style="width:22px;height:22px;border-radius:4px" onerror="this.style.visibility='hidden'">`;
  const flecha = d => `<span class="ar ${d}">${{ up: "▲", down: "▼", mix: "◆" }[d] || "·"}</span>`;
  const fila = (d, nombre, txt, img = "") => `<div class="upf">${flecha(d)}${img}<span class="nm">${esc(nombre)}</span><em>${esc(txt)}</em></div>`;
  const lista = (tit, L, f) => L && L.length ? `<h4>${tit}</h4><div class="upl">${L.map(f).join("")}</div>` : "";
  return U.map(u => { const m = u.meta || {};
    const tier = t => `<span class="tr">${esc(t)}</span>`;
    const comps = [
      ...(m.nuevas || []).map(([n, t]) => fila("up", n, "", "") .replace("</em>", `nueva ${tier(t)}</em>`)),
      ...(m.salen || []).map(([n, t]) => fila("down", n, "").replace("</em>", `ya no está ${tier(t)}</em>`)),
      ...(m.tier || []).map(([n, a, b]) => fila("OP S A B C D".indexOf(b) < "OP S A B C D".indexOf(a) ? "up" : "down", n, "").replace("</em>", `${tier(a)} → ${tier(b)}</em>`)),
      ...(m.unidades || []).map(([n, ent, sal]) => fila("mix", n, [ent.length ? "entran " + ent.join(", ") : "", sal.length ? "salen " + sal.join(", ") : ""].filter(Boolean).join(" · ")))];
    const builds = (m.builds || []).map(([comp, n, a, b]) => `<div class="upf">${cara(n)}<span class="nm">${esc(n)}</span><em>${esc(comp)}</em>
      <span class="bld" style="margin-left:auto"><span class="viejo">${a.map(k => itIc(k, "")).join("")}</span><span class="fl">→</span>${b.map(k => itIc(k, "")).join("")}</span></div>`);
    return `<div class="upe"><div class="upt"><b>${esc(u.titulo || "Parche " + u.parche)}</b><span>${esc(u.fecha || "")}</span></div>
      ${u.resumen ? `<p class="upr">${esc(u.resumen)}</p>` : ""}
      ${lista("Sinergias", u.rasgos, ([d, n, t]) => fila(d, n, t, `<span style="display:inline-flex;width:16px;height:16px">${iconoRasgo(n)}</span>`))}
      ${lista("Campeones", u.campeones, ([d, n, t]) => fila(d, n, t, cara(n)))}
      ${lista("Ítems", u.items, ([d, n, t]) => fila(d, n, t))}
      ${comps.length ? `<h4>Comps</h4><div class="upl">${comps.join("")}</div>` : ""}
      ${builds.length ? `<h4>Builds que cambiaron</h4><div class="upl">${builds.join("")}</div>` : ""}
      ${u.app && u.app.length ? `<h4>En la app</h4><ul class="upapp">${u.app.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    </div>`; }).join("");
}
function abrirUpdates(si) { $("updv").hidden = !si; if (si) $("updl").innerHTML = htmlUpdates(); }
$("updb").onclick = () => abrirUpdates(true);
$("updx").onclick = () => abrirUpdates(false);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("updv").hidden) abrirUpdates(false); });
document.addEventListener("click", e => { if (e.target.closest("[data-bldall]")) { e.preventDefault(); abrirBuilds(true); } });
// easter egg: tocar la foto del logo hace un sonido. Si hay ui/sonido.mp3 (o .wav / .ogg) usa ese; si no, una melodía chiquita
(function () {
  const lg = document.querySelector(".logo"); if (!lg) return;
  let ctx = null, ult = 0;
  const melodia = () => { try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = ctx.currentTime;
    [[659, 0], [784, .09], [988, .18], [1319, .27]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(.013, t0 + d + .01); g.gain.exponentialRampToValueAtTime(.001, t0 + d + .22);
      o.connect(g).connect(ctx.destination); o.start(t0 + d); o.stop(t0 + d + .25); });
  } catch (e) {} };
  const prueba = (l) => { if (!l.length) return melodia(); const a = new Audio(l[0]); a.volume = .05;
    a.play().catch(() => prueba(l.slice(1))); };
  lg.addEventListener("click", () => { const ahora = Date.now(); if (ahora - ult < 400) return; ult = ahora;
    prueba(["sonido.mp3", "sonido.wav", "sonido.ogg"]); });
})();
}
