// 9 dic (9w-con, parte 2) · PANEL › ENVÍOS conectado a la app real, de punta a punta (Chromium, 390 × 844; ANCHO=1440 para escritorio) contra el servidor servido y SU base.
// Prepara con prepararGuardado (la base se deja como estaba al cerrar): un negocio (Sabor Dominicano), un envío «Nadie lo tomó» y otro buscando. Con «reparto.envios» APAGADO:
// la ruta /envios es 404, la nav no la trae y el servidor se niega (volverABuscar). ENCENDIDO: lista, un envío, «Intentar de nuevo» (= «Volver a buscar») con su tope de 2
// por envío (lo cuenta la base), otro negocio no puede, cancelar, link nuevo y quitado, y Cobros de independientes en solo lectura. Lo que se comprueba en la base va con
// consultas APARTE. Uso: PRUEBAS_URL=… PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=… node pruebas/e2e/con9w2.cjs  (CAPCON=carpeta de capturas)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const OUT = process.env.CAPCON || path.join(ENT.S, 'cap', 'con9w2'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B, W = Number(process.env.ANCHO || 390), t0 = Date.now();
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = async (p, t, k = 40) => { for (let i = 0; i < k; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}-${W}.png`) }); };
const boton = (p, t) => p.getByRole('button', { name: t }).first();
(async () => {
  let X = null, br = null; const err = [];
  try {
    X = await prepararGuardado();
    const { E, v1, suelta, atrasar, publicar, pide, NEG, OTRO_NEG, nuevo, tramos, abrir, recorrer, P, lugar } = X;
    const BU = cargar('apps/web/lib/envios-buscar.ts', { './db': X.B, './reparto-envios': E });
    const neg = { userId: pide, negocio: NEG };
    const mk = async (que) => { const s = await nuevo(neg, { ciudad: 'hzl', tipo: 'deliver', paga: 'business', que, miLugar: lugar(P.sur, '310 S Church St') }); const [t] = await tramos(s.id); return { s, t }; };
    const A = await mk('Llaves de la casa'), C = await mk('Caja de pan');
    for (const x of [A, C]) await abrir(x.s.id, x.t.id);
    const nad = async (x) => { const r = await E.moverTramo({ userId: null, papel: 'system' }, x.t.id, 'no_driver'); if (!r.ok) throw new Error('no_driver: ' + r.msg.es); };
    await nad(A);
    const numA = (await v1(`select number from operations where id = $1::bigint`, [A.s.id])).number, numC = (await v1(`select number from operations where id = $1::bigint`, [C.s.id])).number;
    const dueno = (await v1(`select u.phone from users u join businesses b on b.owner_user_id = u.id where b.id = $1`, [NEG])).phone;
    // ── Servidor (en proceso, con la base de la prueba) ──
    console.log('\nA. El servidor decide');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.envios'`);
    const r0 = await BU.volverABuscar({ userId: pide, negocio: NEG }, numA); ok(r0.ok === false && /todavía no está disponible/.test(r0.msg.es), 'apagado: «Volver a buscar» se niega («todavía no está disponible»)');
    ok((await v1(`select status from delivery_legs where id = $1::bigint`, [A.t.id])).status === 'no_driver', 'apagado: el tramo sigue «nadie lo tomó»');
    ok(await BU.enviosEncendido('hzl') === false, 'apagado: enviosEncendido es falso');
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    const rO = await BU.volverABuscar({ userId: pide, negocio: OTRO_NEG }, numA); ok(rO.ok === false && /ya no está sin repartidor/.test(rO.msg.es), 'el envío de otro negocio no se toca');
    const rX = await BU.volverABuscar({ userId: pide, negocio: NEG }, 'E-1; drop table x'); ok(rX.ok === false, 'un número raro se rechaza');
    const rC = await BU.volverABuscar({ userId: pide, negocio: NEG }, numC); ok(rC.ok === false, 'un envío que no está sin repartidor no se puede «volver a buscar»');
    const cnt = async () => Number((await v1(`select count(*)::int as n from delivery_leg_events e where e.leg_id = $1::bigint and e.from_status = 'no_driver' and e.to_status = 'searching'`, [A.t.id])).n);
    ok(await cnt() === 0 && (await BU.extrasDelEnvio(NEG, numA)).buscarRestan === 2, 'quedan 2 intentos');
    // Cobros de independientes: el viaje de un FIJO del negocio no suma; el de un independiente sí.
    const F = await mk('Pan del fijo'), I = await mk('Pan del independiente');
    for (const x of [F, I]) await abrir(x.s.id, x.t.id);
    // Entregados con su repartidor (a mano en la base: lo que se prueba es qué suma Cobros, no el viaje).
    await atrasar(`update delivery_legs set driver_id = $2::bigint, status = 'delivered', status_at = now() where id = $1::bigint`, [F.t.id, X.fijo]);
    await atrasar(`update delivery_legs set driver_id = $2::bigint, status = 'delivered', status_at = now() where id = $1::bigint`, [I.t.id, X.indep]);
    const numF = (await v1(`select number from operations where id = $1::bigint`, [F.s.id])).number, numI = (await v1(`select number from operations where id = $1::bigint`, [I.s.id])).number;
    const cb = await BU.cobrosIndependientes(NEG);
    ok(cb.filas.some((f) => f.numero === numI) && !cb.filas.some((f) => f.numero === numF), 'Cobros de independientes suma el viaje del independiente y NO el del fijo del negocio');
    ok(cb.entregas === cb.filas.filter((f) => f.estado === 'cobrado').length && cb.totalCents > 0, 'las entregas y el total salen solo de esas filas');
    await publicar();
    // ── Teléfono / escritorio ──
    const dev = W >= 1000 ? { viewport: { width: W, height: 900 }, deviceScaleFactor: 1, locale: 'es-US' } : { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-US' };
    br = await chromium.launch();
    const c = await br.newContext(dev); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrar(p, dueno);
    console.log('\nB. Apagado: no existe');
    sql(`update feature_flags set enabled = false where key = 'reparto.envios'`);
    const rs = await p.goto(B + `/panel/${NEG}/envios`); ok(rs.status() === 404, 'apagado: /envios es 404');
    await p.goto(B + `/panel/${NEG}/` + (W < 1000 ? 'mas' : 'entrega')); await esp(1200); ok(await visible(p, 'Entrega'), 'apagado: la nav sí trae Entrega'); ok(!(await p.getByText('Envíos', { exact: true }).first().isVisible().catch(() => false)), 'apagado: la nav no trae «Envíos»');
    sql(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    console.log('\nC. Encendido: la lista y un envío');
    await p.goto(B + `/panel/${NEG}/` + (W < 1000 ? 'mas' : 'entrega')); ok(await visible(p, 'Envíos'), 'encendido: la nav trae «Envíos»');
    await p.goto(B + `/panel/${NEG}/envios`); ok(await visible(p, 'Llevar · Llaves de la casa') && await visible(p, 'Llevar · Caja de pan'), 'la lista trae los dos envíos');
    ok(!(await p.getByText('Nuevo envío').first().isVisible().catch(() => false)), 'sin botón «Nuevo envío» (no está conectado: pide dinero)');
    ok(await visible(p, 'NADIE LO TOMÓ') && await visible(p, 'BUSCANDO REPARTIDOR'), 'cada fila con el estado de su tramo');
    await shot(p, 'envios-lista');
    await p.getByText('Llevar · Llaves de la casa').first().click(); ok(await visible(p, 'Nadie lo tomó. No se te cobró nada'), 'el detalle dice «Nadie lo tomó»');
    await shot(p, 'envios-detalle-nadie');
    await boton(p, 'Intentar de nuevo').click(); ok(await visible(p, 'Buscando otra vez.'), '«Intentar de nuevo» avisa');
    await esp(600);
    ok((await v1(`select status from delivery_legs where id = $1::bigint`, [A.t.id])).status !== 'no_driver', 'en la base el tramo volvió a buscarse');
    ok(await cnt() === 1, 'la base cuenta 1 intento');
    // Otra vez «nadie lo tomó» y un segundo intento; el tercero ya no se ofrece ni el servidor lo acepta.
    await nad(A); await publicar();
    await p.goto(B + `/panel/${NEG}/envios?det=env:${numA}`); ok(await visible(p, 'Nadie lo tomó. No se te cobró nada'), 'otra vez «nadie lo tomó»');
    await boton(p, 'Intentar de nuevo').click(); ok(await visible(p, 'Buscando otra vez.'), 'segundo intento');
    await esp(600); ok(await cnt() === 2, 'la base cuenta 2 intentos');
    await nad(A); await publicar();
    await p.goto(B + `/panel/${NEG}/envios?det=env:${numA}`); ok(await visible(p, 'Ya se buscó varias veces'), 'sin intentos: lo dice');
    ok(!(await boton(p, 'Intentar de nuevo').isVisible().catch(() => false)), 'sin intentos: no hay botón «Intentar de nuevo»');
    await shot(p, 'envios-detalle-tope');
    const r3 = await BU.volverABuscar({ userId: pide, negocio: NEG }, numA); ok(r3.ok === false && /Ya buscamos 2 veces/.test(r3.msg.es), 'el servidor también se niega al tercero');
    ok(await cnt() === 2, 'la base sigue en 2');
    ok(await visible(p, 'Cancelar el envío'), 'sin repartidor también se puede cancelar (con devolución de lo cobrado: W2)');
    console.log('\nD. Cancelar, link y Cobros');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${numC}`); ok(await visible(p, 'Crear link nuevo'), 'el envío buscando trae «Crear link nuevo»');
    await boton(p, 'Crear link nuevo').click(); ok(await visible(p, 'Link nuevo creado'), 'link nuevo creado');
    await esp(600); ok(sql(`select count(*) from shipment_links where operation_id = ${C.s.id} and role = 'counterpart' and revoked_at is null`) === '1', 'en la base hay 1 link vigente');
    await p.reload(); ok(await visible(p, 'Link vigente'), 'la pantalla dice «Link vigente»');
    await boton(p, 'Quitar el link').click(); ok(await visible(p, 'Link quitado'), 'link quitado');
    await esp(600); ok(sql(`select count(*) from shipment_links where operation_id = ${C.s.id} and role = 'counterpart' and revoked_at is null`) === '0', 'en la base ya no hay link vigente');
    ok(Number(sql(`select count(*) from audit_entries where action like 'envio.%' and target_id = '${NEG}'`)) === 4, 'las 4 acciones hechas dejaron su fila en la auditoría');
    // W2 · Cancelar pide su confirmación («Sí, cancelar y devolver todo»): la devolución de lo ya cobrado se decide en el servidor (prueba: cnl9w2).
    await boton(p, 'Cancelar · gratis').click(); ok(await visible(p, 'Sí, cancelar y devolver todo'), 'cancelar pide confirmación'); await boton(p, 'Sí, cancelar y devolver todo').click(); ok(await visible(p, 'Envío cancelado'), 'cancelar avisa');
    await esp(600); ok(sql(`select status from delivery_legs where id = ${C.t.id}`) === 'cancelled', 'en la base el tramo quedó cancelado'); ok(sql(`select count(*) from audit_entries where action = 'envio.cancelar_devolucion'`) === '1', 'cancelar también quedó en la auditoría');
    await p.goto(B + `/panel/${NEG}/envios?det=env:${numA}`); await boton(p, 'Cancelar el envío').click(); await boton(p, 'Sí, cancelar y devolver todo').click(); ok(await visible(p, 'Envío cancelado'), 'cancelar un «nadie lo tomó» avisa');
    await esp(600); ok(sql(`select status from delivery_legs where id = ${A.t.id}`) === 'cancelled', 'en la base el «nadie lo tomó» quedó cancelado');
    await p.goto(B + `/panel/${NEG}/envios/cobros`); ok(await visible(p, 'Repartidores independientes') && await visible(p, 'Solo se cobra el viaje que alguien tomó'), 'Cobros de independientes, solo lectura');
    ok(!(await p.getByText('Cobrar ahora').first().isVisible().catch(() => false)), 'sin «Cobrar ahora»');
    await shot(p, 'envios-cobros');
    ok(!err.length, 'sin errores de página' + (err.length ? ': ' + err[0] : ''));
    console.log(`\n${n} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally { await br?.close().catch(() => {}); if (X) await X.cerrar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
