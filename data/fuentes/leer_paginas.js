// Se pegan en la consola del navegador (built-in browser) y la salida va a data/fuentes/<pagina>.txt; después: python juntar_comps.py <parche> <fecha>
// OP.GG no va acá (bajar_opgg.py). seemeta (/es/tft/set-19) se lee del texto: tier|nombre|plan|dificultad|unidades,|carries,

// ---- metatft.com/comps  (correr UNA vez como está y OTRA con "Situacional" tocado: suma ~16 comps; la lista es virtual) ----
// nombre|tier|pos|plan|dificultad|campeon(*=3★)=item+item,...|SIT
window.__R = window.__R || new Map();
const grab = () => document.querySelectorAll('.CompRow').forEach(r => { const name = r.querySelector('.Comp_Title')?.innerText.trim(); if (!name) return; const us = []; let cur = null, star = false;
  r.querySelectorAll('img').forEach(i => { const s = i.src; let m; if (/tiers\/3/.test(s)) star = true; else if (m = s.match(/champions\/([\w-]+)\.png/)) { cur = [m[1], star, []]; us.push(cur); star = false; } else if ((m = s.match(/items\/([\w-]+)\.png/)) && cur) cur[2].push(m[1]); });
  const k = name + '|' + us.map(u => u[0]).join(); if (!__R.has(k)) __R.set(k, { name, tier: (r.className.match(/Tier(\w+)/) || [])[1], txt: r.innerText.replace(/\s+/g, ' '), us }); });
let q = 0; scrollTo(0, 0); await new Promise(r => setTimeout(r, 500));
for (let i = 0; i < 150 && q < 6; i++) { const y = scrollY; grab(); scrollBy(0, 500); await new Promise(r => setTimeout(r, 110)); q = scrollY === y ? q + 1 : 0; } grab();
[...__R.values()].map(x => { const s = x.txt.match(/Promedio ([\d.]+)/), lv = x.txt.slice(x.name.length + 2).trim().match(/^(nivel \d+|Fast \d+|Estándar)?\s*(Fácil|Media|Difícil)?/);
  return [x.name, x.tier, s?.[1], lv?.[1] || '', lv?.[2] || '', x.us.map(u => u[0].replace(/^da_|19.*$/g, '') + (u[1] ? '*' : '') + (u[2].length ? '=' + u[2].map(i => i.replace('da_', '')).join('+') : '')).join(','), ''].join('|'); }).join('\n')

// ---- emblemcomp.gg/tier-list ----  nombre||pos|plan|Campeon=Item+Item;...   (los cortes S/A/B/C están en juntar_comps.py)
// [...document.querySelectorAll('a[href^="/comp/"]')].filter(a => a.querySelector('li')).map(a => { const s = a.innerText.replace(/\s+/g, ' ');
//   return [a.getAttribute('aria-label').replace('View full comp: ', ''), '', (s.match(/(\d\.\d\d)/) || [])[1], (s.match(/Roll at \d|Fast \d|Standard/) || [])[0] || '',
//     [...a.querySelectorAll('li')].map(l => { const im = [...l.querySelectorAll('img')].map(i => i.alt); return im[0] + (im.length > 1 ? '=' + im.slice(1).join('+') : ''); }).join(';')].join('|'); }).join('\n')
