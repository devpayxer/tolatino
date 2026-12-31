// 11 dic (QA4 · Mandao como persona real) · Lo que la pasada exploratoria encontró y arregló en Mandao, de punta a punta con el teléfono de Marta (quien pide) y el de
// Rosa (la persona del link, sin sesión), contra el servidor servido. Cada caso FALLA sin su arreglo:
//  1. Sin red al pagar: antes la pantalla entera caía en «Application error» y se perdía lo escrito; ahora dice que no hay conexión, no pide nada, y al volver la red
//     el mismo toque pide UN Mandao.
//  2. «Programar» a las 10 PM (reloj del teléfono fijo): antes proponía «hoy 12–2 PM» (ya pasada) y el pago rechazaba al final; ahora no ofrece «Hoy», empieza mañana
//     con su ventana de siempre (12–2 PM).
//  3. Un Mandao cancelado sin cobro decía «Mira abajo lo que se cobró» sin nada abajo; ahora dice «No se te cobró nada.»
//  4. Un ?n= que no existe (o es de otra persona) mostraba el inicio en silencio; ahora lo dice.
//  5. El link de la otra persona sale por mensaje de texto, no por WhatsApp: el asistente ya no promete WhatsApp.
//  6. El link de Rosa a las 10 PM: «Hoy» no se ofrece (todas sus horas ya pasaron) y, sin red, «Confirmar» dice que no hay conexión en vez de caerse.
// Lo preparado (cuentas, perfiles) pasa por pruebas/lib/envios-prueba.cjs › prepararGuardado (cerrar() lo deshace). Capturas: CAPQA4 (por defecto <salida>/cap/qa4/).
// Uso: PRUEBAS_URL=http://localhost:3180 … node pruebas/e2e/qa4-mandao.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), net = require('net'), { execSync, spawn } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { quitarFotosDe } = require('../lib/almacen-quitar.cjs');
const OUT = process.env.CAPQA4 || path.join(ENT.S, 'cap', 'qa4'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
// 10:30 PM del 10 de diciembre en Nueva York (03:30 UTC del 11): ninguna ventana de hoy (10, 12, 14, 16) queda.
const NOCHE = (() => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); for (const off of ['-05:00', '-04:00']) { const t = new Date(`${d}T22:30:00${off}`); if (new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', hour12: false }).format(t) === '22') return t; } return new Date(`${d}T22:30:00-05:00`); })();
const limpiarGeo = () => { sql(`delete from geo_streets where county = 'prueba' and source = 'qa4m'`); sql(`delete from geo_points where source = 'prueba' and hash like 'qa4m-%'`); };
(async () => {
  let X = null, br = null, osrm = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { pide, uIndep, publicar, suelta, P } = X;
    const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
    await suelta(`update delivery_drivers set online = false where kind = 'independent' and online and user_id <> $1`, [uIndep]);
    await suelta(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`, [pide]);
    await suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1, 'pm_sim_visa_4242_9a11b0a1', 'visa', '4242', '12/30', true, 'active', true)`, [pide]);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'repartidor.dinero'`);
    // Esta prueba manda varios links a la misma Abuela en un día: sube el tope por teléfono (3 por defecto) para que no estorbe.
    await suelta(`insert into platform_config (key, value) values ('mandao_sms_destino_dia', '10'::jsonb) on conflict (key) do update set value = excluded.value`);
    limpiarGeo();
    for (let i = 0; i < 4; i++) { const b = i * 100, la = 40.9585 + 0.0012 * i, e = la + 0.0012;
      sql(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, geom, state, place, source) values ('N Wyoming St', dir_abrev('N Wyoming St'), ${b + 1}, ${b + 99}, ${b || 2}, ${b + 98}, '18201', '18201', 'prueba', st_geomfromtext('LINESTRING(-75.9747 ${la}, -75.9747 ${e})', 4326), 'PA', 'Hazleton', 'qa4m')`); }
    sql(`insert into geo_names (norm, name, zip, place, state, n, source, geom) values (dir_abrev('N Wyoming St'), 'N Wyoming St', '18201', 'Hazleton', 'PA', 4, 'prueba', st_setsrid(st_point(-75.9747, 40.9585), 4326)) on conflict (norm, zip) do nothing`);
    sql(`insert into geo_points (num, num_i, street, norm, state, zip, place, source, hash, geom) values ('113', 113, 'N Wyoming St', dir_abrev('N Wyoming St'), 'PA', '18201', 'Hazleton', 'prueba', 'qa4m-113', st_setsrid(st_point(-75.97485, 40.959844), 4326))`);
    await publicar();
    osrm = spawn(process.execPath, [path.join(ENT.RAIZ, 'pruebas/lib/osrm-mentira.cjs'), String(ENT.P.osrm)], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await new Promise((r) => { const c = net.connect(ENT.P.osrm, '127.0.0.1', () => { c.end(); r(true); }); c.on('error', () => r(false)); })); i++) await esp(100);
    br = await chromium.launch();
    const mk = async (o) => { const c = await br.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' });
      if (o?.noche) await c.clock.setFixedTime(NOCHE);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const shot = async (p, n) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
    const ve = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const cuerpo = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const tap = (p, t) => p.getByRole('button', { name: t }).first().click();
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    const mandaos = () => Number(sql(`select count(*) from operations where user_id = '${pide}' and kind = 'mandao'`));
    // Hasta el paso 4 («¿Cuándo?») de «Mandar algo» a Abuela.
    const hastaPaso4 = async (m) => {
      await tap(m, 'Mandar algo'); await m.getByText('Abuela').first().click(); await tap(m, 'Seguir');
      await m.getByText('Comida casera').first().click();
      await m.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg }); await ve(m, 'Foto lista');
      await m.getByRole('checkbox').first().click(); await tap(m, 'Seguir'); await esp(400);
    };

    console.log('\n1. Marta: sin red al pagar');
    const m = await mk(); await entrar(m, await tel10(pide)); await m.goto(B + '/mandao');
    ok(await ve(m, 'Mandar algo'), 'inicio');
    await tap(m, 'Agregar'); await m.getByPlaceholder('Nombre completo').fill('Rosa Gómez'); await m.getByPlaceholder(/Cómo le dices/).fill('Abuela');
    ok(await m.getByPlaceholder('Teléfono').count() === 1 && await m.getByPlaceholder('WhatsApp').count() === 0, 'el campo del teléfono se llama «Teléfono», no «WhatsApp» (el link sale por mensaje de texto)');
    await m.getByPlaceholder('Teléfono').fill('5705550142'); await m.getByRole('dialog').getByRole('button', { name: 'Agregar' }).last().click(); await esp(1500);
    await hastaPaso4(m);
    await tap(m, 'Seguir'); await esp(2500);
    ok(await ve(m, 'Revisa y paga'), 'paso 5');
    await m.context().setOffline(true);
    await m.getByRole('button', { name: /^Mandar link/ }).first().click(); await esp(3000);
    const sinRed = await cuerpo(m); await shot(m, 'sin-red');
    ok(!/Application error|client-side exception/i.test(sinRed), 'sin red la pantalla NO cae en «Application error»');
    ok(/No hay conexión/.test(sinRed), 'sin red dice «No hay conexión»');
    ok(mandaos() === 0, 'sin red no se pidió nada');
    await m.context().setOffline(false); await esp(500);
    await m.getByRole('button', { name: /^Mandar link/ }).first().click(); await esp(3500);
    ok(mandaos() === 1, 'al volver la red, el mismo botón pide UN Mandao');
    const numero = sql(`select number from operations where user_id = '${pide}' and kind = 'mandao'`);

    console.log('\n2. Sin red en el seguimiento, y cancelar sin cobro: lo dice');
    ok(await ve(m, numero), 'Marta ve el seguimiento de ' + numero);
    // El seguimiento se pone al día solo cada 3 s: sin red, Next «caía» a navegar y quedaba la página de «sin internet» (en blanco) en vez del seguimiento.
    await m.context().setOffline(true); await esp(7000);
    ok((await cuerpo(m)).includes(numero), 'sin red el seguimiento sigue a la vista (no se cambia por la página de «sin internet»)');
    await m.context().setOffline(false); await esp(4000);
    ok((await cuerpo(m)).includes(numero), 'al volver la red, sigue ahí');
    await tap(m, 'Cancelar'); await esp(500); await m.getByRole('button', { name: /Sí, cancelar/ }).first().click(); await esp(3000);
    ok(await ve(m, 'Mandao cancelado'), 'Mandao cancelado');
    const canc = await cuerpo(m); await shot(m, 'cancelado-sin-cobro');
    ok(/No se te cobró nada/.test(canc) && !/Mira abajo lo que se cobró/.test(canc), 'cancelado sin cobro: «No se te cobró nada.» (no manda a mirar un cobro que no existe)');

    console.log('\n3. Un Mandao que no existe se dice');
    await m.goto(B + '/mandao?n=MD-999999'); await esp(1200);
    ok(/No encontramos ese Mandao/.test(await cuerpo(m)), '?n= inexistente: «No encontramos ese Mandao»'); await shot(m, 'no-existe');

    console.log('\n4. «Programar» a las 10 PM: no ofrece lo que ya pasó');
    const n = await mk({ noche: true }); await entrar(n, await tel10(pide)); await n.goto(B + '/mandao'); await ve(n, 'Mandar algo');
    await hastaPaso4(n);
    ok(await ve(n, 'Programar'), 'paso 4');
    await n.getByText('Programar').first().click(); await esp(600); await shot(n, 'programar-noche');
    ok(await n.getByText('Hoy', { exact: true }).count() === 0, 'a las 10 PM «Hoy» no se ofrece (ya no queda ninguna ventana)');
    ok(await n.getByText('Mañana', { exact: true }).count() === 1, '«Mañana» sí');
    await tap(n, 'Seguir'); await esp(2500);
    const c5 = await cuerpo(n);
    ok(/CUÁNDO [a-záéíóú]+, \d+ de [a-z]+ · 12–2 PM/.test(c5), 'el paso 5 dice MAÑANA 12–2 PM (la ventana de siempre, en el primer día que la tiene), no «hoy», que ya pasó: ' + (c5.match(/CUÁNDO[^C]{0,60}/) || [''])[0]);
    await shot(n, 'programar-noche-paso5');

    console.log('\n5. El asistente ya no promete WhatsApp');
    const q = await mk(); await entrar(q, await tel10(pide)); await q.goto(B + '/mandao'); await ve(q, 'Mandar algo');
    await tap(q, 'Mandar algo'); await q.getByText('Abuela').first().click(); await esp(300);
    const p2 = await cuerpo(q);
    ok(/Le mandamos un link por mensaje de texto/.test(p2) && !/WhatsApp/.test(p2), 'paso 2: «Le mandamos un link por mensaje de texto», sin WhatsApp'); await shot(q, 'paso2-texto');

    console.log('\n6. Rosa a las 10 PM: sin «Hoy» y, sin red, no se cae');
    // Un Mandao nuevo con «que Abuela escoja la hora» (y que ponga su dirección): el link pide las dos cosas.
    const m2 = await mk(); await entrar(m2, await tel10(pide)); await m2.goto(B + '/mandao'); await ve(m2, 'Mandar algo');
    await hastaPaso4(m2);
    await m2.getByText('Que Abuela escoja la hora').first().click(); await tap(m2, 'Seguir'); await esp(2500);
    await m2.getByRole('button', { name: /^Mandar link/ }).first().click(); await esp(3500);
    ok(mandaos() === 2, 'el segundo Mandao nace');
    const numero2 = sql(`select number from operations where user_id = '${pide}' and kind = 'mandao' and number <> '${numero}'`);
    const k = await X.E.nuevoLink({ userId: pide }, numero2, 'counterpart'); ok(k.ok, 'el link se crea'); await publicar();
    const r = await mk({ noche: true }); await r.goto(B + k.ruta);
    ok(await ve(r, 'Confirma') || await ve(r, 'CONFIRMA'), 'Rosa abre su link');
    await r.getByPlaceholder(/Wyoming/i).first().fill('113 N Wyo'); await esp(2500); await r.getByRole('option').first().click(); await esp(800);
    ok(await ve(r, 'TE QUEDA BIEN'), 'Rosa ve «¿Cuándo te queda bien?»');
    ok(await r.getByText('Hoy', { exact: true }).count() === 0 && await r.getByText('Mañana', { exact: true }).count() === 1, 'a las 10 PM el link no ofrece «Hoy» (todas sus horas ya pasaron), sí «Mañana»');
    await r.getByText('Mañana', { exact: true }).click(); await esp(300);
    ok(await r.getByText('10 AM–12 PM').count() === 1, 'las horas de mañana se ofrecen'); await r.getByText('10 AM–12 PM').first().click();
    await shot(r, 'link-noche');
    await r.context().setOffline(true);
    await r.getByRole('button', { name: 'Confirmar' }).first().click(); await esp(2500);
    const rSin = await cuerpo(r); await shot(r, 'link-sin-red');
    ok(!/Application error|client-side exception/i.test(rSin) && /No hay conexión/.test(rSin), 'Rosa sin red: «No hay conexión», no se cae');
    await r.context().setOffline(false); await esp(500);
    await r.getByRole('button', { name: 'Confirmar' }).first().click(); await esp(3000);
    const leg = sql(`select l.status from delivery_legs l join operations o on o.id = l.operation_id where o.number = '${numero2}' and l.seq = 1`);
    if (!['scheduled', 'searching', 'offered'].includes(leg)) console.log('  eventos:', sql(`select string_agg(e.to_status || ' | ' || coalesce(e.note, ''), ' ;; ' order by e.id) from delivery_leg_events e join delivery_legs l on l.id = e.leg_id join operations o on o.id = l.operation_id where o.number = '${numero2}'`));
    ok(['scheduled', 'searching', 'offered'].includes(leg), 'al volver la red, Rosa confirma (' + leg + ')');
    console.log('\n7. Con vuelta: tocar la fila enciende el interruptor y, cancelado, no se enseña la vuelta');
    const v = await mk(); await entrar(v, await tel10(pide)); await v.goto(B + '/mandao'); await ve(v, 'Mandar algo');
    await tap(v, 'Mandar algo'); await v.getByText('Abuela').first().click(); await v.getByText('Escribir otra dirección').first().click();
    await v.getByLabel(/Calle, número/i).first().click(); await v.keyboard.type('113 N Wyo', { delay: 30 }); await esp(2500); await v.getByRole('option').first().click(); await esp(1500);
    await tap(v, 'Seguir'); await v.getByText('Comida casera').first().click();
    await v.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg }); await ve(v, 'Foto lista');
    await v.getByRole('checkbox').first().click(); await tap(v, 'Seguir'); await esp(400);
    await v.getByText('Programar').first().click(); await esp(400);
    await v.getByText('Que traigan algo de vuelta').first().click(); await esp(300);
    ok(await v.getByRole('switch', { name: 'Que traigan algo de vuelta' }).getAttribute('aria-checked') === 'true', 'tocar el TEXTO de la fila enciende «Que traigan algo de vuelta»');
    await tap(v, 'Seguir'); await esp(2500);
    ok(await ve(v, 'Vuelta'), 'el desglose trae la vuelta');
    await v.getByRole('button', { name: /^Programar ·/ }).first().click(); await esp(4000);
    const numero3 = sql(`select number from operations where user_id = '${pide}' and kind = 'mandao' and number not in ('${numero}', '${numero2}')`);
    ok(!!numero3 && /IDA · 1 DE 2/.test(await cuerpo(v)), 'el Mandao con vuelta nace programado (IDA · 1 DE 2)');
    await tap(v, 'Cancelar'); await esp(500); await v.getByRole('button', { name: /Sí, cancelar/ }).first().click(); await esp(3000);
    ok(await ve(v, 'Mandao cancelado'), 'cancelado'); const c7 = await cuerpo(v); await shot(v, 'cancelado-con-vuelta');
    ok(!/VUELTA · 2 DE 2/.test(c7) && /DE Tú PARA Rosa/.test(c7), 'cancelado con vuelta: ni «VUELTA · 2 DE 2» ni «De Rosa para Tú» (al revés de lo pedido); dice «De Tú para Rosa»');
    console.log(`\n✓ qa4-mandao · ${Math.round((Date.now() - t0) / 1000)} s · errores de página: ${err.length}`);
    if (err.length) throw new Error(err.join(' | '));
  } finally { if (br) await br.close().catch(() => {}); if (osrm) osrm.kill(); try { limpiarGeo(); } catch {} if (X) {
    try { const q = await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]); console.log(`  ✓ las fotos de la prueba salieron del almacén: ${q.fotos} foto(s), ${q.archivos} archivo(s)`); }
    catch (e) { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }
    await X.cerrar(); } }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
