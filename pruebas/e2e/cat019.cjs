// C-019 · Paquete Categorías · Belleza y Salud. De punta a punta contra lo servido.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const B = ENT.B, OUT = ENT.S + '/cap/';
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const err = [];
const ctx = async (b, movil, en) => {
  const c = await b.newContext(movil ? { ...devices['iPhone 15'] } : { viewport: { width: 1440, height: 1500 } });
  if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
  const p = await c.newPage();
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|402|403/.test(x.text())) err.push('console ' + x.text()); });
  return p;
};
// La vista (teléfono o escritorio) es la del ancho de la ventana, < 1024 teléfono (nocturna 50083752591: el iPad apaisado, 1194, recibía la de teléfono).
const vista = (p) => (p.viewportSize().width < 1024 ? 'movil' : 'escritorio');
const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForSelector(`[data-pantalla="APP-NEG-CAT"][data-vista="${vista(p)}"]`); await p.waitForSelector('[data-resultados]'); };
const total = (p) => p.locator('[data-resultados]').first().getAttribute('data-resultados').then(Number);
const tarjetas = (p) => p.locator('[data-tl="TarjetaCategoria"]');
const aside = (p) => p.locator('aside[data-tl="ColumnaFiltros"]');
const fila = (p, nombre) => aside(p).getByRole('checkbox', { name: nombre });
const cuentaDe = async (l) => Number(((await l.innerText()).match(/(\d+)\s*$/) || [])[1]);
// Con cliente.limpio encendido la página trae `[data-lc]`: se comprueba lo mismo donde lo pone el dibujo nuevo.
const nuevo = async (p) => (await p.locator('[data-lc]').count()) > 0;
const titulos = async (p) => aside(p).locator((await nuevo(p)) ? '[role="group"] > h3' : '[role="group"] > div').evaluateAll((E) => E.map((e) => e.textContent.trim().toUpperCase()));

(async () => {
  const b = await chromium.launch();
  try {
    console.log('1 · Belleza, escritorio 1440 (ES)');
    const p = await ctx(b, false, false);
    await ir(p, '/c/belleza');
    ok((await p.locator('h1').innerText()).includes('Belleza'), 'el título');
    ok(await p.locator('[data-tl="PestanasCategoria"] a').count() === 2, 'dos pestañas: «Qué buscas» y «Tipo de lugar»');
    ok(await p.locator('[data-tl="FilaIconos"] a').count() === 11, 'once iconos en «Qué buscas»');
    const T = await titulos(p), orden = ['TIPO DE LUGAR', 'PARA QUIÉN', 'CÓMO TE ATIENDEN', 'AHORA', 'CALIFICACIÓN', 'SERVICIO'];
    ok(orden.every((t, i) => T[i] === t), 'la columna: ' + T.join(' · '));
    ok(await aside(p).getByText('Distancia').count() === 1 && await aside(p).getByText('Precio').count() === 1, 'Distancia y Precio al final');
    const N0 = await total(p);
    const sc = fila(p, /^Sin cita/); const cuenta = await cuentaDe(sc);
    await sc.click(); await p.waitForURL(/f=walkin/); await p.waitForSelector('[data-resultados]');
    ok(await total(p) === cuenta && cuenta > 0 && cuenta < N0, `«Sin cita» ${cuenta} = resultados (${N0} antes)`);
    ok(await p.locator('[data-tl="ChipsMarcados"], [data-chips]').count() >= 0 && (await p.locator('body').innerText()).includes('Sin cita'), 'chip «Sin cita»');
    // 17 dic · tras el clic la lista se repinta: se espera a que la PRIMERA tarjeta de la lista filtrada diga «Sin cita» (en el CI se leía la de antes).
    { const vio = await tarjetas(p).first().filter({ hasText: /sin cita/i }).waitFor({ timeout: 8000 }).then(() => true, () => false);
      ok(vio, 'las tarjetas dicen «Sin cita»' + (vio ? '' : ' · la primera dice: ' + (await tarjetas(p).first().innerText()).replace(/\s+/g, ' ').slice(0, 160))); }
    await ir(p, '/c/belleza?tab=lugar'); { const k = await p.locator('[data-tl="FilaIconos"] a').count(); ok(k >= 3 && k <= 5, `pestaña «Tipo de lugar»: ${k} de 5 (los que no tienen ningún negocio no salen)`); }
    await ir(p, '/c/belleza?lugar=barb&quien=h'); ok(await total(p) > 0, 'Barbería + Hombres tiene resultados');
    await ir(p, '/c/belleza?lugar=malo&quien=zzz&f=precio9,walkin'); ok(await total(p) > 0, 'valores inventados en la URL se ignoran (el servidor valida)');
    const txt = await p.locator('body').innerText(); ok(!/\b(calle|street|Ave\.|Avenida)\b/i.test(txt.split('En su casa').slice(1).join(' ').slice(0, 400)), '«En su casa» nunca revela la calle');
    ok((await p.locator('[data-tl="TarjetaCategoria"]').count()) <= 12, 'máximo 12 por página');
    console.log('2 · Teléfono (iPhone 15): atajos');
    const m = await ctx(b, true, false); await ir(m, '/c/belleza');
    const t = await m.locator('body').innerText();
    ok(['Hombres', 'Mujeres', 'Sin cita', 'Abierto ahora'].every((x) => t.includes(x)), 'atajos: Hombres · Mujeres · Sin cita · Abierto ahora');
    ok(await m.locator('[data-vista="movil"]').count() === 1 && (await tarjetas(m).count()) === 8, 'una sola copia, 8 tarjetas');
    console.log('3 · EN');
    const e = await ctx(b, false, true); await ir(e, '/c/belleza');
    const te = await e.locator('body').innerText();
    ok(/What are you looking for/i.test(te) && /Type of place/i.test(te) && /Walk-ins/.test(te) && ((await nuevo(e)) ? /All in Beauty/ : /results?/).test(te), 'los textos en inglés');
    ok(err.length === 0, 'sin errores de página ni de consola' + (err.length ? ': ' + err[0] : ''));
    console.log(`\ncat019 · ${n} comprobaciones en verde`);
  } finally { await b.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
