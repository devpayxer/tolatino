// 0829 · Con un cobro en efectivo por aclarar, cada salida que cancela el pedido (el negocio, el cliente por tarde, el reloj) y la que pide DoorDash contestan en palabras y antes de
// tocar el viaje; decidido el cobro, el pedido sigue su camino. Con los archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/cobro-tardio-salidas.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_DRIVE_SIMULADOR = '1';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 700)); } };
const B = `salidas-${crypto.randomBytes(4).toString('hex')}`, D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S), R = L('repartidor'), CT = L('cobro-tardio'), CX = L('pedido-cancelar'), T = L('pedido-tarde'), DD = L('drive-despacho');
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Salida', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const mueve = async (f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const op = (n) => q1(`select o.id::text, o.status, o.cancelled_by as por, o.cancel_reason as motivo from operations o where o.number = $1`, [n]);
const intento = async (f) => { try { return await f(); } catch (e) { return { lanzo: e.message }; } };
const enPalabras = (r, t) => r?.ok === false && t.test(r.msg?.es ?? '') && !!r.msg.en;

(async () => {
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [B, `Cocina ${B}`]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [B]);
    const CLI = await persona('Rosa'), DUE = await persona('Dueña'), ANA = await persona('Ana');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DUE]);
    const drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', $2::uuid, 'Ana', phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [B, ANA])).id;
    // Un pedido en efectivo que iba tarde. cobro: Ana lo tuvo, se le quitó y después subió lo que cobró.
    const pedido = async (stage, cobro = true) => { const n = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, ready_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', $4, 'delivery', 2000, 0, 300, 2300, 'entrega', $5, true, now() - interval '9 hours', now() - interval '8 hours', $6::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [n, B, CLI, stage, crypto.randomUUID(), cobro ? drv : null]);
      if (cobro) { await R.asignarRepartidor(B, n, null, DUE); const r = await R.pasoRepartidor(ANA, n, 'entregado', 2300, {}); if (!r.guardado) throw new Error(`no se guardó: ${JSON.stringify(r)}`); }
      return n; };
    const decide = async (n, d = 'no_cobro') => CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, (await q1(`select l.id::text from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 and l.status = 'open'`, [n])).id, d, { motivo: 'La clienta dice que no pagó' });
    let r, x, n;

    // Un viaje de DoorDash vivo: si la respuesta llegara tarde, este viaje ya estaría cancelado.
    const viaje = (n) => mueve((c) => c.query(`insert into drive_deliveries (operation_id, business_id, city_id, attempt, external_delivery_id, status) select id, business_id, city_id, 1, 'tl-prueba-' || id, 'created' from operations where number = $1`, [n]));
    const viajes = async (n) => (await q(`select d.status from drive_deliveries d join operations o on o.id = d.operation_id where o.number = $1`, [n])).map((y) => y.status).join();
    const quieto = async (n) => (await op(n)).status === 'confirmed' && (await viajes(n)) === 'created' && !(await q1(`select 1 as x from drive_closures k join operations o on o.id = k.operation_id where o.number = $1`, [n])) && !(await q1(`select 1 as x from refunds f join payments p on p.id = f.payment_id join operations o on o.id = p.operation_id where o.number = $1`, [n]));

    console.log('1 · Lo cancela el negocio');
    const cancela = (n) => intento(() => CX.cancelarAceptadoNegocio({ negocio: B, numero: n, userId: DUE, motivo: 'agotado', texto: null, puedeDrive: true }));
    n = await pedido('preparing'); await viaje(n); r = await cancela(n); ok(enPalabras(r, /ya cobró/) && await quieto(n), 'no, en palabras, y el viaje sigue vivo', [r, await viajes(n)]);
    n = await pedido('preparing'); ok(enPalabras(await cancela(n), /ya cobró/), 'sin viaje, igual'); await decide(n); r = await cancela(n); ok(r.ok && (await op(n)).status === 'cancelled', 'decidido el cobro, sí se cancela', r);

    console.log('2 · Lo cancela el cliente porque va tarde');
    n = await pedido('preparing'); await viaje(n); r = await intento(() => CX.cancelarTardeCliente(CLI, n)); ok(enPalabras(r, /aclarando el pago/) && await quieto(n), 'no, con palabras para él, y el viaje sigue vivo', [r, await viajes(n)]);
    n = await pedido('preparing'); ok(enPalabras(await intento(() => CX.cancelarTardeCliente(CLI, n)), /aclarando el pago/), 'sin viaje, igual'); await decide(n); r = await intento(() => CX.cancelarTardeCliente(CLI, n)); ok(r.ok && (await op(n)).por === 'user', 'decidido el cobro, sí', r);

    console.log('3 · El reloj');
    const avisado = (n) => mueve((c) => c.query(`insert into operation_delays (operation_id, business_id, city_id, warned_at) select id, business_id, city_id, now() - interval '7 hours' from operations where number = $1 on conflict (operation_id) do update set warned_at = excluded.warned_at`, [n]));
    const barre = async () => { const e = await intento(() => T.barrerPedidosTarde()); return e?.lanzo ?? ''; };
    const a = await pedido('preparing'), b = await pedido('preparing', false), c2 = await pedido('preparing'), d = await pedido('preparing', false); for (const y of [a, b, c2, d]) await avisado(y);
    const ids = await Promise.all([a, b, c2, d].map(async (y) => (await op(y)).id)); let e = await barre();
    ok(!ids.some((y) => e.includes(y)) && (await op(a)).status === 'confirmed' && (await op(c2)).status === 'confirmed', 'el que espera una decisión no se cancela ni da error', e);
    ok((await op(b)).status === 'cancelled' && (await op(d)).status === 'cancelled' && (await op(b)).por === 'system', 'y los demás de la misma tanda sí se cancelan', [await op(b), await op(d)]);
    ok(!(await q1(`select tried_at from operation_delays where operation_id = $1::bigint`, [ids[0]])).tried_at, 'no cuenta como un intento: no espera una hora más después');
    r = await decide(a); e = await barre(); ok(r.ok && (await op(a)).status === 'cancelled' && (await op(a)).por === 'system', 'decidido que no cobró, la vuelta siguiente lo cierra', [r, await op(a), e]);
    r = await decide(c2, 'cobro'); await barre(); ok(r.ok && (await op(c2)).status === 'done', 'decidido que sí cobró, queda entregado y el reloj no lo toca', [r, await op(c2)]);

    console.log('4 · Pedir DoorDash');
    n = await pedido('ready'); x = (await op(n)).id; const m = await Promise.all([1, 2].map(() => intento(() => DD.mandarDrive(x, 'a_mano', DUE)))); ok(m.every((y) => enPalabras(y, /ya cobró/) && y.motivo === 'cobro' && y.panel) && (await viajes(n)) === '', 'dos veces a la vez: no, en palabras, y no queda ningún envío a medias', [m, await viajes(n)]);
    r = await intento(() => DD.mandarDrive(x, 'nadie_acepta')); ok(enPalabras(r, /ya cobró/) && (await viajes(n)) === '', 'el respaldo solo, tampoco', r);
    await viaje(n); r = await intento(() => DD.mandarDrive(x, 'a_mano', DUE)); ok(r.ok && r.ya && (await viajes(n)) === 'created', 'si ya había uno vivo, es ese: no se manda otro', [r, await viajes(n)]);
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack); }
  // Lo que quedó vivo se cierra: si no, sus alertas llenan la lista corta de Transacciones de las pruebas que vienen detrás.
  finally { await mueve((c) => c.query(`update operations set status = 'cancelled', cancelled_at = now() where business_id = $1 and status = 'confirmed'`, [B])).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
