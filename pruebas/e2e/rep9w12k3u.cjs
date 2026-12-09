// 5 dic (9w-12k3) · «No puedo recogerlo» en el teléfono de verdad (Chromium, 390 × 844; y 1440 × 900), contra el servidor servido: el repartidor independiente
// acepta un viaje, llega a la recogida, ve «No puedo recogerlo» (no antes de llegar), escribe su motivo, «Volver» lo cierra sin cambiar nada, y «No lo recojo»
// cancela el envío, suelta lo retenido, abre la incidencia y lo manda a Inicio. La lógica del servidor la prueba rep9w12k3 (sin navegador). Capturas en
// CAP9W12K3 (por defecto <salida>/cap/9w12k3/). Lo que se prepara pasa por prepararGuardado (cerrar() lo devuelve todo como estaba).
// Uso: PRUEBAS_URL=… node pruebas/e2e/rep9w12k3u.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const OUT = process.env.CAP9W12K3 || path.join(ENT.S, 'cap', '9w12k3'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let checks = 0;
const ok = (c, m) => { checks++; if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, v, n = 80) => { for (let i = 0; i < n; i++) { const x = await f(); if (x === v) return x; await esp(250); } return f(); };
const shot = async (p, nombre) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `${nombre}.png`) }); };
const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
const t0 = Date.now();

(async () => {
  let X = null, br = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { E, D, v1, suelta, uIndep, uFijo, uOtroRep, pide, nuevo, tramos, lugar, P, publicar, retener } = X;
    const persona = { userId: pide };
    for (const u of [uIndep, uFijo, uOtroRep]) await D.conectar(u, false);
    await suelta(`update delivery_drivers set online = false where user_id = any($1::uuid[])`, [[uFijo, uOtroRep]]);
    await publicar();
    const dev = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' };
    br = await chromium.launch();
    const ctx = async (o = dev) => { const c = await br.newContext(o); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return [c, p]; };
    const visible = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).first();
    const leg = (id) => sql(`select status from delivery_legs where id = ${id}`);
    const alLugar = async (p, id, cual) => { const [la, ln] = sql(`select st_y(${cual}::geometry) || ',' || st_x(${cual}::geometry) from delivery_legs where id = ${id}`).split(',').map(Number); await p.context().setGeolocation({ latitude: la, longitude: ln }); };

    console.log('\n1. Inés acepta un Mandao y llega a la recogida');
    const [cI, pI] = await ctx(); await entrar(pI, await tel10(uIndep)); await pI.goto(B + '/repartidor');
    ok(await visible(pI, 'Desconectado'), 'Inés abre su app');
    await boton(pI, 'Conectarme').click(); ok(await visible(pI, 'Buscando pedidos'), 'se conecta');
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: false, miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id); await E.cotizarTramos(m.id); await retener(m1.id, { pagoCents: 375 }); await D.buscarRepartidor(m1.id); await publicar();
    ok(await visible(pI, 'Quedan', 60), 'la oferta llega sola');
    await boton(pI, 'Aceptar').click(); ok(await visible(pI, 'Llegué al lugar'), 'aceptó: «Llegué al lugar»');
    ok(!(await pI.getByText('No puedo recogerlo').first().isVisible().catch(() => false)), 'antes de llegar, «No puedo recogerlo» no se ofrece (aquí se suelta el viaje)');
    ok(await visible(pI, 'Soltar este viaje'), '«Soltar este viaje» sigue donde estaba');
    await alLugar(pI, m1.id, 'pickup');
    await boton(pI, 'Llegué al lugar').click(); ok(await espera(() => leg(m1.id), 'at_pickup') === 'at_pickup', 'llegó a recoger');

    console.log('\n2. En la recogida: «No puedo recogerlo»');
    ok(await visible(pI, 'No puedo recogerlo'), 'la pantalla ofrece «No puedo recogerlo»');
    await shot(pI, '1-recogida-tel');
    await boton(pI, 'No puedo recogerlo').click();
    ok(await visible(pI, 'TU MOTIVO') && await visible(pI, 'Soporte lo revisa contigo', 4), 'pide el motivo y dice qué pasa');
    ok(await boton(pI, 'No lo recojo').isDisabled(), 'sin motivo, «No lo recojo» no se toca');
    await esp(4500);   // el aviso de «Avisamos que llegaste» se va antes de la captura
    await shot(pI, '2-motivo-tel');
    await pI.locator('textarea').first().fill('Es una botella de licor abierta');
    ok(!(await boton(pI, 'No lo recojo').isDisabled()), 'con el motivo se puede tocar');
    await shot(pI, '3-motivo-escrito-tel');
    await boton(pI, 'Volver').click();
    ok(!(await pI.getByText('TU MOTIVO').first().isVisible().catch(() => false)) && await leg(m1.id) === 'at_pickup', '«Volver» cierra el formulario y no cambia nada');
    await boton(pI, 'No puedo recogerlo').click();
    ok(!(await pI.locator('textarea').first().inputValue()), 'al volver a abrirlo, el motivo empieza vacío');
    await pI.locator('textarea').first().fill('Es una botella de licor abierta');
    await boton(pI, 'No lo recojo').click();
    ok(await espera(() => leg(m1.id), 'cancelled') === 'cancelled', 'el tramo queda cancelado');
    ok(sql(`select o.status from operations o join delivery_legs l on l.operation_id = o.id where l.id = ${m1.id}`) === 'cancelled', 'y el envío');
    ok(sql(`select count(*) from leg_charges where leg_id = ${m1.id} and status in ('held', 'captured')`) === '0', 'nada retenido ni cobrado');
    ok(sql(`select count(*) from delivery_incidents i join delivery_legs l on l.operation_id = i.operation_id where l.id = ${m1.id} and i.status = 'open' and i.note->>'es' like '%botella de licor abierta%'`) === '1', 'la incidencia abierta lleva el motivo');
    ok(await visible(pI, 'Listo. Cancelamos el envío y soporte lo revisa contigo.', 20), 'vuelve a Inicio, con «Listo. Cancelamos el envío y soporte lo revisa contigo.»');
    await shot(pI, '4-despues-tel');

    console.log('\n3. En inglés y en escritorio');
    const m2 = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: false, miLugar: lugar(P.sur, '300 S Church St') });
    const [n1] = await tramos(m2.id); await E.cotizarTramos(m2.id); await retener(n1.id, { pagoCents: 375 }); await D.buscarRepartidor(n1.id); await publicar();
    await cI.close();
    const [cE, pE] = await ctx({ ...dev, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, userAgent: undefined, locale: 'en-US' });
    await entrar(pE, await tel10(uIndep));
    await pE.goto(B + '/repartidor');
    await pE.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await pE.reload();
    const acep = pE.getByRole('button', { name: 'Accept', exact: true }).first();
    ok(await acep.waitFor({ timeout: 60000 }).then(() => true, () => false), 'escritorio, en inglés: la oferta llega y dice «Accept»');
    await acep.click();
    await alLugar(pE, n1.id, 'pickup');
    await pE.getByRole('button', { name: "I'm here", exact: true }).first().click();
    ok(await espera(() => leg(n1.id), 'at_pickup') === 'at_pickup', 'escritorio: llegó a recoger');
    const btn = pE.getByRole('button', { name: "I can't pick it up", exact: true }).first();
    // La base ya dice «at_pickup» antes de que la pantalla lo pinte: se espera al botón (condición concreta), no se mira de golpe.
    ok(await btn.waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false), 'escritorio: «No puedo recogerlo» a la vista');
    await esp(4500);   // el aviso de «Llegaste» se va antes de la captura
    await shot(pE, '5-recogida-esc');
    await btn.click();
    await pE.locator('textarea').first().fill('Not what they said');
    await shot(pE, '6-motivo-esc');
    ok(!(await pE.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'escritorio: sin scroll horizontal');
    ok(await visible(pE, 'WHY CAN\'T YOU PICK IT UP?'), 'escritorio, en inglés: el formulario dice «WHY CAN\'T YOU PICK IT UP?»');
    await pE.getByRole('button', { name: "I won't pick it up", exact: true }).first().click();
    ok(await espera(() => leg(n1.id), 'cancelled') === 'cancelled', 'escritorio: cancelado');
    ok(err.length === 0, `sin errores de la página (${err.slice(0, 2).join(' | ')})`);
    console.log(`\n✓ rep9w12k3u: ${checks}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) {
    console.log(`  ✗ ${e.stack ?? e}`); process.exitCode = 1;
    console.log(`\n✗ rep9w12k3u: cortada tras ${checks} comprobaciones`);
  } finally {
    if (br) await br.close().catch(() => {});
    if (X) {
      const r = await X.cerrar().catch((e) => { console.error('✗', e.message); process.exitCode = 1; return null; });
      if (r) console.log(`  ✓ la base quedó como estaba: ${r.borradas} filas borradas, ${r.devueltas} devueltas, ${r.repuestas} repuestas`);
    }
  }
})();
