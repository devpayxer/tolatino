// 4 dic (9w-7; plan repartidor-envios-mandao.md §6.1 y §8) · La app del Repartidor de punta a punta, en un teléfono de verdad (Chromium, 390 × 844, dos de densidad),
// por los 13 momentos de Main.dc.html contra el servidor servido: 1a Desconectado · 1b Buscando · 1c oferta de su equipo (fijo) · 1d oferta independiente con su
// cuenta regresiva · 2a ir a recoger · 2b en el negocio (revisa lo que llevas, foto) · 2c ir a entregar · 2d entregar en mano con el código · 2e dejar en la puerta
// con foto · 2f «Entregado» · 3a Ganancias · 3b Cuenta · 3c unirme con un código (el diseño de Ganancias y Cuenta se rehace en 9w-8: aquí se ve lo que hay).
// Tres personas: Inés (independiente), Fito (fijo de sabor-dominicano) y Omar (suspendido). Lo que se prepara (cuentas, perfiles, envíos, ofertas) pasa por los
// archivos REALES de 9w-1…9w-4 (pruebas/lib/envios-prueba.cjs, en una transacción que aquí SE GUARDA para que el servidor la vea); lo que la persona toca, por la
// pantalla. Casos: aceptar sin conexión (no se encola), «Llegué» sin conexión (se guarda y se envía solo), código malo, oferta vencida, rechazar con motivo (no
// sanciona), soltar antes de recoger, un viaje a la vez, la foto de otro viaje no sirve, suspendido.
// Uso: PRUEBAS_URL=http://localhost:3140 … node pruebas/e2e/dlv9w7.cjs   (CAP9W7=carpeta para las capturas; por defecto <salida>/cap/9w7/)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { preparar } = require('../lib/envios-prueba.cjs');
const OUT = process.env.CAP9W7 || path.join(ENT.S, 'cap', '9w7'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, v, n = 80) => { for (let i = 0; i < n; i++) { const x = await f(); if (x === v) return x; await esp(250); } return f(); };
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}.png`) }); };
const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
const usd = (c) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

(async () => {
  let X = null, br = null; const err = [];
  try {
    X = await preparar();
    const { C, E, D, v1, suelta, atrasar, retener, uIndep, uFijo, uOtroRep, pide, admin, NEG, nuevo, tramos, lugar, P } = X;
    const publicar = async () => { await C.query('commit'); await C.query('begin'); };
    const persona = { userId: pide }, negocio = { userId: pide, negocio: NEG };
    // Todos desconectados al empezar (preparar los deja en línea); Inés con su punto en la recogida.
    for (const u of [uIndep, uFijo, uOtroRep]) await D.conectar(u, false);
    await suelta(`update delivery_drivers set online = false where user_id = any($1::uuid[])`, [[uFijo, uOtroRep]]);
    await publicar();
    const dev = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' };
    br = await chromium.launch();
    const ctx = async () => { const c = await br.newContext(dev); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|net::|the server responded/.test(x.text())) err.push('console ' + x.text()); }); return [c, p]; };
    const visible = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).first();
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    const foto = (p) => p.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
    const leg = (id) => sql(`select status from delivery_legs where id = ${id}`);

    // ───────────── 1a/1b · Inés: desconectada, elige de dónde, se conecta, busca ─────────────
    console.log('\n1. El turno de Inés (independiente)');
    const [cI, pI] = await ctx(); await entrar(pI, await tel10(uIndep)); await pI.goto(B + '/repartidor');
    ok(await visible(pI, 'Desconectado'), '1a · «Desconectado» con «Recibir pedidos de»');
    ok(await visible(pI, "To'Latino") && await visible(pI, 'Pedidos independientes'), '1a · su fuente: To’Latino, pedidos independientes');
    await shot(pI, '1a');
    const sw = pI.getByRole('switch').first();
    await sw.click(); ok(await espera(() => sql(`select indep_receiving from driver_profiles where user_id = '${uIndep}'`), 'f') === 'f', 'apagar la fuente la apaga en su perfil');
    ok(await boton(pI, 'Conectarme').isDisabled(), 'sin ninguna fuente prendida, «Conectarme» no se puede tocar');
    await sw.click(); ok(await espera(() => sql(`select indep_receiving from driver_profiles where user_id = '${uIndep}'`), 't') === 't', 'prenderla otra vez la deja recibir');
    await boton(pI, 'Conectarme').click();
    ok(await visible(pI, 'Buscando pedidos'), '1b · «Buscando pedidos»');
    ok(await espera(() => sql(`select online from driver_profiles where user_id = '${uIndep}'`), 't') === 't', 'en la base: conectada');
    ok(await espera(() => sql(`select last_geom is not null from driver_profiles where user_id = '${uIndep}'`), 't') === 't', '«¿sigues ahí?»: su último punto llega a la base (uno solo, sin historial)');
    await shot(pI, '1b');

    // ───────────── 1c · Fito: la oferta de su equipo (fijo), la rechaza con motivo ─────────────
    console.log('\n2. Fito (fijo de sabor-dominicano): la oferta de su equipo');
    const [cF, pF] = await ctx(); await entrar(pF, await tel10(uFijo)); await pF.goto(B + '/repartidor');
    ok(await visible(pF, 'Desconectado'), 'Fito: desconectado');
    await boton(pF, 'Conectarme').click(); ok(await visible(pF, 'Buscando pedidos'), 'Fito se conecta');
    const e = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e1] = await tramos(e.id); await E.cotizarTramos(e.id); const b1 = await D.buscarRepartidor(e1.id); await publicar();
    ok(b1.ok, 'el negocio busca: la ronda es para su equipo');
    ok(await visible(pF, 'Lo acordado con tu negocio', 90), '1c · la oferta de su equipo llega sola (sin recargar) y dice qué paga');
    const mi = (await D.misOfertasTramo(uFijo))[0]; await publicar();
    ok(await pF.getByText('2.0 mi').first().isVisible() && await pF.getByText(mi.recogida).first().isVisible(), '1c · dice las millas y la zona (calles sin número)');
    ok(/Quedan \d+ s para aceptar/.test(await pF.locator('body').innerText()), '1c · la cuenta regresiva sale del servidor');
    await shot(pF, '1c');
    await boton(pF, 'Rechazar').click(); await pF.getByText('Ahora no puedo', { exact: true }).click(); await boton(pF, 'Rechazar').click();
    ok(await visible(pF, 'Buscando pedidos'), 'rechazada: vuelve a «Buscando pedidos»');
    ok(await espera(() => sql(`select outcome || '|' || coalesce(reason, '') from delivery_offer_targets where user_id = '${uFijo}' order by created_at desc limit 1`), 'declined|ahora') === 'declined|ahora', 'la base anota «declined» con su motivo');
    ok(sql(`select online from driver_profiles where user_id = '${uFijo}'`) === 't', 'rechazar no la desconecta (no castiga)');
    await E.moverTramo({ ...negocio, papel: 'business' }, e1.id, 'cancelled'); await publicar();
    // Una oferta que vence mientras la mira: desaparece (la hora es la de la base).
    const e2 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [e21] = await tramos(e2.id); await E.cotizarTramos(e2.id); await D.buscarRepartidor(e21.id); await publicar();
    ok(await visible(pF, 'Aceptar', 60), 'otra oferta para Fito');
    await atrasar(`update delivery_offers set expires_at = now() - interval '1 second' where leg_id = $1::bigint`, [e21.id]); await publicar();
    await pF.reload(); ok(await visible(pF, 'Buscando pedidos') && !(await pF.getByText('Aceptar', { exact: true }).first().isVisible().catch(() => false)), 'oferta vencida: ya no se puede aceptar (queda «Buscando pedidos»)');
    await D.barrerDespacho(); await E.moverTramo({ ...negocio, papel: 'business' }, e21.id, 'cancelled'); await publicar();
    await D.conectar(uFijo, false); await suelta(`update delivery_drivers set online = false where user_id = $1`, [uFijo]); await publicar();

    // ───────────── 1d · Inés: un Mandao de ida y vuelta ─────────────
    console.log('\n3. Inés: un Mandao de ida y vuelta (hasta «Entregado»)');
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, miLugar: lugar(P.sur, '300 S Church St') });
    const [m1, m2] = await tramos(m.id); await E.cotizarTramos(m.id); await retener(m1.id); await D.buscarRepartidor(m1.id); await publicar();
    if (!(await visible(pI, 'Quedan', 60))) { console.log('DEBUG', (await pI.locator('body').innerText()).slice(0, 900)); await pI.screenshot({ path: '/tmp/dbg1d.png' }); }
    ok(await visible(pI, 'Quedan', 2), '1d · la oferta llega sola');
    const oi = (await D.misOfertasTramo(uIndep))[0]; await publicar();
    ok(oi && oi.pago.de === 'tolatino' && oi.vuelta.seq === 1 && oi.vuelta.de === 2, 'el servidor dice: paga To’Latino, ida 1 de 2');
    const txt = await pI.locator('body').innerText();
    ok(txt.includes(usd(oi.pago.cents)) && /IDA Y VUELTA/.test(txt) && txt.includes(`${oi.millas.toFixed(1)} mi`) && txt.includes(oi.recogida), `1d · dice ${usd(oi.pago.cents)}, las millas, la zona y «ida y vuelta 1 de 2» antes de aceptar`);
    const s1 = Number(/Quedan (\d+) s/.exec(txt)[1]); await esp(3200);
    ok(Number(/Quedan (\d+) s/.exec(await pI.locator('body').innerText())[1]) < s1, 'la cuenta regresiva baja');
    await shot(pI, '1d');
    await cI.setOffline(true); await boton(pI, 'Aceptar').click();
    ok(await visible(pI, 'Para aceptar un pedido necesitas conexión.'), 'sin conexión: «Aceptar» no se encola, lo dice');
    ok(await leg(m1.id) === 'offered', 'la base sigue ofreciéndola');
    await shot(pI, 'sin-conexion-aceptar'); await cI.setOffline(false);
    await boton(pI, 'Aceptar').click();
    ok(await visible(pI, 'Llegué al lugar'), '2a · aceptó: «Ir a recoger»');
    ok(await leg(m1.id) === 'accepted' && sql(`select d.user_id = '${uIndep}' from delivery_legs l join delivery_drivers d on d.id = l.driver_id where l.id = ${m1.id}`) === 't', 'la base: el tramo es de Inés');
    ok(!(await pI.locator('body').innerText()).includes('Rosa Gómez'), '2a · sin nombres ni teléfonos de la otra persona antes de recoger');
    await shot(pI, '2a');
    // «Llegué» sin señal: se guarda y se envía solo.
    await cI.setOffline(true); await boton(pI, 'Llegué al lugar').click();
    ok(await visible(pI, 'Sin señal: se guardó y se envía solo.'), 'sin conexión: «Llegué» se guarda en el teléfono');
    ok(await leg(m1.id) === 'accepted', 'la base todavía no lo sabe');
    await shot(pI, 'sin-conexion-llegue'); await cI.setOffline(false);
    ok(await espera(() => leg(m1.id), 'at_pickup', 100) === 'at_pickup', 'al volver la señal se envía solo (con la hora del teléfono)');
    await pI.reload(); ok(await visible(pI, 'Revisa lo que llevas'), '2b · «Revisa lo que llevas»');
    ok(await boton(pI, 'Recogí').isDisabled(), '«Recogí» espera la revisión y la foto');
    await pI.getByRole('checkbox').first().click();
    await foto(pI); ok(await visible(pI, 'Foto lista.') || await visible(pI, 'Foto de la recogida lista'), 'la foto sube y queda atada al viaje');
    ok(sql(`select count(*) from delivery_leg_proofs where leg_id = ${m1.id} and kind = 'recogida'`) === '1', 'la base: la prueba de la recogida es de ESTE viaje');
    await shot(pI, '2b');
    await boton(pI, 'Recogí').click(); ok(await visible(pI, 'Llegué'), '2c · recogido: «Ir a entregar»');
    ok(await leg(m1.id) === 'picked_up', 'la base: recogido');
    const dest = (await suelta(`select p.street from delivery_legs l join shipment_parties p on p.id = l.dropoff_party_id where l.id = $1::bigint`, [m1.id])).rows[0].street;
    ok((await pI.locator('body').innerText()).includes(dest), '2c · ya con la dirección completa de la entrega'); await publicar();
    await shot(pI, '2c');
    await boton(pI, 'Llegué').click(); ok(await visible(pI, 'Entregar en mano'), '2d · «Entregar en mano»');
    const codigo = sql(`select code from delivery_leg_codes where leg_id = ${m1.id}`); const malo = codigo === '0000' ? '1111' : '0000';
    ok(!(await pI.locator('body').innerText()).includes(codigo), 'el repartidor nunca ve el código');
    await pI.locator('input:not([type=file])').last().fill(malo); await boton(pI, 'Entregado').click();
    ok(await visible(pI, 'Ese código no es. Pídeselo otra vez.'), '2d · código malo: se dice y no se entrega');
    ok(await leg(m1.id) === 'at_dropoff', 'la base: sigue en la puerta');
    await shot(pI, '2d');
    await pI.locator('input:not([type=file])').last().fill(codigo); await boton(pI, 'Entregado').click();
    ok(await visible(pI, 'Ganaste'), '2f · «Entregado» con lo que ganó');
    ok(await leg(m1.id) === 'delivered', 'la base: entregado'); await publicar();
    ok((await pI.locator('body').innerText()).includes(usd(oi.pago.cents)), '2f · lo que ganó es el pago que decía la oferta');
    await shot(pI, '2f');
    ok(await leg(m2.id) === 'searching', 'entregada la ida, la vuelta empieza a buscar sola');
    await E.moverTramo({ ...persona, papel: 'requester' }, m2.id, 'cancelled'); await publicar();
    await boton(pI, 'Seguir conectado').click(); ok(await visible(pI, 'Buscando pedidos'), '«Seguir conectado» vuelve a buscar');

    // ───────────── 2e · Dejar en la puerta, con foto ─────────────
    console.log('\n4. Inés: dejar en la puerta, con foto');
    const d = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '55 W Diamond Ave') });
    const [d1] = await tramos(d.id); await E.cotizarTramos(d.id); await retener(d1.id);
    ok((await E.modoTramo({ ...persona, papel: 'requester' }, d1.id, 'door')).ok, 'quien pide elige «en la puerta»');
    await D.buscarRepartidor(d1.id); await publicar();
    ok(await visible(pI, 'Quedan', 60), 'la oferta llega'); await boton(pI, 'Aceptar').click();
    await boton(pI, 'Llegué al lugar').click(); ok(await espera(() => leg(d1.id), 'at_pickup') === 'at_pickup', 'llegó a recoger');
    await pI.getByRole('checkbox').first().click(); await foto(pI);
    await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${d1.id} and kind = 'recogida'`), '1');
    await boton(pI, 'Recogí').click(); await boton(pI, 'Llegué').click();
    ok(await visible(pI, 'Dejar en la puerta'), '2e · «Dejar en la puerta»');
    ok(await boton(pI, 'Entregado').isDisabled(), '«Entregado» exige la foto de la puerta');
    // La foto de OTRO viaje no sirve: la base lo dice y no se acepta.
    const otraFoto = await X.foto(uIndep, { leg: m1.id }); const mal = await E.pruebaTramo(uIndep, d1.id, 'puerta', otraFoto);
    ok(!mal.ok, 'una foto de otro viaje no vale como prueba');
    await foto(pI); ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${d1.id} and kind = 'puerta'`), '1') === '1', 'la foto de la puerta queda en la base');
    await shot(pI, '2e');
    await boton(pI, 'Entregado').click(); ok(await visible(pI, 'Ganaste') && await leg(d1.id) === 'delivered', 'entregado en la puerta');
    await boton(pI, 'Seguir conectado').click();

    // ───────────── Soltar antes de recoger ─────────────
    console.log('\n5. Soltar un viaje antes de recoger');
    const s = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '9 E Broad St') });
    const [s1b] = await tramos(s.id); await E.cotizarTramos(s.id); await retener(s1b.id); await D.buscarRepartidor(s1b.id); await publicar();
    ok(await visible(pI, 'Quedan', 60), 'otra oferta'); await boton(pI, 'Aceptar').click(); ok(await visible(pI, 'Soltar este viaje'), 'aceptada: se puede soltar');
    await boton(pI, 'Soltar este viaje').click(); ok(await boton(pI, 'Soltar el viaje').isDisabled(), 'soltar exige el motivo');
    await pI.locator('textarea').fill('Se me ponchó la llanta'); await boton(pI, 'Soltar el viaje').click();
    ok(await visible(pI, 'Buscando pedidos'), 'soltado: vuelve a buscar');
    ok(await espera(() => leg(s1b.id), 'searching') === 'searching' && sql(`select driver_id is null from delivery_legs where id = ${s1b.id}`) === 't', 'la base: el viaje vuelve a buscar y ya no es suyo');
    await E.moverTramo({ ...persona, papel: 'requester' }, s1b.id, 'cancelled'); await publicar();

    // ───────────── Suspendido ─────────────
    console.log('\n6. Una cuenta suspendida');
    await atrasar(`insert into driver_sanctions (user_id, city_id, kind, until, reason, by_user) values ($1, 'hzl', 'suspension', now() + interval '1 day', 'Prueba de la app', $2)`, [uOtroRep, admin]); await publicar();
    const [cO, pO] = await ctx(); await entrar(pO, await tel10(uOtroRep)); await pO.goto(B + '/repartidor');
    ok(await visible(pO, 'Tu cuenta de repartidor está suspendida'), 'suspendida: lo dice');
    ok(await boton(pO, 'Conectarme').isDisabled(), 'suspendida: no puede conectarse');
    await shot(pO, 'suspendida'); await cO.close();

    // ───────────── 3a–3c · Ganancias, Cuenta, unirme con un código ─────────────
    console.log('\n7. Ganancias y Cuenta (lo que hay; 9w-8 los rehace)');
    await pI.goto(B + '/repartidor?t=ganancias'); ok(await visible(pI, 'Ganancias'), '3a · Ganancias'); await shot(pI, '3a');
    await pI.goto(B + '/repartidor?t=perfil'); ok(await visible(pI, 'Idioma y cuenta'), '3b · Cuenta'); await shot(pI, '3b');
    await pI.goto(B + '/repartidor'); await pI.getByText('Unirme a un negocio con un código').first().click();
    ok(await visible(pI, 'Entrar al equipo'), '3c · unirme con un código'); await shot(pI, '3c');
    await boton(pI, 'Volver').click(); ok(await visible(pI, 'Buscando pedidos'), 'volver deja el turno como estaba');

    // ───────────── Desconectarme ─────────────
    await boton(pI, 'Desconectarme').click(); ok(await visible(pI, 'Desconectado'), 'se desconecta');
    ok(sql(`select online::text from driver_profiles where user_id = '${uIndep}'`) === 'false', 'la base: desconectada (ya no recibe ofertas)');
    ok(err.filter((x) => !/geolocation|Geolocation/.test(x)).length === 0, 'sin errores de la página' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
    console.log('\n✓ dlv9w7: los 13 momentos y sus casos');
  } catch (x) { console.error('✗', x.message); process.exitCode = 1; }
  finally { if (br) await br.close().catch(() => {}); if (X) { await X.C.query('commit').catch(() => {}); await X.C.end().catch(() => {}); } }
})();
