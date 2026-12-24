// 23 dic · Noche, la puerta: a qué hora se cierra una mesa («No llegaron», «No entró: sin identificación»), que no se cierra una que ya entró, y el aviso al
// cliente con lo que pasó con su depósito (marcarNoche, el archivo REAL contra la base de pruebas). El reloj es el de la base: cada caso pone la llegada
// a tantos minutos de «ahora», así corre igual de día, de noche y pasada la medianoche.
// Precondiciones propias (corre dos veces seguidas): su negocio, su cliente y sus reservas.
// Uso: node pruebas/e2e/noche-puerta.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { db, q1, ok, avisados } = A;
const N = A.modulo('apps/web/lib/noche-reservas.ts', { './noche-vigilar': { vigilarNoche: async () => undefined } });
const NOCHE = `((now() at time zone 'America/New_York') - interval '6 hours')::date`;

(async () => {
  try {
    const u = await A.usuario('PuertaNoche'), B = await A.negocio('np', 'NEG-NOCHE', 'Prueba puerta noche');
    let cod = 1000;
    // llega: minutos desde ahora (negativo = ya pasó su hora). dep/pay: el depósito y cómo está.
    const mesa = async (llega, { dep = 5000, pay = 'captured', dev = 0, det = {}, k = 'mesa' } = {}) => {
      const num = A.num('N');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, door_code, confirmed_at)
          values ($1, 'night', 'hzl', $2, $3, 'confirmed', ${NOCHE}, 4,
                  $4::jsonb || jsonb_build_object('arrive', (extract(epoch from (now() at time zone 'America/New_York') - (${NOCHE} + time '12:00')) / 60)::int + $5::int), 0, 0, $6, 'app', $7, gen_random_uuid(), true, $8, now()) returning id::text`,
        [num, B, u, JSON.stringify({ k, hold: 30, svc: { es: 'Mesa puerta', en: 'Door table' }, ...det }), llega, dep, dep ? pay : null, String(++cod)])).id;
      if (dep) { await A.retencion(op, u, B, dep); await db.query(`update payments set status = $2, refunded_cents = $3 where operation_id = $1::bigint`, [op, pay, dev]); }
      return { num, op, cod: String(cod) };
    };
    const marca = (m, que, n) => N.marcarNoche(B, m.num, que, u, n);
    const st = async (m) => { const o = await q1(`select status as s, status_detail as d, door_code as c, details->>'in_n' as n from operations where id = $1::bigint`, [m.op]); return `${o.s}:${o.d ?? ''}:${o.c ?? ''}:${o.n ?? ''}`; };
    const desde = async (f) => { const n0 = avisados.length; const r = await f(); return [r, avisados.slice(n0)]; };

    console.log('Sin identificación: desde la hora de llegada');
    const a = await mesa(60);
    let [r, av] = await desde(() => marca(a, 'noid'));
    ok(!r.ok && /desde las/.test(r.msg.es) && /from/.test(r.msg.en), 'una hora antes se rechaza y dice desde cuándo (ES/EN)');
    ok(await st(a) === `confirmed::${a.cod}:` && !av.length, 'la reserva sigue igual, con su código, y nadie recibe un aviso');
    const b = await mesa(-1);
    [r, av] = await desde(() => marca(b, 'noid'));
    ok(r.ok && await st(b) === 'done:noid::', 'a su hora se cierra');
    ok(av.length === 1 && av[0][0] === 'u' && av[0][1] === u && av[0][2] === 'noche_noid', 'un aviso, al cliente');
    ok(av[0]?.[3].dinero.es.includes('$50 se quedó con el local') && av[0][3].dinero.en.includes('kept the $50'), 'dice el depósito que se quedó el local (ES/EN)');
    ok((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'night_noid'`, [b.op])).n === 1, 'queda en la línea de tiempo una vez');

    console.log('No llegaron: después de lo que se guarda la mesa');
    const c = await mesa(-20);
    [r, av] = await desde(() => marca(c, 'nollegaron'));
    ok(!r.ok && await st(c) === `confirmed::${c.cod}:` && !av.length, 'a los 20 minutos la mesa todavía se guarda');
    const d = await mesa(-31);
    [r, av] = await desde(() => marca(d, 'nollegaron'));
    ok(r.ok && await st(d) === 'done:nollegaron::' && av.length === 1 && av[0][2] === 'noche_nollego', 'a los 31 se cierra, con un aviso');

    console.log('Una mesa que ya entró no se cierra');
    for (const [que, como] of [['noid', 'llegaron'], ['nollegaron', 'llegaron'], ['noid', 'entraron']]) {
      const m = await mesa(-90);
      ok((await marca(m, como, 2)).ok, `la puerta marca «${como}»`);
      [r, av] = await desde(() => marca(m, que));
      ok(!r.ok && (await st(m)).startsWith('confirmed:') && !av.length, `después de «${como}», «${que}» se rechaza sin aviso`);
      r = await marca(m, 'entraron', 0);
      ok(!r.ok && Number((await st(m)).split(':')[3]) > 0, 'la entrada tampoco se borra poniendo 0');
    }

    console.log('Dos toques a la vez');
    const e = await mesa(-60);
    [, av] = await desde(async () => { const L = await Promise.all([marca(e, 'noid'), marca(e, 'noid'), marca(e, 'nollegaron')]); ok(L.filter((x) => x.ok).length === 1, 'solo uno cierra la mesa'); });
    ok(av.length === 1, 'un solo aviso');

    console.log('El dinero, como está');
    const f = await mesa(-60, { pay: 'partially_refunded', dev: 2000 }); [, av] = await desde(() => marca(f, 'noid'));
    ok(av[0]?.[3].dinero.es.includes('$30 se quedó'), 'con una devolución parcial, lo que queda');
    const g = await mesa(-60, { pay: 'held' }); [, av] = await desde(() => marca(g, 'noid'));
    ok(av[0]?.[3].dinero.es.includes('todavía no se cobró') && !av[0][3].dinero.es.includes('se quedó'), 'si solo está retenido, no dice que se cobró');
    const f2 = await mesa(-60);
    await db.query(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key) select id, 2000, 'business', 'pending', 'np-' || id from payments where operation_id = $1::bigint`, [f2.op]);
    [, av] = await desde(() => marca(f2, 'noid'));
    ok(av[0]?.[3].dinero.es.includes('$30 se quedó'), 'una devolución en camino también se descuenta');
    const g2 = await mesa(-60, { pay: 'held' }); await db.query(`update payments set failure_code = 'charge_expired_for_capture' where operation_id = $1::bigint`, [g2.op]);
    [, av] = await desde(() => marca(g2, 'noid'));
    ok(av[0]?.[3].dinero.es === ' Tu depósito no se cobró.' && av[0][3].dinero.en === ' Your deposit was not charged.', 'una retención que ya no se puede cobrar no se anuncia como retenida');
    const h = await mesa(-60, { dep: 0 }); [, av] = await desde(() => marca(h, 'noid'));
    ok(av.length === 1 && av[0][3].dinero.es === '' && av[0][3].dinero.en === '', 'sin depósito avisa igual, sin hablar de dinero');

    const T = (await db.query(`select key, title, body, push_private as priv from notif_templates where key in ('noche_noid', 'noche_nollego')`)).rows;
    ok(T.length === 2 && T.every((x) => x.priv && x.body.es.includes('{dinero}') && x.body.en.includes('{dinero}') && /pide ayuda/.test(x.body.es) && /ask for help/.test(x.body.en)), 'los dos avisos existen en ES/EN, con el dinero y el camino a la ayuda');
  } catch (x) { A.fallo(x); }
  await A.cerrar('noche-puerta');
})();
