// C-11a (24 dic) · La mesa confirmada sin callejón, contra la base y con el código REAL (reservas › rsvPaso, rsvCliente, rsvDe; mensajes › abrirHiloDe): el restaurante la cancela con motivo;
// «No llegaron» se corrige; el cliente dice «Sí fuimos» una vez; el negocio escribe primero solo a quien tiene algo con él. Precondiciones propias (corre dos veces seguidas).
// Uso: node pruebas/e2e/c11-mesa-base.cjs (la base de pruebas arriba; sin servidor).
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok } = A;
const R = A.modulo('apps/web/lib/reservas.ts');
const M = A.modulo('apps/web/lib/mensajes.ts');

(async () => {
  try {
    const u = await A.usuario('MesaSC'), otro = await A.usuario('MesaOtro'), jefe = await A.usuario('MesaJefe');
    const B = await A.negocio('c11', 'NEG-FOOD', 'Prueba mesa sin callejon'), B2 = await A.negocio('c11b', 'NEG-FOOD', 'Prueba mesa vecino');
    const mesa = async (extra = {}) => {
      const x = { status: 'confirmed', detail: null, cuando: '3 days', hecho: null, kind: 'table', ...extra }, nu = A.num('R');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, party_size, details, pay_mode, confirmed_at, done_at, client_key, is_test)
          values ($1, $7, 'hzl', $2, $3, $4, $5, now() + $6::interval, 90, 4, '{}'::jsonb, 'none', now(), now() - $8::interval, gen_random_uuid(), true) returning id::text`,
        [nu, B, u, x.status, x.detail, x.cuando, x.kind, x.hecho])).id;
      return { num: nu, op };
    };
    const de = (m) => q1(`select status as st, status_detail as det, cancelled_by as por, cancel_reason as motivo from operations where id = $1::bigint`, [m.op]);
    const eventos = (m, k) => n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [m.op, k]);
    const paso = (m, p, motivo, b = B) => R.rsvPaso(b, m.num, p, jefe, undefined, motivo);

    console.log(' · el restaurante cancela una confirmada');
    const X = await mesa();
    ok(!(await paso(X, 'cancelar')).ok && !(await paso(X, 'cancelar', 'porque sí')).ok && !(await paso(X, 'cancelar', 'toString')).ok, 'sin un motivo de la lista no se cancela');
    ok(!(await paso(X, 'cancelar', 'cierre', B2)).ok && (await de(X)).st === 'confirmed', 'otro negocio no la puede cancelar');
    await db.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) values ($1::bigint, 'time', '{"ymd":"2027-01-10","at":"19:00","party":4,"area":"salon"}'::jsonb, $2, 'customer', now() + interval '20 minutes')`, [X.op, u]);
    const r = await Promise.all([paso(X, 'cancelar', 'cierre'), paso(X, 'cancelar', 'cierre'), paso(X, 'cancelar', 'evento')]);
    const d = await de(X);
    ok(r.filter((z) => z.ok).length === 1, 'tres toques a la vez: uno solo la cancela');
    ok(d.st === 'cancelled' && d.por === 'business' && ['cierre', 'evento'].includes(d.motivo), `queda cancelada por el restaurante, con su motivo (${d.st}, ${d.por}, ${d.motivo})`);
    ok((await eventos(X, 'cancelled')) === 1 && (await n1(`select count(*)::int as n from change_proposals where operation_id = $1::bigint and status = 'open'`, [X.op])) === 0, 'una línea en el historial y el cambio que pedía el cliente se cierra');
    const v = await R.rsvDe(u, X.num);
    ok(v.st === 'cx' && v.cxNeg && v.cxNeg.es && v.cxNeg.en && !v.cxPorAlt, `el cliente lee por qué (${v.cxNeg && v.cxNeg.es})`);
    const cl = await mesa(); await R.rsvCliente(u, cl.num, 'cancelar', 'planes');
    ok((await R.rsvDe(u, cl.num)).cxNeg === null, 'la que cancela el cliente no dice que fue el restaurante');
    const sentada = await mesa({ detail: 'seated', cuando: '-10 minutes' }), tarde = await mesa({ cuando: '-2 hours' }), pend = await mesa({ status: 'pending' });
    ok(!(await paso(sentada, 'cancelar', 'otro')).ok && !(await paso(tarde, 'cancelar', 'otro')).ok && !(await paso(pend, 'cancelar', 'otro')).ok, 'ni con la gente sentada, ni pasada la hora que se guarda, ni una sin confirmar');

    console.log(' · «No llegaron», «Sí fuimos» y su corrección');
    ok((await R.rsvDe(u, tarde.num)).siFuimos === null && !(await R.rsvCliente(u, tarde.num, 'sifuimos')).ok, 'sin «No llegaron» no hay «Sí fuimos»');
    ok((await paso(tarde, 'nollegaron')).ok && (await R.rsvDe(u, tarde.num)).siFuimos === 'puede', 'marcada «No llegaron»: el cliente puede decir «Sí fuimos»');
    ok(!(await R.rsvCliente(otro, tarde.num, 'sifuimos')).ok, 'otra persona no lo puede decir');
    const s = await Promise.all([R.rsvCliente(u, tarde.num, 'sifuimos'), R.rsvCliente(u, tarde.num, 'sifuimos')]);
    ok(s.filter((z) => z.ok).length === 1 && (await eventos(tarde, 'noshow_disputed')) === 1 && (await R.rsvDe(u, tarde.num)).siFuimos === 'dicho', 'dos toques: se anota una vez');
    ok((await de(tarde)).det === 'noshow', 'decirlo no cambia nada por sí solo: lo corrige el restaurante');
    const otra = await mesa();
    ok((await R.mesaDetalle(B, otra.num)).historial.nos === 1, 'antes de corregir cuenta en su historial con ese restaurante');
    ok(!(await paso(tarde, 'sivinieron', undefined, B2)).ok && (await paso(tarde, 'sivinieron')).ok && !(await paso(tarde, 'sivinieron')).ok, '«Sí vinieron» lo corrige ese restaurante, una vez');
    const h = (await R.mesaDetalle(B, otra.num)).historial;
    ok((await de(tarde)).det === null && h.nos === 0 && h.vino === 1, 'corregida: ya no cuenta como que no llegó, y cuenta como que vino');
    const vieja = await mesa({ status: 'done', detail: 'noshow', cuando: '-9 days', hecho: '8 days' });
    ok((await R.rsvDe(u, vieja.num)).siFuimos === null && !(await R.rsvCliente(u, vieja.num, 'sifuimos')).ok && !(await paso(vieja, 'sivinieron')).ok, 'a los 8 días ya no se dice ni se corrige');

    console.log(' · escribir primero');
    const hilos = () => n1(`select count(*)::int as n from chat_threads where business_id = $1`, [B]);
    ok(!(await M.abrirHiloDe(B2, otra.num)).ok && !(await M.abrirHiloDe(B, vieja.num)).ok && !(await M.abrirHiloDe(B, 'R-0')).ok && (await hilos()) === 0, 'ni otro negocio, ni por algo de hace 8 días, ni con un número inventado');
    const a1 = await M.abrirHiloDe(B, otra.num), a2 = await M.abrirHiloDe(B, otra.num);
    ok(a1.ok && a2.ok && a1.id === a2.id && (await hilos()) === 1, 'abre una sola conversación, y la segunda vez es la misma');
    ok((await M.misHilos(u)).hilos.every((z) => z.negocio !== B), 'el cliente no ve nada hasta que le escriben');
    const c = await q1(`select context as ctx, operation_id::text as op, user_id::text as uid from chat_threads where id = $1::bigint`, [a1.id]);
    ok(c.ctx.es === `Reservación #${otra.num}` && c.op === otra.op && c.uid === u, 'la conversación dice de qué reservación es');
    const ped = await mesa({ kind: 'order' });
    ok((await M.abrirHiloDe(B, ped.num)).ok, 'también por un pedido (el que se recoge)');
    await db.query(`update users set status = 'banned' where id = $1::uuid`, [u]);
    ok(!(await M.abrirHiloDe(B, otra.num)).ok, 'a una cuenta expulsada no se le escribe');
    await db.query(`update users set status = 'active' where id = $1::uuid`, [u]);
  } catch (e) { A.fallo(e); }
  await A.cerrar('c11-mesa-base');
})();
