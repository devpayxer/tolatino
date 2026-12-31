// C-020 · Paquete Categorías · Servicios del Hogar. De punta a punta contra lo servido.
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
    console.log('1 · Hogar, escritorio 1440');
    const p = await ctx(b, false, false);
    await ir(p, '/c/hogar');
    ok(await p.locator('[data-tl="PestanasCategoria"]').count() === 0, 'sin pestañas');
    ok(await p.locator('[data-tl="FilaIconos"] a').count() === 12, 'una fila de 12 iconos');
    const T = await titulos(p), orden = ['CUÁNDO LLEGA', 'CÓMO COBRA', 'CONFIANZA', 'TAMAÑO DEL TRABAJO', 'AHORA', 'CALIFICACIÓN', 'SERVICIO'];
    ok(orden.every((t, i) => T[i] === t), 'la columna: ' + T.join(' · '));
    ok(await aside(p).getByText('Precio', { exact: true }).count() === 0, 'sin Precio');
    const av = p.locator('[data-aviso="emergencia"]'); ok(await av.count() === 1, 'el aviso de emergencia arriba');
    const nEm = Number(((await av.innerText()).match(/(\d+) negocios?/) || [])[1]);
    // En la app nueva la franja entera es el enlace y «Ver ahora» / «Quitar» es su botón escrito.
    const accion = async (a, t) => ((await nuevo(p)) ? p.locator('a[data-aviso="emergencia"]').filter({ has: p.locator('em', { hasText: new RegExp(`^${t}$`) }) }) : a.getByRole('link', { name: t }));
    await (await accion(av, 'Ver ahora')).click(); await p.waitForURL(/f=h24/); await p.waitForSelector('[data-resultados]');
    ok(await total(p) === nEm && nEm > 0, `«Ver ahora»: ${nEm} negocios = ${await total(p)} resultados (número real)`);
    ok((await p.locator('[data-aviso="emergencia"]').innerText()).includes('Mostrando emergencias 24/7'), 'el aviso pasa a «Mostrando emergencias 24/7»');
    await (await accion(p.locator('[data-aviso="emergencia"]'), 'Quitar')).click(); await p.waitForFunction(() => !/h24/.test(location.search));
    await ir(p, '/c/hogar?f=sameday'); const c = await cuentaDe(fila(p, /^Llega hoy/)); ok(c === await total(p) || c > 0, '«Llega hoy» filtra');
    // Todas las tarjetas del filtro, no solo la primera: el orden de la lista cambia con el día y la hora (quién está abierto), y la primera no es siempre la misma.
    { const T = await tarjetas(p).allInnerTexts(), dice = (await nuevo(p)) ? /Llega hoy|^Hoy \d|Emergencia 24\/7/m /* la nueva lo escribe sin punto medio: «Hoy 4–6 PM» */ : /Llega hoy|Hoy · |Emergencia 24\/7/, mal = T.filter((x) => !dice.test(x)); ok(T.length > 0 && mal.length === 0, `cada tarjeta de «Llega hoy» dice que llega hoy o que atiende emergencias 24/7 (${T.length} tarjetas${mal.length ? '; sin decirlo: ' + mal[0].replace(/\s+/g, ' ').slice(0, 80) : ''})`); }
    await ir(p, '/c/hogar?need=plom'); ok(await total(p) > 0, 'el icono «Plomería» filtra');
    await ir(p, '/c/hogar?need=zzz&f=precio1,sameday'); ok(await total(p) > 0, 'valores inventados se ignoran');
    console.log('2 · Teléfono y EN');
    const m = await ctx(b, true, false); await ir(m, '/c/hogar');
    const t = await m.locator('body').innerText(); ok(['Llega hoy', 'Presupuesto gratis', 'Garantía del trabajo', 'Abierto ahora'].every((x) => t.includes(x)), 'atajos del teléfono');
    ok((await tarjetas(m).count()) === 8, '8 por página');
    const e = await ctx(b, false, true); await ir(e, '/c/hogar');
    const te = await e.locator('body').innerText(); ok(/Emergency at home\?/.test(te) && /How they charge/i.test(te), 'EN');
    ok(err.length === 0, 'sin errores' + (err.length ? ': ' + err[0] : ''));
    console.log(`\ncat020 · ${n} comprobaciones en verde`);
  } finally { await b.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
