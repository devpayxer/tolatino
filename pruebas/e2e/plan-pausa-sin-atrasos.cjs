// 23 dic (dinero) · Lo que estuvo parado no se cobra al volver, por las funciones REALES (lib/planes.ts y lib/suscripcion.ts) y con la pasarela simulada. El fallo: un plan de meses
// fijos (abril y octubre) pausado «un mes» quedaba parado hasta la otra visita y, al volver, el barrido cobraba los meses parados uno por uno (9 cobros en 9 vueltas).
//   1 la pausa que terminó: 9 vueltas, ningún cobro atrasado, el próximo en su día del mes, y el aviso a la persona y al negocio una vez
//   2 vuelve el mismo día de su cobro: uno, no más · 3 «Pausar un mes» no se acepta con meses fijos; en uno de cada mes sí, y al volver se cobra su mes una vez
//   4 el barrido parado: el mes que tuvo su visita se cobra una vez y los demás no; sin visita, ninguno · 5 la tarjeta que falló y se arregló: tarde no cobra lo parado; a tiempo, su mes
//   6 un cobro ya mandado sin respuesta se termina con su llave, una vez · 8 saltar, pausar o cancelar con un mes debido · 9 una intención que nunca salió · 10 patrocinios vencidos con el barrido parado: empiezan hoy
//   7 Pro: varios meses vencidos, un cobro; un mes perdonado con servicio dado, una alerta al equipo de dinero
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Todo en UNA transacción que se deshace: corre dos veces seguidas.
// Uso: node pruebas/e2e/plan-pausa-sin-atrasos.cjs
//   Para verla en rojo con el código de antes: PLANES_REF=<commit> node pruebas/e2e/plan-pausa-sin-atrasos.cjs (carga apps/web de ese commit con git show).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), REF = process.env.PLANES_REF ? { ref: process.env.PLANES_REF } : {};

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v, o) => { avisados.push({ b, tpl, v, o }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF), P = PAS.pasarela, llaves = [];
  let sinRespuesta = 0; // las próximas llamadas en que Stripe no contesta
  for (const m of ['cobrarFuera', 'cobrarDirecto']) { const real = P[m].bind(P); P[m] = async (x) => { llaves.push(x.idem); if (sinRespuesta > 0) { sinRespuesta--; return { ok: false, codigo: 'red', mensaje: { es: 'sin respuesta', en: 'no answer' } }; } return real(x); }; }
  const recibos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => true) });
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': recibos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF);
  try {
    await C.query('begin');
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Pausa', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora');
    const tarjeta = async (u) => { const pm = `pm_sim_visa_4242_${randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [u, pm]); return pm; };
    const b = `pp-${RUN}`;
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar en pausa', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","18:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    const PL = L('planes'), PM = await tarjeta(yo), hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const mas = (n, f = hoy) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const enMes = (n, dia) => { const d = new Date(`${hoy}T12:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, dia, 12)).toISOString().slice(0, 10); };
    // Un día de cobro que hoy no es, para que «ninguno» quiera decir ninguno. El próximo que toca: este mes si no ha pasado; si no, el siguiente.
    const DIA = Number(hoy.slice(8)) > 14 ? 5 : 20, prox = enMes(0, DIA) >= hoy ? enMes(0, DIA) : enMes(1, DIA);
    // Un plan de verdad (empezarPlan) puesto en la fecha que toca; sus citas se quitan para que cada caso ponga las suyas.
    const plan = async (x, meses = null) => {
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha: (await PL.opcionesPlan(b, it)).dias[0].fechas[0], pm: PM, clave: id(), visto: { total: 14900 } }, E); if (!r.ok) throw new Error(r.msg.es); await require('../lib/plan-sin-meses.cjs')(q, r.numero);
      const num = r.numero;
      await q(`update operations set status = 'cancelled' where kind = 'appointment' and details->>'plan' = $1`, [num]);
      const c = { status: 'active', visit_months: meses, charge_day: DIA, next_visit_on: mas(9), paused_until: null, charges_ok: 0, fail_count: 0, ...x }, K = Object.keys(c);
      await q(`update plan_subscriptions s set ${K.map((k, i) => `${k} = $${i + 2}`).join(', ')} from operations o where o.id = s.operation_id and o.number = $1`, [num, ...K.map((k) => c[k])]);
      const sub = () => v1(`select s.id::text, s.operation_id::text as op, s.status as st, s.fail_count::int as fallos, s.next_visit_on::text as visita, s.next_charge_on::text as cobro, s.paused_until::text as hasta from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [num]);
      return { num, sub, pagos: async () => (await v1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'captured'`, [num])).n,
        vueltas: async (n) => { for (let i = 0; i < n; i++) await PL.barrerPlanes({ numero: num }); }, avisos: (tpl) => avisados.filter((a) => a.tpl === tpl),
        visita: (fecha, st = 'done', por = null) => q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, cancel_reason) values ($1, 'appointment', 'hzl', $2, $3, $4, ($5::date + time '10:00') at time zone 'America/New_York', $6::jsonb, 0, 0, 'app', gen_random_uuid(), true, $7)`,
          [`C-9${String(Date.now()).slice(-6)}${++n}`, b, yo, st, fecha, JSON.stringify({ k: 'plan', plan: num, rubro: 'hogar', svc: { es: 'Plan', en: 'Plan' } }), por]) };
    };
    const FIJOS = [4, 10];
    const perdon = async (s) => (await q(`select subject_id as s, amount_cents::int as monto, detail->>'es' as es, detail->>'en' as en from money_alerts where kind = 'served_unbilled' and subject_id like $1`, [s])).rows;

    console.log('1 · La pausa que terminó, en un plan de meses fijos');
    { avisados.length = 0;
      const x = await plan({ status: 'paused', paused_until: hoy, next_visit_on: hoy, next_charge_on: enMes(-8, DIA), charges_ok: 1 }, FIJOS);
      await x.vueltas(9); const s = await x.sub();
      ok((await x.pagos()) === 0, 'nueve vueltas del barrido: ningún mes parado se cobra', { pagos: await x.pagos(), s });
      ok(s.st === 'active' && s.cobro === prox, `sigue activo y su próximo cobro es el ${prox} (su día del mes)`, s);
      const u = x.avisos('plan_vuelve'), n1 = x.avisos('biz_plan_cambio');
      ok(u.length === 1 && u[0].u === yo && !!u[0].v.dia?.en && !!u[0].v.cobro?.en, 'a la persona se le avisa una vez, con su visita y su cobro', u);
      ok(n1.length === 1 && n1[0].b === b && /no se cobran/.test(n1[0].v.que?.es ?? '') && /not charged/.test(n1[0].v.que?.en ?? ''), 'y al negocio, una vez, en los dos idiomas', n1);
    }
    console.log('2 · Vuelve el mismo día de su cobro');
    { const d = Number(hoy.slice(8)), x = await plan({ status: 'paused', paused_until: hoy, next_visit_on: hoy, charge_day: Math.min(28, d), next_charge_on: enMes(-8, Math.min(28, d)), charges_ok: 1 }, FIJOS);
      await x.vueltas(5); const s = await x.sub(), toca = d <= 28 ? 1 : 0;
      ok((await x.pagos()) === toca && s.cobro > hoy, `cinco vueltas: ${toca} cobro y el próximo, el mes que viene`, { pagos: await x.pagos(), s });
    }
    console.log('3 · «Pausar un mes»');
    { const f = await plan({ next_visit_on: mas(9), next_charge_on: mas(12) }, FIJOS), a = await f.sub(), r = await PL.planCliente(yo, f.num, 'pausar'), z = await f.sub();
      ok(!r.ok && /meses fijos/.test(r.msg?.es ?? '') && /fixed months/.test(r.msg?.en ?? '') && JSON.stringify(a) === JSON.stringify(z), 'con meses fijos el servidor no la acepta y nada cambia', { r, a, z });
      { const y = await PL.planCliente(yo, f.num, 'saltar'), w = await f.sub(); ok(!y.ok && /no se salta la visita/.test(y.msg?.es ?? '') && JSON.stringify(a) === JSON.stringify(w), 'ni saltar la visita: se cambia de día', { y, w }); }
      // De cada mes: la próxima visita queda un par de días después del cobro de su mes: vuelve con el cobro, no con la visita.
      const x = await plan({ next_visit_on: mas(9), next_charge_on: mas(2), charge_day: Math.min(28, Number(mas(2).slice(8))) }), p = await PL.planCliente(yo, x.num, 'pausar'); let s = await x.sub();
      ok(p.ok && s.st === 'paused' && s.hasta > hoy && s.hasta <= s.visita && s.hasta <= s.cobro, 'en un plan de cada mes sí: vuelve con su visita o su cobro, lo que llegue antes', s);
      const av = x.avisos('biz_plan_cambio').at(-1); ok(av?.o?.href === `/panel/${av?.b}/hoy`, 'HGR-33 · el aviso al negocio lleva a su panel', av);
      await q(`update plan_subscriptions set paused_until = $2::date, next_charge_on = $2::date, next_visit_on = $3::date where id = $1::bigint`, [s.id, hoy, mas(2)]);
      await x.vueltas(4); s = await x.sub(); ok(s.st === 'active' && (await x.pagos()) === 1 && s.cobro > hoy, 'al volver se cobra su mes una vez', { s, pagos: await x.pagos() });
    }
    console.log('4 · El barrido estuvo parado cuatro meses');
    { const P0 = enMes(-4, DIA), con = await plan({ next_visit_on: mas(2, P0), next_charge_on: P0 }); await con.visita(mas(2, P0)); await con.vueltas(6); let s = await con.sub();
      ok((await con.pagos()) === 1 && s.cobro === prox, 'el mes que tuvo su visita se cobra una vez; los demás, no', { pagos: await con.pagos(), s });
      const sin = await plan({ next_visit_on: mas(9), next_charge_on: P0 }); await sin.vueltas(6); s = await sin.sub();
      ok((await sin.pagos()) === 0 && s.st === 'active' && s.cobro === prox, 'sin ninguna visita, no se cobra nada', { pagos: await sin.pagos(), s });
      ok((await perdon(`plan:${s.id}:%`)).length === 0, 'y nadie avisa: no hubo servicio');
      // El mes siguiente también tuvo su visita: se perdona, y el equipo de dinero recibe una alerta por ese mes (ni por el cobrado ni por los que no tuvieron visita).
      const dos = await plan({ next_visit_on: mas(9), next_charge_on: P0 }), P1 = enMes(-3, DIA); await dos.visita(mas(2, P0)); await dos.visita(mas(2, P1)); await dos.vueltas(6); s = await dos.sub(); let al = await perdon(`plan:${s.id}:%`);
      ok((await dos.pagos()) === 1 && al.length === 1 && al[0].s === `plan:${s.id}:${P1}` && al[0].monto > 0 && /no se cobró/.test(al[0].es) && /was not charged/.test(al[0].en), 'un mes perdonado con su visita dada: una alerta al equipo de dinero, con su monto, en los dos idiomas', { al, pagos: await dos.pagos() });
      const nada = await plan({ next_visit_on: mas(9), next_charge_on: P0 }); await nada.visita(mas(2, P1)); await nada.vueltas(6); al = await perdon(`plan:${(await nada.sub()).id}:%`);
      ok((await nada.pagos()) === 0 && al.length === 1, 'también si el primer mes no tuvo visita y otro sí', { al, pagos: await nada.pagos() });
      const corto = await plan({ next_visit_on: mas(9), next_charge_on: mas(-3), charge_day: Math.min(28, Number(mas(-3).slice(8))) }); await corto.vueltas(3);
      ok((await corto.pagos()) === 1, 'parado tres días: el mes que corre se cobra, una vez', { pagos: await corto.pagos(), s: await corto.sub() });
    }
    console.log('5 · La tarjeta que falló y se arregló');
    { const tarde = await plan({ status: 'paused', fail_count: 3, next_visit_on: mas(9), next_charge_on: enMes(-4, DIA) }), N = await tarjeta(yo), r = await PL.planCliente(yo, tarde.num, 'tarjeta', N); await tarde.vueltas(5); let s = await tarde.sub();
      ok(r.ok && s.st === 'active' && (await tarde.pagos()) === 0 && s.cobro === prox, 'arreglada cuatro meses después: lo parado no se cobra', { r, s, pagos: await tarde.pagos() });
      const dc = Math.min(28, Number(mas(-6).slice(8))), y = await plan({ status: 'paused', fail_count: 3, next_visit_on: mas(9), next_charge_on: mas(-6), charge_day: dc }); await y.visita(mas(-6));
      await PL.planCliente(yo, y.num, 'tarjeta', N); await y.vueltas(3); ok((await y.pagos()) === 1, 'arreglada a los seis días y con su visita dada: ese mes se cobra, una vez', { s: await y.sub(), pagos: await y.pagos() });
      const w = await plan({ status: 'paused', fail_count: 3, next_visit_on: mas(9), next_charge_on: mas(-6), charge_day: dc }); await w.visita(mas(-1), 'cancelled', 'plan_pausa');
      await PL.planCliente(yo, w.num, 'tarjeta', N); await w.vueltas(3); s = await w.sub(); ok((await w.pagos()) === 0 && s.st === 'active' && s.cobro >= hoy, 'si la pausa quitó la visita de ese mes, no se cobra', { s, pagos: await w.pagos() });
    }
    console.log('6 · Un cobro ya mandado');
    { const P0 = enMes(-4, DIA), x = await plan({ next_visit_on: mas(9), next_charge_on: P0 }); await x.visita(mas(2, P0));
      const k = llaves.length; sinRespuesta = 1; await x.vueltas(1); let s = await x.sub(); ok(s.cobro === P0 && (await x.pagos()) === 0 && llaves.length === k + 1, 'Stripe no contestó: el cobro queda en camino y el plan lo espera', { s, l: llaves.slice(k) });
      await x.vueltas(4); s = await x.sub(); ok((await x.pagos()) === 1 && s.cobro === prox && new Set(llaves.slice(k)).size === 1, 'se termina con su misma llave, una vez, y no se cobra otro', { s, l: llaves.slice(k), pagos: await x.pagos() });
    }
    console.log('7 · Pro con cuatro meses vencidos');
    { const SU = L('suscripcion'), PMD = await tarjeta(DU);
      await q(`insert into subscriptions (business_id, status, cycle, payer_user_id, card_pm, current_period_end) values ($1, 'active', 'month', $2, $3, now() - interval '4 months' + interval '3 days')
               on conflict (business_id) do update set status = 'active', cycle = 'month', payer_user_id = excluded.payer_user_id, card_pm = excluded.card_pm, current_period_end = excluded.current_period_end`, [b, DU, PMD]);
      for (let i = 0; i < 6; i++) await SU.procesar(b);
      const c = (await v1(`select count(*)::int as n from subscription_charges where business_id = $1 and status = 'done'`, [b])).n, s = await v1(`select status as st, current_period_end > now() as vivo, current_period_end < now() + interval '32 days' as justo from subscriptions where business_id = $1`, [b]);
      ok(c === 1 && s.st === 'active' && s.vivo && s.justo, 'un solo cobro: el del mes que corre', { c, s });
      const al = await perdon(`pro:${b}:%`); ok(al.length >= 3 && al.length <= 4 && new Set(al.map((x) => x.s)).size === al.length && al.every((x) => x.monto > 0 && /Pro/.test(x.es) && /Pro/.test(x.en)), 'y una alerta por cada mes que siguió con Pro y no se cobró', al);
    }
    console.log('8 · Saltar, pausar o cancelar con un mes debido: su cobro falló y su visita se dio');
    { const dc = Math.min(28, Number(mas(-9).slice(8)));
      for (const que of ['saltar', 'pausar', 'cancelar']) {
        const x = await plan({ next_visit_on: mas(21), next_charge_on: mas(-9), charge_day: dc, fail_count: 1, retry_on: mas(2), charges_ok: 1 }); await x.visita(mas(-7)); const s0 = await x.sub();
        const r = await PL.planCliente(yo, x.num, que), al = await perdon(`plan:${s0.id}:%`), s = await x.sub();
        ok(r.ok && s.cobro !== s0.cobro && (await x.pagos()) === 0 && al.length === 1 && al[0].s === `plan:${s0.id}:${s0.cobro}`, `${que}: el mes con su visita dada avisa al equipo de dinero, una vez`, { r, s0, s, al });
        const y = await plan({ next_visit_on: mas(21), next_charge_on: mas(-9), charge_day: dc, fail_count: 1, retry_on: mas(2), charges_ok: 1 }), r2 = await PL.planCliente(yo, y.num, que);
        ok(r2.ok && (await perdon(`plan:${(await y.sub()).id}:%`)).length === 0, `${que}: sin visita dada, nadie avisa`, r2);
      }
    }
    console.log('9 · Una intención anotada que nunca salió, de un mes que ya pasó entero');
    { const CF = L('cobro-fuera'), P0 = enMes(-3, DIA);
      const anotada = async (x) => { const s = await x.sub(), a = await CF.anotarCobro({ kind: 'plan', ref: s.id, para: `periodo-${P0}`, op: s.op, negocio: b, ciudad: 'hzl', payer: yo, monto: 14900, fee: 0, destino: `acct_sim_${b}`, pm: PM, idem: (k) => `plan-${s.id}-${P0}-i${k}`, detalle: { meta: {}, next: P0, day: DIA } }); return a.id; };
      const st = async (i) => (await v1(`select status as st from offsession_charges where id = $1::bigint`, [i])).st;
      const x = await plan({ next_visit_on: mas(9), next_charge_on: P0 }), i = await anotada(x), k = llaves.length; await x.vueltas(3); let s = await x.sub();
      ok((await st(i)) === 'failed' && (await x.pagos()) === 0 && llaves.length === k && s.cobro === prox && s.fallos === 0, 'sin visita: se suelta, no sale nada, no cuenta como fallo y el próximo cobro es en su día', { s, st: await st(i), l: llaves.slice(k) });
      const y = await plan({ next_visit_on: mas(9), next_charge_on: P0 }); await y.visita(mas(2, P0)); const j = await anotada(y); await y.vueltas(3); s = await y.sub();
      ok((await st(j)) === 'done' && (await y.pagos()) === 1 && s.cobro === prox, 'con su visita dada: se cobra ese mes, una vez', { s, st: await st(j), pagos: await y.pagos() });
    }
    console.log('10 · Los patrocinios que vencieron con el barrido parado');
    { const PAT = L('patrocinio'), PEV = L('patrocinio-evento'), CF = L('cobro-fuera');
      await q(`update sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'admin', end_reason = 'Prueba', ended_at = now(), auto_renew = false where city_id = 'hzl' and category_id = 'NEG-HOGAR' and status in ('activo', 'reservado')`);
      await q(`update event_sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'admin', end_reason = 'Prueba', ended_at = now(), auto_renew = false where city_id = 'hzl' and status in ('activo', 'reservado')`);
      const pmp = await tarjeta(DU), NY = `'America/New_York'`, fin7 = mas(7), unMes = (await v1(`select (($1::date + interval '1 month')::date)::text as d`, [hoy])).d; let k = 0;
      const evento = async () => { await C.query('set local session_replication_role = replica');
        const e = (await v1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba","en":"Test"}'::jsonb, current_date + 90, 1200, 1320, 'free', 'live', now()) returning id::text`, [`pp-${RUN}-${++k}`, b])).id;
        await q(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, listable, status) values ($1::bigint, 'hzl', now() + interval '90 days', now() + interval '90 days 2 hours', now() + interval '90 days', current_date + 90, true, 'scheduled')`, [e]);
        await C.query('set local session_replication_role = origin'); return e; };
      const otroNeg = async () => { const o = `pq-${RUN}-${++k}`; await q(`insert into businesses (id, city_id, category_id, name, status, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Otro', 'active', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [o]); return o; };
      for (const [nom, tabla, col, kind, renovar] of [['negocio', 'sponsorships', 'category_id', 'patrocinio_negocio', (i) => PAT.renovacionConsultada(i)], ['evento', 'event_sponsorships', 'event_id', 'patrocinio_evento', (i) => PEV.renovacionConsultadaEvt(i)]]) {
        // Lo que se pagó es lo que cuesta hoy: si no, la renovación no se cobra sin su OK (S-48).
        // Cada caso en su sitio (el negocio, o un evento nuevo) y terminado al acabar, para que no ocupe puesto ni se cruce con el siguiente.
        const nuevo = async (ini, fin, dur, st = 'activo', ren = true, neg = b) => (await v1(`insert into ${tabla} (business_id, ${col}, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew)
          values ($1, $2, 'hzl', $3::date::timestamp at time zone ${NY}, $4::date::timestamp at time zone ${NY}, $5, $6, ${dur === 'month' ? 4500 : 1500}, $7, $8, $9) returning id::text`, [neg, tabla === 'sponsorships' ? 'NEG-HOGAR' : await evento(), ini, fin, dur, st, DU, pmp, ren])).id;
        const ver = (i) => v1(`select s.status as st, s.renew_note as nota, n.id::text as nid, (n.starts_at at time zone ${NY})::date::text as a, (n.ends_at at time zone ${NY})::date::text as z, abs(extract(epoch from n.starts_at - now())) < 5 as ya,
          (select count(*)::int from offsession_charges x where x.kind = '${kind}' and x.ref_id = s.id::text and x.status = 'done') as cobros from ${tabla} s left join ${tabla} n on n.renewed_from = s.id where s.id = $1::bigint`, [i]);
        const cerrar = () => q(`update ${tabla} set status = 'terminado', end_kind = 'admin', end_reason = 'Prueba', ended_at = now(), auto_renew = false where city_id = 'hzl' and status = 'activo' and payer_user_id = $1`, [DU]);
        const intento = (i, desde, hasta) => CF.anotarCobro({ kind, ref: i, para: 'renovacion', negocio: b, ciudad: 'hzl', payer: DU, monto: 1500, fee: 0, destino: null, pm: pmp, idem: (n) => `pat-${nom}-renov-${i}${n ? `-i${n}` : ''}`, detalle: { meta: {}, desde, hasta } });
        let i = await nuevo(mas(-10), mas(-3), 'week'); await renovar(i); await renovar(i); let v = await ver(i);
        ok(v.st === 'terminado' && v.cobros === 1 && v.a === hoy && v.ya && v.z === fin7, `${nom}: semana vencida hace tres días: empieza hoy, entera, y se cobra una`, v); await cerrar();
        i = await nuevo(mas(-36), mas(-6), 'month'); await renovar(i); v = await ver(i);
        ok(v.cobros === 1 && v.a === hoy && v.z === unMes, `${nom}: mes vencido hace seis días: un mes entero desde hoy`, v); await cerrar();
        i = await nuevo(mas(-7), hoy, 'week'); await renovar(i); v = await ver(i);
        ok(v.cobros === 1 && v.a === hoy && v.z === fin7, `${nom}: vencida hoy: sigue desde donde terminó`, v); await cerrar();
        i = await nuevo(mas(-20), mas(-13), 'week'); await renovar(i); v = await ver(i);
        ok(v.st === 'terminado' && !v.nid && v.cobros === 0 && /ya pasaron/.test(v.nota ?? ''), `${nom}: la semana que tocaba ya pasó entera: termina sin cobrar`, v); await cerrar();
        // Una anotada que nunca salió, con las fechas viejas: se suelta y se cobra una sola, con su llave nueva.
        i = await nuevo(mas(-10), mas(-3), 'week'); let a = await intento(i, `${mas(-3)}T05:00:00.000Z`, `${mas(4)}T05:00:00.000Z`), n0 = llaves.length; await renovar(i); v = await ver(i);
        const vieja = await v1(`select status as st, sent_at is not null as salio, last_error as e from offsession_charges where id = $1::bigint`, [a.id]);
        ok(vieja.st === 'failed' && !vieja.salio && vieja.e === 'empieza_hoy' && v.cobros === 1 && v.a === hoy && v.z === fin7 && llaves.length === n0 + 1 && llaves[n0] === `pat-${nom}-renov-${i}-i1`, `${nom}: la anotada que nunca salió se suelta y sale una, desde hoy`, { vieja, v, l: llaves.slice(n0) }); await cerrar();
        // Una mandada sin respuesta conserva las fechas con que se mandó y su llave.
        i = await nuevo(mas(-10), mas(-3), 'week'); a = await intento(i, `${mas(-3)}T05:00:00.000Z`, `${mas(4)}T05:00:00.000Z`); await q(`update offsession_charges set sent_at = now(), attempts = 1 where id = $1::bigint`, [a.id]); n0 = llaves.length; await renovar(i); v = await ver(i);
        ok(v.cobros === 1 && v.a === mas(-3) && v.z === mas(4) && new Set(llaves.slice(n0)).size === 1 && llaves[n0] === a.idem, `${nom}: la que ya se mandó sigue con sus fechas y su llave`, { v, l: llaves.slice(n0) }); await cerrar();
        sinRespuesta = 1; i = await nuevo(mas(-10), mas(-3), 'week'); await renovar(i); v = await ver(i); const enC = v.st === 'activo' && !v.nid; await renovar(i); v = await ver(i);
        ok(enC && v.cobros === 1 && v.a === hoy && v.z === fin7, `${nom}: mandada desde hoy y sin respuesta: se termina con las fechas de hoy`, { enC, v }); await cerrar();
        // Los puestos se miran con las fechas nuevas: los toman reservados que empiezan después del fin viejo (mas(4)) y antes del nuevo (mas(7)).
        const cap = (await v1(`select cfg_int($1)::int as n`, [nom === 'negocio' ? 'patrocinio_puestos' : 'patrocinio_evt_puestos'])).n, res = [];
        i = await nuevo(mas(-10), mas(-3), 'week'); for (let r = 0; r < cap; r++) res.push(await nuevo(mas(5), mas(12), 'week', 'reservado', false, nom === 'negocio' ? await otroNeg() : b));
        await renovar(i); v = await ver(i);
        ok(v.st === 'terminado' && !v.nid && v.cobros === 0 && v.nota === 'no quedaba puesto', `${nom}: sin puesto en las fechas nuevas (sí en las viejas): no se cobra`, v);
        await q(`update ${tabla} set status = 'cancelado', end_kind = 'dueno', ended_at = now() where id = any($1::bigint[])`, [res]); await cerrar();
      }
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} plan-pausa-sin-atrasos: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
