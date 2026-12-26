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
    q = M.cuentaNoche(m({ cov: undefined }), 0); ok(q.total === 30000 && !/cover/i.test(JSON.stringify(q)) && !/cover/i.test(M.mesaPuertaL(m({ cov: undefined }), true)), 'D7 · si el local no lo dijo, del cover no se dice nada');
    q = M.cuentaNoche(m({ cov: true }), 5000); ok(q.total === 30000 && q.resta === 25000, 'D7 · con el cover incluido no se suma');
    q = M.cuentaNoche(m({ after: { min: 540, cents: 2000 } }), 0); ok(q.total === 38000, 'D7 · llegando después de la hora, el cover de esa hora');
    q = M.cuentaNoche(m({ hr: true, cents: 5000 }), 0); ok(q.total === null && q.resta === null, 'D7 · por hora no hay total');
    ok(M.corteAlConfirmar(360, 200, 600) === 360, 'D5 · confirmada temprano, el corte de siempre');
    ok(M.corteAlConfirmar(360, 400, 600) === 416 && M.corteAlConfirmar(360, 355, 600) === 371, 'D5 · tarde o casi, al menos 15 minutos');
    ok(M.corteAlConfirmar(360, 590, 600) === 600, 'D5 · nunca después de la hora de llegada');
    const D = M.decidirDuda;
    ok(D(true, true, false) === 'entro' && D(false, false, false) === 'nollegaron' && D(true, false, false) === 'en_ayuda' && D(false, true, true) === 'en_ayuda', 'D2 · iguales, como dicen; distintas, Ayuda');
    ok(D(true, null, false) === null && D(null, null, false) === null && D(true, null, true) === 'entro' && D(null, false, true, false, true) === 'nollegaron' && D(null, null, true) === 'nadie_dijo' && D(null, true, true, true) === 'en_ayuda', 'D2 · antes del plazo se espera; al vencer, uno solo decide, callados al cliente, y con Ayuda nada solo');
    ok(D(null, false, true) === 'en_ayuda' && D(null, false, false) === null && D(null, true, true) === 'entro', 'S-83 · «no llegaron» sin que el aviso le llegara al cliente: lo decide el equipo');
    ok(M.coverSube({ cover: 1000, after: null }, { cover: 1000, after: { min: 660, cents: 2000 } }) && M.coverSube({ cover: 1000, after: { min: 660, cents: 2000 } }, { cover: 1000, after: { min: 600, cents: 2000 } })
      && !M.coverSube({ cover: 1000, after: { min: 660, cents: 2000 } }, { cover: 1000, after: null }) && !M.coverSube({ cover: 1000, after: null }, { cover: 1000, after: null }), 'cover · sube también por «después de» o si empieza antes; bajar o quedar igual no avisa');

    const u = await A.usuario('CuentasNoche'), B = await A.negocio('nq', 'NEG-NOCHE', 'Prueba cuentas noche');
    const articulo = async () => (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs, deposit_cents) values ($1, 'svc', '{"es":"Mesa cuentas","en":"Tab table"}', 30000, 'mesa', true, 'live', '{"pax":10,"tables":40}'::jsonb, 5000) returning id::text`, [B])).id;
    const IT = await articulo();
    let cod = 2000;
    // llega: minutos desde ahora. noche: días desde esta noche (−1 = anoche).
    const mesa = async ({ llega = 120, noche = 0, st = 'pending', dep = 5000, pay = 'held', det = {}, k = 'mesa' } = {}) => {
      const num = A.num('N');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, door_code, confirmed_at, respond_by)
          values ($1, 'night', 'hzl', $2, $3, $4, ${HOY} + $5::int, 4,
                  $6::jsonb || jsonb_build_object('arrive', (extract(epoch from (now() at time zone 'America/New_York') - (${HOY} + time '12:00')) / 60)::int + $7::int), 0, 0, $8, 'app', $9, gen_random_uuid(), true, $10,
                  case when $4 = 'confirmed' then now() end, case when $4 = 'pending' then now() + interval '30 minutes' end) returning id::text`,
        [num, B, u, st, noche, JSON.stringify({ k, item: IT, hold: 30, cut: -2000, cover_cents: 1000, after: null, svc: { es: 'Mesa cuentas', en: 'Tab table' }, ...det }), llega, dep, dep ? pay : null, String(++cod)])).id;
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
    [r] = await desde(() => N.nocheCliente(u, a.num, 'cancelar', 0));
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
    const delLocal = JSON.stringify([await N.nochePanel(B, d1.num), (await N.nocheHoy(B)).dudas]);
    ok(!/night_said|fue_cli|dijo que s/.test(delLocal), 'el local no recibe la respuesta del cliente mientras falta la suya (ni en los datos de la página)');
    ok(/night_said/.test(JSON.stringify(await N.nocheVista(u, d1.num))), 'el cliente sí ve la suya');
    const d0 = await vieja(); await abre(d0); await N.aclararNoche({ negocio: B }, d0.num, true, u);
    ok((await N.nocheVista(u, d0.num)).duda.no === null && !/night_biz_said|fue_neg|dijo que llegaron/.test(JSON.stringify(await N.nocheVista(u, d0.num))), 'el cliente no recibe el «sí llegaron» del local');
    ok(!(await N.aclararNoche({ usuario: u }, d1.num, false, u)).ok && (await lee(d1)).det.fue_cli === true, 'la respuesta no se cambia');
    [r, av] = await desde(() => N.aclararNoche({ negocio: B }, d1.num, true, u)); o = await lee(d1);
    ok(/va a tu cuenta/.test(de(av, 'noche_duda_fin')[0]?.[3].dinero.es) && /\$50 se cobró y va a su cuenta/.test(de(av, 'biz_noche_duda_fin')[0]?.[3].dinero.es), 'los dos avisos dicen el mismo destino del depósito');
    ok(r.ok && o.d === 'entro' && o.pay === 'captured' && de(av, 'noche_duda_fin').length === 1 && de(av, 'biz_noche_duda_fin').length === 1, 'los dos dicen que sí: entró, el depósito es del local, un aviso a cada uno');
    const d2 = await vieja(); await abre(d2); await N.aclararNoche({ usuario: u }, d2.num, false, u); await N.aclararNoche({ negocio: B }, d2.num, false, u);
    o = await lee(d2); ok(o.d === 'nollegaron' && o.pay === 'captured', 'los dos dicen que no: no llegó, el depósito es del local');
    const d3 = await vieja(); await abre(d3); await N.aclararNoche({ negocio: B }, d3.num, false, u);
    [, av] = await desde(() => N.aclararNoche({ usuario: u }, d3.num, true, u)); o = await lee(d3);
    const ayuda = (x) => q1(`select h.id::text, h.status as st, (select count(*)::int from queue_items i where i.subject_kind = 'help_request' and i.subject_id = h.id::text and i.status = 'open') as cola from help_requests h where h.operation_id = $1::bigint`, [x.op]);
    const h = await ayuda(d3);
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
    let y = await ayuda(d6); ok(y.st === 'escalated' && y.cola === 1, 'y esa Ayuda pasa a la cola del equipo');
    const resuelve = (x) => db.query(`update help_requests set status = 'resolved', resolved_at = now(), closed_by = 'admin', resolution = 'Prueba' where operation_id = $1::bigint`, [x.op]);
    await resuelve(d6); await barrer(d6);
    ok((await lee(d6)).d === 'resuelta' && (await N.nocheVista(u, d6.num)).detalle === 'resuelta' && (await N.nochePanel(B, d6.num)).detalle === 'resuelta', 'el equipo la resuelve: nadie la ve ya en revisión');
    const pide = (x, st) => db.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3, 'otro', 'avisar', 'Prueba', $4)`, [x.op, B, u, st]);
    const d7 = await vieja(); await pide(d7, 'resolved'); await abre(d7); await vence(d7); await barrer(d7); o = await lee(d7);
    ok(o.d === 'nadie_dijo' && o.pay === 'refunded', 'una Ayuda ya resuelta no detiene la devolución');
    const d8 = await vieja(); await pide(d8, 'resolved'); await abre(d8); await N.aclararNoche({ usuario: u }, d8.num, true, u); await N.aclararNoche({ negocio: B }, d8.num, false, u); y = await ayuda(d8);
    ok((await lee(d8)).d === 'en_ayuda' && y.st === 'escalated' && y.cola === 1, 'si dicen cosas distintas y había una resuelta, se abre otra vez y queda en la cola');

    const cobro0 = async (x) => (await q1(`select status as st from payments where operation_id = $1::bigint`, [x.op])).st;
    console.log('S-83 · El local dice «No llegaron» y el cliente calla');
    // El aviso de verdad lo escribe avisos.ts (aquí es de mentira): su fila, con lo que pasó con ella, se pone a mano.
    const fila = (x, s = {}) => db.query(`insert into notifications (user_id, tpl, title, body, ref_kind, ref_id, push_status, sms_status) values ($1, 'noche_duda_no', 'P', 'P', 'night', $2, $3, $4)`, [u, x.num, s.push ?? 'sin_app', s.sms ?? 'no']);
    const estado = (x, s) => db.query(`update notifications set push_status = $2, sms_status = $3 where ref_kind = 'night' and ref_id = $1 and tpl = 'noche_duda_no'`, [x.num, s.push ?? 'sin_app', s.sms ?? 'no']);
    const horasDe = async (x) => Number((await q1(`select round(extract(epoch from (details->>'duda_vence')::timestamptz - now()) / 3600)::int as h from operations where id = $1::bigint`, [x.op])).h);
    const pasa = (x) => db.query(`update operations set details = details || jsonb_build_object('fue_neg_at', now() - interval '49 hours') where id = $1::bigint`, [x.op]);
    const n1 = await vieja(); await abre(n1); await vence(n1); await db.query(`update operations set details = details || jsonb_build_object('duda_vence', now() + interval '2 hours') where id = $1::bigint`, [n1.op]);
    [r, av] = await desde(() => N.aclararNoche({ negocio: B }, n1.num, false, u)); o = await lee(n1);
    t = de(av, 'noche_duda_no');
    ok(r.ok && t.length === 1 && t[0][1] === u && /tu depósito de \$50 se queda con el local/.test(t[0][3].dinero.es) && /en \d+ horas/.test(t[0][3].dinero.es) && /keeps your \$50 deposit/.test(t[0][3].dinero.en) && t[0][3].hora, 'el cliente recibe el aviso en ese momento, con su monto, su plazo y la hora');
    ok(o.d === 'por_aclarar' && o.pay === 'captured' && o.det.duda_vence === undefined && o.det.neg_aviso_at === undefined, 'el aviso todavía no le llegó: no corre ningún plazo');
    let vi = (await N.nocheVista(u, n1.num)).duda;
    ok(vi.no && vi.no.hasta === null && vi.no.monto === 5000 && vi.horas === 48, 'su pantalla ya lo dice, con el monto y 48 horas desde que llegue');
    ok((await N.nochePanel(B, n1.num)).horas > 2, 'el local ve el plazo entero del cliente');
    await fila(n1, { push: 'pendiente', sms: 'respaldo' }); [, av] = await abre(n1);
    ok(!av.length && (await lee(n1)).det.duda_vence === undefined, 'en la campana y en camino: todavía no cuenta, y no se manda otra vez');
    await estado(n1, { push: 'enviado', sms: 'ahorrado' }); await Promise.all([barrer(n1), barrer(n1)]);
    ok(await horasDe(n1) === 48 && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'night_no_told'`, [n1.op])).n === 1, `le llegó: 48 horas completas desde ahí, no las 2 que quedaban (${await horasDe(n1)})`);
    vi = (await N.nocheVista(u, n1.num)).duda; ok(/ a las \d+:\d\d [AP]M$/.test(vi.no.hasta.es) && / at \d+:\d\d [AP]M$/.test(vi.no.hasta.en), `la pantalla dice hasta cuándo (${vi.no.hasta.es})`);
    [, av] = await abre(n1); ok(!av.length && (await lee(n1)).d === 'por_aclarar' && await horasDe(n1) === 48, 'antes del plazo no se decide, no se repite y no se alarga');
    await vence(n1); [, av] = await desde(() => Promise.all([barrer(n1), barrer(n1)])); o = await lee(n1);
    ok(o.d === 'nollegaron' && o.pay === 'captured' && await cobro0(n1) === 'captured' && de(av, 'noche_duda_fin').length === 1 && de(av, 'biz_noche_duda_fin').length === 1, 'calla con el aviso recibido y el plazo vencido: vale lo del local, y se le dice una vez');
    const n2 = await vieja(); await abre(n2); await N.aclararNoche({ negocio: B }, n2.num, false, u); await fila(n2, { sms: 'enviado' }); await barrer(n2);
    [r, av] = await desde(() => N.aclararNoche({ usuario: u }, n2.num, true, u)); o = await lee(n2);
    ok(r.ok && o.d === 'en_ayuda' && o.pay === 'captured' && de(av, 'noche_duda_ayuda').length === 1, '«Sí estuve»: al equipo, y el depósito no se mueve');
    const n3 = await vieja(); await abre(n3); await N.aclararNoche({ negocio: B }, n3.num, false, u); await fila(n3, { sms: 'baja' }); await vence(n3); await barrer(n3);
    ok((await lee(n3)).d === 'por_aclarar', 'sin aviso que le llegue, un plazo viejo no la cierra');
    await pasa(n3); await barrer(n3); o = await lee(n3); ok(o.d === 'en_ayuda' && o.pay === 'captured' && (await ayuda(n3)).cola === 1, 'y si nunca le llega, lo decide el equipo: no pierde el depósito por callar');
    const n4 = await vieja(); await abre(n4); await N.aclararNoche({ negocio: B }, n4.num, false, u); await fila(n4, { sms: 'enviado' }); await barrer(n4); await estado(n4, { sms: 'fallo' }); await vence(n4); await barrer(n4);
    ok((await lee(n4)).d === 'en_ayuda', 'salió y después se supo que no llegó: tampoco lo pierde');
    const n5 = await vieja(); await abre(n5); await vence(n5); r = await N.aclararNoche({ negocio: B }, n5.num, false, u); o = await lee(n5);
    ok(!r.ok && o.d === 'nadie_dijo' && o.pay === 'refunded' && o.det.fue_neg === undefined, 'el local contesta pasado su plazo: no cambia nada y el depósito vuelve');
    // A la vez: el plazo vence con la fila ya bloqueada por otro. La respuesta espera y se rechaza.
    const n6 = await vieja(); await abre(n6); const cy = await db.connect(); await cy.query('begin'); await cy.query(`update operations set details = details || jsonb_build_object('duda_vence', now() - interval '1 second') where id = $1::bigint`, [n6.op]);
    const lenta = N.aclararNoche({ negocio: B }, n6.num, false, u); await new Promise((k) => setTimeout(k, 500)); await cy.query('commit'); cy.release(); r = await lenta;
    ok(!r.ok && r.msg.es && r.msg.en && (await lee(n6)).det.fue_neg === undefined, 'el plazo vence justo mientras contesta: no cuenta');
    const n7 = await vieja({ pay: 'held' }); await abre(n7); await N.aclararNoche({ negocio: B }, n7.num, false, u); await A.cobros.repararPagos(B).catch(() => undefined);
    ok(await cobro0(n7) === 'held', 'mientras el cliente tiene su plazo, lo retenido no se cobra');
    const n8 = await vieja(); await abre(n8); await N.aclararNoche({ negocio: B }, n8.num, false, u); await fila(n8, { push: 'silencio', sms: 'silencio' }); [, av] = await abre(n8);
    const dia = (await q1(`select extract(hour from now() at time zone coalesce((select c.timezone from users x left join cities c on c.id = x.home_city_id where x.id = $1), 'America/New_York')) between 7 and 21 as si`, [u])).si;
    ok(de(av, 'noche_duda_no').length === (dia ? 1 : 0) && (await lee(n8)).det.neg_aviso_at === undefined, `cayó en sus horas de silencio: ${dia ? 'de día se manda otra vez' : 'de noche espera'}`);

    console.log('Con el depósito solo retenido');
    const repara = () => A.cobros.repararPagos(B).catch((e) => console.log(`    (repararPagos: ${String(e.message).slice(0, 120)})`));
    const cobro = cobro0;
    const e1 = await vieja({ pay: 'held' }), e2 = await vieja({ pay: 'held' }), e3 = await vieja({ pay: 'held' }); await abre(e1); await abre(e2); await abre(e3);
    await repara(); ok(await cobro(e1) === 'held', 'por aclarar: el barrido no la cobra ni la suelta');
    const liberar = P.liberar; P.liberar = async () => ({ ok: false, codigo: 'api_error' });
    await vence(e1); [, av] = await desde(() => barrer(e1)); o = await lee(e1);
    ok(o.d === 'nadie_dijo' && o.det.duda_dev == null && !de(av, 'noche_duda_nadie').length, 'si la pasarela no la suelta, no se da por hecho ni se avisa');
    P.liberar = liberar; await repara(); ok(await cobro(e1) === 'released', 'el barrido la suelta: nunca la cobra');
    [, av] = await desde(() => barrer(e1));
    ok((await lee(e1)).det.duda_dev === 'liberada' && de(av, 'noche_duda_nadie').length === 1, 'y entonces se avisa, una vez');
    P.liberar = async () => ({ ok: false, codigo: 'cobrada', cobrado: 5000 });
    await vence(e2); await barrer(e2); P.liberar = liberar; await barrer(e2); o = await lee(e2);
    ok(o.d === 'nadie_dijo' && await cobro(e2) !== 'captured', `si la pasarela ya la había cobrado, se devuelve (${await cobro(e2)})`);
    await N.aclararNoche({ usuario: u }, e3.num, true, u); await N.aclararNoche({ negocio: B }, e3.num, false, u); await repara();
    ok(await cobro(e3) === 'held' && (await lee(e3)).d === 'en_ayuda', 'en revisión: tampoco se cobra');
    await resuelve(e3); await barrer(e3); await repara(); ok(await cobro(e3) === 'captured', 'resuelta sin monto: se cobra para el local');
    const e4 = await vieja({ pay: 'held' }); await abre(e4); await db.query(`update operations set status_detail = 'resuelta', details = details || '{"a_favor":"cliente"}'::jsonb where id = $1::bigint`, [e4.op]); await repara();
    ok(await cobro(e4) === 'released', 'resuelta a favor del cliente: se suelta');

    console.log('«Entraron 0»');
    const c0 = async (min) => { const x = await vieja(); await db.query(`update operations o set details = o.details || jsonb_build_object('in_n', 0, 'llego', false, 'in_at', (o.night_date + time '12:00' + make_interval(mins => (o.details->>'arrive')::int + $2::int)) at time zone 'America/New_York') where id = $1::bigint`, [x.op, min]); const [, w] = await abre(x); return [await lee(x), w]; };
    let [z, w] = await c0(40); ok(z.d === 'nollegaron' && de(w, 'noche_nollego').length === 1 && !de(w, 'noche_duda').length, 'pasado lo que se guarda la mesa: el local la marcó, no se pregunta');
    [z] = await c0(5); ok(z.d === 'por_aclarar', 'antes de esa hora no dice que no llegaron: se pregunta');

    console.log('Local suspendido');
    const s2 = await vieja(); await abre(s2); await db.query(`update businesses set status = 'suspended' where id = $1`, [B]);
    const hoyS = await N.nocheHoy(B); r = await N.aclararNoche({ negocio: B }, s2.num, true, u); const pS = await N.nochePanel(B, s2.num);
    await db.query(`update businesses set status = 'active' where id = $1`, [B]);
    ok(hoyS.dudas.some((q) => q.numero === s2.num) && !hoyS.mesas.length && r.ok && pS?.fueNeg === true, 've la mesa sin marcar y puede contestar');

    console.log('S-46');
    const poner = (id, st) => db.query(`update items set status = $2 where id = $1::bigint`, [id, st]);
    const I2 = await articulo(), v1 = await mesa({ det: { item: I2 } }), v2 = await mesa({ det: { item: I2 } });
    await db.query(`update operations set status = 'change_proposed' where id = $1::bigint`, [v2.op]);
    await A.propuesta(v2.op, u, new Date(Date.now() + 18e5).toISOString(), { m: 700 });
    await poner(I2, 'hidden');
    const r1 = await N.responderMesa(B, v1.num, 'confirmar', u), ver = async () => (await N.nocheVista(u, v2.num)).alt, rc = await N.nocheCliente(u, v2.num, 'aceptar', await ver());
    ok(!r1.ok && r1.msg.es && r1.msg.en && (await lee(v1)).st === 'pending' && await cobro(v1) === 'held', 'el local: no, y nada se escribió');
    ok(!rc.ok && rc.msg.es && rc.msg.en && (await lee(v2)).st === 'change_proposed' && await cobro(v2) === 'held', 'el cliente: no, y nada se escribió');
    // A la vez: quien cambia el artículo primero manda.
    await poner(I2, 'live'); const cx = await db.connect(); await cx.query('begin'); await cx.query(`update items set status = 'hidden' where id = $1::bigint`, [I2]);
    const espera = N.responderMesa(B, v1.num, 'confirmar', u); await new Promise((k) => setTimeout(k, 400)); await cx.query('commit'); cx.release();
    ok(!(await espera).ok && (await lee(v1)).st === 'pending', 'dos a la vez: espera y no');
    ok((await N.responderMesa(B, v1.num, 'nohay', u)).ok, '«No hay mesa» sigue valiendo');
    await db.query(`update businesses set modules_off = '{"rsv":{"es":"Prueba"}}'::jsonb where id = $1`, [B]); await poner(I2, 'live');
    const v3 = await mesa({ det: { item: I2 } }), p1 = await N.responderMesa(B, v3.num, 'confirmar', u), p2 = await N.nocheCliente(u, v2.num, 'aceptar', await ver());
    ok(!p1.ok && !p2.ok && (await lee(v3)).st === 'pending' && (await lee(v2)).st === 'change_proposed', 'con las reservas en pausa: no, a los dos');
    await db.query(`update businesses set modules_off = '{}'::jsonb where id = $1`, [B]);
    const sinVer = await N.nocheCliente(u, v2.num, 'aceptar'); ok(!sinVer.ok && sinVer.mesa?.m === 700 && (await lee(v2)).st === 'change_proposed', 'S-48 · sin lo que la pantalla enseñó no se acepta, y contesta lo de ahora');
    ok((await N.nocheCliente(u, v2.num, 'aceptar', sinVer.mesa)).ok && (await lee(v2)).st === 'confirmed', 'vigente: se confirma');
    const tarde = await N.aclararNoche({ negocio: B }, d4.num, true, u); ok(!tarde.ok, 'contestar después de cerrada se rechaza');

    console.log('S-62');
    const x1 = await mesa({ st: 'confirmed', pay: 'captured' }), x2 = await mesa({ st: 'confirmed', pay: 'held' });
    for (const visto of [undefined, 0, 4999]) { const z = await N.nocheCliente(u, x1.num, 'cancelar', visto); ok(!z.ok && z.cargo === 5000 && z.msg.es && z.msg.en && (await lee(x1)).st === 'confirmed', `tarde, con «${visto}» visto: no se cancela y dice lo de ahora`); }
    const c2 = await Promise.all([N.nocheCliente(u, x1.num, 'cancelar', 5000), N.nocheCliente(u, x1.num, 'cancelar', 5000)]);
    ok(c2.filter((z) => z.ok).length === 1 && c2.every((z) => z.ok || z.cargo === undefined) && await cobro(x1) === 'captured', 'dos toques: una cancelación; al otro se le dice que ya cambió');
    ok((await N.nocheCliente(u, x2.num, 'cancelar', 0)).ok && await cobro(x2) === 'released', 'tarde y solo retenido: no cuesta nada y se suelta');

    console.log('En revisión y a punto de caducar');
    const w1 = await vieja({ pay: 'held' }), w2 = await vieja({ pay: 'held' }), pri = async (x) => (await q1(`select q.priority as p from queue_items q join help_requests h on h.id::text = q.subject_id and q.subject_kind = 'help_request' where h.operation_id = $1::bigint and q.status = 'open'`, [x.op])).p;
    for (const x of [w1, w2]) { await abre(x); await N.aclararNoche({ usuario: u }, x.num, true, u); await N.aclararNoche({ negocio: B }, x.num, false, u); }
    await db.query(`update payments set held_at = now() - interval '121 hours' where operation_id = $1::bigint`, [w1.op]); await barrer(w1); await barrer(w2);
    ok(await pri(w1) === 'alta' && await pri(w2) === 'normal', 'faltan menos de 48 horas para que la tarjeta la suelte: sube en la cola; la otra, no');

    console.log('Los datos que se descargan');
    const e5 = await vieja(); await abre(e5); await N.aclararNoche({ negocio: B }, e5.num, false, u);
    const enTx = async (f) => { const k = await db.connect(); try { await k.query('begin'); const r = await f(k); await k.query('commit'); return r; } catch (e) { await k.query('rollback'); throw e; } finally { k.release(); } };
    const { cargar } = require('../lib/ts-servidor.cjs'), AC = cargar('apps/web/lib/acceso-db.ts', { './db': { db: () => db, tx: enTx } }), Dx = { db: () => db, tx: (f) => f(db) };
    const X9 = cargar('apps/web/lib/datos/exportar.ts', { '../salud-espera': { TABLA_ESPERA: 'health_waits' }, '../salud-fila': { TABLA_FILA: 'health_queue' }, '../reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), '../solicitud-cerrada': cargar('apps/web/lib/solicitud-cerrada.ts', { './fotos-privadas': { DESTINO_VIVO: 'true' } }), '../fotos-decision': cargar('apps/web/lib/fotos-decision.ts'), '../operacion-delicada': cargar('apps/web/lib/operacion-delicada.ts'), '../db': Dx, '../acceso-db': AC, './mapa': cargar('apps/web/lib/datos/mapa.ts', { '../db': Dx, '../../../../packages/db/mapa-de-datos.json': require('../../packages/db/mapa-de-datos.json') }), '../csv': cargar('apps/web/lib/csv.ts'), '../pases/zip': cargar('apps/web/lib/pases/zip.ts') });
    const baja = async (L) => JSON.stringify(await X9.vistaPrevia(L.filter((z) => z.nombre.startsWith('operaciones') || z.tabla === 'operations'), db, 500));
    const mio = async () => baja(await X9.datosDeCuenta(u));
    ok((await mio()).includes(e5.num) && (await q1(`select details ? 'fue_neg' as si from operations where id = $1::bigint`, [e5.op])).si, 'su reserva sale en su archivo');
    const suya = async () => { const L = (await X9.vistaPrevia((await X9.datosDeCuenta(u)).filter((z) => z.tabla === 'operations'), db, 500)).flatMap((z) => z.filas); return L.find((z) => z.number === e5.num).details; };
    ok(!Object.keys(await suya()).some((z) => z.startsWith('fue_neg')), 'por aclarar: lo que contestó el local no va en el archivo del cliente');
    ok(!/fue_cli|fue_neg|dijo que/.test(await baja(X9.datosDeNegocio(B))), 'ni lo del cliente en el del local');
    await N.aclararNoche({ usuario: u }, e5.num, false, u); ok((await suya()).fue_neg === false, 'ya cerrada, sale entera');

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
    await db.query(`update operations set details = details || '{"cover_cents":3000}'::jsonb where business_id = $1 and kind = 'night' and status = any('{pending,change_proposed,confirmed}')`, [B]);
    ok(!(await covers(() => pon(2000, null, null))).length, 'a quien ya copió un cover mayor no se le dice que subió');

    const T = (await db.query(`select key, body from notif_templates where key like '%noche_duda%' or key in ('noche_cover', 'biz_noche_alt_ok_dinero')`)).rows;
    ok(T.length === 11 && T.every((x) => x.body.es && x.body.en) && !/Esta noche/.test(T.find((x) => x.key === 'noche_cover').body.es), 'las plantillas existen en ES/EN y la del cover vale para cualquier noche');
  } catch (x) { A.fallo(x); }
  await A.cerrar('noche-cuentas');
})();
