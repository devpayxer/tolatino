// 24 dic (KG + JP, pieza 1; dinero) · El registro por mes de los planes del Hogar (plan_months, 1270), sin activar: la cuenta de los ya vendidos (plan_meses_calcular), su conversión
// (plan_meses_convertir), el informe en seco (scripts/datos/plan-meses-en-seco.mjs), las llaves de la tabla y las funciones de lib/plan-meses.ts, las REALES.
//   A la conversión, caso por caso, mirada un día fijo (5 de marzo de 2026: el plan va el 2.º martes, 10 feb · 10 mar · 14 abr) · B convertir dos veces · C el informe en seco no escribe y
//   sus números son los de la conversión · D las llaves · E las funciones · F dos traspasos a la vez, y dos conversiones a la vez, con dos conexiones de verdad
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. A–E van en UNA transacción que se deshace; F confirma, y deja su negocio cerrado.
// Uso: node pruebas/e2e/plan-meses-base.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
const RUN = randomBytes(4).toString('hex'), HOY = '2026-03-05', PRECIO = 14900, GUION = path.join(ENT.RAIZ, 'scripts/datos/plan-meses-en-seco.mjs');

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }), C2 = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C2.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const sinUso = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => { throw new Error('esta prueba no llama a nada de fuera'); }) });
  const M = cargarApp('apps/web/lib/plan-meses.ts', { 'apps/web/lib/db.ts': { db: () => { throw new Error('plan-meses trabaja en la transacción de quien llama'); }, tx: sinUso.tx }, 'apps/web/lib/avisos.ts': sinUso, 'apps/web/lib/pagos/pasarela.ts': { pasarela: sinUso } });
  const { enSeco } = await import(pathToFileURL(GUION).href);
  let n = 0, b, yo, it, cerrar = false;
  const mundo = async (id) => {
    b = id;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Meses', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(v1), nom])).id;
    yo = await persona('Clara'); const du = await persona('Dora');
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar por meses', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, du]);
    it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', $2, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b, PRECIO])).id;
  };
  // Un plan ya vendido, como lo deja la app de hoy: el 2.º martes de cada mes, se cobra el día 12.
  const plan = async (x = {}) => {
    const num = `PL-9${String(Date.now()).slice(-5)}${String(++n).padStart(3, '0')}`;
    const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
      values ($1, 'plan', 'hzl', $2, $3, 'confirmed', '2026-02-10T15:00:00Z', '{"svc":{"es":"Plan","en":"Plan"}}', $4, $4, 'app', gen_random_uuid(), true) returning id::text`, [num, b, yo, PRECIO])).id;
    const f = { charge_day: 12, first_visit_on: '2026-02-10', next_visit_on: '2026-03-10', next_charge_on: '2026-03-12', status: 'active', visit_months: null, charges_ok: 1, paused_until: null, ...x }, K = Object.keys(f);
    const id = (await v1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, payment_method, ${K.join(', ')})
      values ($1, $2, $3, 'hzl', $4, $5, 2, 2, 600, 'pm_sim_visa_4242_meses', ${K.map((_, i) => `$${i + 6}`).join(', ')}) returning id::text`, [op, b, yo, it, PRECIO, ...K.map((k) => f[k])])).id;
    return { num, op, id };
  };
  const visita = async (p, dia, st = 'confirmed', x = {}) => { const num = `C-9${String(Date.now()).slice(-5)}${String(++n).padStart(3, '0')}`;
    const id = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, cancel_reason, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
      values ($1, 'appointment', 'hzl', $2, $3, $4, $5, $6, ($7::date + time '10:00') at time zone 'America/New_York', 120, $8::jsonb, 0, 0, 'app', gen_random_uuid(), true) returning id::text`,
      [num, b, yo, st, x.sd ?? null, x.razon ?? null, dia, JSON.stringify({ k: 'plan', plan: p.num, rubro: 'hogar', svc: { es: 'Plan', en: 'Plan' }, ...(x.det ?? {}) })])).id; return { id, num }; };
  // La intención de un cobro, en camino o hecha, con el propósito de hoy (el día) o el nuevo (el día 1).
  const intencion = async (p, dia, hecha = null) => { const idem = `plan-${p.id}-${dia}-i${++n}`;
    const id = (await v1(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
      values ('plan', $1, $2, $3, $4, 'hzl', $5, $6, 0, 'acct_sim_x', 'pm_sim_visa_4242_meses', $7, $8::jsonb) returning id::text`, [p.id, `periodo-${dia}`, p.op, b, yo, PRECIO, idem, JSON.stringify({ next: dia, day: 12 })])).id;
    if (hecha) { await q(`update offsession_charges set sent_at = now() where id = $1`, [id]); await q(`update offsession_charges set status = 'done', stripe_pi = $2 where id = $1`, [id, hecha]); }
    return idem; };
  const pago = async (p, dia, x = {}) => { const pi = `pi_sim_${randomUUID()}`, idem = x.suelto === undefined && x.sinIntencion ? null : await intencion(p, dia, pi);
    const id = (await v1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, refunded_cents, captured_at, simulated)
      values ($1, $2, $3, 'hzl', $4, $5, 'card', $6, $7, $7, 0, $8, $9, ($10::date + time '12:00') at time zone 'America/New_York', true) returning id::text`, [p.op, yo, b, x.kind ?? 'plan', x.seq ?? 1, pi, PRECIO, x.st ?? 'captured', x.dev ?? 0, dia])).id;
    if (x.suelto) await q(`insert into money_alerts (kind, subject_id, amount_cents, detail, business_id, city_id) values ('offsession_unapplied', $1, $2, '{"es":"x","en":"x"}', $3, 'hzl')`, [idem, PRECIO, b]);
    return id; };
  const devolucion = (pid, st = 'pending') => q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1, 1000, 'prueba', 'admin', $2, gen_random_uuid()::text)`, [pid, st]);
  const disputa = (pid, p) => q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status) values ('dp_sim_' || gen_random_uuid(), $1, $2, $3, 'hzl', $4, 'needs_response')`, [pid, p.op, b, PRECIO]);
  const calc = async (p, hoy = HOY) => (await q(`select mes::text, visita::text, contada::text, estado, pago::text, desde::text, motivo from plan_meses_calcular($1, $2::date) x order by x.mes`, [p.id, hoy])).rows;
  // Un error esperado, sin tumbar la transacción.
  const rechaza = async (f, que) => { await q('savepoint llave'); let e = null; try { await f(); } catch (x) { e = x; } await q('rollback to savepoint llave'); return !!e && (e.constraint === que || String(e.message).includes(que)) ? true : (e?.message ?? 'lo aceptó'); };
  const corto = (F) => F.map((f) => `${f.mes.slice(0, 7)} ${f.estado} ${f.motivo}`).join(' · ');
  const es = (F, t, m, extra = true) => ok(corto(F) === t && extra, `${m}: ${t || 'sin filas'}`, F);
  try {
    await q('begin'); await mundo(`pm-${RUN}`);
    const FEB = '2026-02-10', MAR = '2026-03-10';
    console.log('A · La conversión, caso por caso');
    { const p = await plan(), a = await visita(p, FEB, 'done'), x = await pago(p, '2026-02-12'), v = await visita(p, MAR), F = await calc(p);
      es(F, '2026-02 paid pagado · 2026-03 open por_venir', 'el de siempre, con la visita de marzo por venir', F[0]?.visita === a.id && F[0]?.pago === x && F[1]?.visita === v.id && F[1]?.pago === null);
      ok(F[1]?.desde === '2026-03-12', 'faltan 5 días: no se cobra antes de la fecha anunciada', F[1]);
      const G = await calc(p, '2026-02-25'); ok(G[1]?.estado === 'open' && G[1].desde === null, 'con 13 días por delante, el día de la visita', G[1]);
      const H = await calc(p, '2026-03-11'); ok(H[1]?.estado === 'review' && H[1].motivo === 'visita_sin_marcar', 'la visita pasó y nadie la marcó: lo mira el equipo', H); }
    { const p = await plan({ charge_day: 5, next_charge_on: '2026-04-05' }), v = await visita(p, MAR); await pago(p, '2026-03-05'); es(await calc(p), '2026-03 paid pagado', 'pagado con su visita por venir', (await calc(p))[0]?.visita === v.id); }
    { const p = await plan({ next_charge_on: '2026-04-12' }); await pago(p, '2026-03-05'); const F = await calc(p); es(F, '2026-03 paid pagado', 'pagado y su cita todavía sin poner', F[0]?.visita === null); }
    { const p = await plan({ next_visit_on: '2026-04-14', next_charge_on: '2026-04-12' }); await pago(p, '2026-02-12'); es(await calc(p), '2026-02 review pagado_sin_visita · 2026-04 open por_venir', 'pagado sin visita, y el cobro siguiente antes que la visita'); }
    { const p = await plan({ status: 'cancelled', next_charge_on: null }); await pago(p, '2026-02-12'); es(await calc(p), '2026-02 review pagado_sin_visita', 'pagado sin visita y cancelado'); }
    { const p = await plan({ next_visit_on: '2026-04-14' }), v = await visita(p, MAR, 'done'), F = await calc(p, '2026-03-11');
      es(F, '2026-03 open dada_por_cobrar · 2026-04 open por_venir', 'visita dada antes de su día de cobro', F[0]?.desde === '2026-03-12' && F[0].visita === v.id && F[1]?.desde === null); }
    { const p = await plan({ next_visit_on: '2026-04-14', next_charge_on: '2026-04-12' }); await visita(p, MAR, 'done'); es(await calc(p, '2026-03-20'), '2026-03 review dada_sin_cobro · 2026-04 open por_venir', 'visita dada sin cobro previsto'); }
    { const p = await plan({ next_visit_on: '2026-04-14' }); await visita(p, MAR, 'confirmed', { sd: 'live' }); es(await calc(p, '2026-03-11'), '2026-03 open dada_por_cobrar · 2026-04 open por_venir', '«Recibida» o en curso es dada'); }
    { const p = await plan({ next_charge_on: '2026-04-12' }), r = await visita(p, '2026-03-03', 'done', { sd: 'noshow', det: { cuenta: true } }), F = await calc(p); await pago(p, '2026-03-02', {}); const G = await calc(p);
      ok(F[0]?.estado === 'review' && G[0]?.estado === 'paid' && G[0].contada === '2026-03-03' && G[0].visita === r.id, '«No había nadie» que cuenta como hecha: con su día', { F, G }); }
    { const p = await plan({ next_charge_on: '2026-04-12' }); await visita(p, '2026-03-03', 'done', { sd: 'noshow' }); es(await calc(p), '2026-03 review nadie_sin_reponer', '«No había nadie» ni repuesta ni contada'); }
    { const p = await plan({ next_charge_on: '2026-03-12' }), o = await visita(p, '2026-02-10', 'done', { sd: 'noshow', det: { repuestaPor: 'nadie', repuesta: 'C-x' } }), r = await visita(p, '2026-02-17', 'done', { det: { repone: o.num, reponeDe: FEB } }); await pago(p, '2026-02-12');
      const F = await calc(p); es(F, '2026-02 paid pagado · 2026-03 open por_venir', 'con reposición en el mismo mes', F[0]?.visita === r.id); }
    { const p = await plan({ next_visit_on: '2026-03-10' }), o = await visita(p, '2026-02-24', 'cancelled', { razon: 'negocio', det: { repuestaPor: 'negocio', repuesta: 'C-x' } }), r = await visita(p, '2026-03-06', 'confirmed', { det: { repone: o.num, reponeDe: '2026-02-24' } }), v = await visita(p, MAR); await pago(p, '2026-02-12');
      const F = await calc(p); es(F, '2026-02 paid pagado · 2026-03 open por_venir', 'la repuesta cae en marzo y es de febrero', F[0]?.visita === r.id && F[1]?.visita === v.id); }
    { const p = await plan({ charge_day: 8, next_visit_on: '2026-04-14', next_charge_on: '2026-05-08' }), x = await pago(p, '2026-03-08'); await visita(p, MAR, 'cancelled', { razon: 'plan' }); const v = await visita(p, '2026-04-14'), F = await calc(p, '2026-03-09');
      es(F, '2026-03 moved credito_movido · 2026-04 paid credito', 'saltó con lo pagado', F.every((f) => f.pago === x) && F[1]?.visita === v.id);
      await intencion(p, '2026-04-01'); es(await calc(p, '2026-03-09'), '2026-03 review pagado_sin_visita · 2026-04 review cobro_en_camino', 'con un cobro de abril en camino no se traspasa'); }
    { const p = await plan({ charge_day: 8, next_visit_on: '2026-04-14', next_charge_on: '2026-05-08' }); await pago(p, '2026-03-08'); await visita(p, MAR, 'done', { sd: 'noshow', det: { repuestaPor: 'nadie' } }); await visita(p, '2026-04-14');
      es(await calc(p), '2026-03 moved credito_movido · 2026-04 paid credito', 'y así entra en la conversión de abajo'); }
    { const p = await plan({ next_visit_on: '2026-04-14', next_charge_on: '2026-04-12' }); await visita(p, MAR, 'cancelled', { razon: 'plan' }); es(await calc(p), '2026-03 skipped sin_visita · 2026-04 open por_venir', 'saltó sin pagar'); }
    for (const razon of ['no_llego', 'negocio', 'lic_vencida', 'plan']) { const p = await plan(), v = await visita(p, MAR, 'cancelled', { razon }), F = await calc(p);
      es(F, razon === 'plan' ? '2026-03 open por_venir' : '2026-03 skipped sin_visita', `la próxima, cancelada por «${razon}» sin repuesta: ${razon === 'plan' ? 'se vuelve a poner ese día' : 'ese día no vuelve, ni se cobra'}`, !!v); }
    { const p = await plan({ next_charge_on: '2026-04-12' }); await visita(p, MAR); await pago(p, '2026-03-02'); await pago(p, '2026-03-04', { seq: 2 }); es(await calc(p), '2026-03 review dos_pagos', 'dos pagos en un mes'); }
    { const p = await plan({ next_charge_on: '2026-03-12' }); await visita(p, FEB, 'done'); const x = await pago(p, '2026-02-12', { st: 'refunded', dev: PRECIO }); es((await calc(p)).slice(0, 1), '2026-02 refunded devuelto', 'devuelto entero', (await calc(p))[0].pago === x);
      const p2 = await plan({ next_charge_on: '2026-04-12' }); await visita(p2, MAR); await pago(p2, '2026-03-02', { st: 'refunded', dev: PRECIO }); es(await calc(p2), '2026-03 review devuelto_con_visita', 'devuelto entero con la visita en pie: ni gratis ni otro cobro');
      const p3 = await plan({ next_charge_on: '2026-04-12' }); await visita(p3, MAR); await pago(p3, '2026-03-02', { st: 'partially_refunded', dev: 1000 }); es(await calc(p3), '2026-03 paid pagado', 'devuelto a medias'); }
    { const p = await plan({ next_charge_on: '2026-04-12' }); await visita(p, MAR); const x = await pago(p, '2026-03-02'); await devolucion(x); es(await calc(p), '2026-03 review devolucion_en_camino', 'con una devolución en camino');
      const p2 = await plan({ next_charge_on: '2026-04-12' }); await visita(p2, MAR); await disputa(await pago(p2, '2026-03-02'), p2); es(await calc(p2), '2026-03 review disputa', 'con una disputa'); }
    { const p = await plan(); await visita(p, MAR); await pago(p, '2026-03-02', { suelto: true }); es(await calc(p), '2026-03 review cobro_sin_aplicar', 'cobro sin aplicar del mismo mes: no paga, y tampoco se cobra otra vez');
      const p2 = await plan({ next_visit_on: '2026-04-14', next_charge_on: '2026-04-12' }); await visita(p2, MAR, 'cancelled', { razon: 'plan' }); await pago(p2, '2026-03-02', { suelto: true }); es(await calc(p2), '2026-03 skipped sin_visita · 2026-04 open por_venir', 'cobro sin aplicar de un mes saltado: no toca su fila'); }
    { const p = await plan(); await visita(p, MAR); await intencion(p, '2026-03-12'); es(await calc(p), '2026-03 open por_venir', 'con su cobro en camino, la fila está para el cierre'); }
    { const p = await plan({ status: 'paused', paused_until: '2026-04-12', next_visit_on: '2026-04-14', next_charge_on: '2026-04-12' }); await pago(p, '2026-02-12'); await visita(p, FEB, 'done'); await visita(p, MAR, 'cancelled', { razon: 'plan' });
      es(await calc(p), '2026-02 paid pagado · 2026-03 skipped sin_visita', 'en pausa: ningún mes por cobrar');
      const p2 = await plan({ status: 'paused' }); await visita(p2, '2026-03-03', 'done'); es(await calc(p2), '2026-03 review dada_sin_cobro', 'en pausa con una visita dada sin pagar: no se cobra sola'); }
    { const p = await plan({ visit_months: [4, 10], next_visit_on: '2026-04-14' }); await pago(p, '2026-02-12'); await visita(p, '2026-04-14'); es(await calc(p), '', 'meses fijos'); ok((await v1(`select plan_meses_convertir($1) as n`, [p.id])).n === 0, 'y convertirlo no pone nada'); }

    console.log('B y C · En seco, y convertir (una y dos veces)');
    { const cuantas = async () => (await v1(`select count(*)::int as n from plan_months`)).n, ya = await cuantas(), tope = (await v1(`select coalesce(max(id), 0)::text as id from plan_months`)).id, antes = await v1(`select md5(string_agg(s::text, '|' order by s.id)) as h from plan_subscriptions s`);
      await q('savepoint seco'); await q('set transaction read only'); const S = await enSeco(C, HOY); await q('rollback to savepoint seco');
      ok((await cuantas()) === ya && S.mirados > 20 && S.filas > 20, 'el informe no deja ninguna fila (corre en solo lectura)', S);
      console.log(`    en seco: ${S.mirados} planes (${S.fijos} de meses fijos), ${S.filas} filas · ${S.motivos.map((m) => `${m.estado}/${m.motivo} ${m.filas}`).join(' · ')} · a Colas ${S.colas.filas} en ${S.colas.planes} planes`);
      ok(!/PL-|C-9|Clara|Dora|Hogar por meses/.test(JSON.stringify(S)) && !JSON.stringify(S).includes(yo), 'solo números: ni nombres ni números de plan');
      const L = (await q(`select id from plan_subscriptions order by id`)).rows; let puestas = 0; for (const x of L) puestas += (await v1(`select plan_meses_convertir($1, $2::date) as n`, [x.id, HOY])).n;
      const E = (await q(`select state as estado, count(*)::int as filas, count(distinct plan_id)::int as planes from plan_months where id > $1 group by 1 order by 1`, [tope])).rows, T = (await q(`select state as estado, motivo, count(*)::int as filas, count(distinct plan_id)::int as planes from plan_months where id > $1 group by 1, 2 order by 1, 2`, [tope])).rows;
      const orden = (X) => X.map((x) => JSON.stringify(x)).sort().join();
      ok(orden(E) === orden(S.estados) && orden(T) === orden(S.motivos) && puestas === S.filas && (await cuantas()) === ya + puestas, 'sus cuentas son las de la conversión', { S, E, puestas });
      ok(S.colas.filas === (E.find((e) => e.estado === 'review')?.filas ?? 0) && S.colas.filas > 5, 'y las de Colas, las filas en revisión', S.colas);
      const foto = async () => (await v1(`select md5(string_agg(m::text, '|' order by m.id)) as h from plan_months m`)).h, f1 = await foto(); let mas = 0; for (const x of L) mas += (await v1(`select plan_meses_convertir($1, $2::date) as n`, [x.id, '2026-05-01'])).n;
      ok(mas === 0 && (await foto()) === f1, 'convertir otra vez, aunque sea otro día: nada cambia', { mas });
      ok((await v1(`select md5(string_agg(s::text, '|' order by s.id)) as h from plan_subscriptions s`)).h === antes.h, 'los planes quedan como estaban (tampoco su próximo cobro)');
      ok((await v1(`select count(*)::int as n from plan_months a join plan_months b on b.payment_id = a.payment_id and b.plan_id = a.plan_id where a.id > $1 and a.state = 'moved' and b.state = 'paid'`, [tope])).n === 1, 'lo saltado queda movido y el mes siguiente pagado con el mismo pago');
      ok((await v1(`select count(*)::int as n from plan_months where state = 'open' and payment_id is not null`)).n === 0, 'ningún mes por cobrar tiene un pago'); }

    console.log('D · Las llaves');
    { const p = await plan(), o = await plan(), x = await pago(p, '2026-02-12'), y = await pago(p, '2026-03-12', { seq: 2 }), ajeno = await pago(o, '2026-02-12'), otro = await pago(p, '2026-03-13', { kind: 'extra', seq: 3, sinIntencion: true }), dv = await pago(p, '2026-04-12', { seq: 4, st: 'refunded', dev: PRECIO });
      const pon = (mes, st, pid = null, e = {}) => q(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo, visit_op) values ($1, $2, $3, $4, $5, 'prueba', $6)`, [p.id, e.ciudad ?? 'hzl', mes, st, pid, e.visita ?? null]);
      await pon('2026-02-01', 'paid', x); await pon('2026-06-01', 'open'); await pon('2026-07-01', 'review'); await pon('2026-08-01', 'skipped');
      for (const [m, f, que] of [
        ['dos veces el mismo mes', () => pon('2026-02-01', 'open'), 'plan_months_un_mes'],
        ['un pago en dos meses', () => pon('2026-03-01', 'paid', x), 'plan_months_un_pago_un_mes'],
        ['un mes que no es el día 1', () => pon('2026-03-02', 'open'), 'plan_months_month_check'],
        ['pagado sin pago', () => pon('2026-03-01', 'paid'), 'plan_months_con_pago'],
        ['devuelto sin pago', () => pon('2026-03-01', 'refunded'), 'plan_months_con_pago'],
        ['pagado con el pago de otro plan', () => pon('2026-03-01', 'paid', ajeno), 'plan_mes_pago_ajeno'],
        ['pagado con un pago que no es mensualidad', () => pon('2026-03-01', 'paid', otro), 'plan_mes_pago_ajeno'],
        ['pagado con un pago devuelto', () => pon('2026-03-01', 'paid', dv), 'plan_mes_sin_cobrar'],
        ['otra ciudad', () => pon('2026-03-01', 'open', null, { ciudad: 'scr' }), 'plan_mes_ciudad'],
        ['la visita de otro plan', async () => pon('2026-03-01', 'open', null, { visita: (await visita(o, MAR)).id }), 'plan_mes_visita_ajena'],
        ['borrar', () => q(`delete from plan_months where plan_id = $1`, [p.id]), 'no se borra'],
        ['cambiarle el mes', () => q(`update plan_months set month = '2026-09-01' where plan_id = $1 and state = 'open'`, [p.id]), 'plan_mes_fijo'],
        ['revisión que se abre sola', () => q(`update plan_months set state = 'open' where plan_id = $1 and state = 'review'`, [p.id]), 'plan_mes_no_reabre'],
        ['saltado que renace', () => q(`update plan_months set state = 'open', motivo = 'equipo' where plan_id = $1 and state = 'skipped'`, [p.id]), 'plan_mes_no_reabre'],
        ['pagado que vuelve a cobrarse', () => q(`update plan_months set state = 'open', payment_id = null where plan_id = $1 and state = 'paid'`, [p.id]), 'plan_mes_no_reabre'],
      ]) { const r = await rechaza(f, que); ok(r === true, `rechaza: ${m}`, r); }
      await pon('2026-03-01', 'refunded', y); await q(`update plan_months set state = 'open', motivo = 'equipo' where plan_id = $1 and state = 'review'`, [p.id]); ok(true, 'el equipo sí decide sobre uno en revisión');
      const w = await rechaza(async () => { await q('set local role tolatino_app'); await q(`delete from plan_months where plan_id = $1`, [p.id]); }, 'permission denied'); await q('reset role'); ok(w === true, 'la app no tiene permiso de borrar', w); }

    console.log('E · Las funciones (con el rol de la app)');
    { const app = async (f) => { await q('set local role tolatino_app'); try { return await f(); } finally { await q(`select set_config('tolatino.acceso', '', true), set_config('tolatino.acceso_firma', '', true)`); await q('reset role'); } };
      const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, mes = (k) => { const d = new Date(`${hoy}T12:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1, 12)).toISOString().slice(0, 10); };
      const PL = cargarApp('apps/web/lib/planes.ts', { 'apps/web/lib/db.ts': { db: sinUso.db, tx: sinUso.tx }, 'apps/web/lib/pagos/pasarela.ts': { pasarela: sinUso } }), nominal = (k) => PL.siguienteVisita(new Date(Date.parse(`${mes(k)}T12:00:00Z`) - 864e5).toISOString().slice(0, 10), 2, 2, null);
      const pon = (p, k, st, pid = null, vid = null, desde = null) => q(`insert into plan_months (plan_id, city_id, month, state, payment_id, visit_op, charge_from, motivo) values ($1, 'hzl', $2, $3, $4, $5, $6, 'prueba')`, [p.id, mes(k), st, pid, vid, desde]);
      const fila = async (p) => (await app(() => M.filasDelPlan(C, p.id))).map((f) => `${f.mes} ${f.estado}`).join(' · ');
      const nuevo = (x = {}) => plan({ next_visit_on: nominal(1), next_charge_on: nominal(1), charges_ok: 0, ...x });
      { const p = await nuevo(), o = await visita(p, nominal(0), 'cancelled', { razon: 'negocio' }), r = await visita(p, nominal(1), 'confirmed', { det: { repone: o.num, reponeDe: nominal(0) } }), v = await visita(p, nominal(1)); const x = await pago(p, nominal(0));
        await pon(p, 0, 'paid', x, r.id); await pon(p, 1, 'open', null, v.id);
        ok((await app(() => M.estaPagada(C, r.num))) === true && (await app(() => M.estaPagada(C, v.num))) === false && (await app(() => M.mesDeVisita(C, r.num)))?.mes === mes(0), '¿pagada?: la repuesta cuenta en el mes de la original');
        const z = await visita(p, nominal(3)); ok((await app(() => M.estaPagada(C, z.num))) === null, 'un mes sin fila: no se sabe, no «no»'); }
      { const p = await nuevo(), a = await visita(p, nominal(1)), z = await visita(p, nominal(2)), cx = await visita(p, nominal(3), 'cancelled', { razon: 'plan' });
        await pon(p, 1, 'open', null, a.id, nominal(4)); await pon(p, 2, 'open', null, z.id, mes(2)); await pon(p, 3, 'open', null, cx.id); await pon(p, 4, 'review', null);
        const d = await app(() => M.diaDeCobro(C, p.id)); ok(d?.mes === mes(2) && d.dia === nominal(2), 'el día de cobro: el mínimo de las abiertas; charge_from solo si es posterior; sin visita viva no hay día', d);
        const s = await nuevo(); await pon(s, 1, 'open'); await pon(s, 2, 'review'); ok((await app(() => M.diaDeCobro(C, s.id))) === null, 'sin visita o en revisión: ningún día'); }
      { const p = await nuevo({ next_visit_on: nominal(-2) }), v = await visita(p, nominal(-2), 'done'), L1 = await app(() => M.abrirMes(C, p.id)), F = await fila(p), pasado = nominal(0) < hoy;
        ok(L1.length === (pasado ? 4 : 3) && F.startsWith(`${mes(-2)} open · ${mes(-1)} skipped · ${mes(0)} ${pasado ? `skipped · ${mes(1)} open` : 'open'}`), 'abre el siguiente cuando pasó el día del anterior; el que pasó entero sin visita no se cobra', { F, hoy });
        ok((await app(() => M.abrirMes(C, p.id))).length === 0 && (await fila(p)) === F && !!v, 'otra vez: nada nuevo'); }
      { const p = await nuevo({ charges_ok: 2 }); ok((await app(() => M.abrirMes(C, p.id))).length === 0, 'un plan con historia y sin convertir no abre nada'); const s = await nuevo({ status: 'paused' }); ok((await app(() => M.abrirMes(C, s.id))).length === 0, 'en pausa, tampoco'); }
      { const p = await nuevo(), v = await visita(p, nominal(1)), x = await pago(p, nominal(1)); await pon(p, 1, 'paid', x, v.id); await pon(p, 2, 'open'); await pon(p, 3, 'open');
        const pasa = (k = 1, de = p) => app(() => M.pasarPago(C, de.id, mes(k))), prueba = async (f) => { await q('savepoint pp'); const r = await f(); const F = await fila(p); await q('rollback to savepoint pp'); return { r, F }; };
        ok((await pasa()).porque === 'con_visita', 'con la visita en pie no se pasa'); await q(`update operations set status = 'cancelled', cancel_reason = 'user' where id = $1`, [v.id]);
        let t = await prueba(async () => { await devolucion(x); return pasa(); }); ok(t.r.porque === 'devolucion_en_camino', 'con una devolución en camino no', t);
        t = await prueba(async () => { await disputa(x, p); return pasa(); }); ok(t.r.porque === 'disputa', 'con una disputa no', t);
        t = await prueba(async () => { await intencion(p, nominal(2)); return pasa(); }); ok(t.r.a === mes(3), 'salta el mes con un cobro en camino (propósito con el día, como hoy)', t);
        t = await prueba(async () => { await intencion(p, mes(2)); return pasa(); }); ok(t.r.a === mes(3), 'y con el propósito nuevo, el día 1', t);
        t = await prueba(async () => { await intencion(p, nominal(2), `pi_sim_${randomUUID()}`); return pasa(); }); ok(t.r.a === mes(3), 'y el que ya tiene un cobro hecho', t);
        t = await prueba(async () => { await q(`update plan_months set state = 'skipped' where plan_id = $1 and state = 'open'`, [p.id]); return pasa(); }); ok(t.r.a === mes(4) && t.F.endsWith(`${mes(4)} paid`), 'sin ninguna abierta, se crea la siguiente', t);
        const r = await pasa(); ok(r.ok && r.a === mes(2) && (await fila(p)) === `${mes(1)} moved · ${mes(2)} paid · ${mes(3)} open`, 'pasa a la primera abierta', r);
        ok((await pasa()).porque === 'no_pagado' && (await v1(`select count(*)::int as n from plan_months where payment_id = $1 and state = 'paid'`, [x])).n === 1, 'otra vez: ya no hay nada que pasar'); } }
    await q('rollback');

    console.log('F · Dos a la vez, con dos conexiones');
    { await q('begin'); await mundo(`pmf-${RUN}`); await q('commit'); cerrar = true;
      const p = await plan(), x = await pago(p, '2026-02-12'); for (const [m, st, pid] of [['2026-02-01', 'paid', x], ['2026-03-01', 'open', null], ['2026-04-01', 'open', null]]) await q(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo) values ($1, 'hzl', $2, $3, $4, 'prueba')`, [p.id, m, st, pid]);
      const uno = async (c, f, ms) => { await c.query('begin'); try { const r = await f(c); await new Promise((s) => setTimeout(s, ms)); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); return { lanzo: e.message }; } };
      const R = await Promise.all([uno(C, (c) => M.pasarPago(c, p.id, '2026-02-01'), 150), uno(C2, (c) => M.pasarPago(c, p.id, '2026-02-01'), 150)]);
      const F = (await q(`select month::text as mes, state as estado from plan_months where plan_id = $1 order by 1`, [p.id])).rows.map((f) => f.estado).join();
      ok(R.filter((r) => r.ok).length === 1 && R.some((r) => r.porque === 'no_pagado') && F === 'moved,paid,open', 'dos traspasos a la vez = uno', { R, F });
      const c = await plan(); await visita(c, FEB, 'done'); await pago(c, '2026-02-12'); const conv = (k) => k.query(`select plan_meses_convertir($1, $2::date) as n`, [c.id, HOY]).then((r) => r.rows[0]);
      const N = await Promise.all([uno(C, conv, 150), uno(C2, conv, 150)]); ok(N.map((r) => r.n).sort().join() === '0,2', 'dos conversiones a la vez = una', N);
      const A = new Client({ connectionString: process.env.DATABASE_URL_APP }); await A.connect(); const e = await A.query(`select * from plan_meses_calcular($1)`, [c.id]).then(() => 'lo aceptó', (x) => x.code); await A.end();
      ok(e === '42501', 'la app sin declarar quién pide no calcula: sin ver los pagos, un mes pagado parecería sin pagar', e);
      const cuantas = async () => (await v1(`select count(*)::int as n from plan_months`)).n, antes = await cuantas(), s = execFileSync(process.execPath, [GUION], { env: { ...process.env, DATABASE_URL: ENT.DBURL }, encoding: 'utf8' });
      ok(/^En seco: no se escribió nada\.\nPlanes mirados: \d+ /.test(s) && /A Colas \(review\): \d+/.test(s) && !/PL-|Clara|pmf-/.test(s) && (await cuantas()) === antes, 'el guion corre solo y no escribe', s); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); await q('rollback').catch(() => {}); }
  finally {
    if (cerrar) { await q(`update plan_subscriptions set status = 'cancelled', cancelled_at = now(), next_charge_on = null where business_id = $1`, [b]).catch((e) => { fallas++; console.log(`  ✗ no se pudo cerrar: ${e.message}`); }); await q(`update businesses set status = 'closed' where id = $1`, [b]).catch(() => {}); }
    await C.end(); await C2.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
