// 4 dic (9w-7; plan repartidor-envios-mandao.md §6.1 y §8) · La app del Repartidor de punta a punta, en un teléfono de verdad (Chromium, 390 × 844, dos de densidad),
// por los 13 momentos de Main.dc.html contra el servidor servido: 1a Desconectado · 1b Buscando · 1c oferta de su equipo (fijo) · 1d oferta independiente con su
// cuenta regresiva · 2a ir a recoger · 2b en el negocio (revisa lo que llevas, foto) · 2c ir a entregar · 2d entregar en mano con el código · 2e dejar en la puerta
// con foto · 2f «Entregado» · 3a Ganancias · 3b Cuenta · 3c unirme con un código (el diseño de Ganancias y Cuenta se rehace en 9w-8: aquí se ve lo que hay).
// Tres personas: Inés (independiente), Fito (fijo de sabor-dominicano) y Omar (suspendido). Lo que se prepara (cuentas, perfiles, envíos, ofertas) pasa por los
// archivos REALES de 9w-1…9w-4 (pruebas/lib/envios-prueba.cjs › prepararGuardado: lo que va se publica para que el servidor lo vea, SIN DDL y sin apagar los
// requisitos de nadie —los independientes tienen sus papeles de verdad—; al terminar, pase lo que pase, cerrar() revierte lo abierto, termina lo creado y
// devuelve los interruptores como estaban); lo que la persona toca, por la pantalla. Casos: aceptar sin conexión (no se encola), «Llegué» sin conexión (se
// guarda y se envía solo), código malo, oferta vencida, rechazar con motivo (no sanciona), soltar antes de recoger, un viaje a la vez, la foto de otro viaje
// no sirve, suspendido. 9w-7b: un ?v= de un tramo ajeno no enseña nada; el fijo llega a «Entregado» sin el pago del independiente; la foto de un paso es una;
// «nadie recibe»: a los 5 minutos se lleva de vuelta (devuelto, con foto).
// En un worktree exige su base (PRUEBAS_DB_CONT, la URL de su salida: pruebas/lib/base-explicita.cjs) y su servidor (PRUEBAS_URL).
// Uso: PRUEBAS_URL=http://localhost:3140 … node pruebas/e2e/dlv9w7.cjs   (CAP9W7=carpeta para las capturas; por defecto <salida>/cap/9w7/)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { quitarFotosDe } = require('../lib/almacen-quitar.cjs'); // 9w-12e · las fotos que la prueba sube a Garage salen al cerrar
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
// ¿El texto muestra ESE monto? ($6 no es parte de $6.50.)
const dice = (t, c) => new RegExp(usd(c).replace(/[$.]/g, '\\$&') + '(?!\\.?\\d)').test(t);

(async () => {
  let X = null, br = null; const err = [];
  try {
    // La base de ESTE encargo, antes de tocar nada (en un worktree sin PRUEBAS_DB_CONT, se niega aquí).
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { E, D, v1, suelta, atrasar, retener, uIndep, uFijo, uOtroRep, pide, admin, NEG, nuevo, tramos, lugar, P, publicar } = X;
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
    // 9w-12i1 · La geocerca (0290): la app manda su punto justo antes de «Llegué al lugar», «Llegué», «Nadie recibe» y «Devuelto»; el teléfono está en el
    // lugar de ESE paso (la recogida o la entrega del tramo).
    const alLugar = async (p, id, cual) => { const [la, ln] = sql(`select st_y(${cual}::geometry) || ',' || st_x(${cual}::geometry) from delivery_legs where id = ${id}`).split(',').map(Number); await p.context().setGeolocation({ latitude: la, longitude: ln }); };
    // Subir una foto por la ruta, como la pantalla (para ver qué contesta el servidor cuando la pantalla ya no ofrece el botón).
    const subirPorRuta = (p, id) => p.evaluate(async ([id, b64]) => { const fd = new FormData(); fd.append('foto', new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }), 'foto.jpg');
      return (await fetch('/api/repartidor/foto?viaje=' + id, { method: 'POST', body: fd })).status; }, [id, jpg.toString('base64')]);
    // Un viaje en la pantalla, de «Aceptar» a «Llegué» en la entrega (en mano: el código lo pide la entrega).
    const hastaLaEntrega = async (p, id) => {
      await boton(p, 'Aceptar').click(); ok(await visible(p, 'Llegué al lugar'), 'aceptado: «Ir a recoger»');
      await alLugar(p, id, 'pickup');
      await boton(p, 'Llegué al lugar').click(); ok(await espera(() => leg(id), 'at_pickup') === 'at_pickup', 'llegó a recoger');
      await p.getByRole('checkbox').first().click(); await foto(p);
      ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${id} and kind = 'recogida'`), '1') === '1', 'la foto de la recogida queda');
      await boton(p, 'Recogí').click(); ok(await espera(() => leg(id), 'picked_up') === 'picked_up', 'recogido');
      await alLugar(p, id, 'dropoff');
      await boton(p, 'Llegué').click(); ok(await espera(() => leg(id), 'at_dropoff') === 'at_dropoff', 'llegó a entregar');
    };

    // ───────────── 1a/1b · Inés: desconectada, elige de dónde, se conecta, busca ─────────────
    console.log('\n1. El turno de Inés (independiente)');
    const [cI, pI] = await ctx(); await entrar(pI, await tel10(uIndep)); await pI.goto(B + '/repartidor');
    ok(await visible(pI, 'Desconectado'), '1a · «Desconectado» con «Recibir pedidos de»');
    ok(await visible(pI, "To'Latino") && await visible(pI, 'Pedidos independientes'), '1a · su fuente: To’Latino, pedidos independientes');
    await shot(pI, '1a');
    const sw = pI.getByRole('switch').first();
    // El interruptor se espera A LA PANTALLA (no solo a la base): el toque sale de lo que se ve (revisión de 9w-8; antes salía de props viejas y lo dejaba apagado).
    // Segunda revisión (B2): mientras SU acción corre se ve ocupado (aria-busy) y un toque más se ignora; cuando termina, el siguiente sale de lo que se ve.
    const marca = async (v) => { for (let i = 0; i < 40; i++) { if (await sw.getAttribute('aria-checked') === v) return true; await esp(250); } return false; };
    const libre = async () => { for (let i = 0; i < 80; i++) { if (await sw.getAttribute('aria-busy') !== 'true') return true; await esp(125); } return false; };
    const ocupado = async () => { for (let i = 0; i < 20; i++) { if (await sw.getAttribute('aria-busy') === 'true') return true; await esp(50); } return false; };
    const dePerfil = () => sql(`select indep_receiving from driver_profiles where user_id = '${uIndep}'`);
    // Las peticiones de la acción del interruptor (repFuente(id, on): el cuerpo es [id, true|false]), contadas en el navegador; con `lenta` se retrasan para que
    // el segundo toque caiga con la primera todavía en camino.
    const pedidas = []; let lenta = 0;
    const mira = async (route) => { const q = route.request(); const m = q.method() === 'POST' && q.headers()['next-action'] ? /^\[\s*"[^"]+"\s*,\s*(true|false)\s*\]$/.exec(q.postData() ?? '') : null;
      if (m) { pedidas.push(m[1] === 'true'); if (lenta) await esp(lenta); } await route.continue(); };
    await pI.route('**/repartidor**', mira);
    await sw.click(); ok(await sw.getAttribute('aria-checked') === 'false', 'al tocar, la pantalla cambia al momento (lo que se tocó)');
    ok(await espera(dePerfil, 'f') === 'f' && await libre() && await marca('false'), 'apagar la fuente la apaga en su perfil y en la pantalla, y el interruptor queda libre');
    ok(await boton(pI, 'Conectarme').isDisabled(), 'sin ninguna fuente prendida, «Conectarme» no se puede tocar');
    await sw.click(); ok(await espera(dePerfil, 't') === 't' && await libre() && await marca('true'), 'prenderla otra vez la deja recibir (en la base y en la pantalla)');
    ok(pedidas.join(',') === 'false,true', `dos toques espaciados: dos peticiones, cada una con lo contrario de lo que se veía (${pedidas.join(',')})`);
    // Dos toques rápidos con la primera acción en camino (1.5 s). Solo hay dos finales legítimos: el segundo se ignoró (UNA petición, false; base y pantalla
    // apagadas) o llegó después de la primera (DOS peticiones, false y true; base y pantalla prendidas). Mandar dos veces el mismo valor, o que base y pantalla
    // no digan lo mismo, es el fallo. Con la primera retrasada, el segundo toque cae mientras corre: tiene que ser el primer final, y verse ocupado.
    pedidas.length = 0; lenta = 1500;
    await sw.click(); ok(await ocupado(), 'mientras su acción corre, el interruptor se ve ocupado (aria-busy)');
    await sw.click({ force: true }); await esp(300); await sw.click({ force: true });
    ok(await libre(), 'cuando su acción termina, el interruptor queda libre');
    await esp(1500);
    const baseDos = dePerfil(), pantDos = await sw.getAttribute('aria-checked'), pidio = pedidas.join(',');
    const ignorado = pidio === 'false' && baseDos === 'f' && pantDos === 'false', despues = pidio === 'false,true' && baseDos === 't' && pantDos === 'true';
    ok(ignorado || despues, `toques rápidos: un final legítimo (peticiones ${pidio || 'ninguna'}, base ${baseDos}, pantalla ${pantDos})`);
    ok(ignorado, 'con la primera todavía en camino, los toques de más se ignoran: UNA sola petición, y base y pantalla apagadas');
    lenta = 0;
    await pI.reload(); await esp(1500);
    ok(await sw.getAttribute('aria-checked') === 'false' && await sw.getAttribute('aria-busy') !== 'true', 'y al recargar sigue igual (lo que se vio es lo que quedó) y libre');
    pedidas.length = 0;
    await sw.click(); ok(await espera(dePerfil, 't') === 't' && await libre() && await marca('true') && pedidas.join(',') === 'true', 'y un toque después lo vuelve a prender (una petición, true)');
    await pI.unroute('**/repartidor**', mira);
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
    // 9w-7b (A1) · Un ?v= con el id de un tramo que NO es suyo (buscando, de su mismo negocio: tramoDelRepartidor se lo daría para la oferta) no enseña nada.
    const e3 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [e31] = await tramos(e3.id); await E.cotizarTramos(e3.id);
    ok((await E.moverTramo({ userId: null, papel: 'system' }, e31.id, 'searching')).ok, 'un tramo de su negocio, buscando (de nadie)'); await publicar();
    const num3 = sql(`select o.number from operations o where o.id = ${e3.id}`);
    await pF.goto(B + `/repartidor?v=${e31.id}`); await esp(1200);
    const t3 = await pF.locator('body').innerText();
    ok(!t3.includes(num3) && !/ENTREGADO|Ganaste|PAGO DEL VIAJE/.test(t3), `?v= de un tramo que no es suyo: ni su número ni «Entregado · Ganaste» (${num3})`);
    await shot(pF, 'v-ajeno');
    await E.moverTramo({ ...negocio, papel: 'business' }, e31.id, 'cancelled'); await publicar();
    await pF.goto(B + '/repartidor');
    // 9w-7b (A2) · Fito llega a «Entregado»: le paga su negocio (sin driver_terms: «lo acordado»), nunca el pago del independiente de la cotización.
    const e4 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [e41] = await tramos(e4.id); await E.cotizarTramos(e4.id); await D.buscarRepartidor(e41.id); await publicar();
    ok(await visible(pF, 'Aceptar', 60), 'otra oferta de su equipo para Fito');
    const q4 = Number((await v1(`select q.driver_pay_cents as c from delivery_legs l join delivery_quotes q on q.id = l.quote_id where l.id = $1::bigint`, [e41.id])).c);
    await hastaLaEntrega(pF, e41.id);
    const k4 = sql(`select code from delivery_leg_codes where leg_id = ${e41.id}`);
    await pF.getByLabel('PÍDELE SU CÓDIGO · 4 NÚMEROS', { exact: true }).fill(k4); await boton(pF, 'Entregado').click();
    ok(await visible(pF, 'Tu negocio te paga lo acordado.') && await leg(e41.id) === 'delivered', '2f del fijo: entregado, y le paga su negocio');
    const t4 = await pF.locator('body').innerText();
    ok(!t4.includes('Ganaste') && !t4.includes(usd(q4)) && t4.includes('Lo acordado con tu negocio'), `2f del fijo: sin el pago del independiente (${usd(q4)}): «Lo acordado con tu negocio»`);
    ok(!t4.includes('entra a tu saldo en Ganancias'), '2f del fijo: no le dice que entra a su saldo de To’Latino');
    await shot(pF, '2f-fijo');
    // 9w-7b (revisión de Fable, 4) · Con lo acordado (driver_terms aceptados): «Ganaste» con ESO, nunca la cotización.
    await atrasar(`insert into driver_terms (driver_id, business_id, city_id, shift, pay_per_delivery_cents, pay_period, proposed_by, accepted_at)
      values ($1::bigint, $2, 'hzl', 'Tarde', 650, 'weekly', $3::uuid, now())`, [X.fijo, NEG, admin]); await publicar();
    await pF.goto(B + `/repartidor?v=${e41.id}`);
    ok(await visible(pF, 'Ganaste $6.50'), '2f del fijo con lo acordado: «Ganaste $6.50» (lo de sus términos)');
    const t4b = await pF.locator('body').innerText();
    ok(!dice(t4b, q4) && t4b.includes('Tu negocio te paga lo acordado.') && !t4b.includes('saldo de Ganancias'), `2f del fijo con lo acordado: nunca la cotización (${usd(q4)}) y le paga su negocio`);
    await shot(pF, '2f-fijo-acordado');
    await atrasar(`update driver_terms set ended_at = now(), ended_reason = 'Prueba' where driver_id = $1::bigint and ended_at is null`, [X.fijo]); await publicar();
    await boton(pF, 'Seguir conectado').click(); await publicar();
    await D.conectar(uFijo, false); await suelta(`update delivery_drivers set online = false where user_id = $1`, [uFijo]); await publicar();

    // ───────────── 1d · Inés: un Mandao de ida y vuelta ─────────────
    console.log('\n3. Inés: un Mandao de ida y vuelta (hasta «Entregado»)');
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, miLugar: lugar(P.sur, '300 S Church St') });
    // Retenido en el simulador (como al pedir el Mandao), con lo del repartidor en $3.75: otro monto que la cotización, para ver que «Ganaste» es lo asentado.
    const [m1, m2] = await tramos(m.id); await E.cotizarTramos(m.id); await retener(m1.id, { pagoCents: 375 }); await D.buscarRepartidor(m1.id); await publicar();
    if (!(await visible(pI, 'Quedan', 60))) { console.log('DEBUG', (await pI.locator('body').innerText()).slice(0, 900)); await pI.screenshot({ path: '/tmp/dbg1d.png' }); }
    ok(await visible(pI, 'Quedan', 2), '1d · la oferta llega sola');
    const oi = (await D.misOfertasTramo(uIndep))[0]; await publicar();
    ok(oi && oi.pago.de === 'tolatino' && oi.vuelta.seq === 1 && oi.vuelta.de === 2, 'el servidor dice: paga To’Latino, ida 1 de 2');
    const txt = await pI.locator('body').innerText();
    ok(txt.includes(usd(oi.pago.cents)) && /IDA Y VUELTA/.test(txt) && txt.includes(`${oi.millas.toFixed(1)} mi`) && txt.includes(oi.recogida), `1d · dice ${usd(oi.pago.cents)}, las millas, la zona y «ida y vuelta 1 de 2» antes de aceptar`);
    ok(/GANAS/.test(txt) && !/PAGAS/.test(txt), '1d · el rótulo del dinero dice «GANAS» (lo que gana el repartidor)');
    ok(!txt.includes('Rosa'), '1d · antes de aceptar, ningún nombre (ni el corto): solo la zona y las millas');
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
    const t2a = await pI.locator('body').innerText();
    ok(!t2a.includes('Rosa Gómez') && !/\(570\) 555|570-555|5705/.test(t2a), '2a · aceptado: de la otra persona, a lo sumo el nombre corto; nunca el nombre entero ni el teléfono');
    await shot(pI, '2a');
    // «Llegué» sin señal: se guarda y se envía solo.
    await alLugar(pI, m1.id, 'pickup');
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
    // 9w-7b (A5) · La foto de un paso es UNA (la de la evidencia): ya no se ofrece «Otra foto»; otra por la ruta o por la lib se rechaza en palabras.
    ok(await pI.getByRole('button', { name: 'Otra foto' }).count() === 0 && await pI.getByRole('button', { name: 'Tomar foto' }).count() === 0, 'con la foto ya tomada, no se ofrece otra');
    ok(await subirPorRuta(pI, m1.id) === 409, 'otra foto del mismo paso por la ruta: 409 (no queda una foto privada huérfana)');
    await publicar();   // la hora de la transacción, la de ahora (la foto se «toma» después de aceptar)
    const otraR = await E.pruebaTramo(uIndep, m1.id, 'recogida', await X.foto(uIndep, { leg: m1.id }));
    ok(!otraR.ok && /Ya quedó la foto de este paso/.test(otraR.msg.es) && /already in/.test(otraR.msg.en), 'otra foto del mismo paso: «Ya quedó la foto de este paso» (ES/EN), no un «ok» que la ignora');
    await pI.reload(); ok(await visible(pI, 'Foto de la recogida lista'), 'al volver a abrir, la foto que quedó se ve «lista» (la dice el servidor)');
    await pI.getByRole('checkbox').first().click();
    await shot(pI, '2b');
    await boton(pI, 'Recogí').click(); ok(await visible(pI, 'Llegué'), '2c · recogido: «Ir a entregar»');
    ok(await leg(m1.id) === 'picked_up', 'la base: recogido');
    // 9w-12c · Al «Recogí» se cobra lo retenido del Mandao (capturarAlRecoger), al repartidor que lo lleva; el libro todavía no tiene nada (cobrado no es asentado).
    const cap = (await suelta(`select c.status, c.driver_user::text as drv, c.failure_code as fc, i.status as sim, i.captured_cents as cc, c.amount_cents as monto
      from leg_charges c join sim_intents i on i.id = c.pi where c.leg_id = $1::bigint and c.kind = 'leg' order by c.id desc limit 1`, [m1.id])).rows[0];
    ok(cap && cap.status === 'captured' && cap.drv === uIndep && cap.fc === null && cap.sim === 'succeeded' && cap.cc === cap.monto,
      `al «Recogí» el viaje queda cobrado, a Inés, y el simulador lo capturó entero (${cap && `${cap.status} · ${cap.sim} ${cap.cc}/${cap.monto}`})`);
    ok(sql(`select count(*) from driver_ledger where leg_id = ${m1.id}`) === '0', 'antes de entregar, el libro no tiene nada de este viaje');
    const dest = (await suelta(`select p.street from delivery_legs l join shipment_parties p on p.id = l.dropoff_party_id where l.id = $1::bigint`, [m1.id])).rows[0].street;
    ok(await pI.waitForFunction((d) => document.body.innerText.includes(d), dest, { timeout: 15000 }).then(() => true, () => false), '2c · ya con la dirección completa de la entrega'); await publicar();
    await shot(pI, '2c');
    await alLugar(pI, m1.id, 'dropoff');
    await boton(pI, 'Llegué').click(); ok(await visible(pI, 'Entregar en mano'), '2d · «Entregar en mano»');
    const codigo = sql(`select code from delivery_leg_codes where leg_id = ${m1.id}`); const malo = codigo === '0000' ? '1111' : '0000';
    ok(!(await pI.locator('body').innerText()).includes(codigo), 'el repartidor nunca ve el código');
    await pI.getByLabel('PÍDELE SU CÓDIGO · 4 NÚMEROS', { exact: true }).fill(malo); await boton(pI, 'Entregado').click();
    ok(await visible(pI, 'Ese código no es. Pídeselo otra vez.'), '2d · código malo: se dice y no se entrega');
    ok(await leg(m1.id) === 'at_dropoff', 'la base: sigue en la puerta');
    await shot(pI, '2d');
    await pI.getByLabel('PÍDELE SU CÓDIGO · 4 NÚMEROS', { exact: true }).fill(codigo); await boton(pI, 'Entregado').click();
    // 9w-8 · «Entregado» asienta lo cobrado al «Recogí» (asentarEntrega): «Ganaste» al momento con ESE monto (lo asentado, $3.75), nunca la cotización.
    // Sin el asiento, «Por confirmar» (lo comprueba la entrega en la puerta, abajo: Stripe no contestó la captura).
    ok(await visible(pI, 'Ganaste $3.75'), '2f · «Entregado»: «Ganaste $3.75» al momento (lo asentado por el libro al entregar)');
    ok(await leg(m1.id) === 'delivered', 'la base: entregado'); await publicar();
    ok(sql(`select count(*) || ':' || coalesce(sum(amount_cents), 0) from driver_ledger where leg_id = ${m1.id} and user_id = '${uIndep}' and kind = 'delivery_pay'`) === '1:375',
      'la base: UN asiento delivery_pay de $3.75 (el que puso la base desde el cobro)');
    const t2f = await pI.locator('body').innerText();
    ok(oi.pago.cents === 375 || !dice(t2f, oi.pago.cents), `2f · sin el monto de la cotización (${usd(oi.pago.cents)})`);
    await shot(pI, '2f');
    await pI.goto(B + `/repartidor?v=${m1.id}`);
    ok(await visible(pI, 'Ganaste $3.75'), '2f · con el asiento del libro: «Ganaste $3.75» (lo asentado, no la cotización)');
    const t2l = await pI.locator('body').innerText();
    ok(t2l.includes('Ya está en tu saldo de Ganancias.') && (oi.pago.cents === 375 || !dice(t2l, oi.pago.cents)), '2f · «ya está en tu saldo» y sin el monto de la cotización');
    await shot(pI, '2f-libro');
    ok(await leg(m2.id) === 'searching', 'entregada la ida, la vuelta empieza a buscar sola');
    await E.moverTramo({ ...persona, papel: 'requester' }, m2.id, 'cancelled'); await publicar();
    await boton(pI, 'Seguir conectado').click(); ok(await visible(pI, 'Buscando pedidos'), '«Seguir conectado» vuelve a buscar');

    // ───────────── 2e · Dejar en la puerta, con foto ─────────────
    console.log('\n4. Inés: dejar en la puerta, con foto');
    const d = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '55 W Diamond Ave') });
    // La tarjeta 0408 del simulador: al «Recogí» la captura sale pero Stripe no contesta (el cobro sigue retenido, «cobrar:red», para el barrido).
    const [d1] = await tramos(d.id); await E.cotizarTramos(d.id); await retener(d1.id, { tarjeta: '0408' });
    ok((await E.modoTramo({ ...persona, papel: 'requester' }, d1.id, 'door')).ok, 'quien pide elige «en la puerta»');
    await D.buscarRepartidor(d1.id); await publicar();
    ok(await visible(pI, 'Quedan', 60), 'la oferta llega'); await boton(pI, 'Aceptar').click();
    await alLugar(pI, d1.id, 'pickup');
    await boton(pI, 'Llegué al lugar').click(); ok(await espera(() => leg(d1.id), 'at_pickup') === 'at_pickup', 'llegó a recoger');
    await pI.getByRole('checkbox').first().click(); await foto(pI);
    ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${d1.id} and kind = 'recogida'`), '1') === '1', 'esperaba en la base «1»');
    await boton(pI, 'Recogí').click();
    // Revisión de 9w-12i1 · Con el viaje en curso la desconectan (otra sesión, o se le vencieron ofertas): la base borra su punto y solo guarda el de quien
    // está en línea, y esta pantalla no tiene «Conectarme». Antes de «Llegué» la app se conecta sola y manda su punto: el paso pasa, no se queda atascada.
    ok(await espera(() => leg(d1.id), 'picked_up') === 'picked_up', 'recogió');
    sql(`update driver_profiles set online = false where user_id = '${uIndep}'`);
    await pI.reload(); await alLugar(pI, d1.id, 'dropoff'); await boton(pI, 'Llegué').click();
    ok(await espera(() => leg(d1.id), 'at_dropoff') === 'at_dropoff' && sql(`select online from driver_profiles where user_id = '${uIndep}'`) === 't', 'desconectada con el viaje en curso: «Llegué» la conecta, manda su punto y pasa');
    ok(await visible(pI, 'Dejar en la puerta'), '2e · «Dejar en la puerta»');
    ok(await boton(pI, 'Entregado').isDisabled(), '«Entregado» exige la foto de la puerta');
    // La foto de OTRO viaje no sirve: la base lo dice y no se acepta.
    const otraFoto = await X.foto(uIndep, { leg: m1.id }); const mal = await E.pruebaTramo(uIndep, d1.id, 'puerta', otraFoto);
    ok(!mal.ok, 'una foto de otro viaje no vale como prueba');
    await foto(pI); ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${d1.id} and kind = 'puerta'`), '1') === '1', 'la foto de la puerta queda en la base');
    await shot(pI, '2e');
    await boton(pI, 'Entregado').click(); ok(await visible(pI, 'Por confirmar') && await leg(d1.id) === 'delivered', 'entregado en la puerta (sin cifra: su libro aún no tiene el pago)');
    // 9w-7b (revisión de Fable, 3) · «Ganaste» solo con un monto confirmado (su libro): lo retenido y la cotización NO son un pago.
    const t2e = await pI.locator('body').innerText(), qD = Number(sql(`select q.driver_pay_cents from delivery_legs l join delivery_quotes q on q.id = l.quote_id where l.id = ${d1.id}`));
    ok(!t2e.includes('Ganaste') && !dice(t2e, qD) && t2e.includes('Tu pago del viaje aparece en Ganancias cuando se confirma.'), `2f · ni «Ganaste» ni la cotización (${usd(qD)}) sin el asiento del libro`);
    ok(sql(`select c.status || ' ' || coalesce(c.failure_code, '') from leg_charges c where c.leg_id = ${d1.id} and c.kind = 'leg' order by c.id desc limit 1`) === 'held cobrar:red'
      && sql(`select count(*) from driver_ledger where leg_id = ${d1.id}`) === '0', 'la base: Stripe no contestó la captura: sigue retenido («cobrar:red», nunca soltado a ciegas) y sin asiento');
    await boton(pI, 'Seguir conectado').click();

    // ───────────── 9w-7b (A4) · Nadie recibe: a los 5 minutos, de vuelta al origen (devuelto, con foto) ─────────────
    console.log('\n4b. Inés: nadie recibe → lo lleva de vuelta');
    const r = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '12 W Broad St') });
    // También 0408: la captura del «Recogí» sin respuesta; lo del viaje no está confirmado en su libro al devolver.
    const [r1] = await tramos(r.id); await E.cotizarTramos(r.id); await retener(r1.id, { tarjeta: '0408' }); await D.buscarRepartidor(r1.id); await publicar();
    ok(await visible(pI, 'Quedan', 60), 'la oferta llega');
    await hastaLaEntrega(pI, r1.id);
    ok(await visible(pI, 'Nadie recibe: llevarlo de vuelta'), 'en la entrega: «Nadie recibe: llevarlo de vuelta»');
    // 9w-12i1 · Sin un intento de contacto no se ofrece: primero escribirle (una frase fija) o llamarle desde la pantalla.
    ok(await boton(pI, 'Nadie recibe: llevarlo de vuelta').isDisabled() && await visible(pI, 'Si nadie recibe: escríbele o llámale desde aquí y espera 5 minutos en la puerta.'), 'sin escribir ni llamar, «Nadie recibe» no se toca y la nota dice qué falta');
    await shot(pI, 'puerta-sin-intento');
    await boton(pI, 'Nadie abre. Espero unos minutos.').click(); await boton(pI, 'Enviar').click();
    ok(await espera(() => sql(`select count(*) from delivery_leg_contacts where leg_id = ${r1.id} and kind = 'nadie'`), '1') === '1', 'le escribe «Nadie abre. Espero unos minutos.»: queda el intento');
    ok(await espera(async () => !(await boton(pI, 'Nadie recibe: llevarlo de vuelta').isDisabled()), true) === true, 'con el intento, «Nadie recibe» ya se toca');
    await boton(pI, 'Nadie recibe: llevarlo de vuelta').click();
    ok(await visible(pI, 'Espera 5 minutos antes de volver con lo que llevas.'), 'antes de 5 minutos en la puerta, la base no deja volver (y lo dice)');
    ok(await leg(r1.id) === 'at_dropoff', 'la base: sigue en la puerta');
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [r1.id]); await publicar();
    await boton(pI, 'Nadie recibe: llevarlo de vuelta').click();
    ok(await visible(pI, 'Llévalo de vuelta'), '«Llévalo de vuelta»: al lugar donde lo recogió');
    ok(await espera(() => leg(r1.id), 'returning') === 'returning', 'la base: de vuelta');
    ok(await boton(pI, 'Devuelto').isDisabled(), '«Devuelto» exige la foto al devolver');
    await shot(pI, 'devolver');
    await foto(pI); ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${r1.id} and kind = 'devuelto'`), '1') === '1', 'la foto de la devolución queda en la base');
    // 9w-12i1 · «Devuelto» desde la entrega (lejos del origen): la base no lo deja y lo dice en palabras; ya en el origen, sí.
    await boton(pI, 'Devuelto').click();
    ok(await visible(pI, 'Estás lejos del lugar. Acércate a menos de 200 m y tócalo otra vez.') && await leg(r1.id) === 'returning', '«Devuelto» lejos del origen: no, en palabras');
    await shot(pI, 'devuelto-lejos');
    await alLugar(pI, r1.id, 'pickup');
    await boton(pI, 'Devuelto').click();
    ok(await visible(pI, 'Lo dejaste donde lo recogiste.') && await espera(() => leg(r1.id), 'returned') === 'returned', '«Devuelto»: la base lo anota');
    const tdv = await pI.locator('body').innerText();
    ok(/DEVUELTO/.test(tdv), 'la pantalla final dice «DEVUELTO», no «Entregado»');
    ok(!tdv.includes('Ganaste') && tdv.includes('Por confirmar'), '«Devuelto» sin «Ganaste»: lo de la vuelta no está confirmado en su libro');
    await shot(pI, 'devuelto');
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
  finally {
    if (br) await br.close().catch(() => {});
    // Siempre, bien o mal: revierte lo abierto (nunca confirma) y deshace lo confirmado con la foto de antes; la base queda como estaba (cada tabla se
    // compara con la foto: mismas filas, misma huella). Sin sus filas y sin sus interruptores.
    if (X) {
      // 5 dic (9w-12e; LAUNCH, revisión de Fable a 9w-7b) · Las fotos que la pantalla subió a Garage salen del almacén ANTES de cerrar() (que quita sus filas
      // de media, no el archivo: quedaba en el cubo sin fila).
      try {
        const q = await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]);
        console.log(`  ✓ las fotos de la prueba salieron del almacén: ${q.fotos} foto(s), ${q.archivos} archivo(s) con sus variantes`);
      } catch (e) { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }
      const r = await X.cerrar().catch((e) => { console.error('✗', e.message); process.exitCode = 1; return null; });
      if (r) console.log(`  ✓ la base quedó como estaba: ${r.borradas} filas de la prueba borradas, ${r.devueltas} devueltas a su valor, ${r.repuestas} repuestas; todas las tablas iguales a la foto`);
    }
  }
})();
