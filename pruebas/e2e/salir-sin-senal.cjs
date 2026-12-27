// 23 dic · «Cerrar sesión» sin señal (o si el servidor contesta mal): se dice, la sesión sigue y la pantalla también; con señal otra vez, sale.
// Las tres puertas: Cuenta, Ajustes y el menú de la izquierda (computadora). Uso: PRUEBAS_URL=… node pruebas/e2e/salir-sin-senal.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const { entrarComo, telLibre } = require('../lib/negocio-nuevo.cjs');
const ENT = require('../lib/entorno.cjs');
const B = ENT.B, CAP = process.argv[2];
let n = 0, mal = 0;
const ok = (c, t) => { n++; if (!c) mal++; console.log(`${c ? '✓' : '✗'} ${t}`); };
const ve = (l, ms = 8000) => l.first().waitFor({ timeout: ms }).then(() => true, () => false);
const API = '**/api/cuenta/salir', NO = 'No se pudo cerrar tu sesión. Revisa tu conexión y prueba otra vez.';
const CASOS = [['ajustes', '/cuenta/ajustes', 390, 'last'], ['ajustes', '/cuenta/ajustes', 1280, 'last'], ['menú', '/cuenta/ajustes', 1280, 'first'], ['cuenta', '/cuenta', 390, 'last']];
(async () => {
  const b = await chromium.launch();
  try {
    for (const [k, ruta, w, cual] of CASOS) {
      const c = await b.newContext({ viewport: { width: w, height: 900 } }), p = await c.newPage(), q = `${k} · ${w}`;
      await entrarComo(p, telLibre(), { nombre: 'Salir', apellido: 'Prueba' });
      await p.goto(B + ruta, { waitUntil: 'networkidle' });
      const cerrar = async () => {
        await p.getByText('Cerrar sesión', { exact: true })[cual]().click();
        if (await ve(p.getByText('¿Cerrar sesión?'), 1500)) await p.getByRole('button', { name: 'Cerrar sesión', exact: true }).last().click();
      };
      const sigue = async () => (await c.request.get(B + '/cuenta/ajustes', { maxRedirects: 0 })).status() === 200 && new URL(p.url()).pathname === ruta;
      let pedidos = 0; p.on('request', (r) => { if (r.url().endsWith('/api/cuenta/salir')) pedidos++; });
      await c.setOffline(true); await cerrar();
      ok(await ve(p.getByText(NO)), `${q}: sin señal, lo dice`);
      ok(pedidos === 0, `${q}: sin señal no se pide ni se borra nada`);
      if (CAP) await p.screenshot({ path: `${CAP}/salir-${k}-${w}.png` });
      await c.setOffline(false); ok(await sigue(), `${q}: la sesión y la pantalla siguen`);
      await p.getByText(NO).first().waitFor({ state: 'hidden', timeout: 8000 });
      await p.route(API, (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502</h1>' })); await cerrar();
      ok(await ve(p.getByText(NO)) && await sigue(), `${q}: si el servidor contesta mal, lo dice y no finge que saliste`);
      await p.unroute(API); await cerrar();
      ok(await p.waitForURL('**/entrar**', { timeout: 10000 }).then(() => true, () => false), `${q}: con señal otra vez, sale`);
      ok((await c.request.get(B + '/cuenta/ajustes', { maxRedirects: 0 })).status() !== 200, `${q}: y la sesión quedó cerrada`);
      await c.close();
    }
    // Con trabajo hecho sin señal en el teléfono (se siembra la cola de una puerta y un paso de una entrega, con las mismas bases de lib/nativo/almacen.ts).
    const sembrar = (p, pasos) => p.evaluate(async (pasos) => {
      const abrir = (n, v, T) => new Promise((ok, mal) => { const r = indexedDB.open(n, v); r.onupgradeneeded = () => { for (const [t, k, i] of T) if (!r.result.objectStoreNames.contains(t)) { const st = r.result.createObjectStore(t, { keyPath: k }); if (i) st.createIndex(i, i); } }; r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
      const poner = (d, t, f) => new Promise((ok, mal) => { const r = d.transaction(t, 'readwrite').objectStore(t).put(f); r.onsuccess = () => ok(); r.onerror = () => mal(r.error); });
      const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const d = await abrir('tl-puerta', 1, [['llaves', 's'], ['paquetes', 's'], ['cola', 'id', 's'], ['meta', 'k']]);
      await poner(d, 'llaves', { s: '987654321', k }); await poner(d, 'paquetes', { s: '987654321', vence: new Date(Date.now() + 864e5).toISOString(), emitido: new Date().toISOString(), n: 0, datos: null });
      for (const id of ['a1', 'a2']) { const iv = crypto.getRandomValues(new Uint8Array(12)); await poner(d, 'cola', { id, s: '987654321', at: Date.now(), datos: { iv, c: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify({ id, at: Date.now(), tipo: 'contar', dir: 'in', n: 1, entro: true, res: 'count' }))) } }); }
      d.close();
      if (pasos) { const r = await abrir('tl-repartidor', 1, [['cola', 'id'], ['turno', 'k']]); await poner(r, 'cola', { id: 'x', numero: 'TL-1', paso: 'entregado', at: Date.now() }); r.close(); }
    }, pasos);
    const enCola = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('tl-puerta', 1); r.onsuccess = () => { if (!r.result.objectStoreNames.contains('cola')) { r.result.close(); return ok(0); } const q = r.result.transaction('cola').objectStore('cola').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; r.onerror = () => ok(-1); }));
    const filas = (p, base, t) => p.evaluate(([base, t]) => new Promise((ok) => { const r = indexedDB.open(base); r.onsuccess = () => { if (!r.result.objectStoreNames.contains(t)) { r.result.close(); return ok(0); } const q = r.result.transaction(t).objectStore(t).count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; r.onerror = () => ok(-1); }), [base, t]);
    for (const w of [390, 1280]) {
      const c = await b.newContext({ viewport: { width: w, height: 900 } }), p = await c.newPage(), q = `con escaneos por subir · ${w}`;
      await entrarComo(p, telLibre(), { nombre: 'Salir', apellido: 'Prueba' });
      await p.goto(B + '/cuenta/ajustes', { waitUntil: 'networkidle' });
      const cerrar = async () => { await p.getByText('Cerrar sesión', { exact: true }).last().click(); await p.getByText('¿Cerrar sesión?').waitFor(); await p.getByRole('button', { name: 'Cerrar sesión', exact: true }).last().click(); };
      const sesion = async () => (await c.request.get(B + '/cuenta/ajustes', { maxRedirects: 0 })).status() === 200;
      await sembrar(p, true);
      const ESC = '**/api/puerta/escanear'; let cuerpo = null;
      await p.route(ESC, (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502</h1>' })); await cerrar();
      ok(await ve(p.getByText('Te queda trabajo sin enviar')) && await ve(p.getByText(/2 escaneos de la puerta y 1 paso de una entrega/)), `${q}: si no se pueden subir, dice cuántos quedan`);
      ok(await sesion() && await enCola(p) === 2, `${q}: y no borra ninguno ni cierra la sesión`);
      if (CAP) await p.screenshot({ path: `${CAP}/salir-pendiente-${w}.png` });
      await p.getByRole('button', { name: 'Cancelar' }).click();
      ok(await sesion() && await enCola(p) === 2, `${q}: «Cancelar» deja todo como estaba`);
      await p.unroute(ESC);
      // Con wifi pero sin internet, o el servidor caído: aunque lo confirme, no sale y no se borra nada.
      await p.route(ESC, (r) => r.abort()); await p.route(API, (r) => r.abort()); await cerrar(); await p.getByRole('button', { name: 'Cerrar sesión de todos modos' }).click();
      ok(await ve(p.getByText(NO)) && await sesion() && await enCola(p) === 2 && await filas(p, 'tl-puerta', 'paquetes') === 1, `${q}: si el servidor no contesta, no sale y no borra nada`);
      await p.unroute(API); await p.unroute(ESC);
      if (w === 390) {
        await p.route(ESC, (r) => { cuerpo = r.request().postDataJSON(); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, hechos: cuerpo.escaneos.map((x) => ({ id: x.id, estado: 'ok', resolucion: 'accepted' })) }) }); });
        await cerrar();
        ok(await ve(p.getByText(/Sin enviar: 1 paso de una entrega\./)) && cuerpo?.escaneos.length === 2 && await enCola(p) === 0, `${q}: con señal, los sube antes de salir y solo avisa de lo que queda`);
      } else { await p.route(ESC, (r) => r.abort()); await cerrar(); await p.getByText('Te queda trabajo sin enviar').waitFor(); }
      await p.getByRole('button', { name: 'Cerrar sesión de todos modos' }).click();
      ok(await p.waitForURL('**/entrar**', { timeout: 10000 }).then(() => true, () => false) && !(await sesion()), `${q}: si lo confirma, sale`);
      ok(await enCola(p) === (w === 390 ? 0 : 2) && await filas(p, 'tl-puerta', 'paquetes') === 0 && await filas(p, 'tl-repartidor', 'cola') === 1, `${q}: lo sin enviar queda guardado; la lista de la puerta, no`);
      if (w === 1280) {
        // Otra persona entra en ese teléfono: la puerta no es suya, así que ni los sube ni los borra, y al salir no le preguntan por ellos.
        await p.unroute(ESC); await entrarComo(p, telLibre(), { nombre: 'Otra', apellido: 'Persona' });
        await p.goto(B + '/cuenta/ajustes', { waitUntil: 'networkidle' });
        await sembrar(p, false); // la lista de la otra persona sigue ahí (su sesión venció, no salió)
        await cerrar(); // contesta el servidor de verdad: «Esa puerta no es tuya»
        ok(await p.waitForURL('**/entrar**', { timeout: 10000 }).then(() => true, () => false) && await enCola(p) === 2 && await filas(p, 'tl-puerta', 'paquetes') === 0, `${q}: otra cuenta en el mismo teléfono sale sin tocarlos, y la lista ajena se borra`);
      }
      await c.close();
    }
  } finally { await b.close(); }
  console.log(`\n${n - mal}/${n}`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
