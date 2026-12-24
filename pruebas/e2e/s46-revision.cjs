// S-46 (decisión IY, segunda parte) · Lo pagado que ya iba en camino y el anuncio suelto, con los archivos REALES y la pasarela simulada, sin servidor:
//   1. Un pedido en camino y un trabajo ya empezado de un negocio frenado quedan en revisión, con 24 horas; la persona lee para cuándo le contestamos, una vez, sin el porqué.
//   2. El caso no se cierra con pagos por decidir. Devolverlo la cierra; dejarlo como está pide motivo y permiso, y la persona recibe la respuesta; soltar los pagos cierra las suyas.
//   3. Vencido el plazo: una alerta de dinero, una vez; se cierra sola al decidir. Lo que está en disputa no entra.
//   4. Un anuncio suelto oculto por seguridad: a quien pidió verlo se le avisa una vez; lo pagado que es solo de él vuelve; un pedido con algo más sigue; por otra causa, nada.
//   5. La base: congelar o soltar los pagos de una persona del equipo es solo del equipo o del sistema; la causa «suspension» por seguridad lleva el texto neutro.
//   6 y 6b. Seguridad · S-96.  7. Lo que lee el negocio por seguridad es una frase fija, sin el motivo del equipo ni números.
// Guarda de verdad y al final deja sus negocios ocultos y lo suyo cancelado. Uso: node pruebas/e2e/s46-revision.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const J = JSON.stringify, ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + J(d).slice(0, 600)}`); } };
const RUN = randomBytes(4).toString('hex'), RAZON = `Fraude con tarjetas ${RUN}`;
const DELATA = /fraude|fraud|suspen|sanci|sanction|clos|cerr|motivo|reason|borr|delet|expuls|banned|congel|frozen/i;

(async () => {
  const pool = () => new Pool({ connectionString: ENT.DBURL, max: 4 }), A = pool(), B = pool(), negocios = [], personas = [];
  const pausas = []; let SES = null, S = null, antes = null;
  const proceso = (P) => {
    const db = () => ({ connect: () => P.connect(), query: (t, p) => P.query(t, p) });
    const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const D = { db, tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
    const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), cp = PAS.pasarela.cuentaPagos.bind(PAS.pasarela);
    PAS.pasarela.cuentaPagos = async (a, p) => { pausas.push([a, p]); return cp(a, p); };
    const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, J(a.before ?? null), J(a.after ?? null), a.reason ?? null]);
    const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, requerir: async () => SES, auditar } };
    return (f) => cargarApp(`apps/web/${f}.ts`, ST);
  };
  const LA = proceso(A), LB = proceso(B), q = async (t, p) => (await A.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  try {
    antes = (await v1(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`)).enabled;
    S = await A.connect(); await S.query('set session_replication_role = replica'); // el que siembra
    const { telNuevo } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => { const u = (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), nom])).id; personas.push(u); return u; };
    const borrar = (u, si) => q(`update users set delete_at = case when $2::boolean then now() + interval '30 days' end where id = $1::uuid`, [u, si]);
    let k = 0, num = 700000000 + Number.parseInt(RUN.slice(0, 5), 16) * 100;
    const negocio = async (dueno, { cat = 'NEG-HOGAR', cuenta = true } = {}) => {
      const b = `s46r-${RUN}-${++k}`; negocios.push(b);
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::uuid)`, [b, cat, `Casa ${RUN} ${k}`, dueno]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [b, dueno]);
      if (cuenta) await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      return b;
    };
    const silla = async (b) => { const m = (await v1(`insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'active', 'Silla') returning id::text`, [b])).id; await q(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1::uuid, $2, $3, 'enabled', true, true, true)`, [m, b, `acct_sim_m${RUN}${++k}`]); return m; };
    const estado = (b, st) => q(`update businesses set status = $2, status_reason = $3, status_at = now() where id = $1`, [b, st, st === 'active' ? null : RAZON]);
    const PRE = { appointment: 'C', order: '', market_order: 'M', hold: 'A', private_event: 'EP', plan: 'PL', table: 'R' };
    const op = async (b, u, kind, { st = 'pending', acepto = false, det = {}, cuando = '3 days', pago = null, monto = 5000, dt = null } = {}) => {
      // Un pedido lleva sus cargos de verdad (los de la regla vigente): lo que vuelve los incluye.
      let M = { regla: null, servicio: 0, pequeno: 0 }; const sub = monto;
      if (kind === 'order') { M = await v1(`select v.regla_id as regla, k.servicio, k.pequeno from margen_vigente('hzl') v, margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1::int, true) k`, [sub]); monto += M.servicio + M.pequeno; }
      const numero = `${PRE[kind]}${PRE[kind] ? '-' : ''}${++num}`;
      const id = (await S.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, total_cents, subtotal_cents, margin_rule_id, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents, duration_min, respond_by)
        values ($1, $2, 'hzl', $3, $4::uuid, $5, $10, $6::jsonb, $11, $12, $13, case when $2 = 'market_order' then 'local' else 'app' end, now() - interval '1 hour', case when $7::boolean then now() - interval '1 hour' end, now() + $8::interval, $9::uuid, true, $14, $15, 60, now() + interval '1 day') returning id::text`, [numero, kind, b, u, st, J(det), acepto, cuando, randomUUID(), dt, monto, sub, M.regla, M.servicio, M.pequeno])).rows[0].id;
      let pid = null; const pi = `pi_sim_${randomBytes(9).toString('hex')}`;
      if (pago) await S.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, $2, 'acct_sim_' || $3, case when $4 = 'captured' then 'succeeded' else 'requires_capture' end, case when $4 = 'captured' then $2::int else 0 end, 'visa-4242')`, [pi, monto, b, pago]);
      if (pago) pid = (await S.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, held_at, captured_at, simulated, payment_method) values ($1::bigint, $2::uuid, $3, 'hzl', $4, $5, $6, $7, now(), case when $7 = 'captured' then now() end, true, 'pm_sim_visa_4242') returning id::text`, [id, u, b, kind === 'plan' ? 'plan' : kind === 'appointment' || kind === 'private_event' || kind === 'table' ? 'deposit' : 'full', pi, monto, pago])).rows[0].id;
      return { id, numero, pid, monto };
    };
    const de = (o) => v1(`select o.status as st, o.status_detail as dt, o.cancelled_by as por, o.cancel_reason as razon, p.status as pago, p.refunded_cents::int as dev, (select count(*)::int from refunds r where r.payment_id = p.id) as n, (select r.status from refunds r where r.payment_id = p.id order by r.id desc limit 1) as rst from operations o left join payments p on p.operation_id = o.id where o.id = $1::bigint order by p.id desc limit 1`, [o.id]);
    const avisos = (u, numero, tpl = null) => q(`select tpl, title, body, href from notifications where user_id = $1::uuid and ref_id = $2 and ($3::text is null or tpl = $3) and tpl not in ('pay_released', 'pay_refund') order by id`, [u, numero, tpl]); // el recibo de la tarjeta va aparte
    const limpio = (L) => L.every((a) => !DELATA.test(`${a.title} ${a.body} ${a.href}`.replaceAll(RUN, '')) && !`${a.title}${a.body}`.includes(RAZON));
    const cli = await persona('Clara'), DU = await persona('Dora'), EQ = await persona('Elsa');
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, 'pm_sim_visa_4242', 'visa', '4242', '12/30', true, true) on conflict do nothing`, [cli]);
    const puede = { id: EQ, role: 'admin', cities: [], puede: () => true }; SES = puede;
    const NEG = LA('app/admin/acciones-negocios'), DIN = LA('app/admin/acciones-dinero'), PB = LA('lib/pagos-banco'), COB = LA('lib/cobros'), PC = LA('lib/partes-cierre'), PCB = LB('lib/partes-cierre'), FN = LA('lib/frenar-negocio'), FNB = LB('lib/frenar-negocio'), FR = LA('lib/frenar'), PL = LA('lib/planes'), PLB = LB('lib/planes'), CF = LA('lib/citas-flujo');

    const caso = (b) => FR.casoCongelado(b), abiertas = async (b) => (await PB.pausasDe(b)).map((h) => h.causa).join();
    const frena = (b, st = 'hidden', causa = 'seguridad') => NEG.cambiarEstado(b, st, RAZON, causa);

    const revs = (b) => q(`select v.*, o.number as numero from payment_reviews v join operations o on o.id = v.operation_id where v.business_id = $1 order by v.id`, [b]);
    const REV = LA('lib/pago-en-revision'), EVT = LA('app/admin/acciones-eventos'), AL = LA('lib/dinero-alertas'), COL = LA('lib/colas');
    const conf = { st: 'confirmed', acepto: true, pago: 'captured' };
    const camino = async (o) => { await S.query(`update operations set stage = 'on_the_way' where id = $1::bigint`, [o.id]); return o; };
    const alertas = (id) => q(`select a.id, a.kind, a.amount_cents::int as monto, a.detail->>'es' as t, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1) as nota from money_alerts a where a.subject_id = $1`, [`seg-plazo:${id}`]);

    console.log('1 · Lo que ya iba en camino queda en revisión');
    const b1 = await negocio(DU), u2 = await persona('Celia');
    const ped = await camino(await op(b1, cli, 'order', conf)), tra = await op(b1, u2, 'appointment', { ...conf, dt: 'in', cuando: '-20 minutes' }), dis = await op(b1, u2, 'appointment', { ...conf, dt: 'in', cuando: '-30 minutes' }), cita = await op(b1, cli, 'appointment', conf);
    await S.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) values ($1::bigint, $2, 5000, 'needs_response')`, [dis.pid, `dp_r${RUN}`]);
    ok((await frena(b1)).ok, 'se frena el negocio');
    let R1 = await revs(b1);
    ok(R1.length === 2 && J(R1.map((r) => r.numero).sort()) === J([ped.numero, tra.numero].sort()) && R1.every((r) => !r.decided_at && Math.abs(new Date(r.due_at) - new Date(r.opened_at) - 864e5) < 1000), 'dos en revisión, con 24 horas: la disputa no, y la cita por hacer se canceló sola', R1);
    ok((await de(cita)).dev === 5000 && (await de(ped)).dev === 0 && (await de(ped)).st === 'confirmed', 'lo que no había empezado volvió; el pedido en camino sigue');
    const a1 = await avisos(cli, ped.numero, 'seg_pago_rev');
    ok(a1.length === 1 && J(a1[0]).includes('Te contestamos antes de las ') && a1[0].href === `/pedido/${ped.numero}` && limpio(a1), 'la persona lee que lo revisamos y para cuándo, sin el porqué', a1);
    await FN.barrerFrenados(); await FN.barrerFrenados();
    ok((await revs(b1)).length === 2 && (await avisos(cli, ped.numero, 'seg_pago_rev')).length === 1, 'repetir el barrido no abre otra ni avisa otra vez');
    const f1 = await REV.revisionDeSuPago(cli, ped.numero); ok(f1 && /^las .* del /.test(f1.es) && / on /.test(f1.en), 'la página de su pedido dice la hora, en los dos idiomas', f1);
    ok((await REV.revisionDeSuPago(u2, ped.numero)) === null, 'otra persona no lee nada de ese pedido');
    let c1 = await caso(b1);
    ok(c1.negocioFrenado.revisar.length === 2 && c1.negocioFrenado.revisar.every((r) => r.monto > 0 && !r.vencida) && !c1.negocioFrenado.empezadas.some((e) => e.numero === ped.numero), 'el caso en Colas las lista aparte, con su plazo', c1.negocioFrenado);

    console.log('2 · Se decide cada una');
    const m0 = await EVT.evtPagosCongelados(b1, false, 'Estafa confirmada'); ok(!m0.ok && /2 pagos/.test(m0.error ?? m0.mensaje ?? J(m0)), 'el caso no se cierra con pagos por decidir', m0);
    ok(!(await EVT.pagoRevisionDejar(b1, tra.numero, '')).ok, 'dejarlo como está pide el motivo');
    SES = { ...puede, cities: ['abe'] }; ok(!(await EVT.pagoRevisionDejar(b1, tra.numero, 'Lo recibió completo')).ok, 'quien no lleva esa ciudad no lo decide');
    SES = { ...puede, id: DU }; ok(!(await EVT.pagoRevisionDejar(b1, tra.numero, 'Lo recibió completo')).ok, 'quien es del negocio no lo decide'); SES = puede;
    const d1 = await EVT.pagoRevisionDejar(b1, tra.numero, `Lo recibió completo ${RUN}`); ok(d1.ok, 'con motivo, se queda como está', d1);
    const a2 = await avisos(u2, tra.numero, 'seg_pago_igual'); ok(a2.length === 1 && limpio(a2) && !J(a2).includes('Lo recibió') && (await de(tra)).dev === 0, 'la persona recibe la respuesta, sin el motivo, y nada se devuelve', a2);
    ok(!(await EVT.pagoRevisionDejar(b1, tra.numero, 'Otra vez')).ok, 'una decidida no se decide otra vez');
    const an = await A.connect(); let dv; try { await an.query('begin'); await LA('lib/acceso-db').ponerAcceso(an, { sistema: 'cobros' }); dv = await COB.anotarDevolucionPago(an, { paymentId: ped.pid, centavos: ped.monto, por: 'admin', actorId: EQ, motivo: 'Lo devuelve el equipo', idem: `rev-${RUN}` }); await an.query('commit'); } finally { an.release(); }
    await FN.barrerFrenados(); ok(!(await revs(b1)).find((r) => r.numero === ped.numero).decided_at, 'con la devolución todavía en camino, sigue por decidir');
    await COB.ejecutarDevolucionPago(dv.id); await FN.barrerFrenados(); R1 = await revs(b1);
    ok((await de(ped)).dev === ped.monto && R1.find((r) => r.numero === ped.numero).decision === 'devuelto', 'devolverlo en Transacciones cierra la revisión', R1);
    ok((await REV.revisionDeSuPago(cli, ped.numero)) === null, 'y su página ya no dice que se revisa');
    ok((await EVT.evtPagosCongelados(b1, false, 'Estafa confirmada')).ok, 'con todo decidido, el caso se cierra');

    console.log('3 · El plazo');
    const b2 = await negocio(DU), p2 = await camino(await op(b2, cli, 'order', conf)), p3 = await camino(await op(b2, u2, 'order', conf));
    await frena(b2, 'suspended'); const [x2] = (await revs(b2)).filter((r) => r.numero === p2.numero);
    await FN.barrerFrenados(); ok((await alertas(x2.id)).length === 0, 'dentro del plazo no hay alerta');
    await S.query(`update payment_reviews set opened_at = opened_at - interval '25 hours', due_at = due_at - interval '25 hours' where id = $1::bigint`, [x2.id]);
    await FN.barrerFrenados(); await FN.barrerFrenados(); const al = await alertas(x2.id);
    ok(al.length === 1 && al[0].kind === 'refund_stuck' && al[0].monto === p2.monto && al[0].t.includes(p2.numero), 'vencido sin decidir: una alerta de dinero, una vez', al);
    ok((await caso(b2)).negocioFrenado.revisar.find((r) => r.numero === p2.numero).vencida === true && (await REV.revisionDeSuPago(cli, p2.numero)) === null, 'el caso lo marca vencido, y la página no repite una hora que ya pasó');
    const L = await AL.alertasDinero(puede, true).catch((e) => ({ e: e.message })); ok(!L.e && L.filas.some((f) => J(f).includes(p2.numero)), 'la lista de alertas del equipo la enseña', L.e);
    const s2 = await EVT.evtPagosCongelados(b2, true, 'Revisado: no era una estafa'); const R2 = await revs(b2);
    ok(s2.ok && R2.every((r) => r.decision === 'soltado') && (await avisos(u2, p3.numero, 'seg_pago_igual')).length === 1, 'soltar los pagos cierra las suyas y le contesta a cada persona', { s2, R2 });
    await AL.cerrarAlertasResueltas(); ok((await alertas(x2.id))[0].nota === 'resuelta_sola', 'la alerta se cierra sola al decidirse');
    await FN.barrerFrenados(); ok((await revs(b2)).length === 2, 'con los pagos sueltos no se abre otra');

    console.log('4 · Un anuncio suelto');
    const b3 = await negocio(DU, { cat: 'NEG-INMUEBLE' });
    const art = async (n) => (await v1(`insert into items (business_id, module, name, price_cents, sell, status) values ($1, 'svc', jsonb_build_object('es', $2::text, 'en', $2::text), 5000, true, 'live') returning id::text`, [b3, n])).id;
    const linea = (o, it) => S.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, $2::bigint, '{"es":"x","en":"x"}', 1, 5000, 5000)`, [o.id, it]);
    const malo = await art(`Casa ${RUN}`), bueno = await art('Otra casa'), otra = await art('Tercera');
    const vis = async (u, it) => op(b3, u, 'visit', { st: 'cancelled', monto: 0, det: { what: 'visita', rubro: 'inm', item_id: it, item: { es: 'Casa', en: 'House' } } });
    const v1a = await vis(cli, malo), v2 = await vis(u2, bueno), v3 = await vis(u2, otra); await vis(cli, malo);
    const solo = await op(b3, cli, 'appointment', conf), mixto = await op(b3, cli, 'order', conf), ajeno = await op(b3, u2, 'appointment', conf);
    const yendo = await camino(await op(b3, u2, 'order', conf)); await linea(yendo, malo);
    await linea(solo, malo); await linea(mixto, malo); await linea(mixto, bueno); await linea(ajeno, bueno);
    await S.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Extra","en":"Extra"}', 1, 0, 0)`, [solo.id]);
    await S.query(`update items set status = 'hidden', hidden_reason = 'Otra cosa', hidden_cause = 'otra', updated_at = now() where id = $1::bigint`, [otra]);
    await S.query(`update items set status = 'hidden', hidden_reason = $2, hidden_cause = 'seguridad', updated_at = now() where id = $1::bigint`, [malo, RAZON]);
    await FN.barrerFrenados(); await FN.barrerFrenados();
    const fuera = (u) => q(`select title, body, href from notifications where user_id = $1::uuid and tpl = 'anuncio_fuera'`, [u]), a4 = await fuera(cli);
    ok(a4.length === 1 && /ya no está disponible/.test(J(a4)) && /No envíes dinero por fuera/.test(J(a4)) && limpio(a4), 'a quien pidió verlo se le avisa una vez, aunque pidiera dos', a4);
    ok((await fuera(u2)).length === 0, 'a quien vio otro, o uno oculto por otra causa, no');
    const y1 = await de(solo), a5 = await avisos(cli, solo.numero, 'seg_cx_anuncio');
    ok(y1.st === 'cancelled' && y1.dev === solo.monto && y1.n === 1 && a5.length === 1 && limpio(a5), 'lo pagado que es solo de ese anuncio se cancela y vuelve entero, una vez', { y1, a5 });
    const aa = await q(`select amount_cents::int as m, detail->>'es' as t from money_alerts where subject_id = $1`, [`seg-anuncio-op:${yendo.id}`]);
    ok((await de(yendo)).st === 'confirmed' && (await de(yendo)).dev === 0 && aa.length === 1 && aa[0].m === yendo.monto && aa[0].t.includes(yendo.numero), 'lo pagado por él que ya iba en camino no se toca: una alerta al equipo de dinero', aa);
    const tarde = await op(b3, cli, 'appointment', conf); await linea(tarde, malo); await S.query(`update items set updated_at = now() - interval '3 days' where id = $1::bigint`, [malo]); await FN.barrerFrenados();
    ok((await de(tarde)).dev === tarde.monto, 'días después, lo que quede de ese anuncio se sigue cerrando');
    ok((await de(mixto)).st === 'confirmed' && (await de(ajeno)).st === 'confirmed' && (await v1(`select status from businesses where id = $1`, [b3])).status === 'active', 'el pedido con otro artículo, lo de otro anuncio y el negocio siguen');

    console.log('5 · La base');
    const ENC = require('../lib/acceso-firmado.cjs'), PA = new Pool({ connectionString: ENT.sec('DATABASE_URL_APP'), max: 1 });
    try {
      const como = async (acc, t, v) => { const c = await PA.connect(); try { await c.query('begin'); await ENC.declarar(c, acc); const r = await c.query(t, v); return `ok:${r.rowCount}`; } catch (e) { return e.code; } finally { await c.query('rollback').catch(() => undefined); c.release(); } };
      const sil = await silla(b3), due = `usuario:${DU}`, eq = `equipo:${EQ}`;
      ok((await como(eq, `update business_members set pay_frozen_at = now(), pay_frozen_by = $2::uuid where id = $1::uuid`, [sil, EQ])) === 'ok:1', 'el equipo congela');
      await S.query(`update business_members set pay_frozen_at = now(), pay_frozen_by = $2::uuid where id = $1::uuid`, [sil, EQ]);
      for (const [acc, n] of [[due, 'el dueño'], [`negocio:${b3}`, 'el negocio'], ['', 'sin declarar']]) for (const set of ['pay_frozen_at = null', 'pay_frozen_by = null', `pay_frozen_at = now() - interval '1 day'`]) { const r = await como(acc, `update business_members set ${set} where id = $1::uuid`, [sil]); ok(r === '42501' || r === 'ok:0', `${n} no lo cambia (${set.slice(0, 24)})`, r); }
      ok((await como(due, `insert into business_members (business_id, kind, status, display_name, pay_frozen_at) values ($1, 'staff', 'active', 'Nueva', now())`, [b3])) === '42501', 'ni lo pone al agregar a alguien');
      ok((await como(due, `update business_members set display_name = 'Silla 2' where id = $1::uuid`, [sil])) === 'ok:1' && (await como(due, `insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'active', 'Nueva')`, [b3])) === 'ok:1', 'lo demás de su equipo lo sigue cambiando');
      ok((await como('sistema:frenar', `update business_members set pay_frozen_at = null, pay_frozen_by = null where id = $1::uuid`, [sil])) === 'ok:1', 'el sistema lo suelta');
      const idr = (await revs(b1))[0].id;
      ok((await como(due, `select 1 from payment_reviews`)) === 'ok:0' && (await como(due, `insert into payment_reviews (operation_id, business_id, city_id, due_at) values ($1::bigint, $2, 'hzl', now() + interval '1 day')`, [ped.id, b1])) === '42501', 'las revisiones no las lee ni las escribe el dueño');
      ok((await como(eq, `update payment_reviews set decision = 'dejar' where id = $1::bigint`, [idr])) === 'P0001' && ['42501', 'P0001'].includes(await como(eq, `delete from payment_reviews where id = $1::bigint`, [idr])), 'una decidida no cambia ni se borra');
    } finally { await PA.end(); }
    const neutro = async (b) => (await q(`select reason from payout_holds where business_id = $1 and cause = 'suspension' and released_at is null`, [b])).map((r) => r.reason), pr = async (b) => (await v1(`select payouts_paused as p, paused_reason as r from stripe_accounts where business_id = $1`, [b]));
    const b5 = await negocio(DU), b6 = await negocio(DU), b7 = await negocio(DU);
    await frena(b5, 'suspended'); let h5 = await neutro(b5); ok(h5.length === 1 && !h5[0].includes(RAZON) && /mientras To'Latino revisa/.test(h5[0]), 'suspendido por seguridad: la causa nace con el texto neutro', h5);
    const h7 = await v1(`select reason from payout_holds where business_id = $1 and cause = 'seguridad' and released_at is null`, [b5]); ok(h7.reason === h5[0], 'y es el mismo texto de la otra causa');
    ok((await EVT.evtPagosCongelados(b5, true, 'Revisado')).ok && (await pr(b5)).p === true && !(await pr(b5)).r.includes(RAZON), 'al soltar «seguridad» sigue en pausa por la suspensión, sin el motivo del equipo', await pr(b5));
    await frena(b6, 'suspended', 'otra'); ok((await neutro(b6))[0] === RAZON, 'suspendido por otra cosa: el dueño lee su motivo, como siempre');
    ok((await frena(b6, 'suspended')).ok && (await neutro(b6)).length === 1 && !(await neutro(b6))[0].includes(RAZON) && (await pr(b6)).p === true, 'uno ya suspendido que pasa a seguridad cambia al texto neutro sin soltar la pausa', await neutro(b6));
    await frena(b7, 'suspended', 'otra'); await estado(b7, 'active'); ok((await neutro(b7)).length === 0 && (await pr(b7)).p === false, 'volver de suspendido suelta su causa, como siempre');

    console.log('6 · Seguridad · S-96');
    {
      const nada = { ...puede, role: 'support' }, LARGO = `Lo hablé con el banco ${RUN}`;
      const b = await negocio(DU), p = await camino(await op(b, cli, 'order', conf)); await frena(b);
      const an = async (centavos, idem) => { const c = await A.connect(); try { await c.query('begin'); await LA('lib/acceso-db').ponerAcceso(c, { sistema: 'cobros' }); const d = await COB.anotarDevolucionPago(c, { paymentId: p.pid, centavos, por: 'admin', actorId: EQ, motivo: 'La pidió la persona', idem }); await c.query('commit'); return d; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
      const d1 = await an(1000, `s96-${RUN}-1`), debe = async (x) => { const c = await A.connect(); try { await c.query('begin'); return await FN.porDevolver(c, x); } finally { await c.query('rollback'); c.release(); } }, poner = (id, set) => S.query(`update refunds set ${set} where id = $1::bigint`, [id]);
      const suelta = (igual = null, m = LARGO, que = 'negocio') => EVT.evtPagosCongelados(b, true, m, que, igual);
      SES = nada; let r = await suelta(); ok(!r.ok && !r.confirma && /Hay 1 devolución.*\$10\. .*solo lo decide un Admin/.test(r.mensaje) && (await abiertas(b)) === 'seguridad', 'una en camino: quien no es Admin no los suelta, y lee cuánto falta', r);
      SES = puede; r = await suelta(); const k1 = r.confirma; ok(!r.ok && k1.n === 1 && k1.centavos === 1000 && k1.fallidas === 0 && (await abiertas(b)) === 'seguridad', 'un Admin recibe la segunda confirmación con cuántas y cuánto, y nada se suelta', r);
      SES = nada; r = await suelta(k1.clave); ok(!r.ok && (await abiertas(b)) === 'seguridad', 'esa confirmación no le sirve a quien no es Admin', r); SES = puede;
      await poner(d1.id, `status = 'failed'`); r = await suelta(k1.clave); const k2 = r.confirma; ok(!r.ok && k2.fallidas === 1 && k2.clave !== k1.clave && (await abiertas(b)) === 'seguridad', 'si algo cambió entre los dos pasos, se le enseña otra vez', r);
      SES = nada; r = await suelta(); ok(!r.ok && /que no salió/.test(r.mensaje), 'una que no salió también los detiene', r); SES = puede;
      r = await suelta(k2.clave, 'ok va'); ok(!r.ok && !r.confirma && (await abiertas(b)) === 'seguridad', 'confirmar pide el motivo escrito', r);
      await poner(d1.id, `outside_at = now()`); ok((await debe(b)).n === 0, 'resuelta por fuera ya no cuenta'); await poner(d1.id, `outside_at = null`);
      const d2 = await an(1000, `s96-${RUN}-1~fallida-2`); await poner(d2.id, `status = 'done'`); ok((await debe(b)).n === 0, 'si otro intento de la misma devolución salió, tampoco'); await poner(d2.id, `status = 'failed'`);
      const k3 = await debe(b); ok(k3.n === 1 && k3.centavos === 1000, 'de dos intentos que no salieron cuenta uno', k3);
      r = await suelta(k3.clave); const au = await v1(`select after, reason, actor_id::text as por from audit_entries where action = 'evento.pagos.soltar' and target_id = $1 order by id desc limit 1`, [b]);
      ok(r.ok && (await abiertas(b)) === '' && au.por === EQ && au.reason === LARGO && au.after.con_devoluciones_sin_terminar === 1 && au.after.por_devolver === 1000 && au.after.no_salieron === 1 && au.after.clave === k3.clave, 'un Admin, con la segunda confirmación y su motivo, los suelta, y queda en el registro con sus cifras', { r, au });
      const b9 = await negocio(DU), c9 = await op(b9, cli, 'appointment', conf); await frena(b9); await S.query(`update operations set details = details - 'segAt' where id = $1::bigint`, [c9.id]);
      await S.query(`update refunds set status = 'failed' where payment_id = $1::bigint`, [c9.pid]); await S.query(`update payments set status = 'captured', refunded_cents = 0 where id = $1::bigint`, [c9.pid]);
      r = await FR.soltarPagosEvt(puede, b9, LARGO); ok(r.err && r.confirma?.n === 1 && r.confirma.fallidas === 1, 'una cita cancelada cuya devolución no salió la decide el Admin; no queda esperando para siempre', r);
      await S.query(`update refunds set status = 'pending', amount_cents = 1000 where payment_id = $1::bigint`, [c9.pid]);
      r = await FR.soltarPagosEvt(puede, b9, LARGO); ok(/falta 1 cancelación o devolución/.test(r.err ?? '') && !r.confirma, 'con una parte en camino y el resto sin anotar, falta por terminar: ni un Admin los suelta todavía', r);
      await S.query(`update operations set details = details || jsonb_build_object('segAt', now()) where id = $1::bigint`, [c9.id]); // sus filas se escribieron a mano: que el barrido de otra prueba no las siga
    }

    console.log('6b · El mismo control para la pausa puesta a mano y al restaurar');
    {
      const nada = { ...puede, role: 'support' }, LARGO = `Lo revisé con el banco ${RUN}`, DIN = LA('app/admin/acciones-dinero'), NEG = LA('app/admin/acciones-negocios');
      const conDev = async (st) => { const b = await negocio(DU), p = await op(b, cli, 'appointment', conf), c = await A.connect();
        try { await c.query('begin'); await LA('lib/acceso-db').ponerAcceso(c, { sistema: 'cobros' }); const d = await COB.anotarDevolucionPago(c, { paymentId: p.pid, centavos: 1000, por: 'admin', actorId: EQ, motivo: 'La pidió la persona', idem: `s96b-${b}` }); await c.query('commit'); await S.query(`update refunds set status = $2 where id = $1::bigint`, [d.id, st]); return { b, d: d.id }; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
      const paus = async (b) => (await v1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [b])).p, aud = (b, a) => v1(`select after, reason from audit_entries where action = $2 and target_id = $1 order by id desc limit 1`, [b, a]);
      for (const st of ['pending', 'failed']) {
        const { b, d } = await conDev(st); SES = puede; let r = await DIN.pagosPausar(b, true, 'Una disputa'); ok(r.ok && (await abiertas(b)) === 'equipo', `${st}: en pausa a mano`, r);
        SES = nada; r = await DIN.pagosPausar(b, false, LARGO); ok(!r.ok && !r.confirma && /solo lo decide un Admin/.test(r.mensaje) && (await paus(b)), `${st}: quien no es Admin no reanuda`, r);
        SES = puede; r = await DIN.pagosPausar(b, false, LARGO); const k = r.confirma; ok(!r.ok && k?.n === 1 && k.centavos === 1000 && k.fallidas === (st === 'failed' ? 1 : 0) && (await paus(b)), `${st}: el Admin recibe la segunda hoja y nada se reanuda`, r);
        SES = nada; r = await DIN.pagosPausar(b, false, LARGO, k.clave); ok(!r.ok && (await paus(b)), `${st}: esa confirmación no le sirve a otro rol`, r); SES = puede;
        r = await DIN.pagosPausar(b, false, 'va', k.clave); ok(!r.ok && (await paus(b)), `${st}: sin motivo escrito, tampoco`, r); r = await DIN.pagosPausar(b, false, '1234 ..... 5678', k.clave); ok(!r.ok && !r.confirma && (await paus(b)), `${st}: con un motivo sin palabras, tampoco`, r);
        await S.query(`update refunds set amount_cents = 1500 where id = $1::bigint`, [d]); r = await DIN.pagosPausar(b, false, LARGO, k.clave); const k2 = r.confirma; ok(!r.ok && k2?.centavos === 1500 && (await paus(b)), `${st}: si cambió algo, se le enseña otra vez`, r);
        r = await DIN.pagosPausar(b, false, LARGO, k2.clave); const a = await aud(b, 'negocio.pagos.reanudar'); ok(r.ok && !(await paus(b)) && a.reason === LARGO && a.after.con_devoluciones_sin_terminar === 1 && a.after.por_devolver === 1500 && a.after.clave === k2.clave, `${st}: confirmado, se reanudan, y queda en el registro con sus cifras`, { r, a });
      }
      { const b = await negocio(DU), o = await op(b, cli, 'appointment', conf); await NEG.cambiarEstado(b, 'suspended', 'Falta un papel', 'otra'); await S.query(`update operations set status = 'cancelled', cancel_reason = 'cierre_equipo', cancelled_at = now(), details = details - 'segAt' where id = $1::bigint`, [o.id]);
        const r = await NEG.restaurar(b, 'Trajo el papel'); ok(r.ok && /Falta 1 cancelación/.test(r.mensaje) && (await abiertas(b)) === 'equipo' && (await paus(b)), 'restaurar con una cancelación sin su devolución anotada: también siguen en pausa', { r, c: await abiertas(b) }); }
      { const b = await negocio(DU); await DIN.pagosPausar(b, true, 'Una disputa'); SES = nada; const r = await DIN.pagosPausar(b, false, 'Aclarado'); SES = puede; ok(r.ok && !(await paus(b)), 'sin nada por devolver se reanuda como siempre, con cualquier rol que pueda', r); }
      { const { b, d } = await conDev('failed'); await NEG.cambiarEstado(b, 'suspended', 'Falta un papel', 'otra'); let r = await NEG.restaurar(b, 'Trajo el papel');
        ok(r.ok && /Hay 1 devolución.*siguen en pausa/.test(r.mensaje) && (await abiertas(b)) === 'equipo' && (await paus(b)) && /mientras To'Latino revisa/.test((await v1(`select paused_reason as m from stripe_accounts where business_id = $1`, [b])).m), 'restaurar un suspendido con una devolución que no salió: vuelve, y sus pagos siguen en pausa con el texto neutro', { r, c: await abiertas(b) });
        const ar = (await aud(b, 'negocio.restaurar')).after; ok(/siguen en pausa/.test(ar.pagos) && ar.con_devoluciones_sin_terminar === 1 && !!ar.clave, 'y queda en el registro con sus cifras', ar);
        ok((await v1(`select count(*)::int as n from money_alerts where business_id = $1 and subject_id like 'restaurado:%'`, [b])).n === 1, 'el equipo de dinero tiene pendiente reanudarlos'); r = await DIN.pagosPausar(b, false, LARGO); ok(!r.ok && r.confirma?.n === 1, 'se reanudan por el mismo control', r);
        await S.query(`update refunds set outside_at = now() where id = $1::bigint`, [d]); r = await DIN.pagosPausar(b, false, 'Aclarado'); ok(r.ok && !(await paus(b)), 'resuelta la devolución, se reanudan sin más', r); }
    }

    console.log('7 · Lo que lee el negocio');
    {
      const MS = LA('lib/motivo-seguridad'), b = await negocio(DU, { cat: 'NEG-HOGAR' }), NUM = `C-${RUN}`;
      const it = (await v1(`insert into items (business_id, module, name, price_cents, sell, status, hidden_reason, hidden_cause) values ($1, 'svc', '{"es":"Pintura","en":"Painting"}', 5000, true, 'hidden', $2, 'seguridad') returning id::text`, [b, RAZON])).id;
      const lee = async (motivo, causa, en = false) => { await q(`update items set hidden_reason = $2, hidden_cause = $3 where id = $1::bigint`, [it, motivo, causa]); return (await v1(`select ${MS.motivoNegocioSql('i.hidden_reason', 'i.hidden_cause', en ? MS.ANUNCIO_EN : MS.ANUNCIO_ES)} as m from items i where i.id = $1::bigint`, [it])).m; };
      ok((await lee(RAZON, 'seguridad')) === MS.ANUNCIO_ES && (await lee(RAZON, 'seguridad', true)) === MS.ANUNCIO_EN, 'por seguridad: la frase fija y qué hacer, en los dos idiomas');
      ok((await lee(`Pausa por revisión de To'Latino (${NUM})`, null)) === MS.ANUNCIO_ES && (await lee(`Retirado por To'Latino (${NUM}): ${RAZON}`, null)) === MS.ANUNCIO_ES, 'una revisión no enseña el número de la solicitud ni el motivo');
      ok((await lee('Las fotos no son de tu trabajo', 'otra')) === 'Las fotos no son de tu trabajo', 'por otra cosa sigue leyendo su motivo');
      for (const k of Object.keys(MS.MOTIVO)) for (const l of ['es', 'en']) { const m = MS.motivoParaNegocio(k, RAZON, 'seguridad', l); ok(m === MS.MOTIVO[k][l] && !/\d|report|denun|queja|complain|estafa|scam|fraud/i.test(m), `${k} (${l}): sin cifras ni de dónde viene`, m); }
      const T = await q(`select key, title || body as t from (select key, title::text as title, body::text as body from notif_templates where key in ('biz_help_pausa', 'biz_help_sancion', 'biz_help_reanuda')) x`);
      ok(T.length === 3 && T.every((x) => !/\{(?:num|motivo)\}/.test(x.t)), 'los avisos de una revisión no llevan número ni motivo', T);
      const b8 = await negocio(DU); await frena(b8); const av = await q(`select title, body from notifications where ref_id = $1 and user_id = $2::uuid`, [b8, DU]); ok(av.length >= 1 && av.every((x) => !`${x.title}${x.body}`.includes(RAZON)) && av.some((x) => /Estamos revisando tu página por seguridad/.test(x.body)), 'el aviso al frenar la página dice la frase fija', av);
    }

  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (antes !== null) await q(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [antes]).catch(() => undefined);
    if (S) {
      await S.query(`update operations set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()) where business_id = any($1::text[]) and status not in ('done', 'cancelled')`, [negocios]).catch((e) => console.log(e.message));
      await S.query(`update refunds r set status = 'failed', outside_at = now() from payments p where p.id = r.payment_id and p.business_id = any($1::text[]) and r.status <> 'done'`, [negocios]).catch(() => undefined);
      await S.query(`update plan_subscriptions set status = 'cancelled' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => undefined);
      await S.query(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where business_id = any($1::text[]) and status = 'open'`, [negocios]).catch(() => undefined); await S.query(`update money_alerts set status = 'resolved' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update users set delete_at = null where id = any($1::uuid[])`, [personas]).catch(() => undefined);
      await S.query('set session_replication_role = origin').catch(() => undefined); S.release();
    }
    await A.end(); await B.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} s46-revision: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
