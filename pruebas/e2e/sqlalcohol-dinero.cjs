// 9al-3 (decisión BQ, plan docs/diseno/plan/alcohol.md §5) · La base cierra el cobro con alcohol aunque el código se equivoque: 0441 (payments_alcohol_obo,
// disparador DIFERIDO que relee la fila al confirmar, y operations_alcohol_vendedor). Contra la base de pruebas, sin servidor, con negocios, cuentas de cobro
// y operaciones propias (corre dos veces seguidas; no toca la semilla). Cada caso va en su transacción: lo que la base rechaza se ve al CONFIRMAR (commit)
// con su pista (hint), y nada de lo rechazado queda.
//   1. Sin alcohol: el cobro de siempre (sin vendedor) pasa; a nombre del negocio, no (obo_sin_alcohol).
//   2. Con alcohol: sin vendedor no (obo_falta); a nombre de otra cuenta que la del negocio no (obo_otra_cuenta); un cobro de otro negocio no
//      (obo_otro_negocio); a nombre de la cuenta del negocio, sí.
//   3. Un pedido no cambia de vendedor: un segundo cobro (el extra por peso) a nombre de otra cuenta no (obo_cambia); a la misma, sí; quitarle el vendedor
//      a un cobro ya guardado tampoco (obo_falta, por update).
//   4. La renovación (lib/renovar-retencion.ts › cerrarNueva): la fila nueva entra sin vendedor y, en la MISMA transacción, hereda el de la vieja (la
//      misma sentencia): pasa porque el disparador espera al commit; sin heredarlo, no (obo_falta).
//   5. operations_alcohol_vendedor: con cobros, la operación no cambia de «con alcohol» (obo_cambia); sin cobros, sí.
//   6. El formato acct_ de la columna, y las dos funciones corren como su dueño (security definer, ruta fija) sin execute de PUBLIC.
// Uso: DATABASE_URL=… node pruebas/e2e/sqlalcohol-dinero.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const t0 = Date.now();
let fallas = 0, checks = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det)}`); } };
const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const RUN = crypto.randomBytes(4).toString('hex');
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
let NUM = Number(String(Date.now()).slice(-6)) * 10 + 3;
// Un negocio con su cuenta de cobro (que puede cobrar).
async function negocio(sufijo) {
  const b = (await q1(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2) returning id`, [`alc-${RUN}-${sufijo}`, `Prueba alcohol ${RUN}`])).id;
  const a = `acct_fake_alc_${RUN}_${sufijo}`;
  await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements) values ($1, $2, 'enabled', true, true, '[]'::jsonb)`, [b, a]);
  return { b, a };
}
const operacion = async (b, u, alcohol) => (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, pay_status, alcohol)
  values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000, 'held', $4) returning id::text`, [`alc${RUN}${++NUM}`, b, u, alcohol])).id;
const INS = `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, stripe_on_behalf_of, renewed_from, seq)
  values ($1::bigint, $2, $3, 'hzl', $4, 'card', $5, 5000, 5000, 500, 'held', now(), $6, $7::bigint, $8) returning id::text`;
// Cada cobro con su número (payments: uno por operación, tipo y número).
let PI = 0;
const pago = (c, x) => c.query(INS, [x.op, x.u, x.b, x.kind ?? 'full', `pi_fake_alc_${RUN}_${++PI}`, x.obo ?? null, x.de ?? null, PI]).then((r) => r.rows[0].id);
// Una transacción: «ok» si confirmó; si no, la pista (hint) o el código del error. Lo que la base rechaza al confirmar no queda.
async function intento(f) {
  const c = await db.connect();
  try { await c.query('begin'); const v = await f(c); await c.query('commit'); return { e: 'ok', v }; }
  catch (e) { await c.query('rollback').catch(() => undefined); return { e: e.hint || e.constraint || e.code || String(e.message).slice(0, 80) }; }
  finally { c.release(); }
}
const cuantos = async (op) => Number((await q1(`select count(*)::int as n from payments where operation_id = $1::bigint`, [op])).n);

(async () => {
  try {
    const A = await negocio('a'), B = await negocio('b');
    const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Alcohol') returning id::text`, [await telNuevo()])).id;

    console.log('1 · Sin alcohol: lo de siempre');
    {
      const op = await operacion(A.b, u, false);
      const r1 = await intento((c) => pago(c, { op, u, b: A.b }));
      ok(r1.e === 'ok', 'el cobro de siempre (sin vendedor) pasa', r1);
      const r2 = await intento((c) => pago(c, { op, u, b: A.b, obo: A.a }));
      ok(r2.e === 'obo_sin_alcohol' && (await cuantos(op)) === 1, 'a nombre del negocio, no (obo_sin_alcohol) y no queda', r2);
    }

    console.log('2 · Con alcohol: a nombre de la cuenta del negocio');
    const OP = await operacion(A.b, u, true);
    let primero = null;
    {
      const r1 = await intento((c) => pago(c, { op: OP, u, b: A.b }));
      ok(r1.e === 'obo_falta', 'sin vendedor, no (obo_falta)', r1);
      const r2 = await intento((c) => pago(c, { op: OP, u, b: A.b, obo: B.a }));
      ok(r2.e === 'obo_otra_cuenta', 'a nombre de otra cuenta que la del negocio, no (obo_otra_cuenta)', r2);
      const r3 = await intento((c) => pago(c, { op: OP, u, b: B.b, obo: A.a }));
      ok(r3.e === 'obo_otro_negocio', 'un cobro de otro negocio en el pedido, no (obo_otro_negocio)', r3);
      ok((await cuantos(OP)) === 0, 'nada de lo rechazado quedó');
      const r4 = await intento((c) => pago(c, { op: OP, u, b: A.b, obo: A.a }));
      ok(r4.e === 'ok', 'a nombre de la cuenta del negocio, sí', r4);
      primero = r4.v;
    }

    console.log('3 · Un pedido no cambia de vendedor');
    {
      const r1 = await intento((c) => pago(c, { op: OP, u, b: A.b, kind: 'extra', obo: B.a }));
      ok(r1.e === 'obo_cambia', 'el extra por peso a nombre de otra cuenta, no (obo_cambia)', r1);
      // La cuenta de cobro del negocio cambia DESPUÉS del primer cobro: el pedido sigue a nombre de la de su primer cobro.
      const r2 = await intento((c) => pago(c, { op: OP, u, b: A.b, kind: 'extra', obo: A.a }));
      ok(r2.e === 'ok', 'el extra por peso a nombre de la misma, sí', r2);
      const r3 = await intento((c) => c.query(`update payments set stripe_on_behalf_of = null where id = $1::bigint`, [primero]));
      ok(r3.e === 'obo_falta' && (await q1(`select stripe_on_behalf_of as o from payments where id = $1::bigint`, [primero])).o === A.a, 'quitarle el vendedor a un cobro guardado, no (obo_falta) y sigue con el suyo', r3);
    }

    console.log('4 · La renovación hereda el vendedor en la misma transacción (disparador diferido)');
    {
      const r1 = await intento(async (c) => {
        const nuevo = await pago(c, { op: OP, u, b: A.b, de: primero });
        // La misma sentencia que lib/renovar-retencion.ts › cerrarNueva.
        await c.query(`update payments n set stripe_on_behalf_of = v.stripe_on_behalf_of from payments v where n.id = $1::bigint and v.id = $2::bigint and v.stripe_on_behalf_of is not null and n.stripe_on_behalf_of is null`, [nuevo, primero]);
        return nuevo;
      });
      const f = r1.e === 'ok' ? await q1(`select stripe_on_behalf_of as o, renewed_from::text as de from payments where id = $1::bigint`, [r1.v]) : null;
      ok(r1.e === 'ok' && f && f.o === A.a && f.de === primero, 'la fila nueva entra sin vendedor y lo hereda antes del commit: pasa, con renewed_from', { r1, f });
      const r2 = await intento((c) => pago(c, { op: OP, u, b: A.b, de: primero }));
      ok(r2.e === 'obo_falta', 'sin heredarlo, no (obo_falta)', r2);
    }

    console.log('5 · Con cobros, la operación no cambia de «con alcohol»');
    {
      // De sin alcohol a con alcohol, con un cobro guardado: solo lo protege 0441 (obo_cambia).
      const conCobro = await operacion(A.b, u, false);
      await pago(db, { op: conCobro, u, b: A.b });
      const r0 = await intento((c) => c.query(`update operations set alcohol = true where id = $1::bigint`, [conCobro]));
      ok(r0.e === 'obo_cambia' && (await q1(`select alcohol from operations where id = $1::bigint`, [conCobro])).alcohol === false, 'sin alcohol y con cobros, no pasa a con alcohol (obo_cambia)', r0);
      // De con alcohol a sin alcohol: lo frenan 0440 (operations_alcohol_no_se_quita, 23514) o 0441 (obo_cambia), el que dispare primero.
      const r1 = await intento((c) => c.query(`update operations set alcohol = false where id = $1::bigint`, [OP]));
      ok(r1.e !== 'ok' && (await q1(`select alcohol from operations where id = $1::bigint`, [OP])).alcohol === true, 'con alcohol y con cobros, no se quita y sigue con alcohol', r1);
      const sin = await operacion(A.b, u, false);
      const r2 = await intento((c) => c.query(`update operations set alcohol = true where id = $1::bigint`, [sin]));
      ok(r2.e === 'ok', 'sin cobros, sí (el carrito todavía cambia)', r2);
    }

    console.log('6 · El formato y quién corre las funciones');
    {
      const op = await operacion(A.b, u, true);
      const r1 = await intento((c) => pago(c, { op, u, b: A.b, obo: 'cuenta_de_otro' }));
      ok(r1.e === 'payments_on_behalf_of_formato', 'un vendedor que no es acct_… no entra (payments_on_behalf_of_formato)', r1);
      const fns = (await db.query(`select p.proname as n, p.prosecdef as def, coalesce(array_to_string(p.proconfig, ','), '') as cfg, has_function_privilege('public', p.oid, 'execute') as pub
        from pg_proc p where p.proname in ('payments_alcohol_obo', 'operations_alcohol_vendedor') order by 1`)).rows;
      ok(fns.length === 2 && fns.every((f) => f.def && f.cfg === 'search_path=public, pg_temp' && !f.pub), 'las dos corren como su dueño (security definer, ruta fija) y PUBLIC no las ejecuta', fns);
      const tg = await q1(`select tgdeferrable as d, tginitdeferred as i from pg_trigger where tgname = 'payments_alcohol_obo'`);
      ok(tg && tg.d && tg.i, 'payments_alcohol_obo es diferido (al confirmar)', tg);
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} sqlalcohol-dinero: ${checks - fallas}/${checks} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
