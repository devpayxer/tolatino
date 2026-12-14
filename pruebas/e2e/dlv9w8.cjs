// 4 dic (9w-8; plan repartidor-envios-mandao.md §6.1 y §8) · Ganancias y Cuenta de la app del Repartidor de punta a punta, en un teléfono de verdad (Chromium, 390 × 844,
// dos de densidad) contra el servidor servido. El saldo en pantalla sale del LIBRO (driver_ledger → driver_balances): en cada escenario se compara con la base,
// con una consulta aparte que NO es la del servidor. Escenarios del saldo: (1) sin viajes · (2) con viajes y un pago en tránsito («Cobrar ahora») · (3) con un
// pago fallido (el dinero vuelve al saldo; lo del pago fallido queda en espera). Además: «Cobrar ahora» (la vista previa no escribe nada, el cargo es el de la base,
// dos toques son un solo pago, el mínimo), movimientos con «Ver más», lo del repartidor fijo (por negocio, lo acordado, invitación con términos que acepta y
// rechaza, la invitación con el código antes de entrar al equipo), Documentos (aprobado, por vencer, rechazado), Cobros (conectar con el simulador, en pausa) y
// «Entregado» con el asiento del libro (9w-8 conecta asentarEntrega: «Ganaste» solo con lo capturado; sin captura, «Por confirmar»), y (7b) lo capturado que llega al
// libro aunque Stripe no conteste o rechace la propina (el barrido y su red). ES y EN.
// Lo que se prepara pasa por los archivos REALES de 9w-1…9w-5 (pruebas/lib/envios-prueba.cjs › prepararGuardado: se publica lo que el servidor tiene que ver, sin
// DDL; al terminar, pase lo que pase, cerrar() deja la base como estaba: pruebas/lib/deshacer-base.cjs). Lo que la persona toca, por la pantalla.
// En un worktree exige su base (PRUEBAS_DB_CONT, la URL de su salida: pruebas/lib/base-explicita.cjs) y su servidor (PRUEBAS_URL).
// Uso: PRUEBAS_URL=http://localhost:3150 … node pruebas/e2e/dlv9w8.cjs   (CAP9W8=carpeta para las capturas; por defecto <salida>/cap/9w8/)
const ENT = require('../lib/entorno.cjs');
const { modosDelSandbox } = require('../lib/pasarela-mentira.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { quitarFotosDe } = require('../lib/almacen-quitar.cjs'); // 9w-12e · las fotos que la prueba sube a Garage salen al cerrar
const { cargar } = require('../lib/ts-servidor.cjs');
const { encender } = require('../lib/repartidor-dinero.cjs');
const OUT = process.env.CAP9W8 || path.join(ENT.S, 'cap', '9w8'); fs.mkdirSync(OUT, { recursive: true });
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

    // ───────────── 1 · Sin viajes (Omar) ─────────────
    console.log('\n1. Escenario «sin viajes»: el saldo es cero porque el libro está vacío');
    const [cO, pO] = await ctx(); await entrar(pO, await tel10(uOtroRep)); await pO.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pO, 'Todavía no hay viajes'), '3a · Ganancias sin viajes: «Todavía no hay viajes»');
    const t1 = await cuerpo(pO);
    ok(libro(uOtroRep) === 0 && guardado(uOtroRep) === 0, 'la base: su libro está vacío y su saldo guardado es 0');
    ok(/SALDO\s*\n\s*\$0\b/.test(t1) && /DISPONIBLE\s*\n\s*\$0\b/.test(t1), 'la pantalla: SALDO $0 y DISPONIBLE $0 (los del libro)');
    ok(await visible(pO, 'Sin movimientos todavía'), 'sin movimientos todavía');
    ok(await pO.getByRole('button', { name: 'Cobrar ahora', exact: true }).count() === 0, 'sin saldo disponible, no se ofrece «Cobrar ahora»');
    ok(t1.includes('Cada lunes te mandamos'), 'dice cuándo se paga: cada lunes');
    await shot(pO, '3a-sin-viajes');
    // El mínimo para cobrar ahora lo pone la base (el servidor solo pregunta): con $3 disponibles, no se puede y se dice.
    await suelta(`insert into driver_ledger (user_id, kind, amount_cents, created_by, note, idempotency_key) values ($1::uuid, 'adjustment', 300, $2::uuid, 'Prueba: saldo chico', 'prueba-9w8-chico')`, [uOtroRep, admin]); await publicar();
    await pO.reload();
    ok(await visible(pO, 'Para cobrar ahora hace falta tener disponible al menos $5'), '«Cobrar ahora» con $3: dice el mínimo que pone la base ($5)');
    ok(await pO.getByRole('button', { name: 'Cobrar ahora', exact: true }).count() === 0 && guardado(uOtroRep) === 300 && /SALDO\s*\n\s*\$3\b/.test(await cuerpo(pO)), 'con $3 no hay botón y el saldo ($3) es el del libro');
    await shot(pO, '3a-minimo');
    ok(sql(`select count(*) from driver_payouts where user_id = '${uOtroRep}'`) === '0', 'preguntar si puede cobrar no deja ningún pago en la base');
    await cO.close();

    // ───────────── 2 · Con viajes (Inés) ─────────────
    console.log('\n2. Escenario «con viajes»: lo asentado en el libro, hoy, semana y por día');
    await viaje(X.indep, uIndep, 375, 100, '0 days'); await viaje(X.indep, uIndep, 500, 0, '2 days'); await viaje(X.indep, uIndep, 450, 0, '3 days'); await publicar();
    const saldoI = libro(uIndep);
    ok(saldoI === 375 + 100 + 500 + 450 && guardado(uIndep) === saldoI, `la base: el libro de Inés suma ${usd(saldoI)} y es lo guardado`);
    const [cI, pI] = await ctx(); await entrar(pI, await tel10(uIndep)); await pI.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pI, 'Ganancias') && await visible(pI, 'ÚLTIMOS 7 DÍAS'), '3a · Ganancias con viajes');
    const t2 = await cuerpo(pI);
    ok(new RegExp(`SALDO\\s*\\n\\s*\\${usd(saldoI)}(?!\\d)`).test(t2) && new RegExp(`DISPONIBLE\\s*\\n\\s*\\${usd(disponible(uIndep))}(?!\\d)`).test(t2) && disponible(uIndep) === saldoI, `la pantalla: SALDO y DISPONIBLE son ${usd(saldoI)} (el libro)`);
    const hoyC = ganado(uIndep, HOY), semC = ganado(uIndep, LUNES);
    ok(dice(t2, hoyC) && new RegExp(`HOY\\s*\\n\\s*\\${usd(hoyC)}`).test(t2), `HOY dice ${usd(hoyC)} (lo asentado hoy: entrega y propina)`);
    ok(new RegExp(`ESTA SEMANA\\s*\\n\\s*\\${usd(semC)}`).test(t2), `ESTA SEMANA dice ${usd(semC)} (desde el lunes, por la hora de su ciudad)`);
    ok(/VIAJES · 3/.test(t2) && t2.includes('$3.75') && t2.includes('$5') && t2.includes('$4.50') && t2.includes('propina $1'), 'VIAJES: sus tres viajes con lo que ganó por cada uno (y la propina)');
    ok(t2.includes('MOVIMIENTOS') && t2.includes('Entrega') && t2.includes('Propina') && t2.includes('Ver todos'), 'MOVIMIENTOS: entrega y propina, con «Ver todos»');
    ok(await boton(pI, 'Cobrar ahora').isVisible(), '«Cobrar ahora» se ofrece (hay disponible y la cuenta lo admite)');
    await shot(pI, '3a-con-viajes');
    // El cliente no puede cambiar lo que ve: nada en la página trae el saldo en un campo editable.
    ok(await pI.locator('input:not([type=file])').count() === 0, 'la pantalla no tiene campos de dinero: nada que editar');

    // ───────────── 3 · «Cobrar ahora» ─────────────
    console.log('\n3. «Cobrar ahora»: el cargo lo pone la base; dos toques son un solo pago');
    await boton(pI, 'Cobrar ahora').click();
    ok(await visible(pI, 'RECIBES'), 'abre la pantalla de confirmación con el cargo ANTES de confirmar');
    const t3 = await cuerpo(pI);
    const cargo = 100, recibe = saldoI - cargo;   // $14.25 (≤ $50): cargo fijo de la tarifa (100 desde BJ, 0317); recibe lo disponible menos el cargo
    ok(dice(t3, recibe) && dice(t3, cargo) && dice(t3, saldoI) && t3.includes('•••• 6789') && t3.includes('En minutos'), `dice: recibes ${usd(recibe)}, cargo ${usd(cargo)}, sale de tu saldo ${usd(saldoI)}, cuenta •••• 6789`);
    ok(sql(`select count(*) from driver_payouts where user_id = '${uIndep}'`) === '0' && libro(uIndep) === saldoI, 'ver el cargo no escribe nada: ningún pago y el libro igual');
    await shot(pI, 'cobrar-ahora');
    // El cargo que se vio solo se compara: si la base pone otro (la tarifa cambió entre la vista y el toque), no se cobra y se dice (revisión de Opus, A1).
    const otroCargo = await X.RD.cobrarAhora(uIndep, recibe, 'prueba-cargo-visto-1', cargo - 1);
    ok(!otroCargo.ok && /cargo cambió/.test(otroCargo.msg.es) && /fee changed/.test(otroCargo.msg.en) && (await v1(`select count(*)::int as n from driver_payouts where user_id = $1`, [uIndep])).n === 0, 'con otro cargo del que se vio: no se cobra y dice «El cargo cambió» (ES/EN); ningún pago escrito');
    ok((await v1(`select (driver_cobro_ahora($1)).monto as m, (driver_cobro_ahora($1)).cargo as c`, [uIndep])).m === recibe && libro(uIndep) === saldoI, 'driver_cobro_ahora (solo lectura) da el mismo monto y cargo que la pantalla, sin escribir');
    const conf = boton(pI, `Cobrar ${usd(recibe)} ahora`);
    ok(await conf.isVisible(), `el botón dice lo que recibes: «Cobrar ${usd(recibe)} ahora»`);
    await conf.dblclick({ delay: 20 }).catch(() => undefined);
    ok(await visible(pI, 'EN CAMINO A TU BANCO', 60), '3a · después de pedirlo: «En camino a tu banco»');
    ok(sql(`select count(*) from driver_payouts where user_id = '${uIndep}' and kind = 'instant'`) === '1', 'la base: UN solo pago (dos toques seguidos, un pago)');
    const po = sql(`select id || '|' || amount_cents || '|' || fee_cents || '|' || status from driver_payouts where user_id = '${uIndep}'`).split('|');
    ok(Number(po[1]) === recibe && Number(po[2]) === cargo && ['created', 'in_transit'].includes(po[3]), `el pago: ${usd(Number(po[1]))} con cargo ${usd(Number(po[2]))} (lo puso la base), ${po[3]}`);
    const t3b = await cuerpo(pI);
    ok(libro(uIndep) === 0 && guardado(uIndep) === 0 && new RegExp('SALDO\\s*\\n\\s*\\$0(?!\\.)').test(t3b) && dice(t3b, recibe), `con el pago en tránsito: SALDO $0 (el libro bajó ${usd(saldoI)}) y la fila «en camino» dice ${usd(recibe)}`);
    ok(sql(`select count(*) from driver_libro_cuadra() where user_id = '${uIndep}'`) === '0', 'la base: el saldo guardado cuadra con el libro');
    ok(!(await boton(pI, 'Cobrar ahora').isVisible().catch(() => false)), 'sin saldo disponible, ya no se ofrece cobrar otra vez');
    await shot(pI, '3a-en-transito');
    await publicar();

    // ───────────── 4 · Pago fallido ─────────────
    console.log('\n4. Escenario «pago fallido»: el dinero vuelve al saldo; lo del pago fallido queda en espera');
    await suelta(`update driver_payouts set transfer_id = coalesce(transfer_id, 'tr_prueba9w8'), payout_id = coalesce(payout_id, 'po_prueba9w8'), status = case when status = 'created' then 'in_transit' else status end where id = $1::bigint`, [po[0]]);
    await suelta(`update driver_payouts set status = 'failed', failure_code = 'account_closed' where id = $1::bigint`, [po[0]]); await publicar();
    ok(libro(uIndep) === saldoI && guardado(uIndep) === saldoI, `la base: el pago fallido devuelve ${usd(saldoI)} al libro (payout_failed)`);
    const ret = retenido(uIndep), disp = disponible(uIndep);
    ok(ret === recibe && disp === saldoI - recibe, `la base: lo del pago fallido (${usd(ret)}) queda en espera: disponible ${usd(disp)}`);
    await pI.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pI, `Tu pago de ${usd(recibe)} no llegó a tu banco.`), '3a · «Tu pago de $13.75 no llegó a tu banco. El dinero volvió a tu saldo.»');
    const t4 = await cuerpo(pI);
    ok(new RegExp(`SALDO\\s*\\n\\s*\\${usd(saldoI)}(?!\\d)`).test(t4) && new RegExp(`DISPONIBLE\\s*\\n\\s*\\${usd(disp)}(?!\\d)`).test(t4) && dice(t4, ret), `la pantalla: SALDO ${usd(saldoI)}, DISPONIBLE ${usd(disp)} y ${usd(ret)} en espera (todo del libro)`);
    ok(!t4.includes('EN CAMINO A TU BANCO'), 'el pago fallido ya no sale «en camino»');
    ok(t4.includes('Pago devuelto a tu saldo') && t4.includes('Cargo de cobrar ahora'), 'MOVIMIENTOS cuenta lo que pasó: el pago, su cargo y la vuelta');
    await shot(pI, '3a-pago-fallido');
    await boton(pI, 'Revisar').click(); ok(await visible(pI, 'Cobros') && pI.url().includes('c=cobros'), 'el aviso lleva a Cuenta › Cobros');
    await pI.goBack().catch(() => undefined);

    // ───────────── 5 · Movimientos con «Ver más» ─────────────
    console.log('\n5. Movimientos: todos, de 30 en 30, con su cursor');
    for (let i = 0; i < 32; i++) await suelta(`insert into driver_ledger (user_id, kind, amount_cents, created_by, note, idempotency_key) values ($1::uuid, 'adjustment', 1, $2::uuid, 'Prueba: movimiento', $3)`, [uIndep, admin, `prueba-9w8-mov-${i}`]);
    await publicar();
    await pI.goto(B + '/repartidor?t=ganancias&c=movs'); ok(await visible(pI, 'Movimientos'), '3a · Movimientos');
    const cuenta = async (t) => ((await cuerpo(pI)).match(new RegExp(t, 'g')) ?? []).length;
    ok(await cuenta("Ajuste de To'Latino") === 30 && await visible(pI, 'Ver más'), 'la primera página trae 30 y ofrece «Ver más»');
    await shot(pI, 'movimientos');
    await boton(pI, 'Ver más').click(); await esp(1500);
    ok(await espera(() => cuenta("Ajuste de To'Latino"), 32) === 32 && !(await boton(pI, 'Ver más').isVisible().catch(() => false)), '«Ver más» trae los otros 2 de ajustes (y el resto) y ya no hay más: sin repetir ni saltar');
    ok(guardado(uIndep) === libro(uIndep), 'el saldo guardado sigue siendo la suma del libro');

    // ───────────── 6 · Cuenta de Inés: Documentos y Cobros ─────────────
    console.log('\n6. Cuenta: documentos, cobros y los ajustes de siempre');
    await pI.goto(B + '/repartidor?t=perfil'); ok(await visible(pI, 'Dónde trabajo'), '3b · Cuenta');
    const t6 = await cuerpo(pI);
    ok(t6.includes('Documentos') && t6.includes('Cobros') && t6.includes('Idioma y cuenta') && t6.includes('Reportar un problema de la app') && t6.includes('Ir a To’Latino'), 'Cuenta: dónde trabajo, documentos, cobros y los ajustes (idioma y cuenta, reportar, ir a To’Latino)');
    await shot(pI, '3b-cuenta');
    await pI.getByText('Documentos').first().click(); ok(await visible(pI, 'Licencia de conducir'), 'Documentos: licencia, seguro y registro');
    const t6d = await cuerpo(pI);
    ok((t6d.match(/APROBADO/g) ?? []).length === 3 && t6d.includes('AL DÍA') && /Vence el/.test(t6d), 'Documentos: tres aprobados con su vencimiento y los antecedentes al día');
    ok(!/license|object_key|privado\//i.test(t6d), 'Documentos: ni la llave del archivo ni nada interno');
    await shot(pI, '3b-documentos');
    // Los papeles de OTRA persona (Omar): uno por vencer y uno rechazado (los de Inés no se tocan: sin papeles vigentes no se le ofrecería nada).
    await atrasar(`update driver_documents set expires_on = current_date + 10 where user_id = $1::uuid and kind = 'insurance' and status = 'approved'`, [uOtroRep]);
    await atrasar(`update driver_documents set status = 'rejected', reject_code = 'ilegible', reviewed_by = $2::uuid, reviewed_at = now() where user_id = $1::uuid and kind = 'registration' and status = 'approved'`, [uOtroRep, admin]); await publicar();
    const [cO2, pO2] = await ctx(); await entrar(pO2, await tel10(uOtroRep)); await pO2.goto(B + '/repartidor?t=perfil&c=docs');
    ok(await visible(pO2, 'Licencia de conducir'), 'Documentos de Omar');
    const t6e = await cuerpo(pO2);
    ok(t6e.includes('POR VENCER') && /en 10 días/.test(t6e) && t6e.includes('RECHAZADO') && t6e.includes('No se lee bien. Toma la foto con buena luz'), 'Documentos: uno por vencer (en 10 días) y uno rechazado con su motivo');
    await shot(pO2, '3b-documentos-aviso');
    await pO2.goto(B + '/repartidor?t=perfil'); ok(await visible(pO2, 'REVISAR'), 'Cuenta marca «Revisar» en Documentos'); await cO2.close();
    await pI.goto(B + '/repartidor?t=perfil&c=cobros'); ok(await visible(pI, 'PAGO DEL LUNES'), 'Cobros');
    const t6c = await cuerpo(pI);
    ok(t6c.includes('•••• 6789') && /CUENTA\s*\n\s*Lista/.test(t6c) && /COBRAR AHORA\s*\n\s*Disponible/.test(t6c) && t6c.includes('Solo tú ves tu saldo'), 'Cobros: cuenta lista, banco •••• 6789 y cobrar al momento disponible');
    await shot(pI, '3b-cobros');
    await suelta(`update driver_stripe_accounts set payouts_paused = true, paused_reason = 'Prueba', paused_by = $2::uuid, paused_at = now() where user_id = $1::uuid`, [uIndep, admin]); await publicar();
    await pI.reload(); ok(await visible(pI, 'Tus pagos están en pausa'), 'Cobros: con los pagos en pausa lo dice');
    await pI.goto(B + '/repartidor?t=ganancias'); ok(await visible(pI, 'Tus pagos están en pausa'), 'Ganancias: «Cobrar ahora» con los pagos en pausa dice por qué (lo dice la base)');
    ok(!(await boton(pI, 'Cobrar ahora').isVisible().catch(() => false)), 'en pausa no se ofrece cobrar');
    await shot(pI, '3a-en-pausa');
    await suelta(`update driver_stripe_accounts set payouts_paused = false, paused_reason = null, paused_by = null, paused_at = null where user_id = $1::uuid`, [uIndep]); await publicar();

    // ───────────── 7 · «Entregado» con el asiento del libro (asentarEntrega, 9w-8) ─────────────
    console.log('\n7. «Entregado»: el libro asienta lo capturado; sin captura, «Por confirmar»');
    await D.conectar(uIndep, true); await publicar();
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '310 S Church St') });
    // Retenido en el simulador (como al pedir el Mandao), con lo del repartidor en $4.25 (otro monto que la cotización: «Ganaste» es lo asentado).
    const [m1] = await tramos(m.id); await E.cotizarTramos(m.id); await retener(m1.id, { pagoCents: 425 }); await D.buscarRepartidor(m1.id); await publicar();
    await pI.goto(B + '/repartidor'); ok(await visible(pI, 'Quedan', 60), 'la oferta llega');
    await boton(pI, 'Aceptar').click(); ok(await visible(pI, 'Llegué al lugar'), 'aceptada');
    // 9w-12i1 · La geocerca (0290): la app manda su punto justo antes de «Llegué al lugar» y «Llegué»; el teléfono está en el lugar de ESE paso.
    const alLugar = async (cual) => { const [la, ln] = sql(`select st_y(${cual}::geometry) || ',' || st_x(${cual}::geometry) from delivery_legs where id = ${m1.id}`).split(',').map(Number); await pI.context().setGeolocation({ latitude: la, longitude: ln }); };
    await alLugar('pickup');
    await boton(pI, 'Llegué al lugar').click(); ok(await espera(() => sql(`select status from delivery_legs where id = ${m1.id}`), 'at_pickup') === 'at_pickup', 'esperaba en la base «at_pickup»');
    await pI.getByRole('checkbox').first().click(); await pI.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
    ok(await espera(() => sql(`select count(*) from delivery_leg_proofs where leg_id = ${m1.id} and kind = 'recogida'`), '1') === '1', 'esperaba en la base «1»');
    const antes = libro(uIndep);
    await boton(pI, 'Recogí').click(); ok(await espera(() => sql(`select status from delivery_legs where id = ${m1.id}`), 'picked_up') === 'picked_up', 'esperaba en la base «picked_up»');
    // 9w-12c · Lo capturado: el cobro al «Recogí» (capturarAlRecoger), al repartidor que lo lleva, en el simulador de la pasarela.
    ok(await espera(() => sql(`select c.status || ' ' || c.driver_user || ' ' || i.status || ' ' || (i.captured_cents = c.amount_cents) from leg_charges c join sim_intents i on i.id = c.pi
      where c.leg_id = ${m1.id} and c.kind = 'leg' order by c.id desc limit 1`), `captured ${uIndep} succeeded true`) === `captured ${uIndep} succeeded true`,
      'al «Recogí» el viaje queda cobrado, a Inés, y el simulador lo capturó entero');
    await alLugar('dropoff');
    await boton(pI, 'Llegué').click(); ok(await espera(() => sql(`select status from delivery_legs where id = ${m1.id}`), 'at_dropoff') === 'at_dropoff', 'esperaba en la base «at_dropoff»');
    ok(libro(uIndep) === antes, 'antes de entregar el libro no tiene nada de este viaje (capturado no es asentado)');
    const k = sql(`select code from delivery_leg_codes where leg_id = ${m1.id}`);
    await pI.getByLabel('O EL CÓDIGO DEL CLIENTE · 4 NÚMEROS', { exact: true }).fill(k); await boton(pI, 'Entregado').click();
    ok(await visible(pI, 'Ganaste $4.25'), '2f · «Entregado»: «Ganaste $4.25» al momento (el libro lo asentó al entregar)');
    ok(libro(uIndep) === antes + 425 && sql(`select count(*) from driver_ledger where leg_id = ${m1.id} and kind = 'delivery_pay'`) === '1', 'la base: UN asiento delivery_pay de 4.25 (el que puso la base desde el cobro)');
    await pI.reload(); ok(await visible(pI, 'Ganaste $4.25'), 'recargar no asienta otra vez');
    ok(sql(`select count(*) from driver_ledger where leg_id = ${m1.id}`) === '1', 'la base: sigue siendo un solo asiento');
    await shot(pI, '2f-libro');
    await boton(pI, 'Seguir conectado').click(); await D.conectar(uIndep, false); await publicar();
    await cI.close();

    // ───────────── 7b · Lo capturado llega al libro aunque Stripe no conteste o rechace (revisión de Opus a 9w-8, B1) ─────────────
    // El código REAL de lib/repartidor-dinero.ts (asentarEntrega, el barrido capturasTramoAlLibro) contra esta base; de mentira solo Stripe (lo que contesta cada
    // captura, por pi), soltar una retención y la alerta (se anota aquí). Antes: el «no» de la propina se tiraba sin alerta, y la captura que el barrido
    // reintentaba y salía quedaba cobrada al cliente y fuera del libro del repartidor (el hueco ya estaba desde 9w-2).
    console.log('\n7b. La propina que Stripe no contestó, la que rechazó, y la red del barrido');
    // En línea otra vez y con su punto (el 7 la desconectó y desconectarse borra el punto): solo así el despacho le da los tramos.
    await D.conectar(uIndep, true); if (!(await D.miPunto(uIndep, P.sur)).ok) throw new Error('el punto de Inés'); await publicar();
    const STRIPE = {}, ALERTAS = [], CERRADAS = [];
    const RDp = cargar('apps/web/lib/repartidor-dinero.ts', { './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set() }, './pagos/verificacion': {},
      './pagos/pasarela': { pasarela: { modo: () => 'simulador', ...modosDelSandbox(), capturarPlataforma: async (pi) => (STRIPE[pi] ?? []).shift() ?? { ok: true }, simPayoutsRepartidorQueLlegan: async () => [] } },
      './cobros': { capturaSinRespuesta: (r) => !!r && !r.ok && r.codigo === 'red', soltarSuelta: async () => ({ e: 'liberada' }) },
      // 9w-12 · alertarAsiento usa alertarOReabrir (la que se cerró sola se reabre si vuelve a fallar): aquí, la misma anotación.
      './dinero-alertas': { alertar: async (k, sj, x) => { ALERTAS.push({ k, sj, x }); return true; }, alertarOReabrir: async (k, sj, x) => { ALERTAS.push({ k, sj, x }); return true; },
        alertarOtroMonto: async () => {}, cerrarAlertaSola: async (k, sj) => { CERRADAS.push(sj); return true; } } });
    const entregado = async (pago) => {
      const f = await X.foto(pide);
      const e = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: f, miLugar: lugar(P.sur, `${400 + (nTr++)} S Church St`), valorCents: 4000 });
      const [e1] = await tramos(e.id); await abrir(e.id, e1.id);
      const pasos = await recorrer(e1.id, X.indep, uIndep); if (pasos[pasos.length - 1] !== 'delivered') throw new Error('el viaje no llegó a «delivered»: ' + pasos.join(' → '));
      await atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid, driver_cents = $3, platform_cents = amount_cents - $3 where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [e1.id, uIndep, pago]);
      return e1.id;
    };
    const propinaDe = async (leg, cents, estado) => (await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, pi, held_at, captured_at, driver_user, simulated)
        select l.id, 'tip', l.city_id, l.operation_id, s.requested_by, $2::int, $2::int, 0, 'leg-' || l.id, $3::text, 'prueba-b1-tip-' || l.id, 'pi_sim_b1_' || l.id, now(),
               case when $3::text = 'captured' then now() end, case when $3::text = 'captured' then $4::uuid end, true
          from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = $1::bigint returning id::text as id, pi`, [leg, cents, estado, uIndep])).rows[0];
    const asientos = async (leg) => (await v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as s, coalesce(sum(amount_cents) filter (where kind = 'tip'), 0)::int as tip from driver_ledger where leg_id = $1::bigint`, [leg]));
    const cobroDe = async (id) => v1(`select status as st, coalesce(failure_code, '') as fc from leg_charges where id = $1::bigint`, [id]);
    const saldoI0 = (await v1(`select coalesce((select balance_cents from driver_balances where user_id = $1), 0)::int as b`, [uIndep])).b;
    const barrer = async () => { try { await RDp.capturasTramoAlLibro(); return ''; } catch (x) { return String(x.message); } };

    // (A) Stripe no contesta la captura de la propina al «Entregado»: se asienta el viaje, la propina queda retenida para el barrido, sin alerta todavía.
    const legA = await entregado(400), tipA = await propinaDe(legA, 150, 'held');
    STRIPE[tipA.pi] = [{ ok: false, codigo: 'red' }];
    ok(await RDp.asentarEntrega(legA) === 1 && (await asientos(legA)).s === 400, 'A · Stripe no contesta la propina: «Entregado» asienta el viaje ($4) y nada más');
    const qA = await cobroDe(tipA.id);
    ok(qA.st === 'held' && /^cobrar:/.test(qA.fc) && !ALERTAS.length, `A · la propina sigue retenida («${qA.fc}») para el barrido, sin alerta (puede haber salido)`);
    await atrasar(`update leg_charges set updated_at = now() - interval '2 minutes' where id = $1::bigint`, [tipA.id]);
    const eA = await barrer();
    const aA = await asientos(legA), qA2 = await cobroDe(tipA.id);
    ok(!eA && qA2.st === 'captured' && aA.tip === 150 && aA.s === 550, `A · el barrido la reintenta, sale y la ASIENTA: propina $1.50 en el libro (antes quedaba cobrada y fuera del libro)${eA ? ' · ' + eA : ''}`);
    // (B) Stripe RECHAZA la propina: no hay dinero que asentar, pero el equipo de dinero lo sabe (una alerta por cobro).
    const legB = await entregado(300), tipB = await propinaDe(legB, 200, 'held');
    STRIPE[tipB.pi] = [{ ok: false, codigo: 'canceled' }];
    ok(await RDp.asentarEntrega(legB) === 1 && (await asientos(legB)).tip === 0, 'B · Stripe rechaza la propina: «Entregado» asienta el viaje, la propina no');
    const aB = ALERTAS.filter((x) => x.sj === `cobro-tramo:${tipB.id}`);
    ok(aB.length === 1 && aB[0].k === 'gateway_review' && aB[0].x.detalle.es.includes(`tramo ${legB}`) && aB[0].x.detalle.en.includes(`leg ${legB}`) && (await cobroDe(tipB.id)).st === 'released',
      'B · deja UNA alerta de dinero (gateway_review, cobro-tramo:<cobro>, ES/EN) y la retención queda soltada');
    // (C) La red: lo capturado de un tramo entregado que no llegó al libro (un corte, el hueco de antes) se asienta solo, una vez, y cierra su alerta.
    const legC = await entregado(350); await propinaDe(legC, 100, 'captured');
    ok((await asientos(legC)).n === 0, 'C · un tramo entregado con lo capturado (viaje y propina) y SIN asientos');
    const eC = await barrer(), aC = await asientos(legC);
    ok(!eC && aC.n === 2 && aC.s === 450 && CERRADAS.includes(`asiento-tramo:${legC}`), `C · la red del barrido lo asienta (viaje $3.50 + propina $1) y cierra la alerta del tramo${eC ? ' · ' + eC : ''}`);
    const eC2 = await barrer();
    ok(!eC2 && (await asientos(legC)).n === 2, 'C · otra vuelta del barrido no asienta dos veces (la llave cargo:<cobro>)');
    const saldoI1 = (await v1(`select coalesce((select balance_cents from driver_balances where user_id = $1), 0)::int as b`, [uIndep])).b;
    ok(saldoI1 - saldoI0 === 550 + 300 + 450, `el saldo de Inés subió exactamente lo asentado (${usd(saldoI1 - saldoI0)}): lo guarda el libro`);
    // (E) 4 dic (revisión 3 de 9w-8, M1; antes del D, que deja a Inés con un tramo en curso) · «Entregado» se cortó antes de cobrar la propina: el viaje capturado sin asiento, la propina RETENIDA sin intento
    // (sin failure_code) y la alerta asiento-tramo:<tramo> abierta. La red asienta el viaje pero NO cierra la alerta (falta la propina); a los 5 minutos el
    // barrido cobra la propina, la asienta y entonces sí la cierra. Antes la red la cerraba con la propina sin cobrar y nadie más la veía.
    const legE = await entregado(250), tipE = await propinaDe(legE, 120, 'held');
    await RDp.alertarAsiento(legE, `asiento-tramo:${legE}`, 'el toque se cortó', 'the tap was cut');
    const eE = await barrer(), aE = await asientos(legE), qE = await cobroDe(tipE.id);
    ok(!eE && aE.n === 1 && aE.s === 250 && qE.st === 'held' && !CERRADAS.includes(`asiento-tramo:${legE}`),
      `E · la red asienta el viaje ($2.50) y NO cierra la alerta del tramo: la propina sigue retenida${eE ? ' · ' + eE : ''}`);
    // 9w-12 (LAUNCH 5907) · Los 5 minutos se miden sobre el tramo (l.status_at: cuándo se marcó «Entregado»), no sobre la propina.
    await atrasar(`update delivery_legs set status_at = now() - interval '6 minutes' where id = $1::bigint`, [legE]);
    const eE2 = await barrer(), aE2 = await asientos(legE), qE2 = await cobroDe(tipE.id);
    ok(!eE2 && qE2.st === 'captured' && aE2.n === 2 && aE2.tip === 120 && aE2.s === 370 && CERRADAS.includes(`asiento-tramo:${legE}`),
      `E · quieta 5 minutos, el barrido cobra la propina sin intento, la asienta ($1.20) y entonces cierra la alerta${eE2 ? ' · ' + eE2 : ''}`);
    const eE3 = await barrer();
    ok(!eE3 && (await asientos(legE)).n === 2, 'E · otra vuelta no cobra ni asienta dos veces');
    // (D) La red NO adelanta lo de un tramo en camino: lo capturado al «Recogí» espera a «Entregado».
    const fD = await X.foto(pide);
    const nD = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: fD, miLugar: lugar(P.sur, `${400 + (nTr++)} S Church St`), valorCents: 4000 });
    const [d1] = await tramos(nD.id); await abrir(nD.id, d1.id);
    const asg = await X.asignar(d1.id, X.indep); if (!asg.ok) throw new Error('asignar: ' + asg.msg.es);
    await X.enElLugar(uIndep, d1.id, 'pickup'); await E.moverTramo({ userId: uIndep, papel: 'driver' }, d1.id, 'at_pickup');
    await E.pruebaTramo(uIndep, d1.id, 'recogida', await X.foto(uIndep, { leg: d1.id }));
    const rD = await E.moverTramo({ userId: uIndep, papel: 'driver' }, d1.id, 'picked_up', { bolsa: { revisados: 3, total: 3 } }); if (!rD.ok) throw new Error('recogí: ' + rD.msg.es);
    await atrasar(`update leg_charges set status = 'captured', captured_at = now(), driver_user = $2::uuid, driver_cents = 500, platform_cents = amount_cents - 500 where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [d1.id, uIndep]);
    const eD2 = await barrer();
    ok(!eD2 && (await asientos(d1.id)).n === 0, 'D · lo capturado de un tramo en camino (recogido) no se asienta antes de «Entregado»');
    await D.conectar(uIndep, false); await publicar();

    // ───────────── 8 · El repartidor fijo (Fito): por negocio, lo acordado y la invitación con términos ─────────────
    console.log('\n8. Fito (fijo): por negocio, lo acordado y la invitación con términos');
    const [cF, pF] = await ctx(); await entrar(pF, await tel10(uFijo)); await pF.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pF, 'Ganancias'), '3a · Ganancias del fijo');
    const t8 = await cuerpo(pF);
    ok(!/SALDO|DISPONIBLE|Cobrar ahora|Cada lunes/.test(t8) && t8.includes('Tu negocio te paga directo') && t8.includes('ENTREGAS HOY'), 'el fijo no tiene saldo ni «Cobrar ahora»: le paga su negocio; aquí solo el registro');
    await shot(pF, '3a-fijo');
    const s = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });   // un Envío del negocio, que lleva su fijo
    const [s1] = await tramos(s.id); await abrir(s.id, s1.id); await recorrer(s1.id, X.fijo, uFijo); await publicar();
    const prop = await TE.proponerTerminos(NEG, pide, X.fijo, { turno: 'Lunes a viernes 5–10 PM', pagoCents: 650, periodo: 'weekly' }); ok(prop.ok, 'el negocio le propone términos (turno, $6.50 por entrega, cada semana)'); await publicar();
    await pF.goto(B + '/repartidor');
    ok(await visible(pF, 'Tu negocio te propuso lo acordado para repartir'), 'Inicio avisa que tiene una propuesta');
    await pF.goto(B + '/repartidor?t=perfil'); ok(await visible(pF, '1 PROPUESTA'), '3b · Cuenta marca «1 propuesta»');
    await pF.getByText('Dónde trabajo').first().click(); ok(await visible(pF, 'INVITACIONES CON TÉRMINOS'), '3b · Dónde trabajo: la invitación con términos');
    const t8b = await cuerpo(pF);
    ok(t8b.includes('Lunes a viernes 5–10 PM') && dice(t8b, 650) && t8b.includes('se paga cada semana'), 'la invitación dice el turno, lo que paga por entrega y cada cuánto');
    await shot(pF, '3b-invitacion');
    await boton(pF, 'Aceptar').click(); ok(await visible(pF, 'Aceptaste lo propuesto.'), 'aceptar');
    ok(await espera(() => sql(`select count(*) from driver_terms where driver_id = ${X.fijo} and accepted_at is not null and ended_at is null`), '1') === '1', 'la base: los términos quedan aceptados y vigentes');
    await pF.goto(B + '/repartidor?t=ganancias'); ok(await visible(pF, 'POR NEGOCIO'), 'Ganancias: por negocio');
    const t8c = await cuerpo(pF);
    ok(/1 entrega esta semana/.test(t8c) && t8c.includes('acordado $6.50 por entrega') && t8c.includes('TE PAGA EL NEGOCIO') && !/\$6\.50\s*\n/.test(t8c.replace(/acordado \$6\.50/g, '')), 'por negocio: su entrega de la semana y lo acordado por entrega, sin multiplicar ni inventar un total');
    await shot(pF, '3a-por-negocio');
    // Otra propuesta que rechaza.
    ok((await TE.proponerTerminos(NEG, pide, X.fijo, { turno: 'Sábados', pagoCents: 800, periodo: 'biweekly' })).ok, 'otra propuesta'); await publicar();
    await pF.goto(B + '/repartidor?t=perfil&c=trabajo'); await boton(pF, 'Rechazar').click(); ok(await visible(pF, 'Rechazaste lo propuesto.'), 'rechazar');
    ok(await espera(() => sql(`select count(*) from driver_terms where driver_id = ${X.fijo} and rejected_at is not null`), '1') === '1' && sql(`select count(*) from driver_terms where driver_id = ${X.fijo} and accepted_at is not null and ended_at is null`) === '1', 'la base: la rechazada queda rechazada y lo acordado antes sigue vigente');
    // ES y EN: la misma pantalla en inglés.
    await cF.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await pF.goto(B + '/repartidor?t=ganancias');
    ok(await visible(pF, 'BY BUSINESS') && await visible(pF, 'YOUR BUSINESS PAYS'), 'en inglés: «By business» y «Your business pays»'); await shot(pF, '3a-por-negocio-en');
    await pF.goto(B + '/repartidor?t=perfil&c=trabajo'); ok(await visible(pF, 'Where I work') && (await cuerpo(pF)).includes('agreed:'), 'en inglés: «Where I work»'); await shot(pF, '3b-trabajo-en');
    await cF.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);

    // ───────────── 9 · La invitación con el código, antes de entrar al equipo ─────────────
    console.log('\n9. Unirme con un código: ve lo que le propone el negocio ANTES de entrar');
    const bruno = await X.usuario('Bruno'); const telB = (await v1(`select phone from users where id = $1`, [bruno])).phone;
    const inv = await v1(`insert into delivery_drivers (business_id, display_name, phone, status, kind, invite_code, invite_expires_at) values ($1, 'Bruno Prueba', $2, 'invited', 'fixed', 'K9W8ZZ', now() + interval '1 day') returning id::text`, [NEG, telB]);
    ok((await TE.proponerTerminos(NEG, pide, inv.id, { turno: 'Fines de semana', pagoCents: 700, periodo: 'monthly' })).ok, 'el negocio invitó a Bruno con sus términos'); await publicar();
    const [cB, pB] = await ctx(); await entrar(pB, await tel10(bruno)); await pB.goto(B + '/repartidor');
    // 9w-con · Con reparto.independientes encendido (esta prueba lo publica), quien no tiene equipo ve primero el alta aprobada («Reparte como independiente»); «Ahora no» lleva al código.
    if (await visible(pB, 'Reparte como independiente', 12)) await boton(pB, 'Ahora no').click();
    ok(await visible(pB, 'CÓDIGO DEL NEGOCIO'), '3c · sin equipo: «Entrar con un código»');
    await pB.locator('input:not([type=file])').first().fill('K9W8ZZ');
    ok(await visible(pB, 'TE PROPONE'), '3c · con el código puesto, antes de entrar: lo que le propone el negocio');
    const t9 = await cuerpo(pB);
    ok(t9.includes('Fines de semana') && dice(t9, 700) && t9.includes('se paga cada mes'), 'dice turno, $7 por entrega y cada mes');
    await shot(pB, '3c-invitacion');
    // Otro teléfono con el mismo código: no ve nada de lo propuesto.
    const [cX, pX] = await ctx(); await entrar(pX, await tel10(uOtroRep)); await pX.goto(B + '/repartidor?t=perfil&c=trabajo'); await pX.getByText('Unirme a un negocio con un código').first().click();
    await pX.locator('input:not([type=file])').first().fill('K9W8ZZ'); await esp(1500);
    ok(!(await cuerpo(pX)).includes('Fines de semana') && !(await cuerpo(pX)).includes('TE PROPONE'), 'el mismo código con OTRO teléfono: no enseña los términos');
    await cX.close();
    await boton(pB, 'Entrar al equipo').click(); ok(await visible(pB, 'Listo: ya eres parte del equipo.'), 'entra al equipo');
    await cB.close(); await cF.close();

    // ───────────── 10 · Cobros: conectar la cuenta de pagos (simulador) ─────────────
    console.log('\n10. Cobros: conectar la cuenta de pagos');
    const ana = await X.usuario('Ana'); await suelta(`insert into driver_profiles (user_id, city_id, display_name, indep_status) values ($1, 'hzl', 'Ana Prueba', 'applying')`, [ana]); await publicar();
    const [cA, pA] = await ctx(); await entrar(pA, await tel10(ana)); await pA.goto(B + '/repartidor?t=perfil&c=cobros');
    ok(await visible(pA, 'Conectar mi cuenta de pagos'), 'Cobros sin cuenta: «Conectar mi cuenta de pagos»');
    await shot(pA, '3b-cobros-sin-cuenta');
    await boton(pA, 'Conectar mi cuenta de pagos').click();
    ok(await visible(pA, 'Listo: tu cuenta de pagos está conectada.', 60), 'conecta (simulador) y vuelve a Cobros con su banco');
    ok(sql(`select status || '|' || bank_last4 from driver_stripe_accounts where user_id = '${ana}'`) === 'enabled|6789', 'la base: la cuenta queda lista con el banco de prueba');
    await shot(pA, '3b-cobros-conectada');
    await pA.goto(B + '/repartidor?t=pagos'); ok(await visible(pA, 'PAGO DEL LUNES'), 'la dirección que usa la cuenta de pagos al volver (?t=pagos) abre Cobros');
    await cA.close();

    ok(err.length === 0, 'sin errores de la página' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
    console.log('\n✓ dlv9w8: Ganancias y Cuenta, con el saldo del libro en sus tres escenarios');
  } catch (x) { console.error('✗', x.message); process.exitCode = 1; }
  finally {
    if (br) await br.close().catch(() => {});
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
