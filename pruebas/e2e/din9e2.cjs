// E2 (10 dic, 0380) · Dinero: la disputa sin su cobro y la devolución de la cola de Soporte que Stripe da por fallida (LAUNCH 9t «una disputa sin cobro no
// frena "Devuelta por fuera"» y «la devolución de la cola de Soporte (sop-q) que Stripe da por fallida resta lo que quizá nunca se sumó»). Contra la base de
// pruebas y con una pasarela de mentira (sin servidor): los archivos REALES de apps/web/lib (disputas, dinero-alertas, cobros) y la acción REAL de Colas
// (decidirSop), transpilados con pruebas/lib/ts-servidor.cjs. La armazón de din9t.
//   1. La disputa que llega ANTES que su cobro: queda con su intento y sin cobro; pasados DISPUTA_SIN_COBRO_MIN abre dispute_unlinked al equipo de dinero (una
//      vez); cuando el cobro de ese intento aparece, la BASE la une (cobro, operación, negocio, caso de Colas, failure_code, auditoría, linked_at), el barrido
//      avisa al negocio (con su llave) y la alerta se cierra sola. Unida, no cambia de cobro.
//   2. La perdida que se une tarde (el intento llega al cobro con un update): failure_code dispute_lost.
//   3. La carrera, con dos conexiones y en los dos órdenes (la disputa y el cobro a la vez): siempre queda unida (el candado del intento).
//   4. «Devuelta por fuera» la ve: con una disputa abierta que llegó sin cobro y después se unió, refunds_por_fuera la rechaza (antes la dejaba).
//   5. sop-q: Stripe da por fallida la devolución de la cola ANTES del paso 3 (el proceso murió): la solicitud NO pierde lo de otra devolución; después del
//      paso 3 (decidirSop entero), sí resta lo que ese paso sumó, una vez.
//   6. (Revisión independiente) El deadlock disputa ↔ cobro: registrarDisputaEn real y el cobro del mismo intento a la vez, sin deadlock (candado → fila).
//   7. Si unir una disputa falla dentro del disparador, el cobro se escribe igual y la disputa queda sin cobro con su alerta.
//   8. La alerta no mira las disputas sin intento (antes de 0380) ni las de hace más de 30 días.
// Uso: DATABASE_URL=… node pruebas/e2e/din9e2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const REALES = require('../lib/ayuda-reales.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const D = cargar('apps/web/lib/db.ts');
const avisados = [];
const avisos = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v, o) => { avisados.push({ b, t, llave: o?.unaVez ?? null }); return true; } };
const P = completarPasarela({
  modo: () => 'simulador', salio: new Map(),
  async devolver(pi, n, idem) {
    const ya = this.salio.get(idem);
    if (ya) return { ok: true, id: ya.id };
    const r = { id: `re_fake_e2_${crypto.randomBytes(6).toString('hex')}`, n, pi };
    this.salio.set(idem, r);
    return { ok: true, id: r.id };
  },
  buscarDevolucion: async () => ({ ok: false }),
}, D);
const K = {}, DC = {}, DI = {};
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './disputas': DI });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './consulta-pasarela': K, './devolucion-consulta': DC, './soporte': { avisarCaso: async () => undefined } });
Object.assign(K, cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas }));
Object.assign(DC, cargar('apps/web/lib/devolucion-consulta.ts', { './db': D, './cobros': cobros, './consulta-pasarela': K }));
Object.assign(DI, cargar('apps/web/lib/disputas.ts', { './cuenta-cita': cargar('apps/web/lib/cuenta-cita.ts'), './hora-admin': cargar('apps/web/lib/hora-admin.ts', { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) }), './db': D, './pagos/pasarela': { pasarela: P }, './avisos': avisos, './pdf-simple': {}, './medios': { mediosListos: () => false } }));

const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const n1 = async (s, v = []) => Number((await q1(s, v)).n);
const falla = async (fn) => { try { await fn(); return ''; } catch (e) { return String(e.message ?? e); } };
const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
const RUN = crypto.randomBytes(4).toString('hex');
let NUM = Number(String(Date.now()).slice(-6)) * 10 + 7;

async function datos() {
  const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Disputa') returning id::text`, [await telNuevo()])).id;
  const b = (await q1(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', 'Prueba E2') returning id`, [`pe2-${crypto.randomBytes(4).toString('hex')}`])).id;
  // 11 dic (REP) · Con su dueña, como un negocio de verdad: el aviso de la disputa (avisarNegocio) va a sus dueños, y el barrido de las unidas tarde toma solo
  // las que a algún dueño le falta (sin dueño no hay a quién avisar).
  await q1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Prueba Disputa', 'active') returning id`, [b, u]);
  return { u, b };
}
async function operacion(x, monto = 5000) {
  const num = String(++NUM);
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4) returning id::text`,
    [num, x.b, x.u, monto])).id;
  return { op, num };
}
async function cobro(x, o, pi, monto = 5000) {
  return (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
                     values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, 500, 'captured', now()) returning id::text`, [o.op, x.u, x.b, pi, monto])).id;
}
const disputa = (sid) => q1(`select id::text, payment_id::text as pid, operation_id::text as op, business_id as biz, status, payment_intent as pi, linked_at is not null as unida from disputes where stripe_dispute_id = $1`, [sid]);
const alertasDe = (id) => n1(`select count(*)::int as n from money_alerts where kind = 'dispute_unlinked' and subject_id = $1`, [String(id)]);
const ultNota = async (id) => (await q1(`select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'dispute_unlinked' and a.subject_id = $1 order by n.at desc, n.id desc limit 1`, [String(id)]))?.action ?? null;
const atrasar = (id, min) => db.query(`update disputes set created_at = created_at - make_interval(mins => $2::int) where id = $1::bigint`, [id, min]);

(async () => {
  const X = await datos();
  console.log('1 · La disputa que llega antes que su cobro');
  {
    const o = await operacion(X), pi = `pi_fake_e2a_${RUN}`, sid = `dp_fake_e2a_${RUN}`;
    const r = await DI.registrarDisputa({ stripeId: sid, pi, amount: 5000, reason: 'fraudulent', dueBy: new Date(Date.now() + 7 * 86400_000).toISOString() });
    let d = await disputa(sid);
    ok(d && d.pid === null && d.pi === pi && r.biz === null, `queda sin cobro y con su intento anotado (${d?.pi})`);
    ok(await n1(`select count(*)::int as n from queue_items where queue = 'disputa' and subject_id = $1 and business_id is null`, [d.id]) === 1, 'su caso en Colas › Disputas, todavía sin negocio');
    await alertas.barrerAlertasDinero();
    ok(await alertasDe(d.id) === 0, 'recién llegada no alerta (el cobro y la disputa llegan por webhooks distintos)');
    await atrasar(d.id, 20);
    await alertas.barrerAlertasDinero(); await alertas.barrerAlertasDinero();
    ok(await alertasDe(d.id) === 1, 'pasados 15 minutos sin cobro: UNA alerta dispute_unlinked al equipo de dinero (dos vueltas, una alerta)');
    const det = (await q1(`select detail->>'es' as d from money_alerts where kind = 'dispute_unlinked' and subject_id = $1`, [d.id])).d;
    ok(det.includes(pi) && /Devuelta por fuera/.test(det), `la alerta dice qué intento buscar y por qué importa («${det.slice(0, 90)}…»)`);
    const p = await cobro(X, o, pi);
    d = await disputa(sid);
    ok(d.pid === p && d.op === o.op && d.biz === X.b && d.unida, 'llega el cobro de ese intento: la BASE une la disputa (cobro, operación, negocio, linked_at)');
    ok((await q1(`select failure_code as f from payments where id = $1::bigint`, [p])).f === 'dispute', 'el cobro queda marcado con su disputa');
    ok(await n1(`select count(*)::int as n from queue_items where queue = 'disputa' and subject_id = $1 and business_id = $2`, [d.id, X.b]) === 1, 'el caso de Colas ya dice de qué negocio es');
    ok(await n1(`select count(*)::int as n from audit_entries where action = 'pago.disputa.unida' and target_id = $1`, [d.id]) === 1, 'con su auditoría de sistema, una');
    const n0 = avisados.filter((a) => a.t === 'biz_dispute' && a.b === X.b).length;
    await alertas.barrerAlertasDinero();
    ok(avisados.filter((a) => a.t === 'biz_dispute' && a.b === X.b && a.llave === `disputa-${d.id}`).length === n0 + 1, 'el barrido avisa al negocio que no se pudo avisar al registrarla (con su llave: una vez por disputa)');
    ok(await ultNota(d.id) === 'resuelta_sola', 'y la alerta dispute_unlinked se cierra sola');
    const otro = await cobro(X, await operacion(X), `pi_fake_e2a2_${RUN}`);
    ok(/disputa_cobro/.test(await falla(() => db.query(`update disputes set payment_id = $2::bigint where id = $1::bigint`, [d.id, otro]))), 'unida, no cambia de cobro (la base lo impide)');
    ok(/disputa_cobro/.test(await falla(() => db.query(`update disputes set payment_intent = 'pi_otro_e2' where id = $1::bigint`, [d.id]))), 'ni de intento');
  }

  console.log('2 · La perdida que se une tarde (el intento llega al cobro después)');
  {
    const o = await operacion(X), pi = `pi_fake_e2b_${RUN}`, sid = `dp_fake_e2b_${RUN}`;
    await DI.registrarDisputa({ stripeId: sid, pi, amount: 3000, reason: 'general', dueBy: null, status: 'lost' });
    const p = await cobro(X, o, null);
    ok((await disputa(sid)).pid === null, 'un cobro sin intento todavía no la une');
    await db.query(`update payments set stripe_payment_intent = $2 where id = $1::bigint`, [p, pi]);
    const d = await disputa(sid);
    ok(d.pid === p && d.status === 'lost' && (await q1(`select failure_code as f from payments where id = $1::bigint`, [p])).f === 'dispute_lost', 'al recibir su intento se une, y el cobro queda «disputa perdida»');
  }

  console.log('3 · La carrera: la disputa y el cobro a la vez, en los dos órdenes');
  for (const primero of ['disputa', 'cobro']) {
    const o = await operacion(X), pi = `pi_fake_e2c_${primero}_${RUN}`, sid = `dp_fake_e2c_${primero}_${RUN}`;
    const p = await cobro(X, o, null);
    const A = await db.connect(), B = await db.connect();
    try {
      await A.query('begin'); await B.query('begin');
      const insD = (k) => k.query(`insert into disputes (stripe_dispute_id, amount_cents, reason, status, payment_intent) values ($1, 1000, 'general', 'needs_response', $2)`, [sid, pi]);
      const updP = (k) => k.query(`update payments set stripe_payment_intent = $2 where id = $1::bigint`, [p, pi]);
      let segundo;
      if (primero === 'disputa') { await insD(A); segundo = updP(B); } else { await updP(A); segundo = insD(B); }
      await dormir(300);
      const espera = !!(await q1(`select 1 as x from pg_locks where locktype = 'advisory' and not granted`));
      await A.query('commit');
      await segundo; await B.query('commit');
      const d = await disputa(sid);
      ok(espera && d.pid === p, `${primero} primero: el segundo espera el candado del intento y la disputa queda unida a su cobro (${d.pid})`);
    } finally { await A.query('rollback').catch(() => undefined); await B.query('rollback').catch(() => undefined); A.release(); B.release(); }
  }

  console.log('4 · «Devuelta por fuera» ve la disputa que llegó sin cobro');
  {
    // Una devolución de boletos que Stripe dio por fallida (sin resolver), sobre un cobro cuya disputa llegó antes que él.
    const o = await operacion(X), pi = `pi_fake_e2d_${RUN}`, sid = `dp_fake_e2d_${RUN}`;
    await DI.registrarDisputa({ stripeId: sid, pi, amount: 2000, reason: 'fraudulent', dueBy: null });
    const p = await cobro(X, o, null); // el intento llega al cobro después: la disputa todavía no está unida y la devolución se anotó sin verla
    const rf = (await q1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 2000, 'Evento cancelado', 'event_cancelled', 'pending', $2) returning id::text`, [p, `e2d-${RUN}`])).id;
    const l = (await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents) values ($1::bigint, '{"es":"Boleto","en":"Ticket"}'::jsonb, 1, 2000, 2000) returning id::text`, [o.op])).id;
    await db.query(`insert into ticket_refund_lines (refund_id, operation_id, line_id, city_id, amount_cents, fee_kept_cents, fee_waived_cents) values ($1::bigint, $2::bigint, $3::bigint, 'hzl', 2000, 0, 0)`, [rf, o.op, l]);
    await db.query(`update refunds set status = 'failed', last_error = 'stripe:prueba' where id = $1::bigint`, [rf]);
    await db.query(`update payments set stripe_payment_intent = $2 where id = $1::bigint`, [p, pi]);
    const e0 = await falla(() => db.query(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, 'Otra', 'business', 'pending', $2)`, [p, `e2d-b-${RUN}`]));
    ok((await disputa(sid)).pid === p && /devolucion_en_disputa/.test(e0), `la disputa queda unida a su cobro y la base ya no deja anotar otra devolución (${e0.slice(0, 60)})`);
    const e = await falla(() => db.query(`update refunds set outside_at = now(), outside_by = $2::uuid, outside_note = 'Se le pagó en efectivo' where id = $1::bigint`, [rf, X.u]));
    ok(/disputa abierta/.test(e), `con la disputa abierta (llegó sin cobro y la base la unió), «Devuelta por fuera» se rechaza (${e.slice(0, 80)})`);
  }

  console.log('5 · La devolución de la cola de Soporte (sop-q) que Stripe da por fallida');
  const staffU = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Equipo', 'E2') returning id::text`, [await telNuevo()])).id;
  const S = { id: staffU, role: 'admin', cities: [], puede: () => true };
  const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
  const AC = cargar('apps/web/app/admin/acciones-colas.ts', { '@/lib/visto-colas': cargar('apps/web/lib/visto-colas.ts'), '@/lib/ayuda-plan-txt': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan-txt.ts', {}), '@/lib/ayuda-plan': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/ayuda-plan.ts', { 'apps/web/lib/db.ts': D }), '@/lib/devolver-equipo': cargar('apps/web/lib/devolver-equipo.ts'), '@/lib/cierre-citas': { avisarPorDecidir: async () => 0 }, '@/lib/fuera-de-horario': { mirandoEn: async (_c, _n, f) => ({ r: await f(), dentro: [] }) }, '@/lib/cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), '@/lib/fiestas-dia': REALES.fiestaDia(), '@/lib/causa-oculto': cargar('apps/web/lib/causa-oculto.ts', {}), '@/lib/nombre-equipo': cargar('apps/web/lib/nombre-equipo.ts'), '@/lib/ayuda-acuerdo': REALES.acuerdo(D, cobros), '@/lib/ayuda-etapa': REALES.etapa(), '@/lib/boletos-devolucion-equipo': REALES.equipoBoletos(D, cobros), '@/lib/citas-no-atendida': REALES.noAtendida(D, cobros), '@/lib/admin-alcohol-comun': cargar('apps/web/lib/admin-alcohol-comun.ts', {}), '@/lib/licencias-comun': cargar('apps/web/lib/licencias-comun.ts', {}),
    'next/cache': { revalidatePath: () => undefined }, '@/lib/salud-pro': { recalcularFiltrosSP: async () => undefined }, '@/lib/admin': { auditar, staff: async () => S },
    '@/lib/admin-colas': { colasVisibles: () => ['sop'], casoSoloAdmin: () => false, exigirCola: async () => null }, '@/lib/db': D, '@/lib/avisos': avisos, '@/lib/cobros': cobros,
    '@/lib/ayuda': { avisarAyuda: async () => undefined }, '@/lib/ayuda-cita': { avisarAyudaCita: async () => undefined },
  });
  // S-141 · la pantalla manda la versión que enseñó: aquí, la de antes de cada toque.
  const decideSop = async (id, m, monto, clave) => AC.decidirSop(id, m, monto, clave, null, null, (await q1(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [id]))?.v);
  async function caso() {
    const o = await operacion(X), pi = `pi_fake_e2s_${++NUM}_${RUN}`;
    const p = await cobro(X, o, pi);
    // Otra devolución de la misma solicitud ya sumada (la de la cita que devolvió el negocio): $15.
    const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, refunded_cents) values ($1, $2::bigint, $3, 'hzl', $4, 'falta', 'escalated', 1500) returning id::text`, [`H-E2${NUM}`, o.op, X.b, X.u])).id;
    const qi = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h, X.b])).id;
    return { ...o, p, pi, h, qi };
  }
  const devDe = (h) => q1(`select refunded_cents::int as n, status from help_requests where id = $1::bigint`, [h]);
  {
    // El proceso murió entre la pasarela (paso 2) y el cierre del caso (paso 3): la devolución está hecha, la solicitud no la sumó.
    const k = await caso();
    const a = await D.tx((c) => cobros.anotarDevolucionPago(c, { paymentId: k.p, centavos: 1200, por: 'admin', actorId: staffU, motivo: 'x', idem: `sop-q${k.qi}` }));
    await cobros.ejecutarDevolucionPago(a.id);
    const re = (await q1(`select stripe_refund_id as re, status from refunds where id = $1::bigint`, [a.id]));
    ok(re.status === 'done' && (await devDe(k.h)).n === 1500, 'la devolución de la cola hecha sin el paso 3: la solicitud sigue con lo de la otra ($15)');
    const w = await cobros.devolucionFallidaEnStripe(re.re, 'expired_or_canceled_card', 1200);
    ok(w === 'anotada' && (await devDe(k.h)).n === 1500, `Stripe la da por fallida: la solicitud NO pierde lo de la otra devolución (${(await devDe(k.h)).n}; antes quedaba en $3)`);
    // La fallida ya no lleva la llave del caso («~fallida-»): resolver el caso sin monto lo cierra sin sumar nada (su alerta refund_failed sigue abierta).
    const r = await decideSop(k.qi, 'Te devolvemos lo que faltó.', '', null);
    ok(r.ok && (await devDe(k.h)).n === 1500 && (await devDe(k.h)).status === 'resolved' && await n1(`select count(*)::int as n from help_queue_refunds where help_request_id = $1::bigint`, [k.h]) === 0,
      `resolver el caso después no suma la fallida ni deja marca (${r.ok ? r.mensaje : r.mensaje})`);
  }
  {
    // El camino entero (decidirSop): el paso 3 suma y deja su marca; si Stripe la da por fallida después, se resta lo que sumó, una vez.
    const k = await caso();
    const r = await decideSop(k.qi, 'Te devolvemos lo que faltó.', '12.00', crypto.randomUUID());
    const f = await q1(`select id::text, stripe_refund_id as re from refunds where idem_key = $1`, [`sop-q${k.qi}`]);
    ok(r.ok && (await devDe(k.h)).n === 2700 && await n1(`select count(*)::int as n from help_queue_refunds where refund_id = $1::bigint and help_request_id = $2::bigint and amount_cents = 1200`, [f.id, k.h]) === 1,
      `el paso 3 suma $12 y deja su marca en la misma transacción (${(await devDe(k.h)).n})`);
    await cobros.devolucionFallidaEnStripe(f.re, 'expired_or_canceled_card', 1200);
    await cobros.devolucionFallidaEnStripe(f.re, 'expired_or_canceled_card', 1200);
    ok((await devDe(k.h)).n === 1500, `Stripe la da por fallida (dos veces el mismo aviso): se resta lo que el paso 3 sumó, una vez ($27 → ${(await devDe(k.h)).n / 100})`);
    ok(/solo de inserci/.test(await falla(() => db.query(`delete from help_queue_refunds where refund_id = $1::bigint`, [f.id]))), 'la marca no se borra (solo inserción)');
  }

  console.log('6 · El deadlock disputa ↔ cobro: un charge.dispute.updated de una disputa sin cobro y el cobro de su intento a la vez');
  {
    // registrarDisputaEn REAL en la conexión A, parada justo después de bloquear la fila de la disputa; mientras, la conexión B inserta el cobro del mismo
    // intento (su disparador toma el candado del intento y quiere la fila). Con el orden «candado → fila» en los dos, B espera a A y queda unida; con la
    // fila primero en A (como estaba), A pedía el candado que tiene B: deadlock (40P01).
    const o = await operacion(X), pi = `pi_fake_e2g_${RUN}`, sid = `dp_fake_e2g_${RUN}`;
    await DI.registrarDisputa({ stripeId: sid, pi, amount: 2500, reason: 'general', dueBy: null });
    const A = await db.connect(), B = await db.connect();
    let segundo = null, errA = null, errB = null;
    try {
      await A.query('begin'); await B.query('begin');
      const proxy = { query: async (q, v) => {
        const r = await A.query(q, v);
        if (!segundo && /from disputes where stripe_dispute_id = \$1 for update/.test(String(q))) {
          segundo = B.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
                              values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 2500, 250, 'captured', now()) returning id::text`, [o.op, X.u, X.b, pi]).catch((e) => { errB = e; });
          await dormir(500);
        }
        return r;
      } };
      await DI.registrarDisputaEn(proxy, { stripeId: sid, pi, amount: 2500, reason: 'general', dueBy: null, status: 'under_review' }).catch((e) => { errA = e; });
      if (errA) await A.query('rollback'); else await A.query('commit');
      await segundo;
      if (errB) await B.query('rollback'); else await B.query('commit');
    } finally { await A.query('rollback').catch(() => undefined); await B.query('rollback').catch(() => undefined); A.release(); B.release(); }
    const d = await disputa(sid), cod = (e) => (e ? `${e.code ?? ''} ${String(e.message).slice(0, 60)}` : 'ok');
    ok(!errA && !errB && d.pid !== null && d.status === 'under_review', `sin deadlock: la disputa queda actualizada y unida al cobro que llegó a la vez (A: ${cod(errA)} · B: ${cod(errB)} · cobro ${d.pid})`);
  }

  console.log('7 · Si unir una disputa falla, el cobro se escribe igual y la disputa queda con su alerta');
  {
    const o = await operacion(X), pi = `pi_fake_e2f_${RUN}`, sid = `dp_fake_e2f_${RUN}`;
    await DI.registrarDisputa({ stripeId: sid, pi, amount: 1800, reason: 'general', dueBy: null });
    // Un fallo a propósito en lo que la unión deja (marcar el cobro con su disputa), solo para este intento.
    await db.query(`create or replace function e2_falla_union() returns trigger language plpgsql as $f$ begin
                      if new.stripe_payment_intent = '${pi}' and new.failure_code like 'dispute%' then raise exception 'e2: fallo a propósito'; end if; return new; end $f$`);
    await db.query(`create trigger e2_falla_union before update of failure_code on payments for each row execute function e2_falla_union()`);
    let p = null, e = '';
    try { p = await cobro(X, o, pi, 1800); } catch (x) { e = String(x.message); } finally {
      await db.query(`drop trigger if exists e2_falla_union on payments`); await db.query(`drop function if exists e2_falla_union()`);
    }
    const d = await disputa(sid);
    const al = await q1(`select detail->>'es' as d from money_alerts where kind = 'dispute_unlinked' and subject_id = $1`, [d.id]);
    ok(p && !e && d.pid === null && !d.unida, `el INSERT del cobro no se cae (${e || 'escrito'}) y la disputa queda como estaba, sin cobro`);
    ok(!!al && /no pudo unir/.test(al.d) && al.d.includes(pi) && /fallo a propósito/.test(al.d), `y su alerta dispute_unlinked dice por qué (${al ? al.d.slice(0, 80) : 'sin alerta'}…)`);
    ok(await n1(`select count(*)::int as n from audit_entries where action = 'pago.disputa.unida' and target_id = $1`, [d.id]) === 0, 'sin la auditoría de una unión que no pasó');
  }

  console.log('8 · La alerta de la disputa sin cobro: sin falsas alarmas del histórico');
  {
    const viejaSin = (await q1(`insert into disputes (stripe_dispute_id, amount_cents, reason, status, created_at) values ($1, 900, 'general', 'needs_response', now() - interval '2 days') returning id::text`, [`dp_fake_e2h1_${RUN}`])).id;
    const masDe30 = (await q1(`insert into disputes (stripe_dispute_id, amount_cents, reason, status, payment_intent, created_at) values ($1, 900, 'general', 'needs_response', $2, now() - interval '31 days') returning id::text`, [`dp_fake_e2h2_${RUN}`, `pi_fake_e2h2_${RUN}`])).id;
    const conPi = (await q1(`insert into disputes (stripe_dispute_id, amount_cents, reason, status, payment_intent, created_at) values ($1, 900, 'general', 'needs_response', $2, now() - interval '2 days') returning id::text`, [`dp_fake_e2h3_${RUN}`, `pi_fake_e2h3_${RUN}`])).id;
    await alertas.barrerAlertasDinero();
    ok(await alertasDe(viejaSin) === 0 && await alertasDe(masDe30) === 0 && await alertasDe(conPi) === 1,
      'sin intento (las de antes de 0380) no alerta; con intento pero de hace más de 30 días, tampoco; con intento y reciente, sí');
  }

  // 11 dic (REP) · El barrido de las disputas unidas tarde toma SOLO las que a algún dueño todavía le falta el aviso (la marca de avisos › unaVez). Antes tomaba
  // las 50 más viejas del día, avisadas o no: con más de 50 unidas en un día, las nuevas nunca recibían biz_dispute. En una transacción propia que se deshace
  // (las 50 sembradas no quedan en la base compartida), con dinero-alertas y disputas REALES sobre ella.
  console.log('9 · Con 50 disputas unidas hoy y ya avisadas, la nueva recibe su aviso');
  {
    const { Client } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg'));
    const C = new Client({ connectionString: ENT.DBURL });
    await C.connect();
    await C.query('begin');
    try {
      let sp = 0, cola = Promise.resolve();
      const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
      const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
      const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
      const Bt = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
      const av = [];
      const avisos2 = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v, o) => { av.push({ b, t, llave: o?.unaVez ?? null }); return true; } };
      const DI2 = cargar('apps/web/lib/disputas.ts', { './cuenta-cita': cargar('apps/web/lib/cuenta-cita.ts'), './hora-admin': cargar('apps/web/lib/hora-admin.ts', { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) }), './db': Bt, './pagos/pasarela': { pasarela: P }, './avisos': avisos2, './pdf-simple': {}, './medios': { mediosListos: () => false } });
      const AL2 = cargar('apps/web/lib/dinero-alertas.ts', { './db': Bt, './avisos': avisos2, './disputas': DI2 });
      const Y = `pe2y-${crypto.randomBytes(4).toString('hex')}`, sufijo = `e2y_${RUN}`;
      const duenio = (await suelta(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Dueña') returning id::text`, [await telNuevo()])).rows[0].id;
      await suelta(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', 'Prueba E2 Y')`, [Y]);
      await suelta(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Dueña Prueba', 'active')`, [Y, duenio]);
      await suelta(`set local session_replication_role = replica;
        insert into disputes (stripe_dispute_id, business_id, operation_id, city_id, amount_cents, reason, status, linked_at, created_at)
          select 'dp_fake_${sufijo}_' || g, '${Y}', 1, 'hzl', 700, 'general', 'needs_response', now() - interval '2 hours', now() - interval '3 hours' from generate_series(1, 50) g;
        insert into notif_once (key) select 'disputa-' || id || ':' || '${duenio}' from disputes where stripe_dispute_id like 'dp_fake_${sufijo}_%';
        insert into disputes (stripe_dispute_id, business_id, operation_id, city_id, amount_cents, reason, status, linked_at, created_at)
          values ('dp_fake_${sufijo}_nueva', '${Y}', 1, 'hzl', 900, 'general', 'needs_response', now() - interval '1 minute', now() - interval '1 hour');
        set local session_replication_role = origin`);
      const nueva = (await suelta(`select id::text from disputes where stripe_dispute_id = $1`, [`dp_fake_${sufijo}_nueva`])).rows[0].id;
      await AL2.barrerAlertasDinero();
      const deY = av.filter((a) => a.t === 'biz_dispute' && a.b === Y);
      ok(deY.length === 1 && deY[0].llave === `disputa-${nueva}`, `la nueva recibe su aviso, con su llave; las 50 ya avisadas no se repasan (${deY.length} avisos a ese negocio)`);
    } finally { await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); }
  }

  console.log(`\n${checks - fallas}/${checks} comprobaciones`);
  await db.end();
  process.exit(fallas ? 1 : 0);
})().catch(async (e) => { console.error(e); try { await db.end(); } catch { /* nada */ } process.exit(1); });
