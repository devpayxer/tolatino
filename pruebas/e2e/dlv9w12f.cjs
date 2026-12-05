// 5 dic (9w-12f; LAUNCH «Ganancias del fijo cuenta entregas, no dinero» y «Ganaste del independiente») · Dos pantallas de la app del Repartidor de punta a punta, en un
// teléfono de verdad (Chromium, 390 × 844) y en computadora (1440 × 900), contra el servidor servido:
//  (1) Ganancias del FIJO enseña lo ACORDADO que suma el servidor con lo vigente EN EL MOMENTO de cada entrega: una entrega antes de cualquier acuerdo (sin acordado),
//      otra con $6.50 y otra con $8.00 (el acuerdo cambió: lo ya entregado no se reescribe). La cuenta se compara con la base por otro camino. No es un pago hecho.
//  (2) El viaje del independiente en Ganancias trae su reclamo (clawback) del libro; lo que ganó por el viaje no cambia en su fila. («Ganaste» al entregar
//      con lo asentado lo prueba dlv9w8, paso 2f: aquí no se vuelve a probar.)
//  (3) El link de la otra persona: «Llamar» solo donde el servidor deja llamar (el de quien recibe sí; el de «Compartir», no). Revisión de Opus.
// ES y EN. Lo que se prepara pasa por los archivos REALES (pruebas/lib/envios-prueba.cjs › prepararGuardado); al terminar, pase lo que pase, cerrar() deja la base como estaba.
// Uso: PRUEBAS_URL=http://localhost:3340 … node pruebas/e2e/dlv9w12f.cjs   (CAP9W12F=carpeta para las capturas; por defecto <salida>/cap/9w12f/)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { encender } = require('../lib/repartidor-dinero.cjs');
const OUT = process.env.CAP9W12F || path.join(ENT.S, 'cap', '9w12f'); fs.mkdirSync(OUT, { recursive: true });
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
// ¿El texto muestra ESE monto? ($6 no es parte de $6.50, y $1 no es parte de $14.25.)
const dice = (t, c) => new RegExp('(?<![\\d.,])' + usd(c).replace(/[$.]/g, '\\$&') + '(?![\\d]|\\.\\d)').test(t);
// La verdad de la base, con consultas APARTE de las del servidor: el saldo del libro (suma de sus asientos), lo guardado y lo disponible.
const libro = (u) => Number(sql(`select coalesce(sum(amount_cents), 0) from driver_ledger where user_id = '${u}'`));
const guardado = (u) => Number(sql(`select coalesce((select balance_cents from driver_balances where user_id = '${u}'), 0)`));
const disponible = (u) => Number(sql(`select driver_disponible('${u}')`));
const retenido = (u) => Number(sql(`select driver_retenido('${u}')`));
const ganado = (u, desde) => Number(sql(`select coalesce(sum(amount_cents), 0) from driver_ledger where user_id = '${u}' and kind in ('delivery_pay', 'return_pay', 'cancel_pay', 'tip')
  and (created_at at time zone 'America/New_York')::date >= ${desde}`));
const HOY = `(now() at time zone 'America/New_York')::date`, LUNES = `date_trunc('week', now() at time zone 'America/New_York')::date`;

(async () => {
  let X = null, br = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { E, D, v1, suelta, atrasar, retener, uIndep, uFijo, uOtroRep, pide, admin, NEG, nuevo, tramos, lugar, P, publicar, abrir, recorrer } = X;
    const persona = { userId: pide }, negocio = { userId: pide, negocio: NEG };
    const TE = cargar('apps/web/lib/repartidor-terminos.ts', { './db': X.B });
    await encender(v1);   // repartidor.dinero y repartidor.cobrar_ahora (los devuelve el deshacer)
    // Las cuentas de pagos de Inés y Omar: listas, con banco de prueba y tarjeta de débito (cobrar al momento).
    await suelta(`update driver_stripe_accounts set bank_last4 = '6789', instant_enabled = true where user_id = any($1::uuid[])`, [[uIndep, uOtroRep]]);
    await publicar();
    const dev = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' };
    br = await chromium.launch();
    const ctx = async (extra = {}) => { const c = await br.newContext({ ...dev, ...extra }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|net::|the server responded|geolocation/i.test(x.text())) err.push('console ' + x.text()); }); return [c, p]; };
    const visible = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const boton = (p, t) => p.getByRole('button', { name: t, exact: true }).first();
    const cuerpo = (p) => p.locator('body').innerText();
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    // Un viaje ya entregado por `rep`, con lo capturado (pago del repartidor y propina) y asentado en su libro por la función REAL (asentarEntrega, 9w-2).
    let nTr = 0;
    const viaje = async (rep, uRep, pago, propina = 0, hace = '0 days') => {
      const f = await X.foto(pide);
      const s = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: f, miLugar: lugar(P.sur, `${300 + (nTr++)} S Church St`), valorCents: 4000 });
      const [s1] = await tramos(s.id); await abrir(s.id, s1.id);
      const pasos = await recorrer(s1.id, rep, uRep); if (pasos[pasos.length - 1] !== 'delivered') throw new Error('el viaje no llegó a «delivered»: ' + pasos.join(' → '));
      await atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid, driver_cents = $3, platform_cents = amount_cents - $3 where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [s1.id, uRep, pago]);
      if (propina) await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, pi, held_at, captured_at, driver_user, simulated)
        select l.id, 'tip', l.city_id, l.operation_id, s.requested_by, $2::int, $2::int, 0, 'leg-' || l.id, 'captured', 'prueba-tip-' || l.id, 'pi_sim_tip_' || l.id, now(), now(), $3::uuid, true
          from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = $1::bigint`, [s1.id, propina, uRep]);
      const n = await X.RD.asentarEntrega(s1.id); if (n !== (propina ? 2 : 1)) throw new Error(`asentarEntrega dejó ${n} asientos`);
      if (hace !== '0 days') await atrasar(`update driver_ledger set created_at = now() - $2::interval where leg_id = $1::bigint`, [s1.id, hace]);
      return s1.id;
    };

    // Una entrega del negocio que lleva el fijo (Envío del negocio), de punta a punta con las funciones reales.
    const entrega = async () => {
      const s = await nuevo(negocio, { tipo: 'deliver', paga: 'business' }); const [s1] = await tramos(s.id); await abrir(s.id, s1.id);
      const pasos = await recorrer(s1.id, X.fijo, uFijo); if (pasos[pasos.length - 1] !== 'delivered') throw new Error('la entrega del fijo no llegó a «delivered»: ' + pasos.join(' → '));
      await publicar(); await esp(1300); return s1.id;
    };
    const acordar = async (pagoCents, periodo) => {
      const p = await TE.proponerTerminos(NEG, pide, X.fijo, { turno: 'Lunes a viernes 5–10 PM', pagoCents, periodo }); if (!p.ok) throw new Error('proponer: ' + JSON.stringify(p));
      await publicar(); const id = sql(`select id from driver_terms where driver_id = ${X.fijo} and accepted_at is null and rejected_at is null and ended_at is null`);
      const r = await TE.responderTerminos(uFijo, id, true); if (!r.ok) throw new Error('aceptar: ' + JSON.stringify(r));
      await publicar(); await esp(1300);
    };

    // ───────────── 1 · El fijo: lo acordado al momento de cada entrega ─────────────
    console.log('\n1. Fito (fijo): una entrega sin acuerdo, otra con $6.50 y otra con $8.00');
    const [cF, pF] = await ctx(); await entrar(pF, await tel10(uFijo));
    await pF.goto(B + '/repartidor?t=ganancias'); ok(await visible(pF, 'ENTREGAS HOY'), 'sin ningún acuerdo vigente solo se cuentan las entregas (no se inventa dinero)');
    ok(!/ACORDADO/.test(await cuerpo(pF)), 'sin acuerdo: ni «Acordado» ni una cifra de dinero');
    await entrega();
    await acordar(650, 'weekly'); await entrega();
    await acordar(800, 'biweekly'); await entrega();
    // La verdad de la base, con otra consulta (el cruce de cada entrega con lo vigente en SU momento) y con las cifras que se esperan a mano: 0 + 650 + 800.
    const verdad = Number(sql(`select coalesce(sum(t.pay_per_delivery_cents), 0) from delivery_legs l join driver_terms t on t.driver_id = l.driver_id and t.accepted_at <= l.delivered_at and (t.ended_at is null or t.ended_at > l.delivered_at) where l.driver_id = ${X.fijo} and l.status = 'delivered'`));
    const sin = Number(sql(`select count(*) from delivery_legs l where l.driver_id = ${X.fijo} and l.status = 'delivered' and not exists (select 1 from driver_terms t where t.driver_id = l.driver_id and t.accepted_at <= l.delivered_at and (t.ended_at is null or t.ended_at > l.delivered_at))`));
    ok(verdad === 1450 && sin === 1, 'la base: lo acordado al momento de cada entrega suma $14.50 y una entrega no tenía acuerdo');
    ok(sql(`select count(*) from driver_terms where driver_id = ${X.fijo} and ended_at is not null`) === '1', 'la base: el primer acuerdo terminó cuando se aceptó el segundo');
    await pF.goto(B + '/repartidor?t=ganancias'); ok(await visible(pF, 'ACORDADO HOY'), 'Ganancias del fijo: «Acordado hoy»');
    const t1 = await cuerpo(pF);
    ok(dice(t1, 1450) && /3 entregas/.test(t1) && /1 sin acordado/.test(t1), 'dice lo acordado que suma el servidor ($14.50), las 3 entregas y la que no tenía acuerdo');
    ok(/ACORDADO ESTA SEMANA/.test(t1) && !dice(t1, 2400) && !dice(t1, 1950), 'no multiplica 3 entregas por lo vigente hoy ($24.00) ni por el primer acuerdo ($19.50): cada entrega vale lo de su momento');
    ok(/no un pago hecho/.test(t1) && t1.includes('TE PAGA EL NEGOCIO') && !/SALDO|DISPONIBLE|Cobrar ahora/.test(t1), 'se dice que lo paga el negocio, que no es un pago hecho, y no hay saldo ni «Cobrar ahora»');
    ok(/acordado \$8 por entrega/.test(t1) && /esta semana \$14\.50 \(1 sin acordado\)/.test(t1), 'por negocio: lo acordado hoy por entrega y lo de la semana');
    await shot(pF, '3a-fijo-acordado');
    await cF.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await pF.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pF, 'AGREED TODAY'), 'en inglés: «Agreed today»');
    const t1e = await cuerpo(pF); ok(/not a payment made/.test(t1e) && /1 with no agreement/.test(t1e) && /3 deliveries/.test(t1e), 'en inglés: no es un pago hecho, «with no agreement» y «3 deliveries»');
    await shot(pF, '3a-fijo-acordado-en');
    await cF.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
    // Computadora.
    const cFd = await br.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-US' }); const pFd = await cFd.newPage(); pFd.on('pageerror', (e) => err.push(e.message));
    await entrar(pFd, await tel10(uFijo)); await pFd.goto(B + '/repartidor?t=ganancias'); ok(await visible(pFd, 'ACORDADO HOY'), 'en computadora: «Acordado hoy»'); await shot(pFd, '3a-fijo-acordado-escritorio'); await cFd.close();
    await cF.close();

    // ───────────── 2 · El independiente: el reclamo en su viaje ─────────────
    console.log('\n2. Inés (independiente): «Ganaste» del viaje y su reclamo en Ganancias');
    const leg = await viaje(X.indep, uIndep, 500, 100, '0 days'); await publicar();
    const [cI, pI] = await ctx(); await entrar(pI, await tel10(uIndep));
    await pI.goto(B + '/repartidor?t=ganancias'); ok(await visible(pI, 'VIAJES'), 'Ganancias del independiente con su viaje');
    const t2 = await cuerpo(pI); ok(dice(t2, 500) && !/reclamo/.test(t2), 'el viaje dice lo que ganó ($5) y todavía no hay reclamo');
    await suelta(`insert into driver_ledger (user_id, kind, amount_cents, leg_id, created_by, note, idempotency_key) values ($1::uuid, 'clawback', -200, $2::bigint, $3::uuid, 'Prueba: entregó sin la bolsa completa', 'prueba-9w12f-reclamo')`, [uIndep, leg, admin]); await publicar();
    ok(sql(`select count(*) from driver_ledger where user_id = '${uIndep}' and kind = 'clawback' and leg_id = ${leg} and amount_cents = -200`) === '1', 'la base: el reclamo de $2 queda en el libro, de ese viaje');
    await pI.reload(); ok(await visible(pI, 'reclamo -$2'), 'el viaje dice «reclamo -$2» (lo trae el servidor del libro)');
    const t2b = await cuerpo(pI); ok(dice(t2b, 500) && dice(t2b, 100) && /Reclamo/.test(t2b), 'sigue diciendo lo que ganó ($5) y su propina; en Movimientos está el «Reclamo»');
    ok(/SALDO\s*\n\s*\$4\b/.test(t2b) && guardado(uIndep) === 400, 'el saldo es el del libro: 5 + 1 − 2 = $4');
    // La captura del teléfono enseña el viaje con su reclamo (la fila queda abajo de la tarjeta del saldo y la gráfica).
    await pI.getByText('reclamo -$2').first().scrollIntoViewIfNeeded(); await shot(pI, '3a-viaje-con-reclamo');
    await cI.close();
    const cId = await br.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-US' }); const pId = await cId.newPage(); pId.on('pageerror', (e) => err.push(e.message));
    await entrar(pId, await tel10(uIndep)); await pId.goto(B + '/repartidor?t=ganancias'); ok(await visible(pId, 'reclamo -$2'), 'en computadora: el reclamo del viaje'); await shot(pId, '3a-viaje-con-reclamo-escritorio'); await cId.close();

    // ───────────── 3 · El link de la otra persona: «Llamar» solo donde el servidor lo deja (revisión de Opus) ─────────────
    // El de «Compartir» (role 'follow') no llama: el servidor lo rechaza (llamada_intentar_link), así que la pantalla tampoco dibuja el botón.
    console.log('\n3. El link: «Llamar» en el de quien recibe, no en el de «Compartir»');
    await suelta(`insert into feature_flags (key, enabled) values ('reparto.llamada_oculta', false) on conflict (key) do nothing`);
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.llamada_oculta'`);
    const fM = await X.foto(pide);
    const sM = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: fM, miLugar: lugar(P.sur, '520 S Church St'), valorCents: 4000 });
    if (!sM.ok) throw new Error('el Mandao: ' + JSON.stringify(sM));
    const [tM] = await tramos(sM.id); await abrir(sM.id, tM.id);
    const ac = await X.asignar(tM.id, X.indep); if (!ac.ok) throw new Error('aceptar: ' + JSON.stringify(ac));
    const lkC = await X.E.nuevoLink({ userId: pide }, sM.numero, 'counterpart'), lkF = await X.E.nuevoLink({ userId: pide }, sM.numero, 'follow');
    if (!lkC.ok || !lkF.ok) throw new Error('los links: ' + JSON.stringify([lkC, lkF]));
    await publicar();
    ok(sql(`select status from delivery_legs where id = ${tM.id}`) === 'accepted', 'la base: el tramo está aceptado (activo: se puede llamar)');
    const [cC, pC] = await ctx(); await pC.goto(B + lkC.ruta); ok(await visible(pC, 'va a recogerlo'), 'el link de quien recibe: el repartidor va a recogerlo');
    ok(await espera(() => boton(pC, 'Llamar').count(), 1) === 1, 'el link de quien recibe tiene «Llamar»');
    const bx = await boton(pC, 'Llamar').boundingBox(); ok(!!bx && bx.width >= 44 && bx.height >= 44, `«Llamar» mide 44 × 44 o más (${bx ? `${Math.round(bx.width)} × ${Math.round(bx.height)}` : 'sin caja'})`);
    await shot(pC, '3c-link-con-llamar'); await cC.close();
    const [cS, pS] = await ctx(); await pS.goto(B + lkF.ruta); ok(await visible(pS, 'va a recogerlo'), 'el link de «Compartir» sigue el mismo envío');
    ok(await boton(pS, 'Llamar').count() === 0, 'el link de «Compartir» NO tiene «Llamar» (el servidor no lo deja llamar)');
    await shot(pS, '3c-link-compartir-sin-llamar'); await cS.close();

    ok(err.length === 0, 'sin errores de la página' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
    console.log('\n✓ dlv9w12f: lo acordado del fijo al momento de cada entrega y el reclamo del viaje del independiente');
  } catch (x) { console.error('✗', x.message); process.exitCode = 1; }
  finally {
    if (br) await br.close().catch(() => {});
    if (X) {
      const r = await X.cerrar().catch((e) => { console.error('✗', e.message); process.exitCode = 1; return null; });
      if (r) console.log(`  ✓ la base quedó como estaba: ${r.borradas} filas de la prueba borradas, ${r.devueltas} devueltas a su valor, ${r.repuestas} repuestas; todas las tablas iguales a la foto`);
    }
  }
})();
