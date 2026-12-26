// Colores elegidos por el usuario (26/12): Ajustes → Colores. Base = el tema de siempre.
// Cada grupo tiene un color principal y sus variantes (más claras / oscuras) que se escriben a mano en el CSS:
// al elegir un color nuevo, las variantes se corren igual (mismo tono relativo, misma diferencia de luz).
// Se reescriben las reglas del <style> en vivo; se guarda en localStorage "tft_colores".
(() => {
  const GRUPOS = [
    ["fondo", "Fondo", "#010a13", "#0d0e12 #08090c #0b0c10 #101116 #06111c #0b1118 #0a0e15 #0c1118 #08111b #04121f"],
    ["panel", "Paneles", "#0a1520", "#111d2a #0b141d #0f1c29 #0d1620 #0f1720 #0d1822 #0d1824 #16202b #1a2230 #142231 #17181e #1d1f27 #17202b #141b26 #1d2633 #111a24 #0f1923 #1b2836 #1b2a3a #14202b #0a1424 #1b1f22"],
    ["borde", "Bordes", "#1e2a36", "#2a3a4a #3c4a57 #3a4a5c #2a3d51 #1b2c3e #2a3644 #22252f #272a34 #1e2328 #3a4656 #2a3846 #16212c"],
    ["acento", "Acento (dorado)", "#c8aa6e", "#785a28 #463714 #a8946a #7a6a45 #e8c96a #f2d27a #e8d7a8 #8a6d3b #6b5a1e #2a2008 #241700 #f0c674 #f2b632"],
    ["texto", "Texto", "#e8e2d4", "#f0e6d2 #d6d0c2 #e6dcc5 #e6e1d3 #c8c0ad #eef0f5"],
    ["texto2", "Texto gris", "#97958e", "#8a8f99 #8f98a3 #5b6470 #6b7480 #a09b8c #5e605f #8a8f9c #5b606c"],
  ];
  const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const rgb2hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const rgb2hsl = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  };
  const hsl2rgb = ([h, s, l]) => {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [r, g, b].map(v => (v + m) * 255);
  };
  const cl = v => Math.max(0, Math.min(1, v));
  // color viejo "r,g,b" → [grupo, hsl del color, hsl del principal]
  const MAPA = {};
  for (const [k, , base, otros] of GRUPOS) {
    const hb = rgb2hsl(hex2rgb(base));
    for (const c of [base, ...otros.split(" ")]) MAPA[hex2rgb(c).join(",")] = [k, rgb2hsl(hex2rgb(c)), hb];
  }
  const variante = (k, hc, hb, sel) => {
    const u = sel[k]; if (!u) return null;
    const hu = rgb2hsl(hex2rgb(u));
    const s = hb[1] > 0.02 ? cl(hu[1] * hc[1] / hb[1]) : hu[1];
    return hsl2rgb([(hu[0] + hc[0] - hb[0] + 360) % 360, s, cl(hu[2] + hc[2] - hb[2])]).map(Math.round);
  };
  // declaraciones del CSS que tienen alguno de esos colores (el navegador los da como rgb()/rgba())
  let DECL = null;
  const juntar = () => {
    DECL = [];
    const re = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/;
    const recorrer = reglas => { for (const r of reglas) {
      if (r.cssRules && !r.style) { recorrer(r.cssRules); continue; }
      if (!r.style) continue;
      for (let i = 0; i < r.style.length; i++) {
        const p = r.style[i], v = r.style.getPropertyValue(p);
        if (!re.test(v) && !/#[0-9a-f]{3,6}/i.test(v)) continue;
        const v2 = v.replace(/#([0-9a-f]{6})\b/gi, (m, h) => `rgb(${hex2rgb("#" + h).join(", ")})`);
        if ([...v2.matchAll(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/g)].some(m => MAPA[`${m[1]},${m[2]},${m[3]}`]))
          DECL.push({ st: r.style, p, v: v2, pr: r.style.getPropertyPriority(p) });
      }
      if (r.cssRules) recorrer(r.cssRules);
    } };
    for (const sh of document.styleSheets) { try { recorrer(sh.cssRules); } catch { /* hojas de otro sitio (fuentes) */ } }
  };
  const aplicar = sel => {
    if (!DECL) juntar();
    for (const d of DECL) {
      const nv = d.v.replace(/rgb(a?)\(\s*(\d+),\s*(\d+),\s*(\d+)/g, (m, a, r, g, b) => {
        const e = MAPA[`${r},${g},${b}`]; const c = e && variante(e[0], e[1], e[2], sel);
        return c ? `rgb${a}(${c.join(", ")}` : m;
      });
      d.st.setProperty(d.p, nv, d.pr);
    }
  };
  const leer = () => { try { return JSON.parse(localStorage.getItem("tft_colores") || "{}"); } catch { return {}; } };
  let SEL = leer();
  if (Object.keys(SEL).length) aplicar(SEL);

  const panel = document.getElementById("colp"), boton = document.getElementById("colb");
  if (!panel || !boton) return;
  const dibujar = () => {
    panel.innerHTML = GRUPOS.map(([k, n, base]) => `<label class="cf"><input type="color" data-col="${k}" value="${SEL[k] || base}">` +
      `<span>${n}</span><code>${(SEL[k] || base).toUpperCase()}</code>${SEL[k] ? `<button class="cr" data-colr="${k}" title="Volver al color de siempre">↺</button>` : ""}</label>`).join("") +
      `<div class="cpie">Las variantes más claras y oscuras se ajustan solas.<button class="pill" id="colr0">Restablecer todo</button></div>`;
  };
  // se guarda en la ventana (localStorage) y también en preferencias.json (por si se borra lo de la ventana)
  const enArchivo = () => { try { window.pywebview?.api?.guardar_prefs?.({ colores: SEL }); } catch { } };
  const guardar = () => { localStorage.setItem("tft_colores", JSON.stringify(SEL)); aplicar(SEL); enArchivo(); };
  const deArchivo = async () => {
    try {
      const p = await window.pywebview.api.leer_prefs();
      if (p && p.colores && JSON.stringify(p.colores) !== JSON.stringify(SEL)) {
        SEL = p.colores; localStorage.setItem("tft_colores", JSON.stringify(SEL)); aplicar(SEL); if (!panel.hidden) dibujar();
      } else if (!p?.colores && Object.keys(SEL).length) enArchivo();
    } catch { }
  };
  if (window.pywebview?.api?.leer_prefs) deArchivo(); else window.addEventListener("pywebviewready", deArchivo, { once: true });
  panel.addEventListener("input", e => {
    const k = e.target.dataset?.col; if (!k) return;
    SEL[k] = e.target.value; e.target.parentElement.querySelector("code").textContent = e.target.value.toUpperCase(); guardar();
  });
  panel.addEventListener("change", e => { if (e.target.dataset?.col) dibujar(); });
  panel.addEventListener("click", e => {
    const r = e.target.closest("[data-colr]"); if (r) { e.preventDefault(); delete SEL[r.dataset.colr]; guardar(); dibujar(); return; }
    if (e.target.id === "colr0") { SEL = {}; guardar(); dibujar(); }
  });
  document.getElementById("aj")?.addEventListener("click", () => { if (document.getElementById("ajustes").hidden) { panel.hidden = true; boton.classList.remove("on"); } });
  boton.addEventListener("click", () => { panel.hidden = !panel.hidden; boton.classList.toggle("on", !panel.hidden); if (!panel.hidden) dibujar(); });
})();
