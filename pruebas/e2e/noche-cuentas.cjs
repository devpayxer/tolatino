// 23 dic · Noche, las cuentas (No-1, docs/diseno/plan/noche-completa.md §1): lo que se dice del cobro es lo que pasó, la mesa por hora con su precio, el total sin impuesto ni propina,
// los 15 minutos para arrepentirse, el aviso cuando sube el cover y la mesa con depósito que nadie marcó. Los archivos REALES contra la base de pruebas, con una pasarela de mentira.
// Precondiciones propias (corre dos veces seguidas): su negocio, su cliente y sus reservas.
// Uso: node pruebas/e2e/noche-cuentas.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { db, q1, ok, avisados, P } = A;
let sale = true; // la devolución sale en la pasarela
const devueltas = [];
P.devolver = async (...a) => { devueltas.push(a); return sale ? { ok: true, id: `re_${A.hex()}` } : { ok: false, msg: 'no' }; };
const N = A.modulo('apps/web/lib/noche-reservas.ts', { './noche-vigilar': { vigilarNoche: async () => undefined } });
const H = A.modulo('apps/web/lib/noche.ts');
const M = cargarApp('apps/web/lib/noche-comun.ts', {});
const HOY = `((now() at time zone 'America/New_York') - interval '6 hours')::date`;

(async () => {
  try {
    console.log('Las cuentas (sin base)');
    const m = (x) => ({ gratis: false, hr: false, cents: 30000, cover: 1000, after: null, llega: 600, cov: false, pax: 4, ...x });
    ok(M.mesaPuertaL(m({ hr: true, cents: 5000, cov: undefined }), true) === '$50/hora' && M.mesaPuertaL(m({ hr: true, cents: 5000, cov: undefined }), false) === '$50/hr', 'D1 · por hora, su precio (ES/EN)');
    ok(!/Sin mínimo/.test(M.mesaPuertaL(m({ hr: true, cents: null }), true)) && /pregunta el precio/.test(M.mesaPuertaL(m({ hr: true, cents: null }), true)), 'D1 · una de antes, sin precio guardado, no dice «Sin mínimo»');
    ok(/cover aparte: \$10 por persona/.test(M.mesaPuertaL(m(), true)) && /cover va incluido/.test(M.mesaPuertaL(m({ cov: true }), true)), 'D7 · el cover, aparte o incluido');
    let q = M.cuentaNoche(m(), 5000);
    ok(q.total === 34000 && q.resta === 29000 && /no incluye impuesto ni propina/.test(q.pie.es) && /tax and tip are not included/.test(q.pie.en), 'D7 · $300 + 4 × $10 − $50 = $290, sin impuesto ni propina');
    q = M.cuentaNoche(m({ cov: true }), 5000); ok(q.total === 30000 && q.resta === 25000, 'D7 · con el cover incluido no se suma');
    q = M.cuentaNoche(m({ after: { min: 540, cents: 2000 } }), 0); ok(q.total === 38000, 'D7 · llegando después de la hora, el cover de esa hora');
    q = M.cuentaNoche(m({ hr: true, cents: 5000 }), 0); ok(q.total === null && q.resta === null, 'D7 · por hora no hay total');
    ok(M.corteAlConfirmar(360, 200, 600) === 360, 'D5 · confirmada temprano, el corte de siempre');
    ok(M.corteAlConfirmar(360, 400, 600) === 416 && M.corteAlConfirmar(360, 355, 600) === 371, 'D5 · tarde o casi, al menos 15 minutos');
    ok(M.corteAlConfirmar(360, 590, 600) === 600, 'D5 · nunca después de la hora de llegada');
    const D = M.decidirDuda;
    ok(D(true, true, false) === 'entro' && D(false, false, false) === 'nollegaron' && D(true, false, false) === 'en_ayuda' && D(false, true, true) === 'en_ayuda', 'D2 · iguales, como dicen; distintas, Ayuda');
    ok(D(true, null, false) === null && D(null, null, false) === null && D(true, null, true) === 'entro' && D(null, false, true) === 'nollegaron' && D(null, null, true) === 'nadie_dijo' && D(null, true, true, true) === 'en_ayuda', 'D2 · antes del plazo se espera; al vencer, uno solo decide, callados al cliente, y con Ayuda nada solo');
    ok(M.coverSube({ cover: 1000, after: null }, { cover: 1000, after: { min: 660, cents: 2000 } }) && M.coverSube({ cover: 1000, after: { min: 660, cents: 2000 } }, { cover: 1000, after: { min: 600, cents: 2000 } })
      && !M.coverSube({ cover: 1000, after: { min: 660, cents: 2000 } }, { cover: 1000, after: null }) && !M.coverSube({ cover: 1000, after: null }, { cover: 1000, after: null }), 'cover · sube también por «después de» o si empieza antes; bajar o quedar igual no avisa');

    const u = await A.usuario('CuentasNoche'), B = await A.negocio('nq', 'NEG-NOCHE', 'Prueba cuentas noche');
    let cod = 2000;
    // llega: minutos desde ahora. noche: días desde esta noche (−1 = anoche).
    const mesa = async ({ llega = 120, noche = 0, st = 'pending', dep = 5000, pay = 'held', det = {}, k = 'mesa' } = {}) => {
      const num = A.num('N');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, door_code, confirmed_at, respond_by)
          values ($1, 'night', 'hzl', $2, $3, $4, ${HOY} + $5::int, 4,
                  $6::jsonb || jsonb_build_object('arrive', (extract(epoch from (now() at time zone 'America/New_York') - (${HOY} + time '12:00')) / 60)::int + $7::int), 0, 0, $8, 'app', $9, gen_random_uuid(), true, $10,
                  case when $4 = 'confirmed' then now() end, case when $4 = 'pending' then now() + interval '30 minutes' end) returning id::text`,
        [num, B, u, st, noche, JSON.stringify({ k, hold: 30, cut: -2000, cover_cents: 1000, after: null, svc: { es: 'Mesa cuentas', en: 'Tab table' }, ...det }), llega, dep, dep ? pay : null, String(++cod)])).id;
      if (dep) { await A.retencion(op, u, B, dep); if (pay !== 'held') await db.query(`update payments set status = $2, captured_at = now() where operation_id = $1::bigint`, [op, pay]); }
      return { num, op };
    };
    const lee = (x) => q1(`select status as st, status_detail as d, details as det, pay_status as pay from operations where id = $1::bigint`, [x.op]);
    const desde = async (f) => { const n0 = avisados.length; const r = await f(); return [r, avisados.slice(n0)]; };
    const barrer = (x) => N.vencerNoche({ negocio: B, numero: x.num });
    const de = (av, t) => av.filter((z) => z[2] === t);

    console.log('D4 · Lo que pasó con el cobro al confirmar');
    const a = await mesa();
    let [r, av] = await desde(() => N.responderMesa(B, a.num, 'confirmar', u));
    let t = de(av, 'noche_ok')[0]?.[3].dep;
    ok(r.ok && r.cobro === 'cobrado' && /Depósito de \$50 cobrado/.test(t?.es) && /\$50 deposit charged/.test(t?.en), `cobrado: lo dice con su monto (${r.cobro})`);
    ok(/Cancelas gratis antes de las/.test(t?.es) && /Cancel free before/.test(t?.en), 'D5 · y hasta cuándo se cancela gratis');
    let o = await lee(a), ahora = (await q1(`select round(extract(epoch from (now() at time zone 'America/New_York') - (${HOY} + time '12:00')) / 60)::int as m`)).m;
    ok(Number(o.det.cut) >= ahora + 14 && Number(o.det.cut) <= ahora + 17, `D5 · el corte queda a 15 minutos (${Number(o.det.cut) - ahora})`);
    const cobrar = P.cobrar; P.cobrar = async () => ({ ok: false, msg: 'no contesta' });
    const b = await mesa(); [r, av] = await desde(() => N.responderMesa(B, b.num, 'confirmar', u)); P.cobrar = cobrar;
    t = de(av, 'noche_ok')[0]?.[3].dep;
    ok(r.ok && r.cobro !== 'cobrado' && t && !/ cobrado;/.test(t.es) && !/deposit charged/.test(t.en) && (await lee(b)).st === 'confirmed', `si el cobro no salió, no dice «cobrado» y la mesa sigue confirmada (${r.cobro})`);
    const c = await mesa({ dep: 0 }); [r, av] = await desde(() => N.responderMesa(B, c.num, 'confirmar', u));
    ok(r.ok && !r.cobro && de(av, 'noche_ok')[0]?.[3].dep.es === '', 'sin depósito no se habla de dinero');

    console.log('D5 · Arrepentirse a tiempo devuelve');
    [r] = await desde(() => N.nocheCliente(u, a.num, 'cancelar'));
    o = await lee(a); ok(r.ok && o.st === 'cancelled' && o.pay === 'refunded', `cancelar dentro de los 15 minutos devuelve el depósito (${o.st}, ${o.pay})`);

    console.log('D2 · La que nadie marcó');
    const vieja = (x = {}) => mesa({ noche: -2, st: 'confirmed', pay: 'captured', ...x });
    const abre = async (x) => desde(() => barrer(x));
    const vence = (x) => db.query(`update operations set details = details || jsonb_build_object('duda_vence', now() - interval '1 minute') where id = $1::bigint`, [x.op]);
    const s0 = await vieja({ dep: 0 }); [, av] = await abre(s0); o = await lee(s0);
    ok(o.st === 'done' && o.d === 'sin_marcar' && !av.length, 'sin depósito: se cierra sin marcar y no se pregunta');
    const s1 = await vieja({ det: { in_n: 2 } }); await abre(s1); ok((await lee(s1)).d === 'entro', 'la que marcaron se cierra como siempre');
    const d1 = await vieja(); [, av] = await abre(d1); o = await lee(d1);
    ok(o.d === 'por_aclarar' && o.det.duda_vence && o.pay === 'captured', 'con depósito: queda por aclarar y el dinero no se mueve');
    ok(de(av, 'noche_duda').length === 1 && de(av, 'biz_noche_duda').length === 1 && !de(av, 'noche_done').length, 'se pregunta a los dos, y no sale «buena noche»');
    [, av] = await abre(d1); ok(!av.length, 'otra pasada no vuelve a preguntar');
    ok((await N.nocheHoy(B)).dudas.some((z) => z.numero === d1.num), 'sale en el panel del local');
    const otro = await A.usuario('OtroNoche');
    ok(!(await N.aclararNoche({ usuario: otro }, d1.num, true, otro)).ok && (await lee(d1)).det.fue_cli === undefined, 'otra persona no puede contestar');
    ok((await N.aclararNoche({ usuario: u }, d1.num, true, u)).ok && (await lee(d1)).d === 'por_aclarar', 'contesta el cliente: se espera al local');
    ok(!(await N.aclararNoche({ usuario: u }, d1.num, false, u)).ok && (await lee(d1)).det.fue_cli === true, 'la respuesta no se cambia');
    [r, av] = await desde(() => N.aclararNoche({ negocio: B }, d1.num, true, u)); o = await lee(d1);
    ok(r.ok && o.d === 'entro' && o.pay === 'captured' && de(av, 'noche_duda_fin').length === 1 && de(av, 'biz_noche_duda_fin').length === 1, 'los dos dicen que sí: entró, el depósito es del local, un aviso a cada uno');
    const d2 = await vieja(); await abre(d2); await N.aclararNoche({ usuario: u }, d2.num, false, u); await N.aclararNoche({ negocio: B }, d2.num, false, u);
    o = await lee(d2); ok(o.d === 'nollegaron' && o.pay === 'captured', 'los dos dicen que no: no llegó, el depósito es del local');
    const d3 = await vieja(); await abre(d3); await N.aclararNoche({ negocio: B }, d3.num, false, u);
    [, av] = await desde(() => N.aclararNoche({ usuario: u }, d3.num, true, u)); o = await lee(d3);
    const h = await q1(`select h.id::text, h.status as st, (select count(*)::int from queue_items i where i.subject_kind = 'help_request' and i.subject_id = h.id::text) as cola from help_requests h where h.operation_id = $1::bigint`, [d3.op]);
    ok(o.d === 'en_ayuda' && o.pay === 'captured' && h?.st === 'escalated' && h.cola === 1, `dicen cosas distintas: caso abierto con el equipo, dinero quieto (${o.d}, ${h?.st}, ${h?.cola})`);
    ok(de(av, 'noche_duda_ayuda').length === 1 && de(av, 'biz_noche_duda_ayuda').length === 1, 'y un aviso a cada uno');
    const d4 = await vieja(); await abre(d4); await abre(d4); ok((await lee(d4)).d === 'por_aclarar', 'antes del plazo no se decide nada');
    await vence(d4); const antes = devueltas.length;
    [, av] = await desde(() => Promise.all([barrer(d4), barrer(d4)])); o = await lee(d4);
    ok(o.d === 'nadie_dijo' && o.pay === 'refunded', `callan los dos: vuelve al cliente (${o.d}, ${o.pay})`);
    ok(de(av, 'noche_duda_nadie').length === 1 && /Te devolvimos \$50/.test(de(av, 'noche_duda_nadie')[0][3].dinero.es) && de(av, 'biz_noche_duda_nadie').length === 1, 'dos pasadas a la vez: un aviso a cada uno, con lo que pasó');
    ok((await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [d4.op])).n === 1 && devueltas.length > antes, 'y una sola devolución');
    [, av] = await abre(d4); ok(!av.length, 'otra pasada no repite nada');
    const d5 = await vieja(); await abre(d5); await N.aclararNoche({ usuario: u }, d5.num, true, u); await vence(d5); await barrer(d5);
    ok((await lee(d5)).d === 'entro', 'contesta uno solo: al vencer vale lo que dijo');
    const d6 = await vieja(); await abre(d6);
    await db.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'otro', 'avisar', 'Prueba')`, [d6.op, B, u]);
    await vence(d6); await barrer(d6); o = await lee(d6);
    ok(o.d === 'en_ayuda' && o.pay === 'captured', 'con una Ayuda ya abierta el dinero no se mueve solo');
    const tarde = await N.aclararNoche({ negocio: B }, d4.num, true, u); ok(!tarde.ok, 'contestar después de cerrada se rechaza');

    console.log('El aviso del cover');
    await mesa({ st: 'confirmed', dep: 0 }); await mesa({ st: 'confirmed', dep: 0, noche: 2 }); await mesa({ st: 'confirmed', dep: 0, noche: 2, det: { sms: false } });
    const vivas = async (extra) => (await q1(`select count(*)::int as n from operations where business_id = $1 and kind = 'night' and status in ('pending', 'change_proposed', 'confirmed') and night_date >= ${HOY} and coalesce((details->>'sms')::boolean, true)${extra}`, [B])).n;
    const pon = (cover, min, cents) => db.query(`insert into noche_settings (business_id, city_id, cover_cents, after_min, after_cents) values ($1, 'hzl', $2, $3, $4)
        on conflict (business_id) do update set cover_cents = excluded.cover_cents, after_min = excluded.after_min, after_cents = excluded.after_cents`, [B, cover, min, cents]);
    const covers = async (cambio) => { const antes = await H.herramientaNoche(B); await cambio(); const [, x] = await desde(() => N.avisarCoverSube(B, antes)); return de(x, 'noche_cover'); };
    await pon(1000, null, null);
    ok(!(await covers(async () => undefined)).length, 'sin cambios no avisa');
    const todas = await vivas(''), hoy = await vivas(` and night_date = ${HOY}`);
    let L = await covers(() => pon(1500, null, null));
    ok(todas > hoy && L.length === todas, `sube el cover: avisa a las de hoy y a las de otra noche, no a quien pidió no recibir avisos (${L.length}/${todas})`);
    ok(L.every((z) => z[3].cover.es === '$15' && z[3].puerta.es && z[3].puerta.en), 'con el cover nuevo y lo que ya tenía cada quien (ES/EN)');
    L = await covers(() => pon(1500, 660, 2500));
    ok(L.length === todas && /\$25 después de las/.test(L[0][3].cover.es) && /\$25 after/.test(L[0][3].cover.en), 'sube solo lo de «después de»: también avisa');
    ok(!(await covers(() => pon(1000, null, null))).length, 'si baja, no avisa');

    const T = (await db.query(`select key, body from notif_templates where key like '%noche_duda%' or key = 'noche_cover'`)).rows;
    ok(T.length === 9 && T.every((x) => x.body.es && x.body.en) && !/Esta noche/.test(T.find((x) => x.key === 'noche_cover').body.es), 'las plantillas existen en ES/EN y la del cover vale para cualquier noche');
  } catch (x) { A.fallo(x); }
  await A.cerrar('noche-cuentas');
})();
