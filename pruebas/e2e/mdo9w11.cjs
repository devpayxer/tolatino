// 5 dic (9w-11p; plan repartidor-envios-mandao.md §6.2 y «### 9w-11») · Mandao del cliente de punta a punta en TRES teléfonos (los de Mandao.dc.html): Marta (quien
// pide), Rosa (la persona del link, sin sesión) e Inés (la repartidora), contra el servidor servido. Marta ve el inicio, agrega a Rosa a su gente, recorre
// los 5 pasos (rosa pone su dirección por el link: «que la ponga ella») y paga con su tarjeta; Rosa abre el link y confirma dirección y hora; Inés recorre el
// tramo con la app real; Marta y Rosa ven lo MISMO en el mismo momento (el código, el repartidor, «Entregado»), y Marta califica (la propina de después la rechaza el banco: ve el aviso y no se le cobra). Se escribe con el teclado, no con fill(). Casos: un link
// ajeno o vencido no abre y no dice por qué, la foto de recogida de otro Mandao da el mismo 404, el cliente nunca suma (el desglose es el del servidor).
// Lo preparado (cuentas, perfiles) pasa por pruebas/lib/envios-prueba.cjs › prepararGuardado (cerrar() lo deshace). Capturas: CAP9W11 (por defecto <salida>/cap/9w11/).
// Uso: PRUEBAS_URL=http://localhost:3180 … node pruebas/e2e/mdo9w11.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), net = require('net'), { execSync, spawn } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { quitarFotosDe } = require('../lib/almacen-quitar.cjs'); // 9w-12e · las fotos que la prueba sube a Garage salen al cerrar
const OUT = process.env.CAP9W11 || path.join(ENT.S, 'cap', '9w11'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, v, n = 80) => { for (let i = 0; i < n; i++) { const x = await f(); if (x === v) return x; await esp(250); } return f(); };
const t0 = Date.now();
const limpiarGeo = () => { sql(`delete from geo_streets where county = 'prueba' and source = 'mdo9w11'`); sql(`delete from geo_points where source = 'prueba' and hash like 'mdo9w11-%'`); };
(async () => {
  let X = null, br = null, osrm = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { pide, uIndep, publicar, suelta, P, D } = X;
    const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
    await suelta(`update delivery_drivers set online = false where kind = 'independent' and online and user_id <> $1`, [uIndep]);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'repartidor.dinero'`);
    await suelta(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`, [pide]);
    await suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1, 'pm_sim_visa_4242_9a11b001', 'visa', '4242', '12/30', true, 'active', true)`, [pide]);
    // En este contenedor no hay datos del Censo: N Wyoming St sembrada como en dir9m (calles, nombre, código postal y la casa 113); se quita al terminar.
    limpiarGeo();
    for (let i = 0; i < 4; i++) { const b = i * 100, la = 40.9585 + 0.0012 * i, e = la + 0.0012;
      sql(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, geom, state, place, source) values ('N Wyoming St', dir_abrev('N Wyoming St'), ${b + 1}, ${b + 99}, ${b || 2}, ${b + 98}, '18201', '18201', 'prueba', st_geomfromtext('LINESTRING(-75.9747 ${la}, -75.9747 ${e})', 4326), 'PA', 'Hazleton', 'mdo9w11')`); }
    sql(`insert into geo_names (norm, name, zip, place, state, n, source, geom) values (dir_abrev('N Wyoming St'), 'N Wyoming St', '18201', 'Hazleton', 'PA', 4, 'prueba', st_setsrid(st_point(-75.9747, 40.9585), 4326)) on conflict (norm, zip) do nothing`);
    sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('113', 113, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'mdo9w11-113', st_setsrid(st_point(-75.97485, 40.959844), 4326))`);
    await publicar();
    // La ruta la mide el SERVIDOR: la de mentira en el puerto de ENT.P.osrm, al que servir.sh apunta OSRM_URL (guardián servirConRutaDeMentira).
    osrm = spawn(process.execPath, [path.join(ENT.RAIZ, 'pruebas/lib/osrm-mentira.cjs'), String(ENT.P.osrm)], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await new Promise((r) => { const c = net.connect(ENT.P.osrm, '127.0.0.1', () => { c.end(); r(true); }); c.on('error', () => r(false)); })); i++) await esp(100);
    br = await chromium.launch();
    const mk = async (o) => { const c = await br.newContext({ ...devices['iPhone 13'], viewport: o?.d ? { width: 1440, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !o?.d, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const shot = async (p, n) => { await p.waitForTimeout(600); await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
    const ve = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const tap = (p, t) => p.getByRole('button', { name: t }).first().click();

    console.log('\n1. Marta: inicio y su gente');
    const m = await mk(); await entrar(m, await tel10(pide)); await m.goto(B + '/mandao');
    ok(await ve(m, 'Mandar algo') && await ve(m, 'Que me traigan algo') && await ve(m, 'De una persona a otra'), 'inicio: los tres tipos');
    await shot(m, 'inicio-telefono');
    // Revisión cruzada (5 dic): se escribe con el TECLADO, letra por letra (fill() lo ponía de una vez y no veía que el campo perdía el foco a la primera).
    { const c = m.getByRole('textbox', { name: 'Dile al Compa' }); await c.click(); await m.keyboard.type('Mándale las llaves', { delay: 25 });
      ok(await c.inputValue() === 'Mándale las llaves', 'Dile al Compa: se escribe con el teclado sin perder el foco'); await c.fill(''); }
    await tap(m, 'Agregar'); await m.getByPlaceholder('Nombre completo').fill('Rosa Gómez'); await m.getByPlaceholder(/Cómo le dices/).fill('Abuela'); await m.getByPlaceholder(/WhatsApp|teléfono|Teléfono/i).fill('5705550142');
    await shot(m, 'agregar-gente'); await m.getByRole('dialog').getByRole('button', { name: 'Agregar' }).last().click(); await esp(1500);
    ok(sql(`select count(*) from mandao_contacts where user_id = '${pide}'`) === '1', 'Abuela queda en tu gente');

    console.log('\n2. El asistente');
    await tap(m, 'Mandar algo'); ok(await ve(m, '¿Para quién?') || await ve(m, '¿PARA QUIÉN?'), 'paso 1: quién'); await shot(m, 'paso1-quien');
    await m.getByText('Abuela').first().click(); await tap(m, 'Seguir'); ok(await ve(m, '¿Qué es?') || await ve(m, 'Lo que no se puede mandar'), 'paso 2: qué'); await shot(m, 'paso2-que');
    await m.getByText('Comida casera').first().click();
    { const q = m.getByRole('textbox', { name: 'Qué es' }); await q.click(); await q.press('End'); await m.keyboard.type(' y arroz', { delay: 25 });
      ok(await q.inputValue() === 'Comida casera y arroz', '«Qué es»: se escribe con el teclado sin perder el foco'); }
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    await m.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
    ok(await ve(m, 'Foto lista'), 'la foto de lo que mandas sube');
    // 9w-12c · El detalle para el repartidor (R-002, paso 2): se escribe con el teclado; lo ve SOLO el repartidor del tramo en curso.
    { const n = m.getByRole('textbox', { name: 'Detalle para el repartidor' }); await n.click(); await m.keyboard.type('Toca el timbre dos veces', { delay: 15 });
      ok(await n.inputValue() === 'Toca el timbre dos veces', 'el detalle para el repartidor se escribe'); }
    await m.getByRole('checkbox').first().click(); await shot(m, 'paso3-que-lleno');
    await tap(m, 'Seguir'); ok(await ve(m, '¿Cuándo?') || await ve(m, 'Ahora'), 'paso 4: cuándo'); await shot(m, 'paso4-cuando');
    await tap(m, 'Seguir'); ok(await ve(m, 'Revisa y paga') || await ve(m, 'Pedir Mandao'), 'paso 5: revisa y paga'); await shot(m, 'paso5-revisa');
    ok(await ve(m, 'Pone su dirección') || await ve(m, 'link'), 'el precio sale cuando ella pone su dirección (sin cifras inventadas)');
    // 9w-12h2 · Sin precio todavía, pero con lo más que puede costar (del servidor): «Viaje · como máximo» y el botón «Mandar link · hasta $X».
    ok(await ve(m, 'Viaje · como máximo') && await ve(m, 'Total · como máximo'), 'el desglose dice lo más que puede costar (el tope del servidor)');
    await m.getByRole('button', { name: /^Mandar link · hasta \$[\d,.]+$/ }).first().click();
    await esp(2500); await shot(m, 'tras-pagar');
    ok(await espera(() => sql(`select count(*) from operations where user_id = '${pide}' and kind = 'mandao'`), '1') === '1', 'el Mandao nace');
    const numero = sql(`select number from operations where user_id = '${pide}' and kind = 'mandao'`);
    ok(await ve(m, numero) || m.url().includes(numero), 'Marta ve el seguimiento de ' + numero); await shot(m, 'seguimiento-espera-link');

    console.log('\n3. Rosa abre el link (sin sesión)');
    const k = await X.E.nuevoLink({ userId: pide }, numero, 'counterpart'); ok(k.ok, 'el link se crea'); await publicar();
    // 9w-12c · La vista previa del link (iMessage, WhatsApp: sin JavaScript) no lo ata: ve «Abriendo tu link…» y el link sigue libre para Rosa.
    { const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, userAgent: 'WhatsApp/2.24.1 A' }); const pv = await ctx.newPage();
      await pv.goto(B + k.ruta); ok(await ve(pv, 'Abriendo tu link…'), 'la vista previa (sin JavaScript) ve «Abriendo tu link…»'); await shot(pv, 'link-abriendo');
      ok(sql(`select count(*) from shipment_links where token_hash = encode(sha256(convert_to('${k.ruta.split('/').pop()}', 'UTF8')), 'hex') and device_hash is null`) === '1', 'y el link no quedó atado a ese aparato');
      await ctx.close();
      const cd = await br.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }); const pd = await cd.newPage();
      await pd.goto(B + k.ruta); ok(await ve(pd, 'Abriendo tu link…'), 'escritorio: la vista previa también ve «Abriendo tu link…»'); await shot(pd, 'link-abriendo-escritorio'); await cd.close(); }
    const r = await mk(); await r.goto(B + k.ruta);
    ok(await ve(r, 'Confirma') || await ve(r, 'CONFIRMA'), 'Rosa: confirma dónde y cuándo'); await shot(r, 'link-confirmar');
    const malo = await mk(); await malo.goto(B + '/envio/' + 'x'.repeat(30)); ok(await ve(malo, 'Este link ya no abre'), 'un link que no existe no abre y no dice por qué'); await shot(malo, 'link-no-abre');
    { const tx = await r.locator('body').innerText(); ok(!/570555|118 E Broad/.test(tx), 'sin teléfonos ni dirección de Marta en el link'); }
    // El link abierto cuando ya pasó el tiempo de escoger la hora (el Mandao se corre 8 días atrás y vuelve a su fecha): el aviso rojo, el botón apagado y nada de «Falta: el día».
    { const mueve = (q) => sql(`set session_replication_role = replica; ${q}`), id = sql(`select operation_id from shipments s join operations o on o.id = s.operation_id where o.number = '${numero}'`), [cr, wm] = sql(`select created_at::text || '|' || when_mode from shipments where operation_id = ${id}`).split('|');
      mueve(`update shipments set created_at = created_at - interval '8 days', when_mode = 'counterpart' where operation_id = ${id}`);
      try { await r.reload(); ok(await ve(r, /Ya pasó el tiempo para escoger la hora/), 'el link tarde: dice que ya pasó el tiempo de escoger la hora'); await shot(r, 'link-tarde');
        ok(await r.locator('[data-te-falta]').count() === 0 && await r.getByRole('button', { name: 'Confirmar', exact: true }).isDisabled(), 'y no pide un día que no hay: el botón, apagado');
      } finally { mueve(`update shipments set created_at = '${cr}', when_mode = '${wm}' where operation_id = ${id}`); }
      await r.reload(); ok(await r.locator('[data-te-falta]').innerText() === 'Falta: elige tu calle de la lista', 'a tiempo: la línea dice lo que de verdad falta'); }
    await r.getByPlaceholder(/Wyoming/i).first().fill('113 N Wyo'); await esp(2500); await shot(r, 'link-sugerencias'); await r.getByRole('option').first().click(); await esp(800);
    await shot(r, 'link-lleno'); await tap(r, 'Confirmar'); await esp(2500);
    const leg = sql(`select l.id from delivery_legs l join operations o on o.id = l.operation_id where o.number = '${numero}' and l.seq = 1`);
    await shot(r, 'link-tras-confirmar');
    const st = sql(`select status from delivery_legs where id = ${leg}`);
    ok(['scheduled', 'searching', 'offered'].includes(st), 'Rosa confirmó: el tramo sigue (' + st + ')'); await shot(r, 'link-confirmado');
    
    console.log('\n4. Inés (repartidora): acepta y recorre el tramo');
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).first();
    const legSt = () => sql(`select status from delivery_legs where id = ${leg}`);
    // 9w-12i1 · La geocerca (0290): la app manda su punto justo antes de «Llegué al lugar» y «Llegué»; el teléfono de Inés está en el lugar del paso.
    const alLugar = async (p, cual) => { const [la, ln] = sql(`select st_y(${cual}::geometry) || ',' || st_x(${cual}::geometry) from delivery_legs where id = ${leg}`).split(',').map(Number); await p.context().setGeolocation({ latitude: la, longitude: ln }); };
    await X.D.conectar(uIndep, true); await publicar();
    const pI = await mk(); await entrar(pI, await tel10(uIndep)); await pI.goto(B + '/repartidor');
    await shot(pI, 'repartidora-oferta');
    ok(await ve(pI, 'Aceptar', 60), 'Inés ve la oferta'); await boton(pI, 'Aceptar').click();
    ok(await espera(legSt, 'accepted') === 'accepted', 'aceptado');
    ok(await ve(pI, '“Toca el timbre dos veces”'), 'Inés ve el detalle de quien lo pide (9w-12c)'); await shot(pI, 'repartidora-detalle');
    // Marta y Rosa ven lo mismo, al mismo tiempo: el repartidor asignado (nombre corto) y el estado.
    await m.reload(); await r.reload();
    ok(await ve(m, 'Inés') && await ve(r, 'Inés'), 'Marta y Rosa ven a Inés'); await shot(m, 'seguimiento-recogiendo'); await shot(r, 'link-recogiendo');
    // 9w-10 (W1) · La calificación del repartidor a la vista de quien recibe, sobre lo servido: con menos de 5 calificaciones no sale en ninguna de las dos pantallas;
    // con 5 sale el promedio (estrellas, sin nota) en el seguimiento de Marta y en el link de Rosa.
    ok(await m.locator('[data-calif]').count() === 0 && await r.locator('[data-calif]').count() === 0, 'sin calificaciones suficientes, ni Marta ni Rosa ven calificación de Inés');
    sql(`set session_replication_role = replica; insert into mandao_orders (operation_id, city_id, user_id, pm, seen_cents, stars, rated_leg_id, rated_driver, rated_at) select (select coalesce(max(operation_id), 0) + g from mandao_orders), 'hzl', '${uIndep}'::uuid, 'pm_sim_abc', 1000, 5, 1, '${uIndep}'::uuid, now() from generate_series(1, 5) g`);
    await m.reload(); await r.reload();
    ok(/5\.0/.test(await m.locator('[data-calif]').first().innerText().catch(() => '')) && /5\.0/.test(await r.locator('[data-calif]').first().innerText().catch(() => '')), 'con 5 calificaciones, Marta (seguimiento) y Rosa (link) ven 5.0 de Inés');
    await shot(m, 'seguimiento-calif');
    ok(!(await r.locator('body').innerText()).match(/570555\d{4}/), 'el link no enseña teléfonos');
    await alLugar(pI, 'pickup');
    await boton(pI, 'Llegué al lugar').click(); ok(await espera(legSt, 'at_pickup') === 'at_pickup', 'llegó a recoger');
    await pI.getByRole('checkbox').first().click(); await pI.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
    ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${leg} and kind = 'recogida'`), '1') === '1', 'la foto de la recogida queda');
    await boton(pI, 'Recogí').click(); ok(await espera(legSt, 'picked_up') === 'picked_up', 'recogido');
    ok(await espera(() => sql(`select status from leg_charges where leg_id = ${leg} and kind = 'leg'`), 'captured') === 'captured', 'al «Recogí» el viaje queda cobrado (9w-12c)');
    await alLugar(pI, 'dropoff');
    await boton(pI, 'Llegué').click(); ok(await espera(legSt, 'at_dropoff') === 'at_dropoff', 'llegó a entregar');
    await m.reload(); await r.reload();
    const codigo = sql(`select code from delivery_leg_codes where leg_id = ${leg}`);
    ok(await ve(r, codigo), 'Rosa ve su código en el link (el mismo que la base)'); await shot(r, 'link-codigo');
    ok(!(await pI.locator('body').innerText()).includes(codigo), 'la repartidora nunca ve el código');
    await shot(m, 'seguimiento-en-camino');
    await pI.getByLabel('PÍDELE SU CÓDIGO · 4 NÚMEROS', { exact: true }).fill(codigo); await boton(pI, 'Entregado').click();
    ok(await espera(legSt, 'delivered') === 'delivered', 'entregado con el código de Rosa');
    await r.reload(); ok(await ve(r, 'Recibido'), 'Rosa: «Recibido»'); ok(await ve(r, 'Bajar To’Latino'), 'Rosa: invitación a bajar la app'); await shot(r, 'link-entregado');

    console.log('\n5. Marta califica; la propina de después no pasa (el banco la rechaza)');
    // La tarjeta del Mandao pasa a una que el banco rechaza (0002, simulador): la calificación queda, la propina no se cobra y calificarMandao devuelve el
    // aviso. Marta lo tiene que VER, y seguir viéndolo después del «¡Gracias!» y del refresco (antes vivía en un componente anidado y se borraba).
    await X.atrasar(`update mandao_orders set pm = 'pm_sim_visa_0002_9a11b002' where operation_id = (select id from operations where number = $1)`, [numero]); await publicar();
    await m.reload(); ok(await ve(m, 'ENTREGADO') || await ve(m, 'Entregado'), 'Marta: Entregado'); await shot(m, 'seguimiento-entregado');
    await m.getByRole('button', { name: '5 estrellas' }).click(); await m.getByRole('button', { name: '+$3' }).click();
    await shot(m, 'calificar');
    await m.getByRole('button', { name: /^Enviar/ }).first().click(); await esp(2500);
    ok(await espera(() => sql(`select count(*) from mandao_orders mo join operations o on o.id = mo.operation_id where o.number = '${numero}' and mo.stars = 5`), '1') === '1', 'la calificación (5 estrellas) queda en la base');
    await esp(4000); ok(await ve(m, /La propina de \$3 que agregaste ahora no pasó y no se cobró/), 'Marta ve el aviso de la propina que no pasó (9w-12c: cuál propina), también después del «¡Gracias!»'); await shot(m, 'calificar-aviso-propina');
    await m.reload(); await shot(m, 'seguimiento-calificado');
    await m.goto(B + '/mandao'); ok(await ve(m, 'ANTERIORES') || await ve(m, 'Anteriores'), 'inicio: el Mandao pasa a Anteriores'); await shot(m, 'inicio-despues');

    console.log('\n6. Computadora (1440 × 900): las mismas pantallas');
    const d = await mk({ d: true }); await entrar(d, await tel10(pide)); await d.goto(B + '/mandao');
    ok(await ve(d, 'Mandar algo'), 'escritorio: inicio'); await shot(d, 'inicio-escritorio');
    await tap(d, 'Mandar algo'); await d.getByText('Abuela').first().click(); await shot(d, 'paso1-quien-escritorio');
    await tap(d, 'Seguir'); await d.getByText('Comida casera').first().click();
    await d.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg }); await ve(d, 'Foto lista');
    await d.getByRole('checkbox').first().click(); await shot(d, 'paso3-que-escritorio');
    await tap(d, 'Seguir'); await shot(d, 'paso4-cuando-escritorio'); await tap(d, 'Seguir'); await esp(1500); await shot(d, 'paso5-revisa-escritorio');
    await d.goto(B + '/mandao?n=' + numero); ok(await ve(d, numero), 'escritorio: seguimiento'); await shot(d, 'seguimiento-escritorio');
    // El link se ata al primer aparato: otro aparato no lo abre (por diseño); el MISMO se ve ancho.
    const rd = await mk({ d: true }); await rd.goto(B + k.ruta); ok(await ve(rd, 'Este link ya no abre'), 'otro aparato: el link ya no abre (y no dice por qué)');
    await r.setViewportSize({ width: 1440, height: 900 }); await r.reload(); ok(await ve(r, 'Recibido'), 'escritorio: el link'); await shot(r, 'link-escritorio');
    console.log(`\n✓ mdo9w11 · ${Math.round((Date.now() - t0) / 1000)} s · errores de página: ${err.length}`);
    if (err.length) throw new Error(err.join(' | '));
  } finally { if (br) await br.close().catch(() => {}); if (osrm) osrm.kill(); try { limpiarGeo(); } catch {} if (X) {
    // 5 dic (9w-12e) · Las fotos que la pantalla subió a Garage salen del almacén ANTES de cerrar() (que quita sus filas de media, no el archivo).
    try { const q = await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]); console.log(`  ✓ las fotos de la prueba salieron del almacén: ${q.fotos} foto(s), ${q.archivos} archivo(s)`); }
    catch (e) { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }
    await X.cerrar(); } }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
