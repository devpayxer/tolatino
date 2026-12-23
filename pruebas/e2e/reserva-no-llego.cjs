// 23 dic · Reservaciones de restaurante: «No llegaron» se marca cuando pasa la hora más lo que se guarda la mesa, y «Llegaron» desde su día (rsvPaso, el
// archivo REAL contra la base de pruebas). El reloj es el de la base. Precondiciones propias (corre dos veces seguidas): su negocio, su cliente, sus reservas.
// Uso: node pruebas/e2e/reserva-no-llego.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, q1, ok } = A;
const R = A.modulo('apps/web/lib/reservas.ts');

(async () => {
  try {
    const u = await A.usuario('MesaNoLlego'), B = await A.negocio('mnl', 'NEG-FOOD', 'Prueba mesa no llego');
    const mesa = async (min, detalle = null) => {
      const num = A.num('R');
      await db.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, party_size, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at)
          values ($1, 'table', 'hzl', $2, $3, 'confirmed', $5, now() + make_interval(mins => $4::int), 2, '{"area":"salon"}'::jsonb, 0, 0, 'none', gen_random_uuid(), true, now())`, [num, B, u, min, detalle]);
      return num;
    };
    const st = async (n) => { const o = await q1(`select status as s, status_detail as d from operations where number = $1`, [n]); return `${o.s}:${o.d ?? ''}`; };
    const paso = (n, p) => R.rsvPaso(B, n, p, u);

    console.log('«No llegaron»: la hora más lo que se guarda la mesa (15 min de fábrica)');
    const a = await mesa(120); let r = await paso(a, 'nollegaron');
    ok(!r.ok && /se guarda hasta las/.test(r.msg.es) && /is held until/.test(r.msg.en) && await st(a) === 'confirmed:', 'dos horas antes se rechaza y dice hasta cuándo (ES/EN)');
    const b = await mesa(-14); r = await paso(b, 'nollegaron');
    ok(!r.ok && await st(b) === 'confirmed:', 'a los 14 minutos la mesa todavía se guarda');
    const c = await mesa(-16); r = await paso(c, 'nollegaron');
    ok(r.ok && await st(c) === 'done:noshow', 'a los 16 se cierra');
    ok((await q1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'noshow'`, [c])).n === 1, 'queda una vez en el historial');
    ok(!(await paso(c, 'nollegaron')).ok, 'otra vez se rechaza');

    console.log('Los minutos que puso el restaurante mandan');
    await db.query(`insert into reservation_settings (business_id, hold_min) values ($1, 30) on conflict (business_id) do update set hold_min = 30`, [B]);
    const d = await mesa(-20), e = await mesa(-31);
    ok(!(await paso(d, 'nollegaron')).ok && await st(d) === 'confirmed:', 'con 30 minutos, a los 20 se rechaza');
    ok((await paso(e, 'nollegaron')).ok && await st(e) === 'done:noshow', 'y a los 31 se cierra');

    console.log('Una que ya llegó, y «Llegaron» desde su día');
    const f = await mesa(-90, 'seated');
    ok(!(await paso(f, 'nollegaron')).ok && await st(f) === 'confirmed:seated', 'sentados no pasa a «No llegaron»');
    const g = await mesa(3 * 1440); r = await paso(g, 'llegaron');
    ok(!r.ok && /día de la reservación/.test(r.msg.es) && /day of the reservation/.test(r.msg.en) && await st(g) === 'confirmed:', 'tres días antes no se marca que llegaron (ES/EN)');
    const h = await mesa(-5);
    ok((await paso(h, 'llegaron')).ok && await st(h) === 'confirmed:seated', 'su día, sí');
  } catch (x) { A.fallo(x); }
  await A.cerrar('reserva-no-llego');
})();
