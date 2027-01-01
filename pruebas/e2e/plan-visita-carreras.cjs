// 24 dic (S-88; dinero) · Dos personas a la vez sobre la misma visita de un plan, con dos conexiones DE VERDAD (cada acción, su transacción que sí confirma) y las funciones reales
// (citas-flujo, citas-negocio, ayuda-cita, planes y Colas), la pasarela simulada. En cada ronda, un plan nuevo con su primer mes cobrado y su visita ya empezada. Pase lo que pase:
//   · nadie se traba (ni un error de la base, ni «deadlock») · nace como mucho UNA visita que repone, y solo si la visita no se dio · el mes se cobra una vez, y no se devuelve
//   · en el mismo mes, dos «No había nadie» a la vez: una se repone y la otra cuenta como hecha
//   A dos del negocio marcan «No había nadie» · B «No había nadie» y el negocio cancela · C «No había nadie» y la persona dice «No llegó» · D dos visitas del mismo mes
//   E «No había nadie» y la persona cancela el plan · F el negocio cancela y la persona salta la próxima · G el equipo la pone desde Colas y la persona cancela el plan
//   L dos botones del plan a la vez con la visita ya pagada (HOG-6) · H dos del negocio aceptan volver · I dos del equipo desde Colas · K la tarjeta nueva y el barrido, con la repuesta que quitó la pausa · J «No había nadie» y el barrido que cobra el mes
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Sus datos son de prueba: el negocio queda cerrado y sus planes cancelados.
// Uso: node pruebas/e2e/plan-visita-carreras.cjs [rondas]   ·   En rojo con el código de antes: PLANES_REF=<commit> node pruebas/e2e/plan-visita-carreras.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), RONDAS = Number(process.argv[2]) || 8, REF = process.env.PLANES_REF ? { ref: process.env.PLANES_REF } : {};

(async () => {
  const pool = new Pool({ connectionString: ENT.DBURL, max: 10 }), q = (t, p) => pool.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  const D = { db: () => pool, tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => true) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF);
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': avisos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF);
  const b = `pc-${RUN}`; let hecho = false;
  try {
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Carrera', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora'), K = await persona('Karla'), PM = `pm_sim_visa_4242_${RUN}`;
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [yo, PM]);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar en carrera', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]); hecho = true;
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    const PL = L('planes'), F = L('citas-flujo'), N = L('citas-negocio'), AY = L('ayuda-cita');
    const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...STUBS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin-colas.ts': { exigirCola: async () => null, colasVisibles: () => ['sop'] },
      'apps/web/lib/admin.ts': { staff: async () => ({ id: K, cities: [], roles: ['admin'], puede: () => true }), auditar: async () => {} } }, REF);
    // «Llegué» marcado a la hora de la cita, con la espera ya cumplida: antes de eso «No había nadie» no se acepta (0735).
    const llega = async (num) => { const o = await v1(`update operations set status_detail = 'in' where number = $1 and status = 'confirmed' and coalesce(status_detail, '') = '' returning id::text`, [num]); if (o) await q(`insert into operation_events (operation_id, kind, actor, at) select id, 'arrived', 'member', scheduled_at from operations where id = $1::bigint`, [o.id]); };
    let cual = 0;
    // Un plan con su primer mes cobrado de verdad (o por cobrar) y su primera visita corrida a `cuando`.
    const AHORA = `now() - interval '20 minutes'`;
    const plan = async (cuando = AHORA, cobrado = true) => {
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const fecha = (await PL.opcionesPlan(b, it)).dias[0].fechas[0], r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha, pm: PM, clave: id(), visto: { total: 14900 } }, E); if (!r.ok) throw new Error(r.msg.es); await require('../lib/plan-sin-meses.cjs')(q, r.numero);
      const cita = (await v1(`update operations set scheduled_at = (${cuando}) where kind = 'appointment' and details->>'plan' = $1 returning number`, [r.numero])).number;
      await q(`update plan_subscriptions s set next_visit_on = x.d, next_charge_on = least(x.d, x.hoy), charge_day = least(28, extract(day from least(x.d, x.hoy)))::int from operations o, (select ((${cuando}) at time zone 'America/New_York')::date as d, (now() at time zone 'America/New_York')::date as hoy) x where o.id = s.operation_id and o.number = $1`, [r.numero]);
      if (cobrado) { await PL.barrerPlanes({ numero: r.numero }); if ((await pagos(r.numero)).n !== 1) throw new Error(`el mes de ${r.numero} no se cobró`); }
      if (cuando === AHORA) await llega(cita);
      return { num: r.numero, cita };
    };
    const pagos = (num) => v1(`select count(*)::int as n, coalesce(sum(p.refunded_cents), 0)::int as dev from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'plan' and p.status in ('captured', 'partially_refunded', 'refunded')`, [num]);
    const otra = async (p) => { const num = `C-7${String(Date.now()).slice(-6)}${String(++cual).padStart(2, '0')}`;
      await q(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        select $1, kind, city_id, business_id, user_id, member_id, 'confirmed', scheduled_at - interval '1 minute', duration_min, details, 0, 0, 'app', gen_random_uuid(), true from operations where number = $2`, [num, p.cita]); await llega(num); return num; };
    const det = (num) => v1(`select status as st, status_detail as sd, cancel_reason as razon, details->>'repuesta' as repuesta, details ? 'cuenta' as cuenta from operations where number = $1`, [num]);
    const repuestas = async (p) => (await q(`select number, status as st, details->>'repone' as de from operations where kind = 'appointment' and details->>'plan' = $1 and details ? 'repone'`, [p.num])).rows;
    const alta = async (f) => { try { const r = await f(); return { ok: !!r.ok, no: r.ok ? undefined : (r.msg?.es ?? r.mensaje?.es ?? r.mensaje) }; } catch (e) { return { ok: false, lanzo: `${e?.code ?? ''} ${e?.message ?? e}`.trim() }; } };
    const esp = (ms) => new Promise((s) => setTimeout(s, ms));
    /* Las dos a la vez, RONDAS veces; en cada una sale antes una u otra, por unos milisegundos. */
    const carrera = async (que, prepara, una, dos, mira, vuelve) => {
      const R = [];
      for (let i = 0; i < RONDAS; i++) {
        const p = await prepara(), ms = (i >> 1) * 6, [x, y] = await Promise.all([i % 2 ? esp(ms).then(() => alta(() => una(p))) : alta(() => una(p)), i % 2 ? alta(() => dos(p)) : esp(ms).then(() => alta(() => dos(p)))]);
        if (vuelve) await PL.barrerPlanes({ numero: p.num }); const reps = await repuestas(p), pg = await pagos(p.num), v = await det(p.cita); R.push({ x, y, reps, pg, v, extra: p.extra && await p.extra() });
      }
      const mal = (f) => R.filter((r) => !f(r)).slice(0, 2);
      let M = mal((r) => !r.x.lanzo && !r.y.lanzo); ok(!M.length, `${que}: nadie se traba`, M);
      M = mal((r) => r.x.ok || r.y.ok); ok(!M.length, `${que}: al menos una entra`, M);
      M = mal((r) => { const L = r.reps.filter((z) => z.st === 'confirmed'); return new Set(L.map((z) => z.de)).size === L.length; }); ok(!M.length, `${que}: ninguna visita se repone dos veces`, M);
      M = mal((r) => r.pg.n <= 1 && r.pg.dev === 0); ok(!M.length, `${que}: el mes se cobra como mucho una vez y no se devuelve solo`, M);
      for (const [m, f] of mira ?? []) { M = mal(f); ok(!M.length, `${que}: ${m}`, M); }
      return R;
    };
    const nadie = (p, num = p.cita) => F.citaPaso(b, num, 'nadie', DU), noLlego = (p) => F.citaCliente(yo, p.cita, 'nollego');
    const unaSola = ['gana una sola, y la visita queda con su reposición', (r) => r.x.ok !== r.y.ok && r.reps.length === 1 && r.v.repuesta === r.reps[0].number && r.reps[0].st === 'confirmed'];

    console.log('A · Dos del negocio marcan «No había nadie»'); await carrera('A', () => plan(), nadie, nadie, [unaSola]);
    console.log('B · «No había nadie» y el negocio cancela'); await carrera('B', () => plan(), nadie, (p) => N.cancelarCitaNegocio(b, p.cita, 'Camioneta rota', DU, true), [unaSola]);
    // «No llegó» se puede cuando ya pasó la franja; «No había nadie», hasta ese momento: con la franja terminada solo entra la persona, y nunca las dos.
    console.log('C · «No había nadie» y la persona dice «No llegó»'); await carrera('C', () => plan(`now() - interval '5 hours'`), nadie, noLlego, [unaSola]);
    console.log('D · Dos visitas del mismo mes, las dos «No había nadie»');
    await carrera('D', async () => { const p = await plan(); p.b = await otra(p); p.extra = () => det(p.b); return p; }, nadie, (p) => nadie(p, p.b), [['una se repone y la otra cuenta como hecha', (r) => r.x.ok && r.y.ok && r.reps.length === 1 && [r.v, r.extra].filter((v) => v.cuenta).length === 1 && [r.v, r.extra].filter((v) => v.repuesta).length === 1]]);
    console.log('E · «No había nadie» y la persona cancela el plan'); await carrera('E', () => plan(), nadie, (p) => PL.planCliente(yo, p.num, 'cancelar'), [['las dos entran y, si nació la reposición (ya pagada), sigue en pie', (r) => r.x.ok && r.y.ok && r.reps.every((z) => z.st === 'confirmed')]]);
    // El cobro y la visita de un plan son siempre del mismo mes (la app pone el día de cobro en el de la visita). Aquí se cobra hoy una visita de dentro de 3 horas: la noche del último día del mes
    // caería en el siguiente. Entonces la visita es a las 11:59 PM de hoy, y si faltan menos de 5 minutos para el cambio de mes, se espera a que pase.
    const FIN = `((date_trunc('month', now() at time zone 'America/New_York') + interval '1 month' - interval '1 minute') at time zone 'America/New_York')`;
    const falta = (await v1(`select extract(epoch from ${FIN} - now())::int as s`)).s; if (falta < 300) await esp((falta + 65) * 1000);
    console.log('F · El negocio cancela y la persona salta la próxima'); await carrera('F', () => plan(`least(now() + interval '3 hours', ${FIN})`), (p) => N.cancelarCitaNegocio(b, p.cita, 'Camioneta rota', DU, true), (p) => PL.planCliente(yo, p.num, 'saltar'), [['si canceló el negocio, la que repone sigue en pie', (r) => r.v.razon !== 'negocio' || r.reps.length === 1 && r.reps[0].st === 'confirmed']]);
    // La que ya cuenta como hecha, con la persona diciendo «Sí estaba en casa»: su caso, en Colas o en manos del negocio.
    const conAyuda = (escala) => async () => { const p = await plan(), v = await otra(p); await nadie(p, v); await nadie(p);
      await q(`update help_requests set created_at = created_at - interval '3 days' where user_id = $1`, [yo]); // el tope de solicitudes al día no es lo que se prueba
      const pide = await AY.pedirAyudaCita(yo, p.cita, { reason: 'otro', body: 'Sí estaba en casa y nadie tocó.', wants: 'corr' }); if (!pide.ok) throw new Error(`ayuda: ${pide.msg.es}`);
      if (escala) { const h = await v1(`update help_requests h set status = $2, escalated_by = 'user' from operations o where o.id = h.operation_id and o.number = $1 returning h.id::text`, [p.cita, escala]);
        await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, 'hzl', 'normal') on conflict do nothing`, [h.id, b]); p.caso = (await v1(`select id::text from queue_items where queue = 'sop' and subject_id = $1`, [h.id])).id; p.visto = (await v1(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [p.caso])).v; } // S-141 · la versión que enseñó la pantalla
      return p; };
    const colas = (p) => ACO.reponerSop(p.caso, 'Revisamos tu visita: te ponemos otra sin costo.', p.visto), acepta = (p) => AY.responderAyudaCita(b, p.cita, { decision: 'ok', texto: 'Volvemos sin cargo.', clave: id() }, DU, true);
    console.log('G · El equipo la pone desde Colas y la persona cancela el plan'); await carrera('G', conAyuda('escalated'), colas, (p) => PL.planCliente(yo, p.num, 'cancelar'), [['si el equipo la puso, sigue en pie', (r) => !r.x.ok || r.v.repuesta && r.reps.find((z) => z.number === r.v.repuesta)?.st === 'confirmed']]);
    const dosReps = ['entra una sola y la visita queda con su reposición', (r) => r.x.ok !== r.y.ok && r.reps.length === 2 && r.reps.some((z) => z.number === r.v.repuesta)];
    console.log('H · Dos del negocio aceptan volver'); await carrera('H', conAyuda(null), acepta, acepta, [dosReps]);
    console.log('I · Dos del equipo desde Colas'); await carrera('I', conAyuda('escalated'), colas, colas, [dosReps]);
    console.log('K · La tarjeta nueva y el barrido, con la repuesta que quitó la pausa');
    await carrera('K', async () => { const p = await plan(undefined, false); await nadie(p); await q(`update operations set status = 'cancelled', cancel_reason = 'plan_pausa', cancelled_by = 'system' where kind = 'appointment' and details->>'plan' = $1 and details ? 'repone'`, [p.num]);
      await q(`update operations set details = (details - 'repuesta') || jsonb_build_object('repuestaQuitada', details->>'repuesta', 'repuestaVuelve', true) where number = $1`, [p.cita]); await q(`update plan_subscriptions s set status = 'paused', fail_count = 3 from operations o where o.id = s.operation_id and o.number = $1`, [p.num]); return p; },
      (p) => PL.planCliente(yo, p.num, 'tarjeta', PM), async (p) => { await PL.barrerPlanes({ numero: p.num }); return { ok: true }; }, [['un cobro y una sola visita viva', (r) => r.pg.n === 1 && r.reps.filter((z) => z.st === 'confirmed').length === 1 && r.v.repuesta]], true);
    // HOG-6 · Con el mes cobrado y su visita por venir, dos botones del plan a la vez: la pagada nunca se queda sin dar.
    const boton = (que) => (p) => PL.planCliente(yo, p.num, que), enPie = ['la visita pagada sigue en pie, sin otra en su mes', (r) => r.v.st === 'confirmed' && r.extra === 1];
    for (const [a, z] of [['saltar', 'cancelar'], ['pausar', 'cancelar'], ['saltar', 'pausar'], ['pausar', 'reanudar'], ['cancelar', 'cancelar']]) { const k = `L · «${a}» y «${z}»`; console.log(k);
      await carrera(k, async () => { const p = await plan(`least(now() + interval '3 hours', ${FIN})`); p.extra = async () => (await v1(`select count(*)::int as n from operations v join operations x on x.number = $2 where v.kind = 'appointment' and v.details->>'plan' = $1 and v.status = 'confirmed' and to_char(v.scheduled_at at time zone 'America/New_York', 'YYYY-MM') = to_char(x.scheduled_at at time zone 'America/New_York', 'YYYY-MM')`, [p.num, p.cita])).n; return p; }, boton(a), boton(z), [enPie]); }
    console.log('J · «No había nadie» y el barrido que cobra el mes'); await carrera('J', () => plan(undefined, false), nadie, async (p) => { await PL.barrerPlanes({ numero: p.num }); return { ok: true }; }, [['la visita se repone y el mes se cobra una vez', (r) => r.reps.length === 1 && r.pg.n === 1]]);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (hecho) {
      await q(`update plan_subscriptions set status = 'cancelled', next_charge_on = null where business_id = $1`, [b]).catch((e) => console.log('  (al cerrar los planes:', e.message + ')'));
      await q(`update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, [b]).catch(() => undefined);
      await q(`update operations set status = 'cancelled' where business_id = $1 and kind = 'appointment' and status = 'confirmed'`, [b]).catch(() => undefined);
      await q(`update businesses set status = 'closed' where id = $1`, [b]).catch((e) => console.log('  (al cerrar el negocio:', e.message + ')'));
    }
    await pool.end();
  }
  console.log(`${fallas ? '✗' : '✓'} plan-visita-carreras: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
