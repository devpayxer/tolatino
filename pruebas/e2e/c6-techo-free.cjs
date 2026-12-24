// 24 dic · S-43 · El techo del plan Free cuenta lo que el negocio tomó, contra la base: lo rechazado, lo vencido y lo cancelado antes de aceptarse no cuentan; lo aceptado, lo entregado y lo
// cancelado después de aceptarse, sí. Para pedidos y citas (la misma regla).
// Uso: node pruebas/correr.mjs c6-techo-free
const crypto = require('crypto');
const F = require('./c6-culpas-base.cjs');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); } };
(async () => {
  try {
    const u = (await F.q1(`insert into users (phone, first_name, last_name) values ($1, 'Techo', 'Prueba') returning id::text`, [await F.telNuevo()])).id;
    for (const kind of ['order', 'appointment']) {
      const B = await F.negocio(`techo-${kind}`);
      const nueva = async (st = 'pending') => (await F.q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, free_quota_month, respond_by, confirmed_at, scheduled_at)
        values ($1, $2, $3, $4, $5, $6, null, $7, 1000, 0, 1000, 'local', $8, true, to_char(now(), 'YYYY-MM'), now() + interval '10 minutes', case when $6 = 'confirmed' then now() end, now() + interval '3 days') returning id::text`,
        [kind === 'order' ? String(1e11 + crypto.randomInt(0, 8e11)) : `CT-${crypto.randomInt(1e6, 9e6)}`, kind, B.city, B.id, u, st, kind === 'order' ? 'pickup' : null, crypto.randomUUID()])).id;
      const cuenta = async () => Number((await F.q1(`select count(*) as n from operations where business_id = $1 and kind <> 'table' and free_quota_month = to_char(now(), 'YYYY-MM')`, [B.id])).n);
      const a = [await nueva(), await nueva(), await nueva(), await nueva('confirmed'), await nueva('confirmed')];
      ok(await cuenta() === 5, `${kind}: cinco recién llegados cuentan`, await cuenta());
      await F.q(`update operations set status = 'declined', answered_at = now() where id = $1::bigint`, [a[0]]); ok(await cuenta() === 4, `${kind}: el que se rechaza deja de contar`);
      await F.q(`update operations set status = 'expired' where id = $1::bigint`, [a[1]]); ok(await cuenta() === 3, `${kind}: el que vence sin respuesta, también`);
      await F.q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = $1::bigint`, [a[2]]); ok(await cuenta() === 2, `${kind}: el que la persona cancela antes de que lo acepten, también`);
      await F.q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where id = $1::bigint`, [a[3]]); ok(await cuenta() === 2, `${kind}: el cancelado después de aceptarse sigue contando`);
      const v = await nueva('confirmed'); await F.q(`update operations set status = 'expired' where id = $1::bigint`, [v]); ok(await cuenta() === 3, `${kind}: el aceptado que venció sin que nadie lo marcara sigue contando`);
      await F.q(`update operations set status = 'done', done_at = now() where id = $1::bigint`, [a[4]]); ok(await cuenta() === 3, `${kind}: el terminado sigue contando`);
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally { await F.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c6-techo-free: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
