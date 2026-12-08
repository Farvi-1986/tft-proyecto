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
    ${o.k ? `<span class="k">${o.k}</span>` : ""}${o.lock ? `<span class="lk"></span>` : ul ? `<span class="lk u"></span>` : ""}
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
function inferirTablero(T) {
  const tk = new Set(Object.keys(T));
  const cand = owned().filter(u => traitsOf(u).length && traitsOf(u).every(t => tk.has(t))).slice(0, 14);
  let best = [], bestScore = -1;
  // Campeones con las MISMAS sinergias (Kayn y Yone: Heartsteel + Fulminador) dan el mismo panel: no hay forma de
  // saber cuál está en el tablero. Desempate: el que elegiste vos ("Es X") > el más fuerte (estrellas, costo) > el que ya estaba.
  const pref = new Set(Object.values(S.gemelo || {})), antesB = new Set(S.board);
  const peso = n => (pref.has(n) ? 200 : 0) + (unidades(n)[0] || 1) * 10 + cost(n) + (antesB.has(n) ? 1 : 0);
  for (let m = 0; m < 1 << cand.length; m++) {
    const sub = cand.filter((_, i) => m & (1 << i));
    const c = contar(sub);
    if (Object.entries(c).some(([t, v]) => v > (T[t] || 0))) continue;
    const sc = Object.values(c).reduce((a, b) => a + b, 0) * 10 + sub.length + sub.reduce((a, n) => a + peso(n), 0) / 4000;
    if (sc > bestScore) { bestScore = sc; best = sub; }
  }
  const used = contar(best), R = {};
  for (const [t, v] of Object.entries(T)) if (v - (used[t] || 0) > 0) R[t] = v - (used[t] || 0);
  // Lo que sobra lo explican unidades que no compraste en la tienda (la gratis de la 1-1, aumentos que dan
  // campeones, carrusel, orbes). Buscamos las que expliquen lo MÁS posible del resto, aunque no cierre exacto
  // (ej. "Collab" cambia de campeones cada partida y puede quedar sin explicar).
  let extra = [];
  if (Object.keys(R).length) {
    const mine = new Set(owned()), antes = new Set(S.detected);
    // sin desbloqueables, salvo que ya estén desbloqueados: los viste en tu tienda, los compraste o ya los había detectado
    const libre = n => !S.veto?.has(n) && (!info(n).u || antes.has(n) || S.vistos?.has(n) || S.compraT?.[n]);
    const pool = Object.keys(D.champs).filter(n => !mine.has(n) && libre(n) && traitsOf(n).length && traitsOf(n).every(t => R[t] > 0))
      .sort((a, b) => antes.has(b) - antes.has(a) || traitsOf(b).length - traitsOf(a).length || cost(a) - cost(b));
    const total = Object.values(R).reduce((a, b) => a + b, 0), maxU = Math.max(0, 10 - best.length);
    const rem = { ...R }, combo = [];
    let mejor = { pts: 0, combo: [], ant: 0, sc: 0 }, pasos = 0;
    // explicado (más) > unidades (menos) > ya detectadas antes (más: no cambia a cada rato) > más baratas
    const mejorQue = (pts, ant, sc) => pts > mejor.pts || (pts === mejor.pts && (combo.length < mejor.combo.length ||
      (combo.length === mejor.combo.length && (ant > mejor.ant || (ant === mejor.ant && sc < mejor.sc)))));
    const probar = (start, pts, ant, sc) => {
      if (++pasos > 300000) return;
      if (pts && mejorQue(pts, ant, sc)) mejor = { pts, combo: combo.slice(), ant, sc };
      if (pts === total || combo.length >= maxU) return;
      if (mejor.pts === total && combo.length + 1 > mejor.combo.length) return; // ya hay una exacta más corta
      for (let i = start; i < pool.length; i++) {
        const n = pool[i], ts = traitsOf(n);
        if (ts.some(t => !(rem[t] > 0))) continue;
        ts.forEach(t => rem[t]--); combo.push(n);
        probar(i + 1, pts + ts.length, ant + (antes.has(n) ? 1 : 0), sc + cost(n));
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
// comps de la web + datos de OP.GG (posiciones, ítems y roles; ui/opgg.js). Las de OP.GG que no están en comps.js se suman.
let WEB = null;
function compsWeb() {
  if (WEB) return WEB;
  const base = (window.COMPS || []).map(c => ({ ...c, units: [...new Set(c.units.map(pretty))], carries: (c.carries || []).map(pretty), threeStar: (c.threeStar || []).map(pretty), locked: (c.locked || []).map(pretty), tipo: "web" }));
  const O = (window.OPGG && window.OPGG.comps) || [], usados = new Set();
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / new Set([...A, ...B]).size; };
  for (const c of base) {
    let m = O.find(o => !usados.has(o.id) && key(o.name) === key(c.name)), mj = 0;
    if (!m) for (const o of O) { if (usados.has(o.id)) continue; const j = jac(c.units, o.units.map(pretty)); if (j > mj) { mj = j; m = o; } }
    if (m && (key(m.name) === key(c.name) || mj >= 0.55)) { usados.add(m.id); c.og = m; }
  }
  // OP.GG a veces trae la misma comp dos veces (y con una unidad repetida): una sola, sin repetidas
  for (const o of O) if (!usados.has(o.id) && !base.some(c => key(c.name) === key(o.name))) base.push({ name: o.name, tier: o.tier || "B", diff: ["", "Fácil", "Media", "Difícil"][o.diff] || "",
    plan: o.reroll ? `Reroll ${o.level}` : `Nivel ${o.level} rápido`, nivel9: o.level >= 9 && !o.reroll, units: [...new Set(o.units.map(pretty))],
    carries: o.carries.slice(0, 3).map(pretty), src: "OP.GG", tipo: "web", og: o });
  return (WEB = base);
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
    return { ...c, own, miss: c.units.filter(u => !ok.has(key(u))) };
  });
  const todas = list;
  if (mine.length) list = list.filter(c => c.own.length || c.tipo === "propia");
  list.sort((a, b) => b.own.length - a.own.length || (a.tipo === b.tipo ? 0 : a.tipo === "web" ? -1 : 1) || (TIER[a.tier] ?? 9) - (TIER[b.tier] ?? 9) || b.own.length / b.units.length - a.own.length / a.units.length);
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
    fija = antes && mejor && antes.own.length >= mejor.own.length - 1 ? antes : mejor;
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
  if (slots.length === bench.length && bench.length) {   // el juego dice qué casilleros de la banca están ocupados
    const cas = Array(9).fill(`<div class="cas"></div>`);
    bench.forEach((u, i) => { cas[slots[i]] = casillero(u); });
    $("bench").innerHTML = cas.join("");
  } else $("bench").innerHTML = bench.map(casillero).join("") + `<div class="cas"></div>`.repeat(Math.max(0, 9 - bench.length));

  // sinergias activas
  const syn = Object.entries(S.syn || {}).sort((a, b) => b[1] - a[1]);
  $("synL").hidden = $("syn").hidden = !syn.length;
  $("syn").innerHTML = syn.map(([t, v]) => `<span class="syn">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("");

  // tienda
  // carta como la del juego: imagen, rasgos arriba a la izquierda, nombre y costo abajo
  $("shop").innerHTML = S.shop.map((n, i) => {
    if (!n) return `<div class="carta vacia"></div>`;
    const inf = info(n), cls = mine.length && want.has(key(n)) ? " fit" : mine.length ? " miss" : "";
    return `<div class="carta${cls}" data-buy="${i}" style="--cc:var(--c${cost(n)})" data-tip="${esc(pretty(n))}">
      <div class="arte"><span class="mono">${esc(mono(n))}</span><img src="${esc(icono(n))}" alt="" onerror="this.remove()"></div>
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
      ? `<div class="faltan">Te faltan <b>${adds.length}</b></div><div class="units">${adds.map(([n]) => tFija(n, "")).join("")}</div>`
      : `<div class="faltan ok">Tenés todas las unidades de la comp.</div>`)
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
  const coincide = c => !qb || qb.split(/\s+/).every(w => sinT([c.name, ...c.units.map(pretty), ...c.units.flatMap(traitsOf)].join(" | ")).includes(w));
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
    : `Comps con ${esc(mine.slice(0, 4).join(" + "))}${mine.length > 4 ? "…" : ""} <span>${list.length}</span>`;
  const conCic = Object.values(S.fc).some(v => v != null);
  const ops = [["todas", "Todas", list.length, "Todas las comps (saca los filtros)"],
    ...(mine.length ? [["cerca", "Me faltan ≤3", cuantas("cerca"), "Comps a las que les faltan 3 o menos de tus campeones"],
      ["web", "De la web", nWeb, "Comps de OP.GG / MetaTFT"], ["sinergia", "Por sinergia", cuantas("sinergia"), "Armadas con tus sinergias"]] : [])];
  $("filt").innerHTML = ops.filter(([f, , n]) => f === "todas" || n || S.filtro === f)
    .map(([f, l, n, t]) => `<button class="pill${S.filtro === f && !(f === "todas" && conCic) ? " on" : ""}" data-f="${f}" title="${esc(t)}">${l} <span class="dim">${n}</span></button>`).join("")
    + `<span class="cics">${Object.entries(CIC).map(([k, o]) => { const v = S.fc[k], vs = valores(k);
      return vs.length < 2 && v == null ? "" : `<button class="cic${v != null ? " on" : ""}" data-cic="${k}" data-vs="${esc(JSON.stringify(vs))}" title="Tocá para pasar: ${esc(vs.map(o.et).join(" → "))} → todas · clic derecho: sacar">${esc(v != null ? o.et(v) : o.l)}<i>${v != null ? (vs.indexOf(v) + 1) + "/" + vs.length : "▾"}</i></button>`; }).join("")}</span>`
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
    const th = porTier && c.tier !== tierAnt ? `<div class="tierh" style="--tc:${tc}"><b>${c.tier === "T" ? "Otras" : "Tier " + esc(c.tier)}</b><span>${filtradas.filter(x => x.tier === c.tier).length}</span></div>` : "";
    tierAnt = c.tier;
    return th + `<div class="comp${pin ? " pin" : ""}" data-comp="${esc(c.name)}" style="--tc:${tc}">
      <div class="ch"><div class="tier ${c.tier === "T" ? "T" : ""}">${c.tier === "T" ? "≡" : esc(c.tier)}</div>
        <div class="nm"><b>${esc(c.name)}</b><div class="tags">
          ${c.diff ? `<span class="tag ${d}">${esc(c.diff)}</span>` : ""}${pl ? `<span class="tag plan ${pl.f}" title="${esc(pl.desc)}">${esc(pl.et)}</span>` : `<span class="tag syt">${esc(c.plan || "")}</span>`}${S.rivales.length && c.tipo === "web" ? (dis => dis ? `<span class="tag disp" title="Rivales que van por algo parecido">La juegan ${dis}</span>` : `<span class="tag libre" title="Ninguno de los rivales que viste la juega">Libre</span>`)(disputa(c).length) : ""}
          ${c.src ? `<span class="tag src">${esc(c.src)}</span>` : ""}</div>${lineaStats(c.og?.st)}</div>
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
  $("armarT").firstChild.textContent = (S.armarAbierto ? "▾ " : "▸ ") + "Armar comp por sinergias ";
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
const itIc = (k, cls = "ic") => `<img class="${cls}" src="items/${k.toLowerCase()}.png" alt="" title="${esc(itNom(k))}${X.receta[k] ? " = " + X.receta[k].map(itNom).join(" + ") : ""}" onerror="this.style.visibility='hidden'">`;
// ítems de un campeón: los de OP.GG para esa comp si hay; si no, los de extra.js
const itemsDe = (n, c) => c?.og?.items?.[pretty(n)] || X.items[pretty(n)] || [];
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
  return ITG[pretty(n)] || [];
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

function htmlItems(fija, list) {
  const comps = X.comp.map(k => `<button class="cb${S.comp[k] ? " on" : ""}" data-cmp="${k}" title="${esc(itNom(k))} · clic: sumar · clic derecho: sacar">${itIc(k)}<i>${S.comp[k] || ""}</i></button>`).join("");
  let h = `<div class="sub">Tus componentes${nComp() ? `<button class="pill" id="cmp0">Borrar</button>` : ""}</div><div class="comps">${comps}</div>`;
  const holders = holdersDe(fija);
  // con una comp elegida: "Para esta comp" (a quién dárselos) o "En general" (como si no hubiese comp)
  const conComp = holders.length && fija?.tipo !== "mio", gral = conComp && S.itv === "gral";
  if (conComp) h += `<div class="itv"><button class="pill${gral ? "" : " on"}" data-itv="comp">Para esta comp</button><button class="pill${gral ? " on" : ""}" data-itv="gral">En general</button></div>`;
  if (!conComp || gral) {
    // sin comp: SOLO los ítems que salen de lo que tocaste y todos los campeones a los que les sirve cada uno
    if (!nComp()) return h + `<div class="hint">Tocá tus componentes y te digo qué armar y a quién le sirve.</div>`;
    return h + htmlQuienUsa(S.comp);
  }
  const { plan, quedan } = repartir(holders, S.comp, fija);
  h += `<div class="sub">A quién dárselos</div>`;
  h += plan.map(([n, fila], i) => `<div class="carry">${tile(n, { k: (fija.carries || []).includes(n) ? (fija.carries.indexOf(n) + 1) : 0 })}
    <div class="cn">${esc(pretty(n))}<small>${{ frente: "tanque", atras: i === 0 ? "carry principal" : "carry", medio: "apoyo" }[rol(n, fija)]}</small></div>
    ${fila.map(f => `<div class="it ${f.ok ? "ya" : nComp() ? "no" : ""}">${itIc(f.k)}${f.ok ? "<em>✔</em>" : ""}<span class="rc">${f.r.map((c, j) => itIc(c, f.ok || f.ten?.[j] ? "ten" : "")).join("")}</span></div>`).join("")}</div>`).join("");
  const sob = Object.entries(quedan).filter(([, v]) => v > 0);
  if (sob.length) h += `<div class="sobra">Te sobran: ${sob.map(([k, v]) => `${itIc(k)}${v > 1 ? "×" + v : ""}`).join(" ")}</div>` + htmlConLoQueSobra(quedan, fija);
  return h + htmlQueCarry(list);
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
  return (USAN[k] || []).slice().sort((a, b) => mios.has(b.n) - mios.has(a.n) || a.i - b.i || cost(b.n) - cost(a.n));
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
  const card = (n, k, i) => `<div class="qu${mios.has(n) ? " mio" : ""}">${tile(n, {})}<span><b>${esc(pretty(n))}</b><small>${i === 0 ? "su mejor ítem" : `${i + 1}° ítem`}${mios.has(n) ? " · lo tenés" : ""}</small></span></div>`;
  return `<div class="sub">${falta ? "Con ese componente podés armar" : "Con tus componentes armás"}</div>` + items.map(([k, r]) => {
    const emb = rasgoEmblema(k), est = X.estratega?.includes(k), max = falta ? 6 : 12;
    const cuerpo = est ? `<span class="dim">+1 unidad en el tablero: armalo cuando quieras, le sirve a cualquier comp.</span>`
      : emb ? quienEmblema(k).slice(0, max).map(u => `<div class="qu${mios.has(u.n) ? " mio" : ""}">${tile(u.n, {})}<span><b>${esc(pretty(u.n))}</b><small>${mios.has(u.n) ? "lo tenés" : `en ${u.v} comp${u.v > 1 ? "s" : ""}`}</small></span></div>`).join("") || `<span class="dim">Le da ${esc(emb)} a quien no lo tenga.</span>`
      : usanItem(k).slice(0, max).map(u => card(u.n, k, u.i)).join("") || `<span class="dim">Sin datos de quién lo usa.</span>`;
    return `<div class="qi"><div class="qih">${itIc(k)}<b>${esc(itNom(k))}</b><span class="rc">${r.map(x => itIc(x, comp[x] ? "ic ten" : "ic")).join("")}</span>${emb ? `<small class="dim">da ${iconoRasgo(emb)}${esc(emb)}</small>` : ""}${falta ? `<small class="dim">te falta ${esc(itNom(r.find(c => !comp[c]) || r[0]))}</small>` : ""}</div>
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
    return `<div class="sl">${itIc(k)}<span><b>${esc(itNom(k))}</b><small>${r.map(x => itIc(x)).join("")}${q.length ? ` → ${q.map(n => esc(pretty(n))).join(" / ")}${usa(k) ? "" : ` <span class="dim">(la comp no lo usa)</span>`}` : X.estratega?.includes(k) ? ` <span class="dim">· +1 unidad en el tablero</span>` : rasgoEmblema(k) ? ` <span class="dim">· la comp no juega ${esc(rasgoEmblema(k))}</span>` : ""}</small></span></div>`; }).join("") + `</div>`;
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
      const its = !mio && itemsDe(n, c).length && (c.og?.items?.[pretty(n)] || (c.carries || []).includes(n)) ? itemsDe(n, c) : [];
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
  const W = contar(final), enFinal = new Set(final), prev = new Set(previo || []), mine = new Set(owned());
  const pool = Object.keys(D.champs).filter(n => traitsOf(n).length && cost(n) <= maxCost && (!info(n).u || mine.has(n)));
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
const CAMINO = new Map();
// costo máximo que conviene meter en cada nivel (lo que sale seguido en la tienda) y en qué ronda se sube
const COSTO_NIVEL = { 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 5, 10: 5 };
function camino(c) {
  const k = c.name + "|" + c.units.join(",") + "|" + owned().join(",");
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
  const final = c.units.length >= nvFin ? c.units : armarEtapa(c.units, nvFin, 5, null, c.units);
  // un paso por nivel: de 4 hasta el anterior a la comp final (en reroll también los niveles después de rolear;
  // si la comp final ES el nivel de rolear, el Final es el paso de rolear)
  const ultimo = nvFin - 1;
  const pasos = []; let prev = null;
  for (let nv = Math.min(4, ultimo); nv <= ultimo; nv++) {
    const us = armarEtapa(final, nv, COSTO_NIVEL[nv] || 2, prev, baratos);
    // el que lleva los ítems no cambia de paso en paso (salvo que llegue el carry o que salga del tablero)
    const hp = pasos[pasos.length - 1]?.h, h = hp && us.includes(hp) && !us.includes(carry) ? hp : holder(us);
    pasos.push({ nv, ronda: ronda(nv), us, entran: prev ? us.filter(n => !prev.includes(n)) : [], salen: prev ? prev.filter(n => !us.includes(n)) : [], h });
    prev = us;
  }
  // plan B: si no llegás al nivel de la comp final, el mejor tablero con un nivel menos (puede usar costos más altos)
  const nB = nvFin - 1, ultP = pasos[pasos.length - 1];
  let planB = null;
  if (!rr && nB >= 6) { const b = armarEtapa(final, nB, Math.min(5, (COSTO_NIVEL[nB] || 4) + 1), ultP?.us); if (!ultP || b.join() !== ultP.us.join()) planB = b; }
  const res = { rr, N, nvFin, final, baratos, pasos, planB, carry, hB: planB && holder(planB), rondaFin: ronda(nvFin), ronda };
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
    const conIt = L.filter(u => (u[5] || []).length).sort((a, b) => b[5].length - a[5].length || b[4] - a[4]);
    const hU = conIt[0] || L.find(u => u[4]), h = hU ? champProg(hU[0]) : us[0];
    pasos.push({ nv, ronda: cm.ronda(nv), us, entran: prev ? us.filter(n => !prev.includes(n)) : [], salen: prev ? prev.filter(n => !us.includes(n)) : [], h, nota: pr.no[nv] });
    prev = us;
  }
  const ult = pasos.pop();
  return { ...cm, pasos, final: ult.us, nvFin: ult.nv, rondaFin: ult.ronda, planB: null, notaFin: ult.nota };
}
function htmlCamino(c, pr) {
  const cm = pr && !pr.prog ? caminoOpgg(c, pr) : camino(c), fin = new Set(cm.final), ok = new Set(owned().map(key));
  const sins = us => Object.entries(contar(us)).map(([t, v]) => { const bp = cortesDe(t); return bp && bp[0] <= v ? [t, v] : null; }).filter(Boolean).sort((a, b) => b[1] - a[1])
    .map(([t, v]) => `<span class="mini">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("");
  // cada paso lleva su nivel (data-nivp): tocándolo se ve ese nivel en la progresión de OP.GG, y el elegido se marca
  const fila = (tit, cuando, us, nota, cls = "", nuevos = []) => { const nvF = +(tit.match(/^(?:Nivel|Final · nivel) (\d+)/) || [])[1] || 0;
    return `<div class="etapa ${cls}${nvF && nvF === S.nivSel ? " act" : ""}"${nvF ? ` data-nivp="${nvF}"` : ""}><div class="eh"><b>${tit}</b><span>${cuando}</span></div>
    <div class="units">${us.map(n => tile(n, { cls: (fin.has(n) ? "queda " : "") + (ok.has(key(n)) ? "own " : "") + (nuevos.includes(n) ? "nuevo" : "") })).join("")}</div>
    <div class="tabs">${sins(us)}</div>${nota ? `<div class="en">${nota}</div>` : ""}</div>`; };
  const ba = cm.baratos.map(esc).join(", ") || esc(cm.carry);
  const ult = cm.pasos[cm.pasos.length - 1]?.us || [];
  const pasa = cm.final.filter(n => !ult.includes(n)).sort((a, b) => cost(b) - cost(a)).slice(0, 4);
  const notaPaso = (p, i) => {
    const e = (p.entran.length ? `Entran <b>${p.entran.map(esc).join(", ")}</b>` : "") + (p.salen.length ? `${p.entran.length ? " · " : ""}salen ${p.salen.map(esc).join(", ")}` : "") + (p.entran.length || p.salen.length ? ". " : "");
    const hp = cm.pasos[i - 1]?.h, it = (hp && hp !== p.h ? `Pasale los ítems a <b>${esc(p.h)}</b>.` : `Ítems en <b>${esc(p.h)}</b>.`) + (p.nota ? ` <span class="dim">${esc(p.nota)}</span>` : "");
    if (cm.rr) return e + (p.nv === cm.N ? `<b>Roleá acá</b> (dejando 50 de oro) hasta 3★ <b>${ba}</b>. `
      : p.nv < cm.N ? `Guardá las copias de <b>${ba}</b>. ` : p.nv === cm.N + 1 ? `Con los 3★ listos, juntá oro y subí; roleá solo para 2★ de los nuevos. ` : `Juntá oro y subí. `) + it;
    if (p.nv <= 5) return e + it + " Jugá lo más fuerte que tengas y cuidá la racha.";
    if (p.nv <= 7) return e + it + " No rolees: juntá oro (50).";
    return e + it + (cm.nvFin >= 9 ? " Si perdés mucha vida, roleá un poco para estabilizar; si no, juntá para el 9." : "");
  };
  let h = `<div class="sub"${S.nivSel ? ' style="margin-top:18px"' : ""}>Camino · nivel por nivel${S.nivSel ? `<span>tocá un nivel para ver su tablero</span>` : ""}</div>`
    + cm.pasos.map((p, i) => fila(`Nivel ${p.nv}`, p.ronda, p.us, notaPaso(p, i), "nivp" + (cm.rr && p.nv === cm.N ? " roll" : ""), p.entran)).join("")
    + fila(`Final · nivel ${cm.nvFin}`, cm.rondaFin, cm.final,
      (cm.rr && cm.nvFin === cm.N ? `<b>Roleá acá</b> (dejando 50 de oro) hasta 3★ <b>${ba}</b>. Después mejorá ítems y estrellas.`
      : cm.rr ? (pasa.length ? `Subí y sumá <b>${pasa.map(esc).join(", ")}</b>.` : "Ya está: cuidá la vida y mejorá ítems.")
        : pasa.length ? `Roleá por <b>${pasa.map(esc).join(", ")}</b>.` : "Ya está: mejorá ítems y estrellas.") + (cm.notaFin ? ` <span class="dim">${esc(cm.notaFin)}</span>` : ""), "final" + (cm.rr && cm.nvFin === cm.N ? " roll" : ""), cm.final.filter(n => !ult.includes(n)));
  if (cm.planB) h += `<div class="planb">` + fila(`Plan B · si no llegás a nivel ${cm.nvFin}`, `quedate en ${cm.planB.length}`, cm.planB,
    `Sin oro o sin vida para subir: armá este tablero y roleá para 2★. Ítems en <b>${esc(cm.hB)}</b>.`) + `</div>`;
  return h + htmlParecidas(c, ult);
}
// otras comps a las que podés pasarte con lo que ya armaste (comparten más unidades con tu mid y lo que tenés)
function htmlParecidas(c, mid) {
  const base = new Set([...mid, ...owned()]);
  const otras = compsWeb().filter(o => o.name !== c.name)
    .map(o => ({ o, n: o.units.filter(u => base.has(u)).length }))
    .filter(x => x.n >= 3).sort((a, b) => b.n - a.n || (a.o.og?.st?.avg ?? 9) - (b.o.og?.st?.avg ?? 9)).slice(0, 3);
  if (!otras.length) return "";
  return `<div class="otras"><div class="otras-t">Otras comps <span>si se complica, podés pasarte a una de estas (es OTRA comp, no la que estás armando)</span></div>` + otras.map(({ o, n }) =>
    `<div class="etapa par otra" data-comp="${esc(o.name)}"><div class="eh"><b>${esc(o.name)}</b><span>comparte ${n} · ${esc(planDe(o)?.et || o.plan || "")}${o.og?.st?.avg ? ` · pos. ${o.og.st.avg.toFixed(2)}` : ""}</span></div>
      <div class="units">${o.units.map(u => tile(u, { cls: base.has(u) ? "own" : "" })).join("")}</div></div>`).join("") + `</div>`;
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
// Guía: el camino nivel por nivel (y a qué otras comps pasarte)
function htmlGuia(c) {
  S.nivSel = 0;
  if (c.tipo === "mio") return `<div class="hint">Elegí una comp para ver el camino nivel por nivel.</div>`;
  // sin progresión de OP.GG, el tablero de cada nivel sale del Camino del programa (ubicados solos)
  const pr = progDe(c) || progPrograma(c);
  // arriba el tablero de OP.GG del nivel elegido; abajo el camino nivel por nivel (texto), con ese nivel marcado
  const h = htmlProg(c, pr);
  return h + htmlCamino(c, pr);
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
  return c1 && !F.has(key(c1)) ? 0 : n / new Set([...U, ...F]).size + (c1 && key(oc.t).includes(key(c1)) ? 0.15 : 0);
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
  if (c.name in PROGC) return PROGC[c.name];
  if (!PROGA) asignarProg();
  if (c.name in PROGA || compsWeb().some(o => o.name === c.name)) return (PROGC[c.name] = PROGA[c.name] || null);
  // comps que no son de la web (por sinergia): la más parecida, sin reservar
  let mejor = null, ms = 0;
  for (const oc of window.PROG?.comps || []) for (const p of oc.p) { const sc = puntajeProg(c, oc, p); if (sc > ms) { ms = sc; mejor = { ...p, titulo: oc.t, tier: oc.tier }; } }
  return (PROGC[c.name] = ms >= 0.5 ? mejor : null);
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
function htmlProg(c, pr) {
  const nvs = Object.keys(pr.b).map(Number).sort((a, b) => a - b);
  S.nivP ||= {};
  const nv = nvs.includes(S.nivP[c.name]) ? S.nivP[c.name] : nvs[0];
  S.nivSel = nv;
  const us = pr.b[nv].map(([k, row, col, st, carry, its]) => ({ n: champProg(k), f: 3 - row, col, st, carry, its: pr.prog ? its || [] : (its || []).map(itemDeEn).filter(Boolean) }));
  const ant = nvs[nvs.indexOf(nv) - 1], antes = ant ? new Set(pr.b[ant].map(u => champProg(u[0]))) : new Set();
  const ahora = new Set(us.map(u => u.n));
  const entran = ant ? us.map(u => u.n).filter(n => !antes.has(n)) : [], salen = [...antes].filter(n => !ahora.has(n));
  const ok = new Set(owned().map(key)), hay = ok.size > 0, en = {};
  for (const u of us) en[u.f * 7 + u.col] = u;
  let hex = `<div class="hexb">`;
  for (let f = 0; f < 4; f++) {
    hex += `<div class="hrow${f % 2 ? " imp" : ""}">`;
    for (let col = 0; col < 7; col++) {
      const u = en[f * 7 + col];
      if (!u) { hex += `<div class="hx pv"></div>`; continue; }
      hex += `<div class="hx u pv${hay && !ok.has(key(u.n)) ? " falta" : ""}${entran.includes(u.n) ? " nuevo" : ""}" style="--cc:var(--c${cost(u.n)})" data-tip="${esc(u.n)}">
        <div class="in">${esc(mono(u.n))}<img src="${esc(icono(u.n))}" alt="" onerror="this.remove()"></div>${entran.includes(u.n) ? `<span class="nvo">+</span>` : ""}<span class="nm">${esc(u.n)}${u.st > 1 ? ` <b class="estr">${"★".repeat(u.st)}</b>` : ""}</span>
        ${u.its.length ? `<span class="its">${u.its.map(k => `<img src="items/${k.toLowerCase()}.png" alt="">`).join("")}</span>` : ""}</div>`;
    }
    hex += `</div>`;
  }
  hex += `</div>`;
  const sins = Object.entries(contar([...ahora])).map(([t, v]) => { const bp = cortesDe(t); return bp && bp[0] <= v ? [t, v] : null; }).filter(Boolean).sort((a, b) => b[1] - a[1])
    .map(([t, v]) => `<span class="mini">${iconoRasgo(t)}${esc(t)} <b>${v}</b></span>`).join("");
  const cambio = (entran.length ? `Entran <b>${entran.map(esc).join(", ")}</b>` : "") + (salen.length ? `${entran.length ? " · " : ""}salen ${salen.map(esc).join(", ")}` : "");
  return `<div class="sub">Progresión <span>${pr.prog ? "armada por el programa (OP.GG no tiene esta comp)" : `OP.GG · ${esc(pr.titulo)}${pr.n ? ` · ${esc(pr.n)}` : ""}`}</span></div>
    <div class="nivt">${nvs.map(n => `<button class="${n === nv ? "on" : ""}" data-nivp="${n}">Niv. ${n}</button>`).join("")}</div>
    ${pr.no[nv] ? `<div class="pnota">${esc(pr.no[nv])}</div>` : ""}
    ${hex}
    <div class="tabs" style="justify-content:center">${sins}</div>
    ${cambio ? `<div class="pcambio">${cambio}.</div>` : ""}`;
}
// Plan: cómo se juega la comp (pasos por etapa), cuándo subir de nivel y las chances de la tienda
function htmlPlan(c) {
  const propias = c.guia || X.guiaComp[c.name] || [], est = c.tipo !== "mio" && estrategia(c);
  let h = est ? `<div class="sub">${esc(est.titulo)}</div>` + est.pasos.map(([a, b]) => `<div class="paso"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("") : "";
  if (propias.length) h += `<div class="sub">De esta comp</div>` + propias.map((t, i) => `<div class="paso"><b class="num">${i + 1}.</b><span>${esc(t)}</span></div>`).join("");
  h += `<div class="sub">Subir de nivel</div><div class="nivs">${(est?.niveles || X.niveles).map(([r, n]) => `<span class="niv">${r} → <b>${n}</b></span>`).join("")}</div>`;
  // en qué nivel conviene rolear según el costo de los carries
  const cc = [...new Set((c.carries || []).map(cost))].sort();
  h += `<div class="sub">Chances de la tienda</div>
    <table class="odds"><tr><th>Nivel</th>${[1, 2, 3, 4, 5].map(k => `<th><i style="background:var(--c${k})"></i>${k}</th>`).join("")}</tr>
    ${Object.entries(X.odds).map(([nv, o]) => `<tr><td>${nv}</td>${o.map((v, i) => `<td class="${cc.includes(i + 1) ? "hi" : ""}">${v}%</td>`).join("")}</tr>`).join("")}</table>`;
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
  IllBeats: "Illbeats", Heartsteel: "Heartsteel", KDA: "K/DA" };
const itNomSt = k => { const m = k.match(/^(.*?)19_Emblem$/); return m ? "Emblema " + (EMB[m[1]] || m[1]) : itNom(k); };
const lineaStats = st => st && st.n ? `<div class="stl"><span title="Posición media">Pos. <b>${st.avg?.toFixed(2)}</b></span><span>Top 4 <b>${pc(st.top4)}</b></span>
  <span>Victoria <b>${pc(st.win)}</b></span><span title="Partidas en las que se jugó">Selección <b>${pc(st.pick)}</b></span><span>Partidas <b>${miles(st.n)}</b></span></div>` : "";
function htmlStats(c) {
  const og = c.og;
  if (!og?.us) return `<div class="hint">OP.GG no tiene stats de esta comp.</div>`;
  const us = og.us, lista = c.units.filter(u => us[pretty(u)]);
  if (!lista.includes(S.statU)) S.statU = (c.carries || []).find(u => lista.includes(u)) || lista[0];
  const u = us[pretty(S.statU)] || { it: [] };
  let h = lineaStats(og.st);
  h += `<div class="stu">${lista.map(n => `<button class="stb${n === S.statU ? " on" : ""}" data-stu="${esc(n)}" title="${esc(n)}">${tile(n, {})}</button>`).join("")}</div>`;
  h += `<div class="sub">${esc(S.statU)}${u.star ? ` <span class="estr">${"★".repeat(u.star)}</span>` : ""}<span class="dim"> · ${miles(u.n)} partidas</span></div>`;
  if (u.it.length) h += `<table class="stt"><tr><th>Objeto</th><th title="Partidas en las que lo llevaba">Uso</th><th title="Cuánto mejora la posición media">Mejora</th></tr>
    ${u.it.map(([k, hold, d, g]) => `<tr><td>${itIc(k)} ${esc(itNomSt(k))}${g === "core" ? ` <span class="tag">clave</span>` : ""}</td><td>${pc(hold)}</td>
      <td class="${d > 0.05 ? "up" : d < -0.05 ? "dn" : ""}">${d == null ? "–" : (d > 0 ? "+" : "") + d.toFixed(2)}</td></tr>`).join("")}</table>`;
  return h;
}

function dibujarFija(fija, list) {
  $("fijaP").hidden = !fija;
  if (!fija) return;
  const tabs = [["items", "Ítems"], ["plan", "Plan"], ...(fija.tipo !== "mio" ? [["guia", "Guía"]] : []), ...(fija.og?.us ? [["stats", "Stats"]] : [])];
  if (!tabs.some(([t]) => t === S.tab)) S.tab = "items";
  $("ptabs").innerHTML = `<b>${esc(fija.name)}${fija.tipo === "mio" ? ` <i style="font-style:normal;color:var(--dim);font-weight:500">· en tiempo real</i>` : ""}</b>` + tabs.map(([t, l]) => `<button class="pill${S.tab === t ? " on" : ""}" data-tab="${t}">${l}</button>`).join("");
  $("pbody").innerHTML = S.tab === "items" ? htmlItems(fija, list) : S.tab === "guia" ? htmlGuia(fija) : S.tab === "plan" ? htmlPlan(fija) : htmlStats(fija);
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
  if (!S.armarAbierto) return `<div class="hint">Tocá para abrir.</div>`;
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
function sell(name, k) {
  if (S.detected.has(name)) (S.veto ||= new Set()).add(name); // lo sacaste vos: que no vuelva solo como "auto"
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
window.onVenta = precio => {
  clearTimeout(S.ventaT);
  const cand = candidatosVenta(precio);
  if (cand.length === 1) { // un solo candidato: lo saco solo (con "Deshacer" por si no era)
    const [n, st] = cand[0];
    sell(n, COPIAS[st]);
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
window.onDescompra = name => { name = pretty(name); if (S.copies[name]) sell(name, 1); };
// casilleros ocupados en el juego (barritas de vida). La app no sabe quién es quién: el que ya estaba en un
// casillero que sigue ocupado se queda; los que se movieron van a los casilleros nuevos (tanques adelante).
window.onPosiciones = p => {
  S.posJuego = p;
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
  if (Object.keys(T).length) { S.syn = T; inferirTablero(T); } else if (!S.board.size) S.syn = T; draw(); };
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
window.onRival = syn => {
  if (!syn || Object.keys(syn).length < 2) return;
  if (S.syn && Object.keys(S.syn).length && simil(syn, S.syn) >= 0.85) return; // es tu propia arena
  const ya = S.rivales.find(r => simil(r.syn, syn) >= 0.7);
  if (ya) { ya.syn = syn; ya.t = Date.now(); ya._rc = undefined; }
  else if (S.rivales.length < 7) S.rivales.push({ syn, t: Date.now() });
  else { S.rivales.sort((a, b) => a.t - b.t); S.rivales[0] = { syn, t: Date.now() }; }
  draw();
};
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
  let h = `<div class="lbl" style="margin-top:0">Rivales <span>${n ? `${n} rival${n > 1 ? "es" : ""} visto${n > 1 ? "s" : ""}` : ""}</span></div>
    <div class="rivbar"><button class="pill${exp ? " on" : ""}" id="explorar">${exp ? "Listo, ya los vi" : "Explorar rivales"}</button>
    ${n ? `<button class="pill" id="riv0">Borrar</button>` : ""}</div>`;
  if (exp) h += `<div class="hint">Mirá cada arena en el juego (clic en la vida de cada jugador, a la derecha). Leo sus sinergias solas; cuando termines tocá "Listo".</div>`;
  else if (!n) h += `<div class="hint">En 3-8 / 4-1 tocá "Explorar rivales" y pasá por cada arena: te digo qué está saturado y qué comps quedan libres.</div>`;
  if (!n) return h;

  // 1) lo que se juega en la mesa
  const grupos = new Map();
  for (const r of S.rivales) { const rc = compDeRival(r), k = rc ? rc.c.name : "?"; grupos.set(k, (grupos.get(k) || 0) + 1); }
  const mia = fija && fija.tipo !== "mio" ? fija : null;
  h += `<div class="sub">Lo que se juega en la mesa</div><div class="mesa">${[...grupos].sort((a, b) => b[1] - a[1]).map(([k, v]) =>
    `<span class="mc${v >= 2 ? " malo" : ""}${mia && k === mia.name ? " vos" : ""}">${k === "?" ? "No sé qué juega" : esc(k)}${v > 1 ? ` <b>×${v}</b>` : ""}</span>`).join("")}</div>`;
  const rm = rasgosMesa();
  if (rm.length) h += `<div class="mesa">${rm.map(([t, k]) => `<span class="mini${k >= 3 ? " malo" : ""}">${iconoRasgo(t)}${esc(t)} <b>${k}</b></span>`).join("")}</div>`;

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
  if (ops.length) h += `<div class="sub">Te conviene ir por</div>` + ops.map(({ c, d, lib, own }) => `<div class="etapa par alt" data-comp="${esc(c.name)}"><div class="eh"><b>${esc(c.name)}</b>
      <span>${d ? `<b class="medio">la juega 1</b>` : `<b class="bueno">nadie la juega</b>`} · fichas libres <b class="${lib >= 0.85 ? "bueno" : lib >= 0.65 ? "medio" : "malo"}">${pct0(lib)}</b>${own ? ` · tenés ${own}/${c.units.length}` : ""} · ${esc(planDe(c)?.et || "")}</span></div>
      <div class="altc">${(c.carries || []).slice(0, 3).map(u => `<span class="mini">${esc(u)}</span>`).join("")}</div></div>`).join("");
  return h;
}
function dibujarRivales(list, fija) { const el = $("rivP"); if (!el) return; el.innerHTML = htmlRivales(list, fija); }

document.addEventListener("click", e => {
  if (e.target.id === "explorar") { S.explorando = !S.explorando; api()?.explorar?.(S.explorando); draw(); return; }
  if (e.target.id === "riv0") { S.rivales = []; draw(); return; }
  const gm = e.target.closest("[data-gemelo]");
  if (gm) { const n = gm.dataset.gemelo; (S.gemelo ||= {})[traitsOf(n).slice().sort().join("|")] = n; if (S.syn) inferirTablero(S.syn); draw(); return; }
  const s = e.target.closest("[data-sell]"); if (s) return sell(s.dataset.sell, +s.dataset.k || 0);
  const b = e.target.closest("[data-buy]");
  if (b) { const i = +b.dataset.buy, n = S.shop[i]; if (n) { S.shop[i] = null; buy(n); } return; }
  const a = e.target.closest("[data-add]"); if (a) { buy(a.dataset.add); $("q").value = ""; $("found").innerHTML = ""; return; }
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
  const tb = e.target.closest("[data-tab]"); if (tb) { S.tab = tb.dataset.tab; guardar("tft_tab", S.tab); S.selHex = null; draw(); return; }
  const cm = e.target.closest("[data-cmp]"); if (cm) { S.comp[cm.dataset.cmp] = (S.comp[cm.dataset.cmp] || 0) + 1; draw(); return; }
  if (e.target.id === "cmp0") { S.comp = {}; draw(); return; }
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
  const cp = e.target.closest("[data-comp]");
  if (cp) { S.fija = S.fija === cp.dataset.comp ? null : cp.dataset.comp; draw(); $("addsL").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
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
$("bq").addEventListener("input", () => { S.busca = $("bq").value; S.ver = 10; draw(); });
$("bq").addEventListener("keydown", e => { if (e.key === "Escape") { S.busca = ""; $("bq").value = ""; S.buscaAbierta = false; draw(); } });
$("q").addEventListener("input", () => {
  const q = key($("q").value);
  $("found").innerHTML = !q ? "" : Object.keys(D.champs).filter(n => key(n).includes(q)).sort((a, b) => key(a).indexOf(q) - key(b).indexOf(q) || cost(a) - cost(b)).slice(0, 10)
    .map(n => tile(n, { attr: `data-add="${esc(n)}"` })).join("") || `<div class="hint">No encontré "${esc($("q").value)}".</div>`;
});
$("q").addEventListener("keydown", e => { if (e.key === "Enter") { const t = $("found").querySelector("[data-add]"); if (t) t.click(); } });

const api = () => window.pywebview && window.pywebview.api;
$("aj").onclick = () => { $("ajustes").hidden = !$("ajustes").hidden; $("aj").classList.toggle("on", !$("ajustes").hidden); };
document.querySelectorAll("[data-cal]").forEach(b => b.onclick = async () => {
  if (!api()) return; const t = b.textContent; b.textContent = "…"; await api().calibrar(b.dataset.cal); b.textContent = t;
});
$("upd").onclick = async () => { if (api()) await api().actualizar_datos(); };
// "Nueva partida": borra TODO lo de la partida anterior. El panel de sinergias puede seguir mostrando el tablero viejo
// (pantalla final, otro game que ya arrancó): esas lecturas se ignoran hasta que el panel cambie de verdad.
function nuevaPartida() {
  Object.assign(S, { comp: {}, copies: {}, vistos: new Set(), compraT: {}, detT: {}, gemelo: {}, veto: new Set(), venta: null,
    posJuego: null, rivales: [], fija: null, sugAnt: null, sinViejo: S.syn && Object.keys(S.syn).length ? S.syn : null });
  S.syn = S.syn === null ? null : {};
  S.detected.clear(); S.board.clear();
  if (S.explorando) { S.explorando = false; api()?.explorar?.(false); }
  if (S.pos) { delete S.pos["Mi tablero"]; guardar("tft_pos2", S.pos); }
  try { localStorage.removeItem("tft_partida"); } catch {}
  api()?.nueva_partida?.();
  draw();
}
$("clr").onclick = () => { nuevaPartida(); $("ajustes").hidden = true; $("aj").classList.remove("on"); };
$("pau").onclick = async () => { if (api()) { const p = await api().pausar(); $("pau").classList.toggle("on", p); } };
$("top").onclick = async () => { if (api()) { const t = await api().fijar_arriba(); $("top").textContent = t ? "Fijada" : "Fijar"; $("top").classList.toggle("on", t); } };

// ---------------- modo prueba (solo en navegador común) ----------------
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
    tip.innerHTML = `<div class="arte"><span class="mono">${esc(mono(n))}</span><img src="${esc(icono(n))}" alt="" onerror="this.remove()"></div>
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
  document.addEventListener("mouseover", e => {
    const el = e.target.closest?.("[data-tipc]");
    if (!el) { tc.hidden = true; actC = null; return; }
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
}
