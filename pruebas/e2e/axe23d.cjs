// 23 dic · axe en CERO. Pasa axe (WCAG 2.2 AA, lo serio y lo crítico) por 79 pantallas a 390 px y el tope es cero
// y solo se salva lo de pruebas/visual/axe-exentos.json, con su porqué. Nació de 164 pantallas medidas el 23 dic: las pestañas del Super Admin y del panel sin foco (50), botones dentro de botones en Pedidos y Horario,
// pestañas de Menú sin su lista, 8 pantallas con texto bajo AA y los pines del mapa de 15 px.
// Además, con el teclado (lo que axe no ve): las pestañas son una parada, las flechas las recorren y Enter las abre; la fila de Pedidos y el día de Horario se
// abren con Enter y su interruptor no los abre; y en el mapa un toque a 16 px de un pin lo elige.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { AxeBuilder } = require('@axe-core/playwright');
const { execSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const { exentos: EXENTOS } = JSON.parse(fs.readFileSync(path.join(__dirname, '../visual/axe-exentos.json'), 'utf8'));
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const P = '/panel/antojitos-la-guera', Q = '?equipo=1';
const PANTALLAS = [
  ['visitante', null, ['/', '/buscar', '/ciudad', '/comunidad', '/emergencia', '/emergencia?r=auto', '/entrar', '/eventos', '/eventos/esta-noche', '/mapa', '/negocios', '/privacidad', '/publica', '/soporte', '/soporte/compa', '/n/antojitos-la-guera', '/n/barberia-el-primo', '/c/comida', '/c/belleza', '/c/hogar']],
  ['vecino', '5705550122', ['/cuenta', '/cuenta/ajustes', '/cuenta/avisos', '/cuenta/citas', '/cuenta/mensajes', '/cuenta/pedidos']],
  ['equipo', '5705550199', [...['', '/analitica', '/catalogo', '/colas', '/compa', '/confianza', '/contenido', '/crecimiento', '/eventos', '/eventos/puerta', '/gamificacion', '/negocios', '/notificaciones', '/planes', '/repartidores', '/repartidores/doordash', '/repartidores/prohibidos', '/repartidores/tarifas', '/sistema', '/sistema/apps', '/sistema/configuracion', '/sistema/despliegues', '/sistema/estados', '/sistema/flags', '/sistema/integraciones', '/sistema/respaldos', '/sistema/salud', '/soporte', '/textos', '/textos/cadenas', '/textos/home', '/transacciones', '/transacciones/ajustes', '/transacciones/devoluciones', '/usuarios'].map((x) => '/admin' + x),
    ...['', '/hoy', '/clientes', '/mensajes', '/vendes', '/vendes/menu', '/vendes/pedidos', '/entrega', '/mas', '/cobros', '/pagina/hor', '/pagina/fotos', '/pagina/about', '/pagina/equipo', '/pagina/lic', '/pagina/resenas'].map((x) => P + x + Q), '/panel/barberia-el-primo/vendes/servicios' + Q, '/panel/barberia-el-primo/vendes/citas' + Q]],
];
(async () => {
  const b = await chromium.launch(); const malas = []; let vistas = 0;
  const abrir = async (tel) => {
    const x = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-US', hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), p = await x.newPage(); p.setDefaultTimeout(20000);
    if (tel) {
      const post = (u, d) => p.evaluate(async ([u, d]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) })).json(), [u, d]);
      await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await post('/api/cuenta/codigo', { telefono: tel }), r = await post('/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
      if (!r.ok) throw new Error('no entró ' + tel);
    }
    return { x, p };
  };
  const ir = async (p, u) => { const r = await p.goto(B + u, { waitUntil: 'load', timeout: 45000 }); if (!r || r.status() >= 400) throw new Error(`${u} respondió ${r && r.status()}`); await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(500); };
  // Un aviso sin leer de la vecina: el número de la campana (blanco sobre rosa, 3,5:1) solo se ve con avisos y se escapó la primera vez.
  const aviso = sql(`with x as (insert into notifications (user_id, tpl, title, body, seen_at) select id, 'msg_user', 'axe23d', 'axe23d', null from users where phone = '+15705550122' returning id) select id from x`);
  if (!/^\d+$/.test(aviso)) throw new Error('no se creó el aviso sin leer: ' + aviso);
  try {
    for (const [quien, tel, L] of PANTALLAS) {
      const { x, p } = await abrir(tel);
      for (const u of L) {
        await ir(p, u); const donde = new URL(p.url()).pathname; if (tel && donde === '/entrar') throw new Error(`${u}: la sesión no entró`); vistas++;
        if (u === '/cuenta') ok(await p.locator('[data-campana-n]').count() > 0, 'la campana de la vecina lleva su número');
        // La página entera a la vista: si no, la barra fija de abajo «tapa» lo que en el teléfono se ve al bajar (dos falsos hallazgos de target-size).
        const alto = await p.evaluate(() => document.documentElement.scrollHeight); await p.setViewportSize({ width: 390, height: Math.min(12000, Math.max(844, alto)) }); await p.waitForTimeout(150);
        const a = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        for (const e of EXENTOS) if (e.u === u) for (const v of a.violations) if (v.id === e.regla) v.nodes = v.nodes.filter((x) => !new RegExp(e.html).test(x.html));
        for (const v of a.violations) if (v.nodes.length && (v.impact === 'serious' || v.impact === 'critical')) malas.push(`${quien} ${u} · ${v.id}: ${v.nodes.length} · ${v.nodes[0].html.slice(0, 170)} · ${(v.nodes[0].any[0]?.message ?? '').slice(0, 160)}`);
        await p.setViewportSize({ width: 390, height: 844 });
      }
      await x.close();
    }
    if (malas.length) console.log(malas.map((m) => '  ✗ ' + m).join('\n'));
    ok(vistas === PANTALLAS.reduce((s, x) => s + x[2].length, 0) && vistas > 70, `axe corrió en ${vistas} pantallas`);
    ok(malas.length === 0, `nada serio ni crítico (${malas.length})`);
    ok(EXENTOS.length <= 1, 'las excepciones no crecen (1: los pines del mapa que se tapan)');

    const { x, p } = await abrir('5705550199');
    for (const [u, nombre] of [['/admin/sistema', 'Super Admin › Sistema'], [P + '/vendes/menu' + Q, 'Panel › Menú']]) {
      await ir(p, u); const T = p.locator('[role=tablist]').first(), tabs = T.locator('[role=tab]');
      ok(await tabs.count() > 1 && await T.locator('[role=tab][tabindex="0"]').count() === 1, `${nombre}: las pestañas son una sola parada del tabulador`);
      const url = p.url(), i = await tabs.evaluateAll((L) => L.findIndex((e) => e.tabIndex === 0)), j = (i + 1) % await tabs.count();
      await tabs.nth(i).focus(); await p.keyboard.press('ArrowRight');
      ok(await tabs.nth(j).evaluate((e) => e === document.activeElement), `${nombre}: la flecha pasa a la siguiente`);
      const l = (await tabs.nth(j).innerText()).trim(); await p.keyboard.press('Enter');
      await p.waitForFunction(([url, l]) => location.href !== url || [...document.querySelectorAll('[role=tab][aria-selected=true]')].some((e) => e.innerText.trim() === l), [url, l]);
      ok(true, `${nombre}: Enter abre «${l}»`);
    }
    await ir(p, P + '/pagina/hor' + Q); const dia = p.locator('[role=button][aria-expanded]').first(), antes = await dia.getAttribute('aria-expanded');
    await dia.focus(); await p.keyboard.press('Enter'); await p.waitForFunction((a) => document.querySelector('[role=button][aria-expanded]').getAttribute('aria-expanded') !== a, antes);
    ok(await p.locator('[role=button] [role=switch], [role=button] button').count() === 0, 'Horario: el día se abre con Enter y no lleva otro control dentro');
    await x.close();

    // El mapa normal y con «Letra más grande» a 320 (la página lleva zoom y las cuentas del toque cambian).
    for (const grande of [false, true]) { if (grande) sql(`update users set big_text = true where phone = '+15705550122'`);
    try {
    const v = await abrir(grande ? '5705550122' : null); if (grande) await v.p.setViewportSize({ width: 320, height: 720 }); await ir(v.p, '/mapa');
    ok((await v.p.locator('[data-letra="grande"]').count() > 0) === grande, `Mapa: ${grande ? 'con' : 'sin'} letra más grande`);
    if (!grande) await v.p.setViewportSize({ width: 320, height: 720 });
    for (const u of grande ? ['/emergencia', '/soporte/compa', '/mapa'] : ['/mapa']) { await ir(v.p, u); // Contra los 320 de la pantalla, no contra innerWidth: Chromium de teléfono agranda innerWidth hasta lo que se sale y no lo veía (WebKit sí, 25 dic). Si falla, dice qué se sale.
      const m = await v.p.evaluate(() => { const an = 320, corta = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).overflowX !== 'visible') return true; return false; };
        return { an, sw: document.documentElement.scrollWidth, cuerpo: document.body.scrollWidth, fuera: [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > an + 1 && !corta(e); }).slice(0, 6).map((e) => `${e.tagName} ${e.getAttribute('aria-label') ?? e.getAttribute('data-screen-label') ?? String(e.className).slice(0, 50)} «${(e.textContent ?? '').slice(0, 30)}» ${Math.round(e.getBoundingClientRect().right)}`) }; });
      ok(m.sw <= m.an + 1, `${u}: ${grande ? 'con' : 'sin'} letra más grande a 320 no se mueve de lado${m.sw <= m.an + 1 ? '' : ' ' + JSON.stringify(m)}`); }
    // Un punto a 16 px de un pin (fuera del dibujo y de su caja de 24) sin otro pin más cerca y sin nada encima.
    const pt = await v.p.evaluate(() => { const m = document.querySelector('[data-screen-label="Mapa · pines"]'), r = m.getBoundingClientRect(), L = [...m.querySelectorAll(':scope > [role=button]')].map((e) => { const c = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label'), x: c.x + c.width / 2, y: c.y + c.height / 2 }; });
      for (const p of L) for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) { const x = p.x + dx, y = p.y + dy; if (x < r.left + 8 || x > r.right - 8 || y < r.top + 8 || y > Math.min(r.bottom, innerHeight) - 8) continue; if (L.some((q) => q !== p && Math.hypot(q.x - x, q.y - y) < 17)) continue; if (document.elementFromPoint(x, y) !== m) continue; return { x, y, n: p.n }; } return null; });
    ok(pt, 'el mapa tiene un pin con sitio alrededor'); await v.p.touchscreen.tap(pt.x, pt.y); await v.p.waitForTimeout(400);
    ok(await v.p.getByRole('button', { name: 'Ver negocio' }).count() === 1 && (await v.p.locator('[data-screen-label="Mapa · pines"]').innerText()).includes(pt.n), `Mapa: tocar a 16 px del pin elige «${pt.n}»`);
    await v.x.close();
    } finally { if (grande) sql(`update users set big_text = false where phone = '+15705550122'`); } }
    console.log(`axe23d OK · ${n} comprobaciones`);
  } finally { sql(`update notifications set read_at = now(), seen_at = now() where id = ${aviso}`); await b.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
