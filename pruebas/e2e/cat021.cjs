// C-021 · Paquete Categorías · las 14 restantes (título, fila de iconos, un filtro, paginación, teléfono, banda y botones propios). De punta a punta contra lo servido.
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
const titulos = (p) => aside(p).locator('[role="group"] > div').evaluateAll((E) => E.map((e) => e.textContent.trim().toUpperCase()));

const CATS = ['doctores', 'mercados', 'noche', 'auto', 'profesionales', 'tiendas', 'transporte', 'educacion', 'ninos', 'deporte', 'iglesias', 'bienes-raices', 'venta-de-autos', 'fiestas'];
// Con cliente.limpio encendido la página trae `[data-lc]`: se comprueba lo mismo donde lo pone el dibujo nuevo.
const nuevo = async (p) => (await p.locator('[data-lc]').count()) > 0;
(async () => {
  const b = await chromium.launch();
  try {
    const p = await ctx(b, false, false), m = await ctx(b, true, false);
    for (const s of CATS) {
      console.log('· /c/' + s);
      await ir(p, '/c/' + s);
      ok((await p.locator('h1').innerText()).length > 2 && await aside(p).count() === 1, `${s}: título y columna de filtros`);
      const nIc = await p.locator('[data-tl="FilaIconos"] a').count(); ok(nIc >= 1 && nIc <= (s === 'auto' ? 10 : 8), `${s}: fila de iconos (${nIc})`);
      const N0 = await total(p), f = aside(p).getByRole('checkbox').first(); const cu = await cuentaDe(f);
      if (cu > 0 && cu < N0) { await f.click(); await p.waitForFunction((u) => location.href !== u, p.url()); await p.waitForSelector('[data-resultados]'); ok(await total(p) === cu, `${s}: el primer filtro (${cu}) = los resultados (${await total(p)})`); }
      else ok(true, `${s}: filtro sin efecto con ${cu} de ${N0} (se salta)`);
      await ir(p, '/c/' + s); if (N0 > 12) { await ir(p, `/c/${s}?p=2`); ok(await tarjetas(p).count() === Math.min(12, N0 - 12), `${s}: página 2 con sus tarjetas`); ok(/13–/.test(await p.locator('body').innerText()), `${s}: página 2 (13–…)`); }
      ok(err.length === 0, `${s}: sin errores de página ni de consola` + (err.length ? ': ' + err[0].slice(0, 90) : ''));
      await ir(m, '/c/' + s); ok(await m.locator('[data-vista="movil"]').count() === 1 && await tarjetas(m).count() <= 8, `${s}: teléfono, una copia, ≤ 8`);
      ok(['transporte', 'educacion', 'ninos', 'deporte', 'iglesias', 'bienes-raices', 'venta-de-autos'].includes(s) || /Abierto ahora/.test(await m.locator('body').innerText()), `${s}: atajo «Abierto ahora» en el teléfono (esas categorías no tienen el filtro «Abierto»)`);
    }
    console.log('· Fiestas, Inmuebles, Dealer, Doctores');
    await ir(p, '/c/bienes-raices'); ok(await p.getByRole('link', { name: 'Buscar casa' }).count() === 1, 'Buscar casa');
    await ir(p, '/c/venta-de-autos'); ok(await p.getByRole('link', { name: 'Buscar carro' }).count() === 1, 'Buscar carro');
    await ir(p, '/c/doctores'); ok(await p.locator('[data-aviso="banda"]').count() === 1, 'Doctores: la banda de emergencia');
    await p.locator((await nuevo(p)) ? 'a[data-aviso="banda"]' : '[data-aviso="banda"] a').click(); await p.waitForURL(/sub=/); ok(await p.locator('[data-resultados]').count() === 1, 'la banda filtra por su subcategoría');
    await ir(p, '/c/fiestas'); ok(await p.getByRole((await nuevo(p)) ? 'button' : 'link', { name: 'Mapa' }).count() >= 1, 'el botón Mapa');
    ok(err.length === 0, 'sin errores de página ni de consola' + (err.length ? ': ' + err[0] : ''));
    console.log(`\ncat021 · ${n} comprobaciones en verde`);
  } finally { await b.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
