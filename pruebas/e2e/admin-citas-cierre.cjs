// 23 dic (Hogar 2 · admin-avisos-1, 4, 5, 7, 8 y 9) · El Super Admin y el negocio, con las funciones REALES del servidor y la base, en una transacción que se deshace.
//   1. Decidir un caso (con y sin dinero, y reponiendo) avisa TAMBIÉN al negocio: decisión, monto y enlace; sin el nombre del cliente ni lo que se le escribió; una vez.
//   2. Transacciones: la cita dice para cuándo es, «el negocio no llegó» y trae su «Ver cierre» (motivo, quién y dinero); en Salud el motivo no sale.
//   3. 360 del negocio: no llegó, cancelaciones de citas, «cobros con tarjeta» sin las retenciones soltadas. 360 de la persona: cobrado en bruto.
// Uso: node pruebas/e2e/admin-citas-cierre.cjs (con la base de pruebas/servir/base.sh; aplica 0842 dentro de la transacción)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0;
  const conSp = async (f) => { const s = `ac_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  // El servidor pide varias cosas a la vez (Promise.all) y aquí hay una sola conexión: van en fila, sin puntos de guardado propios.
  let cola = Promise.resolve();
  const enFila = { query: (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; } };
  const DB = { db: () => enFila, dbAnalisis: () => enFila, tx: (f) => f(enFila) };
  const STAFF = { cities: [], puede: () => true };
  const stubs = () => ({ 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': require('../lib/acceso-doble.cjs')(DB), 'next/cache': { revalidatePath() {} },
    'apps/web/lib/admin.ts': { staff: async () => STAFF, auditar: async () => undefined }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
  try {
    await C.query('begin');
    await C.query(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0842_aviso_decision_negocio.sql'), 'utf8').replace(/^(begin|commit);$/gm, ''));
    const biz = await v1(`select b.id, b.city_id, c.timezone as tz, m.id::text as member, m.user_id::text as dueno from businesses b join cities c on c.id = b.city_id
      join business_members m on m.business_id = b.id and m.kind = 'owner' and m.status = 'active' where b.id = 'plomeria-rodriguez' limit 1`);
    ok(!!biz, 'el negocio de Hogar de la semilla, con su dueño');
    const [cli, equipo] = (await q(`select id::text from users u where status = 'active' and purged_at is null and not exists (select 1 from business_members m where m.user_id = u.id)
      and not exists (select 1 from payments p where p.user_id = u.id) order by u.created_at, u.id limit 2`)).rows.map((x) => x.id);
    STAFF.id = equipo; await q(`update users set first_name = 'Zulema', last_name = 'Quintanilla', lang = 'es' where id = $1`, [cli]);
    await q(`update users set lang = 'es', notif_prefs = '{}' where id = $1`, [biz.dueno]);
    let k = 0;
    const cita = async (o = {}) => {
      const num = `C-99${++k}${Date.now() % 100000}`;
      const x = await v1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode,
          confirmed_at, answered_at, client_key, is_test, done_at, cancelled_by, cancel_reason, cancelled_at)
        values ($1, 'appointment', $2, $3, $4, $5::uuid, $6, ($7::timestamp at time zone $8), 60, $9::jsonb, 8900, 8900, 2000, 'app', now(), now(), gen_random_uuid(), true,
          case when $6 = 'done' then now() end, $10, $11, case when $6 = 'cancelled' then now() end) returning id::text`,
        [num, biz.city_id, biz.id, cli, biz.member, o.st ?? 'done', '2026-12-24 10:00', biz.tz, JSON.stringify({ rubro: o.rubro ?? 'hogar', svc: { es: 'Destape', en: 'Drain' }, ...(o.motivo ? { motivoNeg: o.motivo } : {}) }), o.por ?? null, o.razon ?? null]);
      return { id: x.id, num };
    };
    const pago = async (op, st, cents = 2000) => {
      const pi = `pi_sim_ac_${op.id}_${st}`;
      await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2::int, 0, $3, $4, $5::int, 'pm_sim_visa_4242')`, [pi, cents, `acct_sim_${biz.id}`, st === 'captured' ? 'succeeded' : 'canceled', st === 'captured' ? cents : 0]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values ($1::bigint, $2, $3, $4, 'deposit', 'card', $5, $6::int, $6::int, 0, $7, 'visa', '4242', now(), case when $7 = 'captured' then now() end, true)`, [op.id, cli, biz.id, biz.city_id, pi, cents, st]);
    };
    const caso = async (op) => {
      const h = await v1(`insert into help_requests (number, operation_id, business_id, user_id, city_id, reason, wants, body, status, escalated_at)
        values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, $3, $4, 'otro', 'devolver', 'No quedó bien.', 'escalated', now()) returning id::text, number`, [op.id, biz.id, cli, biz.city_id]);
      const c = await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, $3, 'normal') returning id::text`, [h.id, biz.id, biz.city_id]);
      return { id: c.id, num: h.number };
    };
    const avisos = async (ref) => (await q(`select user_id::text as u, title, body, href from notifications where tpl = 'biz_ayuda_decidida' and ref_id = $1`, [ref])).rows;
    const limpio = (a, m) => ok(!/Zulema|Quintanilla|RESPUESTA/i.test(`${a.title} ${a.body}`), `${m}: sin el nombre del cliente ni lo que se le escribió`);

    // 1 · Decidir.
    const vio = async (c) => (await v1(`select extract(epoch from h.updated_at)::text from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [c.id]))?.extract; // S-141 · la versión que enseñó la pantalla
    const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', stubs());
    const o1 = await cita(); await pago(o1, 'captured'); const c1 = await caso(o1);
    const r1 = await AC.decidirSop(c1.id, 'RESPUESTA para la persona.', '12.50', crypto.randomUUID(), null, null, await vio(c1));
    ok(r1.ok === true, `decidir devolviendo ($12.50): ${r1.mensaje}`);
    let a = await avisos(c1.num);
    ok(a.length === 1 && a[0].u === biz.dueno && /devolvimos \$12\.50 al cliente/.test(a[0].body) && a[0].body.includes(o1.num) && a[0].href === `/panel/${biz.id}/hoy?det=cita:${o1.num}`, `al dueño le llega la decisión con el monto y el enlace («${a[0]?.body}»)`);
    limpio(a[0], 'con dinero');
    await AC.decidirSop(c1.id, 'RESPUESTA otra vez.', '12.50', crypto.randomUUID(), null, null, await vio(c1));
    ok((await avisos(c1.num)).length === 1, 'decidirlo otra vez no repite el aviso');
    const o2 = await cita(), c2 = await caso(o2);
    ok((await AC.decidirSop(c2.id, 'RESPUESTA sin dinero.', null, null, null, null, await vio(c2))).ok, 'resolver sin devolver');
    a = await avisos(c2.num);
    ok(a.length === 1 && /sin devolver dinero/.test(a[0].body), `también avisa («${a[0]?.body}»)`);
    const REP = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...stubs(), 'apps/web/lib/ayuda.ts': { reponerEn: async () => ({ ok: true, nuevo: '4321' }), avisarAyuda: async () => undefined, avisarRepuesto: async () => undefined } });
    const o3 = await cita();
    await q(`update operations set kind = 'order', number = '99' || id, member_id = null where id = $1::bigint`, [o3.id]);
    const num3 = (await v1(`select number from operations where id = $1::bigint`, [o3.id])).number, c3 = await caso(o3);
    const r3 = await REP.reponerSop(c3.id, 'RESPUESTA con reposición.', await vio(c3));
    ok(r3.ok === true, `resolver y reponer (la reposición, con doble): ${r3.mensaje}`);
    a = await avisos(c3.num);
    ok(a.length === 1 && /#4321 de \$0/.test(a[0].body) && a[0].href === `/panel/${biz.id}/hoy?det=ped:${num3}`, `reponer avisa al negocio («${a[0]?.body}»)`);

    // 2 · Transacciones.
    const nl = await cita({ st: 'cancelled', por: 'user', razon: 'no_llego' });
    const cx = await cita({ st: 'cancelled', por: 'business', razon: 'negocio', motivo: 'Se nos dañó la camioneta' }); await pago(cx, 'released');
    const sal = await cita({ st: 'cancelled', por: 'business', razon: 'negocio', motivo: 'Detalle del paciente', rubro: 'salud' });
    const TX = cargarApp('apps/web/lib/admin-tx.ts', stubs());
    const fila1 = async (num) => (await TX.listaTx(STAFF, TX.leerFiltrosTx({ q: num }))).filas[0];
    const F = await fila1(nl.num);
    ok(F.noLlego === true && F.para === '2026-12-24T10:00' && F.cierre.motivo.es === 'El negocio no llegó (lo marcó el cliente)', 'la fila sabe que el negocio no llegó y para cuándo era la cita');
    const G = await fila1(cx.num);
    ok(!G.noLlego && G.cierre.por === 'business' && G.cierre.motivo.es === 'Se nos dañó la camioneta' && G.cierre.cobros.length === 1 && G.cierre.cobros[0].st === 'released', '«Ver cierre» de la cita: quién, el motivo y el dinero');
    const S = await fila1(sal.num);
    ok(!JSON.stringify(S).includes('paciente') && /reservado/i.test(S.cierre.motivo.es), 'en Salud el motivo escrito no sale');

    // 3 · Los dos 360.
    const OP = cargarApp('apps/web/lib/admin-negocio-oper.ts', stubs());
    const antes = (await v1(`select count(*)::int as n from operations where business_id = $1 and status = 'cancelled' and cancel_reason = 'no_llego' and sent_at > now() - interval '90 days'`, [biz.id])).n;
    const o360 = await OP.operacion360(biz.id, 'cita', null);
    ok(o360.k90.noLlego === antes && antes >= 1 && o360.filas.some((x) => x.num === nl.num && x.noLlego), '360 · cuenta las veces que no llegó y lo dice en su fila');
    const filaCx = o360.cx.filas.find((x) => x.num === cx.num);
    ok(filaCx && filaCx.k === 'appointment' && filaCx.m.es === 'Se nos dañó la camioneta' && o360.cx.citas >= 3 && o360.cx.cancelados >= 2 && o360.cx.tasa > 0 && !JSON.stringify(o360.cx).includes('paciente'), '360 · las cancelaciones de citas entran en el bloque, con tasa y motivo');
    const DN = cargarApp('apps/web/lib/admin-dinero.ts', stubs());
    const real = await v1(`select count(*) filter (where status in ('captured', 'partially_refunded', 'refunded'))::int as n, count(*)::int as todas from payments where business_id = $1 and created_at > now() - interval '90 days'`, [biz.id]);
    const d = await DN.datosDinero(STAFF, biz.id);
    ok(d.kpi.n === real.n && real.todas > real.n, `360 · «cobros con tarjeta» sin las retenciones soltadas (${d.kpi.n} de ${real.todas})`);
    const US = cargarApp('apps/web/lib/admin-usuarios.ts', stubs());
    const p = await US.dinero360(cli, equipo);
    ok(p.cobrado === 2000 && p.devuelto === 1250, `360 de la persona · cobrado en bruto y lo devuelto aparte (${p.cobrado} · ${p.devuelto})`);
    // 24 dic (Belleza) · La comisión de la fila baja con lo devuelto, como el total de arriba.
    const cm = await cita(); await pago(cm, 'partially_refunded');
    await q(`update payments set amount_cents = 1000, refunded_cents = 600, fee_cents = 80, service_cents = 0 where operation_id = $1::bigint`, [cm.id]);
    ok((await fila1(cm.num)).comision === 32, `devueltos $6 de $10: la comisión de $0.80 baja a $0.32 (${(await fila1(cm.num)).comision})`);
    await q(`set session_replication_role = replica`); // aquí se mira la cuenta, no la regla de cuándo se puede
    await q(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key, keep_transfer) select id, 600, 'admin', 'done', 'cm-' || id, true from payments where operation_id = $1::bigint`, [cm.id]);
    await q(`set session_replication_role = origin`);
    ok((await fila1(cm.num)).comision === 80, 'si lo devolvió To’Latino de su bolsillo, la comisión no baja');
    console.log('ADMIN CITAS Y CIERRE OK');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
