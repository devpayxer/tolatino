// 31 dic (paquete 23) · Velocidad de la app nueva del cliente (cliente.limpio): qué se pide y cuándo, no cuánto tarda.
//   1 · Encendido, visita y con sesión, 390 y 1440: con Inicio quieto queda guardado el código de las secciones de la barra, sin pedir ni un dato de ellas; al tocar
//       cada una no baja ni un archivo de código ni una hoja (solo datos y fotos).
//   2 · Con «Ahorro de datos» o en 3G no se adelanta nada. 3 · Apagado: Inicio quieto no pide código de otras pantallas.
// Con perfil en disco (lib/perfil.cjs), como el de una persona. Un archivo que salió de la caché del navegador tiene transferSize 0. El interruptor vuelve a como estaba en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { perfil } = require('../lib/perfil.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
// Una vecina que ya hizo la bienvenida de la Comunidad (como en com-limpio): con sesión, /comunidad es el muro y no el paso que falta.
const VECINA = '5705550299';
const SECCIONES = [['Negocios', 1, '/negocios', '[data-pantalla="APP-NEG-HOME"]'], ['Comunidad', 2, '/comunidad', '[data-comunidad-nueva]'], ['Eventos', 3, '/eventos', '[data-pantalla="APP-EVT-BUSQ"]'], ['Buscar', 0, '/buscar', '[data-pantalla="APP-BUSCAR"]']];

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const br = await chromium.launch(), err = [];
  const pone = (v) => sql(`update feature_flags set enabled = ${v} where key = 'cliente.limpio'`);
  // Inicio abierto y quieto: lo bajado por la red (código y hojas) después de cargar, y las rutas que se pidieron.
  const inicio = async (w, { sesion, red } = {}) => {
    const c = await perfil(br, { viewport: { width: w, height: w < 700 ? 844 : 900 }, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: 'es', url: B }, { name: 'tl_ancho', value: String(w), url: B }]);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`));
    if (sesion) await entrarComo(p, VECINA);
    if (red) await p.addInitScript((r) => Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ ...r, addEventListener() {}, removeEventListener() {} }) }), red);
    const pedidas = []; p.on('request', (r) => pedidas.push(new URL(r.url()).pathname));
    const fechas = new Map(); p.on('response', (r) => { const u = new URL(r.url()).pathname; if (u.startsWith('/_next/static/')) fechas.set(u, [...(fechas.get(u) ?? []), r.headers().date]); });
    await p.goto(B + '/', { waitUntil: 'load' });
    await hidratado(p.locator('[data-encabezado-app]'));
    const cargados = await p.evaluate(() => performance.getEntriesByType('resource').length);
    // Quieto: más que la espera del adelanto (0,6 s + respiro ≤ 3 s) y sin pedidos en el último segundo.
    await p.waitForTimeout(4500); for (let k = pedidas.length; ; k = pedidas.length) { await p.waitForTimeout(1000); if (pedidas.length === k) break; }
    const despues = await p.evaluate((i) => performance.getEntriesByType('resource').slice(i).map((e) => new URL(e.name).pathname).filter((u) => /^\/_next\/static\/.*\.(js|css)$/.test(u)), cargados);
    return { c, p, pedidas, despues, fechas };
  };
  const codigoDeRed = (p) => p.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/_next\/static\/.*\.(js|css)$/.test(new URL(e.name).pathname) && e.transferSize > 0).map((e) => new URL(e.name).pathname));
  try {
    { const c = await br.newContext(), p = await c.newPage(); await entrarComo(p, VECINA); await c.close();
      const u = `(select id from users where phone = '+1${VECINA}')`;
      sql(`insert into community_profiles (user_id) values (${u}) on conflict do nothing`);
      sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id = ${u}`); }
    pone(true);
    for (const sesion of [false, true]) for (const w of [390, 1440]) {
      const quien = `${w} ${sesion ? 'con sesión' : 'visita'}`;
      for (const [nombre, i, ruta, pantalla] of SECCIONES) {
        if (w >= 700 && ruta === '/buscar') continue; // en la computadora se busca en el desplegable de siempre
        const { c, p, pedidas, despues, fechas } = await inicio(w, { sesion });
        if (nombre === 'Negocios') {
          ok(despues.some((u) => /\/app\/\(app\)\/comunidad\/page-/.test(decodeURIComponent(u))) && despues.some((u) => u.endsWith('.css')), `${quien}: con Inicio quieto se adelanta código y hojas (${despues.length} archivos)`);
          ok(!pedidas.some((u) => /^\/(comunidad|eventos|negocios|buscar)\/?$/.test(u)), `${quien}: y ningún dato de las otras secciones`);
        }
        await p.evaluate(() => performance.clearResourceTimings());
        const antesDelToque = new Map([...fechas].map(([u, f]) => [u, f[0]]));
        const boton = i === 0 ? p.locator('[data-abre-buscar]').first() : p.locator(w < 700 ? '.lc-nav button' : '.lc-men button').filter({ hasText: nombre });
        await hidratado(boton); await boton.click(); await p.waitForURL((u) => u.pathname === ruta); await p.locator(pantalla).first().waitFor();
        await p.waitForLoadState('networkidle');
        // WebKit pone transferSize aunque salga de su caché: ahí manda la fecha del servidor (la misma de cuando se adelantó = la misma copia, sin ir a la red).
        const bajo = (await codigoDeRed(p)).filter((u) => !(antesDelToque.get(u) && (fechas.get(u) ?? []).every((f) => f === antesDelToque.get(u))));
        const como = bajo.length ? await p.evaluate((L) => performance.getEntriesByType('resource').filter((e) => L.includes(new URL(e.name).pathname)).map((e) => `${e.initiatorType} ${e.transferSize}/${e.encodedBodySize} ${Math.round(e.duration)}ms`), bajo) : [];
        ok(!bajo.length, `${quien}: tocar ${nombre} no baja código (${bajo.join(' ') || 'nada'}${como.length ? ` · ${como.join(', ')} · adelantados: ${bajo.filter((u) => despues.includes(u)).length} de ${bajo.length} · fechas: ${bajo.map((u) => `${antesDelToque.get(u) ?? 'sin'}→${(fechas.get(u) ?? []).slice(1).join('/') || 'ninguna'}`).join('; ')}` : ''})`);
        await c.close();
      }
    }
    for (const [que, red] of [['Ahorro de datos', { saveData: true, effectiveType: '4g' }], ['3G', { saveData: false, effectiveType: '3g' }]]) {
      const { c, despues } = await inicio(390, { red });
      const deOtras = despues.filter((u) => /\/app\/\(app\)\/(comunidad|eventos|buscar|negocios)\//.test(decodeURIComponent(u)));
      ok(!deOtras.length, `con ${que} no se adelanta nada (${deOtras.join(' ') || 'nada'})`); await c.close();
    }
    pone(false);
    const { c, despues } = await inicio(390);
    const deOtras = despues.filter((u) => /\/app\/\(app\)\/(comunidad|eventos|buscar|negocios)\//.test(decodeURIComponent(u)));
    ok(!deOtras.length, `apagado: Inicio quieto no pide código de otras pantallas (${deOtras.join(' ') || 'nada'})`); await c.close();
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally { pone(antes === 't'); await br.close(); }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
