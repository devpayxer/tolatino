// La Ayuda es de quien vendió: la lista, el detalle, responder, devolver, reponer, los avisos y las fotos, con un negocio que cambia de dueño por el camino real (negocio-cambios › ponerDueno).
// Archivos REALES contra la base, con el rol de la app. Uso: node pruebas/e2e/ayuda-de-su-dueno.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
(async () => {
  const fsq = require('fs').existsSync(require('path').join(require('../lib/entorno.cjs').RAIZ, 'apps/web/lib/de-quien-sql.ts'));
  const K = await require('../lib/comida-local.cjs')('ayudasu', 'Cocina de la ayuda'), { B, DU, q, q1, persona, pide, crypto } = K;
  const AY = K.L('ayuda'), AC = K.L('ayuda-cita'), PED = K.L('pedidos'), COB = K.L('cobros'), NC = K.L('negocio-cambios'), FP = K.L('fotos-privadas'), GR = K.L('garantia-reclamo'), DBL = K.L('db');
  try {
    await q(`delete from stripe_accounts where business_id = $1`, [B]);
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const ana = await persona('Ana'), plato = await K.plato('Arroz', 'Rice', 1200);
    const vende = async () => {
      const r = await pide(ana, [{ item: plato, ch: {}, q: 1 }]); if (!r.ok) throw new Error(JSON.stringify(r));
      const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const x = await q1(`select id::text from operations where number = $1`, [r.numero]); await COB.cobrarOperacion(x.id);
      await K.mueve(x.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`); return { id: x.id, num: r.numero };
    };
    const cita = async (st = 'done') => q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, done_at, scheduled_at)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2::uuid, $3, '{"rubro":"belleza","svc":{"es":"Corte","en":"Haircut"}}', 2000, 2000, 'none', gen_random_uuid(), true, now(), now() - interval '2 hours') returning id::text, number as num`, [B, ana, st]);
    const pideAyuda = async (o, cita) => { const r = cita ? await AC.pedirAyudaCita(ana, o.num, { reason: 'espera', wants: 'avis', body: 'zztexto de la cita', fotos: [] }) : await AY.pedirAyuda(ana, o.num, { reason: 'frio', items: [{ n: 'Arroz', q: 1 }], wants: 'reponer', body: 'zztexto del pedido' }); if (!r.ok) throw new Error(JSON.stringify(r)); };
    const ayuda = (o) => q1(`select h.id::text, h.status, h.reply, (select count(*)::int from queue_items q where q.subject_kind = 'help_request' and q.subject_id = h.id::text and q.status = 'open') as caso from help_requests h where h.operation_id = $1::bigint`, [o.id]);
    const foto = async (h) => { const id = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'help', $2, '/api/medios/privada/' || $1::text, $3::uuid, 'visible', true)`, [id, h, ana]); return id; };
    const avisos = async (u) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and ref_kind = 'help'`, [u])).n;
    const ve = async (u, p, c, f) => ({ lista: (await AY.ayudasNegocio(B)).some((x) => x.num === p.num), det: !!(await AY.ayudaPanel(B, p.num)), citas: (await AC.ayudasCitasNegocio(B)).some((x) => x.num === c.num), cita: !!(await AC.ayudaCitaPanel(B, c.num)), foto: (await FP.permisoFotoPrivada(DBL.db(), f, { userId: u })).ok });

    console.log('Con su dueño');
    const p1 = await vende(), c1 = await cita(), p2 = await vende(), c2 = await cita(); await pideAyuda(p1); await pideAyuda(c1, true);
    const f1 = await foto((await ayuda(p1)).id);
    { const x = await ve(DU, p1, c1, f1); ok(Object.values(x).every(Boolean), 've su lista, el detalle, la cita y la foto', x); }
    { const n = await avisos(DU); await AY.avisarAyuda(p1.num, 'biz_help'); ok((await avisos(DU)) === n + 1, 'y le llega su aviso'); }

    console.log('Cambia de dueño');
    const NU = await persona('Nueva'); await DBL.tx((c) => NC.ponerDueno(c, B, NU, 'transfer', null));
    { const a = await ayuda(p1), b = await ayuda(c1); ok(a.status === 'escalated' && a.caso === 1 && b.status === 'escalated' && b.caso === 1, 'lo que estaba abierto pasa al equipo, con su caso', { a, b }); }
    { const x = await ve(NU, p1, c1, f1); ok(!Object.values(x).some(Boolean), 'quien llega no lee nada de eso', x); ok((await FP.permisoFotoPrivada(DBL.db(), f1, { userId: ana })).ok, 'y quien pidió la ayuda sigue viendo su foto'); }

    console.log('Se pide después, sobre algo de antes');
    await pideAyuda(p2); await pideAyuda(c2, true); const n0 = await avisos(NU), f2 = await foto((await ayuda(p2)).id);
    { const x = await ve(NU, p2, c2, f2); ok(!Object.values(x).some(Boolean), 'tampoco la ve', x); }
    { const r = await AY.reponerPedido(B, p2.num, 'Te lo repongo', NU); ok(!r.ok && !(await q1(`select 1 as x from operations where details->>'repone' = $1`, [p2.num])), 'no la repone', r); }
    { const r = await AY.responderAyuda(B, p2.num, 'Te contesto yo', NU); ok(!r.ok && !(await ayuda(p2)).reply, 'ni la contesta', r); }
    { const r = await AC.responderAyudaCita(B, c2.num, { decision: 'no', texto: 'No se puede', clave: crypto.randomUUID(), visto: null }, NU, true); ok(!r.ok && !(await ayuda(c2)).reply, 'ni contesta la de la cita', r); }
    await AY.avisarAyuda(p2.num, 'biz_help'); await AC.avisarAyudaCita(c2.num, 'biz_help_cita'); await AC.avisarAyudaCita(c2.num, 'biz_help_rev');
    ok((await avisos(NU)) === n0, 'ni le llega el aviso', { n0, n: await avisos(NU) });
    { const a = await ayuda(p2), b = await ayuda(c2); ok(a.status === 'escalated' && a.caso === 1 && b.status === 'escalated' && b.caso === 1, 'y la atiende el equipo desde el principio, una sola vez', { a, b }); }
    const SQ = fsq ? K.L('de-quien-sql') : null, LU = K.L('lugar-pedido');
    { const r = SQ && (await DBL.db().query(`select ${SQ.VENTA_DE_HOY('p')} as suyo from operations o cross join lateral (select o.business_id, o.id as operation_id) p where o.number = $1`, [p2.num])).rows[0]; ok(r?.suyo === false, 'devolver dinero de ese pedido no es suyo', r); } // lo que miran «Devolver dinero», la mesa y «Faltó»
    { await K.mueve(p2.id, `update operations set done_at = now() - interval '3 days' where id = $1::bigint`); const r = (await DBL.db().query(`select ${LU.VE_AL_CLIENTE('o')} as dir, ${LU.VE_LA_NOTA('o')} as nota, ${K.L('ve-telefono').VE_TELEFONO('o')} as tel from operations o where o.id = $1::bigint`, [p2.id])).rows[0];
      ok(!r.dir && !r.nota && !r.tel, 'esa ayuda tampoco le abre la dirección, la nota ni el teléfono', r); }
    { const m = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, sent_at, done_at) values ('MQ-' || (900000 + (random() * 90000)::int), 'dine_in', 'hzl', $1, $2::uuid, 'done', '{}', 1000, 1000, 'none', gen_random_uuid(), true, now() - interval '1 day', now() - interval '1 day') returning number as num`, [B, ana]);
      const r = await K.L('mesa-qr-cobro').devolverMesa(B, m.num, { centavos: 500, motivo: 'prueba de mesa', actorId: NU, visto: { devuelto: 0 }, clave: crypto.randomUUID() }); ok(!r.ok && /dueño anterior/.test(r.msg.es), 'ni devuelve lo de una mesa de antes', r); }

    console.log('Lo que el dueño de antes ofreció en persona');
    { const c = await cita(); await q(`update operations set sent_at = now() - interval '1 day', done_at = now() - interval '5 hours' where id = $1::bigint`, [c.id]); await pideAyuda(c, true); const h = await ayuda(c);
      await q(`update help_requests set status = 'answered', decision = 'alt', offer_cents = 500, reply = 'Te devuelvo cinco', reply_at = now(), reply_by = $2::uuid where id = $1::bigint`, [h.id, DU]);
      const r = await AC.citaAyudaCliente(ana, c.num, 'aceptar', crypto.randomUUID()); ok(!r.ok && /cambió de dueño/.test(r.msg.es) && (await ayuda(c)).status === 'answered', 'no se acepta algo que nadie va a dar', r);
      const s = await AC.citaAyudaCliente(ana, c.num, 'revisar', crypto.randomUUID()); ok(s.ok && (await ayuda(c)).status === 'escalated', 'y con «pedir revisión» lo arregla el equipo', s); }

    console.log('La visita de hoy, reservada antes');
    { const pone = async (motivo, antes) => { const c = await cita(); await q(`update operations set sent_at = now() - interval '1 day'${antes ? ", done_at = now() - interval '5 hours', scheduled_at = now() - interval '6 hours'" : ''} where id = $1::bigint`, [c.id]);
        await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, $4, 'avisar', '')`, [c.id, B, ana, motivo]); return c; };
      const a = await pone('sifui'), b = await pone('sifui', true); await q(`update operations set done_at = now() + interval '1 second' where id = $1::bigint`, [a.id]); const L = (await AC.ayudasCitasNegocio(B)).map((x) => x.num);
      ok(L.includes(a.num) && !L.includes(b.num), '«Sí fui» lo contesta quien la atendió: quien llega, si fue después', { L, a: a.num, b: b.num });
      await AY.escalarVencidas(); const ea = await ayuda(a), eb = await ayuda(b); ok(ea.status === 'open' && eb.status === 'escalated' && eb.caso === 1, 'y el de una visita de antes lo decide el equipo, sin esperar', { ea, eb }); }

    console.log('Lo urgente y cómo terminó');
    { const c = await cita(); await q(`update operations set sent_at = now() - interval '1 day', done_at = now() - interval '5 hours' where id = $1::bigint`, [c.id]); await q(`update help_requests set created_at = now() - interval '2 days' where user_id = $1::uuid and status = 'escalated'`, [ana]);
      await q(`update businesses set category_id = 'NEG-NINOS' where id = $1`, [B]); const r = await AC.pedirAyudaCita(ana, c.num, { reason: 'cuidado', wants: 'avis', body: 'zzno me sentí bien ahí', fotos: [] }); await q(`update businesses set category_id = 'NEG-FOOD' where id = $1`, [B]);
      const x = await q1(`select q.priority as p, count(*) over ()::int as n from queue_items q join help_requests h on q.subject_kind = 'help_request' and q.subject_id = h.id::text where h.operation_id = $1::bigint`, [c.id]);
      ok(r.ok && x?.p === 'alta' && x.n === 1, 'un caso urgente de algo de antes entra a la cola con prioridad alta', { r, x }); }
    { const c = await cita(); await q(`update operations set sent_at = now() - interval '1 day', done_at = now() - interval '5 hours', scheduled_at = now() - interval '6 hours', status_detail = 'noshow' where id = $1::bigint`, [c.id]);
      await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'sifui', 'avisar', '')`, [c.id, B, ana]);
      await K.mueve(c.id, `update help_requests set created_at = now() - interval '9 days', respond_by = now() - interval '8 days' where operation_id = $1::bigint`);
      const n = async () => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [NU])).n, x = await n(); await K.L('cita-no-llego').barrerSiFui();
      const h = await ayuda(c); ok(h.status === 'open' && (await n()) === x, 'el «Sí fui» de una visita de antes no se resuelve solo ni se le cuenta a quien llega', { h, x, y: await n() }); }

    console.log('Lo que vende quien llega');
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}dos`]);
    await q(`update help_requests set created_at = now() - interval '2 days' where user_id = $1::uuid and status = 'escalated'`, [ana]); // el tope del día no es de esta prueba
    const c3 = await cita(); await pideAyuda(c3, true); ok((await AC.ayudasCitasNegocio(B)).some((x) => x.num === c3.num) && (await ayuda(c3)).status === 'open', 'sí lo ve y lo contesta, como siempre');

    console.log('Quien hizo el trabajo y recibió el dinero');
    const limpiaTope = () => q(`update help_requests set created_at = now() - interval '2 days' where user_id = $1::uuid`, [ana]);
    const cobra = (o, cuenta, cuando) => q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, captured_at, simulated, cuenta_cobro, created_at)
      values ($1::bigint, $2::uuid, $3, 'hzl', 'extra', (select count(*)::int + 1 from payments where operation_id = $1::bigint), 'card', $4, 1000, 1000, 0, 'captured', now(), now(), true, $5, now() + $6::interval) returning id::text, cuenta_cobro as cta`, [o.id, ana, B, `pi_sim_as_${crypto.randomBytes(6).toString('hex')}`, cuenta, cuando]);
    const VIEJA = `acct_sim_${B}`, NUEVA = `acct_sim_${B}dos`; // la de antes ya quedó en las pasadas
    ok(!!(await q1(`select 1 as x from stripe_accounts_past where business_id = $1 and stripe_account_id = $2`, [B, VIEJA])), 'la cuenta de antes quedó guardada como de otra persona');
    const caso = async (pagos, hecha = '1 second') => { await limpiaTope(); const c = await cita(); await q(`update operations set sent_at = now() - interval '1 day' where id = $1::bigint`, [c.id]); await K.mueve(c.id, `update operations set done_at = now() + $2::interval where id = $1::bigint`, [hecha]);
      for (const [cta, cuando] of pagos) await cobra(c, cta, cuando); if (pagos.some((x) => !x[0])) await K.mueve(c.id, `update payments set cuenta_cobro = null where operation_id = $1::bigint`); await pideAyuda(c, true); return { c, a: await ayuda(c), ve: (await AC.ayudasCitasNegocio(B)).some((x) => x.num === c.num) }; };
    const suya = (r) => r.ve && r.a.status === 'open' && r.a.caso === 0, equipo = (r) => !r.ve && r.a.status === 'escalated' && r.a.caso === 1;
    { const r = await caso([[NUEVA, '0']]); ok(suya(r), 'reservada antes, hecha y cobrada por quien llega: la contesta quien llega', r); }
    { const r = await caso([]); ok(suya(r), 'sin nada pagado en la app, también', r); }
    { const r = await caso([[VIEJA, '-1 day'], [NUEVA, '0']]); ok(equipo(r), 'con un pago de cada quien, el equipo', r); }
    { const r = await caso([[VIEJA, '-1 day']]); ok(equipo(r), 'hecha por quien llega y cobrada por quien estaba, el equipo', r); }
    { const r = await caso([[NUEVA, '0']], '-5 hours'); ok(equipo(r), 'hecha por quien estaba y cobrada por quien llega, el equipo', r); }
    { const r = await caso([[null, '-1 day']]); ok(equipo(r), 'si no consta a qué cuenta fue, cuenta el día en que se pagó', r); }

    { const contesta = async (cta, cuando) => { await limpiaTope(); const c = await cita(); await K.mueve(c.id, `update operations set sent_at = now() - interval '1 day', scheduled_at = now() - interval '1 second', done_at = now() + interval '1 second', status_detail = 'noshow' where id = $1::bigint`);
        await cobra(c, cta, cuando); await K.mueve(c.id, `update payments set kind = 'deposit' where operation_id = $1::bigint`); await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'sifui', 'devolver', '')`, [c.id, B, ana]);
        const visto = (await AC.ayudasCitasNegocio(B)).find((x) => x.num === c.num)?.visto ?? (await DBL.db().query(`select ${K.L('visto-colas').VISTO_AYUDA_SQL('h')} as v from help_requests h where h.operation_id = $1::bigint`, [c.id])).rows[0].v, x = (decision) => AC.responderAyudaCita(B, c.num, { decision, texto: 'Sí, sí llegó', clave: crypto.randomUUID(), visto }, NU, true);
        const r = await x('ok'), n = (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [c.id])).n, a = await ayuda(c), s = r.ok ? null : await x('no'), z = await ayuda(c); return { r, n, a, s, z }; };
      const v = await contesta(VIEJA, '-1 day'), m = await contesta(NUEVA, '0');
      ok(!v.r.ok && /dueño anterior/.test(v.r.msg.es) && v.n === 0 && v.a.status === 'open' && v.s.ok && v.z.status === 'escalated', 'quien atendió cuenta qué pasó, pero no devuelve lo que cobró otra persona: lo decide el equipo', v); ok(m.n === 1 && !/dueño anterior/.test(m.r.msg?.es ?? ''), 'lo que cobró quien la atendió, sí: su devolución sale a hacerse', m); }

    console.log('Lo que queda a medias al cambiar');
    { await limpiaTope(); const r = await caso([], '-5 hours'); await K.mueve(r.c.id, `update help_requests set status = 'open', escalated_at = null, escalated_by = null, respond_by = now() + interval '40 hours' where operation_id = $1::bigint`); await q(`delete from queue_items where subject_kind = 'help_request' and subject_id = $1`, [r.a.id]);
      await AY.escalarVencidas(); const a = await ayuda(r.c); ok(a.status === 'escalated' && a.caso === 1, 'una que quedó abierta sin dueño pasa al equipo en la vuelta siguiente, sin esperar a que venza', a); }
    { await limpiaTope(); const c = await cita('confirmed'); await K.mueve(c.id, `update operations set sent_at = now() - interval '1 day', done_at = null, status_detail = 'in', details = details || '{"rubro":"hogar"}' where id = $1::bigint`); await cobra(c, VIEJA, '-1 day');
      const por = { status: 'open', reason: 'cobro', wants: 'avisar', body: 'zzantes', amount: null, por: {} };
      await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, first_version, widened_at) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'noatendio', 'avisar', '', $4::jsonb, now())`, [c.id, B, ana, JSON.stringify(por)]);
      const si = await K.L('citas-no-atendida').yaLlegaron(c.id, B, ana), a = await ayuda(c), m = await q1(`select reason from help_requests where id = $1::bigint`, [a.id]); ok(si && m.reason === 'cobro' && a.status === 'escalated' && a.caso === 1, '«Ya llegaron»: la que había vuelve, y como el dinero lo recibió otra persona, al equipo', { si, a, m }); }

    console.log('El equipo no repone lo de antes');
    { const EQ = await persona('Equipo'), staff = { id: EQ, role: 'admin', colas: ['sop', 'mano'], cities: [], ciudadesRol: [], ver: () => true, puede: () => true };
      await q(`insert into staff_members (user_id, role, status, cities) values ($1::uuid, 'admin', 'active', '{}')`, [EQ]);
      const ST = { 'apps/web/lib/admin.ts': { staff: async () => staff, requerir: async () => staff, auditar: async () => undefined }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
      const { cargarApp } = require('../lib/ts-servidor.cjs'), ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', ST), COL = cargarApp('apps/web/lib/admin-colas.ts', ST), cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1 and details ? 'repone'`, [B])).n;
      const de = async (o) => (await q1(`select q.id::text from queue_items q join help_requests h on q.subject_kind = 'help_request' and q.subject_id = h.id::text where h.operation_id = $1::bigint and q.status = 'open'`, [o.id]))?.id;
      const cs = await de(p2), ficha = await COL.caso(staff, cs), antes = await cuantos(), r = await ACO.reponerSop(cs, 'Te lo reponemos sin costo.', ficha?.ayuda?.visto);
      ok(ficha?.ayuda?.deOtro === true && !r.ok && /cambió de dueño/.test(r.mensaje) && (await cuantos()) === antes, 'de una venta de antes no nace un pedido en la cocina de quien llega, y la ficha lo dice', { deOtro: ficha?.ayuda?.deOtro, r });
      await limpiaTope(); const pn = await vende(); await pideAyuda(pn); await q(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'user' where operation_id = $1::bigint`, [pn.id]); const hn = await ayuda(pn);
      await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl')`, [hn.id, B]); const cn = await de(pn), fn = await COL.caso(staff, cn), rn = await ACO.reponerSop(cn, 'Te lo reponemos sin costo.', fn?.ayuda?.visto);
      ok(fn?.ayuda?.deOtro === false && rn.ok && (await cuantos()) === antes + 1, 'de una suya sí, como siempre', { deOtro: fn?.ayuda?.deOtro, rn }); }

    console.log('La disputa con el banco');
    { const DI = K.L('disputas'), todos = async () => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [NU])).n, LU2 = LU;
      const disputa = async (cuenta, cuando) => { const o = await vende(); await K.mueve(o.id, `update operations set done_at = now() - interval '3 days' where id = $1::bigint`); await K.mueve(o.id, `update payments set cuenta_cobro = $2, created_at = now() + $3::interval where operation_id = $1::bigint`, [cuenta, cuando]); const p = await q1(`select id::text from payments where operation_id = $1::bigint`, [o.id]);
        const d = await q1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 500, 'general', 'needs_response', true) returning id::text`, [`dp_sim_${crypto.randomBytes(5).toString('hex')}`, p.id, o.id, B]);
        const a = await todos(), r1 = await DI.avisarDisputa({ id: d.id, biz: B, op: o.id }, 500), n1 = (await todos()) - a, nota = (await DBL.db().query(`select ${LU2.VE_LA_NOTA('o')} as nota, ${K.L('ve-telefono').VE_TELEFONO('o')} as tel from operations o where o.id = $1::bigint`, [o.id])).rows[0];
        const r2 = await DI.avisarCierreDisputa({ id: d.id, biz: B, op: o.id, st: 'lost' }), n2 = (await todos()) - a - n1; return { r1, n1, r2, n2, ...nota }; };
      { const r = await disputa(VIEJA, '-1 day'); ok(r.n1 === 0 && r.n2 === 0 && r.r1 === undefined && r.r2 === undefined && !r.nota && !r.tel, 'la de un cobro de antes no se le cuenta a quien llega, ni le abre la nota o el teléfono', r); }
      { const r = await disputa(NUEVA, '0'); ok(r.n1 === 1 && r.n2 === 1 && r.nota && r.tel, 'la de un cobro suyo sí, como siempre', r); } }

    console.log('El negocio se queda sin dueño');
    { await limpiaTope(); const pv = await vende(); await pideAyuda(pv); await q(`update businesses set owner_user_id = null where id = $1`, [B]);
      const SQ2 = K.L('de-quien-sql'), L = (await AY.ayudasNegocio(B)).map((x) => x.num), r = (await DBL.db().query(`select ${SQ2.AYUDA_DE_HOY('p')} as si from operations o cross join lateral (select o.business_id, o.id as operation_id, 'otro'::text as reason) p where o.number = any($1)`, [[p2.num, c2.num]])).rows;
      ok(!L.includes(p2.num) && !L.includes(c2.num) && r.length === 2 && r.every((x) => x.si === false), 'lo de quien estaba antes sigue sin ser de nadie más', { L, r }); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
