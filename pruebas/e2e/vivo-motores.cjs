// DE «lo vivo», pieza 1b (DB) · La regla de quién puede empezar algo nuevo, unida a cada motor, por la función REAL del servidor (la que llama la pantalla) y con la
// pasarela simulada. En cada motor, crear y aceptar cuando la persona pidió borrar su cuenta, cuando el dueño se fue y cuando el negocio está suspendido: un «no» con
// su texto neutro en los dos idiomas, sin operación nueva, sin cobro y sin ninguna retención suelta. Lo ya aceptado sigue y se puede cancelar.
//   · El plan mensual: frena, da la visita ya pagada, no cobra, no lo despierta la tarjeta y sigue desde hoy sin cobrar lo que estuvo parado.
//   · Cancelar el plan con el negocio ido: la visita pagada que no se dio vuelve entera, una vez; hecha, en curso, en disputa o con el negocio vivo, no.
//   · La renta que nadie recogió de un negocio que se fue se cancela sin cobrar; la recogida sigue hasta devolverse.
//   · El precio de una solicitud y la urgencia: puedeEmpezarNuevo.
//   · Subida 2: lo que nadie aceptó se cancela en cada motor (negocio suspendido, dueño que se va, persona que borra su cuenta), suelta lo retenido y lo que ocupaba, y avisa
//     una vez a la otra parte sin decir por qué. Y lo aceptado de un negocio que se fue, cancelado tarde, devuelve todo; con el negocio vivo, la regla de siempre.
// Todo en UNA transacción que se deshace (el interruptor también): no deja nada. Uso: node pruebas/e2e/vivo-motores.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), PM = 'pm_sim_visa_4242';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como gratis-motores).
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
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl) => { avisados.push({ b, tpl }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  // La pasarela real (simulada), mirando lo que retiene y lo que suelta.
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), P = PAS.pasarela, vivas = new Set(), fuera = [];
  const r0 = P.retener.bind(P), l0 = P.liberar.bind(P), f0 = P.cobrarFuera.bind(P);
  P.retener = async (x) => { const r = await r0(x); if (r.ok) vivas.add(r.pi); return r; };
  P.liberar = async (pi) => { const r = await l0(pi); if (r.ok) vivas.delete(pi); return r; };
  P.cobrarFuera = async (x) => { fuera.push(x.idem); return f0(x); };
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS);
  try {
    await C.query('begin');
    await q(`update feature_flags set enabled = true where key = 'operaciones.partes_vivas'`);
    const PV = L('partes-vivas'), tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Vivo', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora');
    const borrar = (u, si) => q(`update users set delete_at = case when $2 then now() + interval '30 days' end where id = $1`, [u, si]);
    const estado = (b, s) => q(`update businesses set status = $2 where id = $1`, [b, s]);
    const dueno = async (b) => { const u = await q(`update business_members set user_id = $2 where business_id = $1 and kind = 'owner' and status = 'active'`, [b, DU]); if (!u.rowCount) await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, DU]); };
    const cuenta = async (b) => { await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true) on conflict (business_id) do update set charges_enabled = true, simulated = true, stripe_account_id = excluded.stripe_account_id`, [b]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]); };
    const horario = async (b) => { for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]); };
    const negocio = async (cat, mods = '{}') => { const b = `vm-${RUN}-${++n}`; await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', $2, $3, 'active', $4::text[], st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b, cat, `Vivo ${b}`, mods]); await dueno(b); await cuenta(b); await horario(b); return b; };
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true) on conflict do nothing`, [yo, PM]);
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1, 2019, 'toyota', 'Corolla', 's', true)`, [yo]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id;
    const casa = (await v1(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true) returning id`, [yo, dir])).id;
    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d, mas = (d) => new Date(Date.parse(hoy + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);

    const opDe = (num) => v1(`select o.id::text, o.status as st, o.confirmed_at is not null as si, (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago from operations o where o.number = $1`, [num]);
    const cuantas = async (b) => (await v1(`select (select count(*) from operations where business_id = $1)::int as o, (select count(*) from payments where business_id = $1)::int as p`, [b]));
    const FALTA = [['la persona pidió borrar su cuenta', 'persona', (b, si) => borrar(yo, si)], ['el dueño se fue', 'negocio', (b, si) => borrar(DU, si)], ['el negocio está suspendido', 'suspendido', (b, si) => estado(b, si ? 'suspended' : 'active')]];
    const dice = (r, parte, para) => !r.ok && !!r.msg?.es && !!r.msg?.en && (parte === 'suspendido' && para === 'cliente' ? !/suspend|fraud|congel/i.test(r.msg.es + r.msg.en) : r.msg.es === PV.textoParte(parte === 'persona' ? 'persona' : 'negocio', para).es);
    const crearSeNiega = async (m, b, crear) => { for (const [que, parte, pon] of FALTA) { const a = await cuantas(b), v = vivas.size; await pon(b, true); let r; try { r = await crear(); } catch (e) { r = { ok: false, error: String(e.message) }; } await pon(b, false); const d = await cuantas(b);
      ok(dice(r, parte, 'cliente') && a.o === d.o && a.p === d.p && vivas.size === v, `${m} · crear, ${que}: «no» con su texto, nada guardado, cobrado ni retenido`, { r, a, d, sueltas: vivas.size - v }); } };
    const aceptarSeNiega = async (m, b, num, aceptar, para = 'negocio') => { const antes = await opDe(num); for (const [que, parte, pon] of FALTA) { const v = vivas.size; await pon(b, true); let r; try { r = await aceptar(); } catch (e) { r = { ok: false, error: String(e.message) }; } await pon(b, false); const d = await opDe(num);
      ok(dice(r, parte, para) && d.st === antes.st && !d.si && d.pago === antes.pago && vivas.size === v, `${m} · aceptar, ${que}: «no» con su texto y sigue sin aceptar ni cobrar`, { r, antes, d }); } };
    const PC = L('partes-cierre'), DELATA = /fraud|suspen|cerr|clos|borr|delet|congel|frozen|motivo|reason/i;
    // Lo que una operación ocupa y se tiene que soltar al cancelarla.
    const ocupa = async (b, id) => (await v1(`select ((select count(*) from party_days where operation_id = $1::bigint and removed_at is null) + (select count(*) from run_seats where operation_id = $1::bigint and status in ('held', 'confirmed'))
        + (select count(*) from operations where id = $1::bigint and door_code is not null) + (select count(*) from change_proposals where operation_id = $1::bigint and status = 'open'))::int as n, (select coalesce(sum(seats_booked), 0)::int from class_groups where business_id = $2) as cupos`, [id, b]));
    const loCierra = async (m, b, crear) => { await q(`update operations set status = 'cancelled' where business_id = $1 and confirmed_at is null and status in ('pending', 'change_proposed')`, [b]); // lo que ya esperaba de antes, fuera de la cuenta
      for (const [que, parte, pon] of FALTA) {
      const c0 = (await ocupa(b, 0)).cupos, r = await crear(), o0 = r.ok ? await opDe(r.numero) : null;
      if (!o0) { ok(false, `${m} · cierre, ${que}: nace otra`, r); continue; } if (o0.st !== 'pending') { ok(false, `${m} · cierre, ${que}: nace esperando`, o0); continue; }
      const n0 = avisados.length; await pon(b, true); await PC.cerrarLoNoAceptado(parte === 'persona' ? { persona: yo } : { negocio: b }); const o = await opDe(r.numero), z = await ocupa(b, o.id);
      const av = avisados.slice(n0).filter((a) => /cierre/.test(a.tpl)), con = await v1(`select cancelled_by as por, cancel_reason as razon from operations where id = $1::bigint`, [o.id]);
      ok(o.st === 'cancelled' && !['held', 'pending', 'captured'].includes(o.pago) && con.por === 'system' && z.n === 0 && z.cupos === c0, `${m} · nadie la aceptó y ${que}: se cancela y suelta todo (pago: ${o.pago ?? 'no hubo'})`, { o, con, z, c0 });
      ok(av.length === 1 && (parte === 'persona' ? av[0].b === b && /^biz_/.test(av[0].tpl) : av[0].u === yo && /^(cierre_cliente|sal_cierre)$/.test(av[0].tpl)) && !DELATA.test(JSON.stringify(av[0].v ?? {})), `${m} · y la otra parte recibe un aviso, sin el porqué (${av[0]?.tpl})`, av);
      const n1 = avisados.length; await PC.cerrarLoNoAceptado(parte === 'persona' ? { persona: yo } : { negocio: b }); ok(avisados.slice(n1).every((a) => !/cierre/.test(a.tpl)), `${m} · otra vez: nada`); await pon(b, false);
      ok((await opDe(r.numero)).st === 'cancelled', `${m} · si vuelve, lo cancelado no revive`);
    } };
    // Tarde para la regla de cada motor: la cita ya casi, la fiesta y el viaje hoy, la noche pasada la hora, el curso empezado.
    const tarde = (id) => q(`update operations set scheduled_at = now() + interval '1 minute', confirmed_at = confirmed_at - interval '3 hours' /* pasado el rato de gracia de un viaje */, details = details || jsonb_build_object('cut', -99999, 'starts_on', '2020-01-01') where id = $1::bigint`, [id]);
    const vuelto = async (id) => v1(`select p.amount_cents::int as monto, (case when p.status = 'released' then p.amount_cents else p.refunded_cents end)::int as vuelve from payments p where p.operation_id = $1::bigint order by p.id desc limit 1`, [id]);
    const depositos = async (m, b, crear, aceptar, cancelar) => { for (const ido of [true, false]) {
      const r = await crear(); if (!r.ok) { ok(false, `${m} · depósito: nace`, r); return; } let o = await opDe(r.numero); if (o.st === 'pending') await aceptar(r.numero); o = await opDe(r.numero); if (!o.pago) { await cancelar(r.numero); return; }
      await tarde(o.id); if (ido) await estado(b, 'suspended'); let x = await cancelar(r.numero);
      // S-62 · La pantalla decía «gratis» y ya cuesta: no se cancela nada y se dice cuánto; la persona acepta ese monto.
      const cuesta = !ido && !x.ok && /^Cancelar ahora cuesta \$([\d,.]+)\. Todavía no se canceló nada/.exec(x.msg?.es ?? '');
      if (cuesta) { ok((await opDe(r.numero)).st === o.st, `${m} · cancelar tarde: primero dice lo que cuesta y no toca nada`, x); x = await cancelar(r.numero, Math.round(Number(cuesta[1].replace(/,/g, '')) * 100)); }
      const d = await vuelto(o.id); if (ido) await estado(b, 'active');
      ok(x.ok && d.monto > 0 && (ido || m === 'apartado pagado' ? d.vuelve === d.monto : d.vuelve < d.monto), `${m} · cancelar tarde ${ido ? 'con el negocio ido: vuelve todo' : 'con el negocio vivo: la regla de siempre'} (${d.vuelve} de ${d.monto})`, { x, d });
    } };
    const motor = async (m, b, crear, aceptar, cancelar, otra = crear) => {
      await crearSeNiega(m, b, crear);
      const r = await crear(); ok(r.ok, `${m} · con las dos partes nace`, r); if (!r.ok) return null; const espera = (await opDe(r.numero)).st === 'pending';
      if (aceptar && (await opDe(r.numero)).st === 'pending') { await aceptarSeNiega(m, b, r.numero, () => aceptar(r.numero)); const a = await aceptar(r.numero); ok(a.ok && (await opDe(r.numero)).si, `${m} · y se acepta`, a); }
      if (cancelar) { await estado(b, 'suspended'); await borrar(DU, true); const x = await cancelar(r.numero), o = await opDe(r.numero); ok(x.ok && o.st === 'cancelled' && !['held', 'pending'].includes(o.pago), `${m} · lo aceptado se cancela aunque el negocio se haya ido (pago: ${o.pago ?? 'no hubo'})`, { x, o }); await borrar(DU, false); await estado(b, 'active'); await depositos(m, b, otra, aceptar, cancelar); }
      if (espera) await loCierra(m, b, otra);
      return r.numero;
    };
    const intenta = async (dias, ms, f) => { let r = null; for (const d of dias) for (const m of ms) { r = await f(d, m); if (r.ok || r.tarjeta || !(r.hora || r.fecha || r.salida || r.grupo)) return r; } return r; };
    const HORAS = Array.from({ length: 23 }, (_, z) => 480 + z * 30), DI = Array.from({ length: 12 }, (_, z) => z + 1);
    const PL = L('planes'), RE = L('rentas');

    console.log('1 · El plan mensual del Hogar');
    {
      const b = await negocio('NEG-HOGAR', '{svc}');
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan vivo","en":"Live plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      // Del 1 al 21: así su visita cae siempre antes del 28, el día de cobro que se pone abajo.
      const fecha = async () => (await PL.opcionesPlan(b, it))?.dias.flatMap((d) => d.fechas).find((f) => Number(f.slice(8)) <= 21) ?? mas(9);
      const f0x = await fecha(), crear = () => PL.empezarPlan(yo, { negocio: b, svc: it, fecha: f0x, pm: PM, clave: id(), visto: { total: 14900 } }, E);
      const num = await motor('plan mensual', b, crear, null, null); await require('../lib/plan-sin-meses.cjs')(q, num); // la regla de los planes vendidos antes; la de los nuevos, plan-meses-cambio
      const sub = () => v1(`select s.id::text, s.status as st, s.pause_reason as razon, s.charges_ok::int as ok, s.next_visit_on::text as visita, s.next_charge_on::text as cobro, s.payment_method as pm from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [num]);
      const citas = async (st = 'confirmed') => (await q(`select (scheduled_at at time zone 'America/New_York')::date::text as d from operations where kind = 'appointment' and details->>'plan' = $1 and status = $2 order by scheduled_at`, [num, st])).rows.map((x) => x.d);
      const pagos = async () => (await v1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1`, [num])).n;
      // Llegó el día del primer cobro y el negocio se fue: no cobra y la visita que nadie pagó se quita.
      await q(`update plan_subscriptions s set next_charge_on = $2::date, updated_at = now() from operations o where o.id = s.operation_id and o.number = $1`, [num, hoy]);
      await estado(b, 'suspended'); await PL.barrerPlanes({ numero: num }); let s = await sub();
      ok(s.st === 'paused' && s.razon === 'negocio' && (await pagos()) === 0 && fuera.length === 0 && (await citas()).length === 0, 'negocio suspendido el día del primer cobro: en pausa por el negocio, nada cobrado y sin la visita que nadie pagó', s);
      let v = await PL.planVista(yo, num); ok(v.razon === 'negocio' && /sigue solo/.test(v.parado.es) && !/suspend/i.test(v.parado.es + v.parado.en) && !!v.parado.en, 'su pantalla lo dice con su razón, sin decir por qué falta el negocio', v.parado);
      let r = await PL.planCliente(yo, num, 'reanudar'); ok(!r.ok && (await sub()).st === 'paused', '«Reanudar» con el negocio fuera: no', r);
      r = await PL.planCliente(yo, num, 'tarjeta', PM); ok((await sub()).st === 'paused' && (await pagos()) === 0, 'cambiar la tarjeta no lo despierta ni cobra', r);
      // Vuelve: sigue desde hoy; el barrido central lo encuentra solo.
      await estado(b, 'active'); await PL.barrerPlanes(); s = await sub();
      ok(s.st === 'active' && s.razon === null && s.visita > hoy && s.cobro === s.visita && (await pagos()) === 0 && (await citas()).join() === s.visita, 'el negocio vuelve: el barrido lo reanuda con su próxima visita y su cobro ese día; lo parado no se cobra', { s, c: await citas() });
      ok(avisados.some((a) => a.u === yo && a.tpl === 'plan_sigue'), 'y al cliente se le avisa que sigue');
      // Un mes cobrado con su visita por delante, y la persona pide borrar su cuenta.
      // El cobro se adelanta a hoy; con el día 28, el siguiente queda después de esa visita también a fin de mes.
      await q(`update plan_subscriptions set next_charge_on = $2::date, charge_day = 28 where id = $1::bigint`, [s.id, hoy]); await PL.barrerPlanes({ numero: num }); s = await sub();
      ok(s.ok === 1 && (await pagos()) === 1, 'con las dos partes, su mes se cobra como siempre', s);
      const pagada = s.visita; ok(pagada < s.cobro, 'la próxima visita ya está pagada', s);
      await borrar(yo, true); await PL.barrerPlanes({ numero: num }); s = await sub();
      ok(s.st === 'paused' && s.razon === 'cuenta' && (await citas()).join() === pagada, 'la persona pide borrar su cuenta: en pausa y la visita ya pagada sigue en pie', { s, c: await citas() });
      v = await PL.planVista(yo, num); ok(v.razon === 'cuenta' && v.proximas.length === 1 && v.proximas[0].fecha === pagada, 'su pantalla enseña esa visita y nada más', v.proximas);
      await q(`update plan_subscriptions set next_charge_on = $2::date where id = $1::bigint`, [s.id, hoy]); const antes = fuera.length; await PL.barrerPlanes({ numero: num }); await PL.barrerPlanes(); ok((await pagos()) === 1 && fuera.length === antes, 'llega otro día de cobro: no cobra');
      await borrar(yo, false); await PL.barrerPlanes(); ok((await sub()).st === 'paused', 'cancela el borrado: espera a que toque «Reanudar»');
      r = await PL.planCliente(yo, num, 'reanudar'); s = await sub(); ok(r.ok && s.st === 'active' && s.razon === null && s.visita > hoy && (await pagos()) === 1, 'y «Reanudar» sigue desde hoy sin cobrar lo parado', { r, s });
      // Una página oculta no recibe nada nuevo, pero su plan sigue: cobra su mes y su visita nace ya pagada.
      await q(`update operations set status = 'cancelled' where kind = 'appointment' and details->>'plan' = $1`, [num]);
      await q(`update plan_subscriptions set next_charge_on = $3::date, next_visit_on = $2::date where id = $1::bigint`, [s.id, hoy, mas(-1)]);
      const oculto = (await v1(`select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'businesses'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%suspended%' limit 1`)).d.includes("'hidden'") ? 'hidden' : 'draft';
      await estado(b, oculto); await PL.barrerPlanes({ numero: num }); s = await sub();
      ok(s.st === 'active' && s.ok === 2 && (await citas()).join() === hoy, `página ${oculto}: el mes se cobra y su visita nace pagada`, { s, c: await citas() });
      await estado(b, 'active');
    }

    console.log('1b · Cancelar el plan del Hogar con el negocio ido, y un cobro que nunca se mandó');
    {
      const CF = L('cobro-fuera'), d0 = P.devolver.bind(P); let devs = [], comoDev = null;
      P.devolver = async (...a) => { devs.push(a); return comoDev ?? d0(...a); };
      // Un plan nuevo con su mes cobrado hoy y la visita pagada dentro de 5 días; a fin de mes, el último día (si es hoy, a las 23:59). La app cobra cada visita en su mismo mes y el siguiente
      // cobro cae un mes después: un cobro del 30 de diciembre con su visita el 4 de enero y otro cobro el 2 no existe (30 dic).
      const finMes = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)), 0)).toISOString().slice(0, 10), DIA5 = mas(5) < finMes ? mas(5) : finMes, HORA5 = DIA5 === hoy ? '23:59' : '10:00';
      const pagado = async (cobra = true) => {
        const b = await negocio('NEG-HOGAR', '{svc}');
        const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan vivo","en":"Live plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
        const r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha: (await PL.opcionesPlan(b, it)).dias[0].fechas[0], pm: PM, clave: id(), visto: { total: 14900 } }, E); if (!r.ok) throw new Error(r.msg.es); await require('../lib/plan-sin-meses.cjs')(q, r.numero);
        const num = r.numero, sub = () => v1(`select s.id::text, s.operation_id::text as op, s.status as st, s.pause_reason as razon, s.charges_ok::int as ok, s.next_visit_on::text as visita, s.next_charge_on::text as cobro from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [num]);
        await q(`update operations set scheduled_at = ($2::date + $3::time) at time zone 'America/New_York' where kind = 'appointment' and details->>'plan' = $1`, [num, DIA5, HORA5]);
        await q(`update plan_subscriptions s set next_visit_on = $2::date, next_charge_on = $3::date, charge_day = least(28, extract(day from $3::date))::int, updated_at = now() from operations o where o.id = s.operation_id and o.number = $1`, [num, DIA5, hoy]);
        if (cobra) await PL.barrerPlanes({ numero: num });
        const s = await sub(), pago = () => v1(`select id::text, status as st, amount_cents::int as monto, refunded_cents::int as dev, (select count(*)::int from refunds r where r.payment_id = p.id) as n, (select r.status from refunds r where r.payment_id = p.id order by r.id desc limit 1) as rst from payments p where p.operation_id = $1::bigint and p.kind = 'plan'`, [s.op]);
        const cita = () => v1(`select id::text, status as st from operations where kind = 'appointment' and details->>'plan' = $1 order by operations.id desc limit 1`, [num]);
        const alerta = async () => !!(await v1(`select 1 as x from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`plan-visita:${s.id}`]));
        return { b, num, sub, pago, cita, alerta, s0: s, aviso: () => avisados.filter((a) => a.u === yo && /^plan_cancelado/.test(a.tpl)).pop() };
      };
      const cancela = (x) => { devs = []; avisados.length = 0; return PL.planCliente(yo, x.num, 'cancelar'); };
      let x = await pagado(), p = await x.pago(); ok(x.s0.ok === 1 && p.monto === 14900 && p.st === 'captured', 'mes cobrado, visita pagada por delante', { s: x.s0, p });
      await estado(x.b, 'suspended'); await PL.barrerPlanes({ numero: x.num });
      ok((await x.sub()).razon === 'negocio' && (await x.cita()).st === 'confirmed', 'suspendido: en pausa por el negocio y la visita pagada en pie');
      let r = await cancela(x); p = await x.pago(); let s = await x.sub(), av = x.aviso();
      ok(r.ok && s.st === 'cancelled' && p.dev === 14900 && p.n === 1 && p.rst === 'done' && devs.length === 1 && (await x.cita()).st === 'cancelled', 'cancelar: la visita se quita y vuelve entera, una vez', { r, p, s, n: devs.length });
      ok(av?.tpl === 'plan_cancelado_dev' && /149/.test(av.v.dinero.es) && /149/.test(av.v.dinero.en) && /149/.test(r.dinero?.es ?? ''), 'el aviso y la pantalla dicen lo que vuelve', { av, r });
      r = await cancela(x); await PL.barrerPlanes({ numero: x.num }); ok(!r.ok && (await x.pago()).n === 1 && devs.length === 0, 'otra vez: ni se cancela ni se devuelve de nuevo', r);

      x = await pagado(); r = await cancela(x); p = await x.pago(); av = x.aviso();
      ok(r.ok && !r.dinero && p.dev === 0 && p.n === 0 && av?.tpl === 'plan_cancelado' && (await x.cita()).st === 'confirmed', 'con el negocio vivo, como siempre: no se devuelve y la visita pagada sigue en pie', { r, p, av });

      x = await pagado(); await estado(x.b, 'suspended'); await q(`update operations set status = 'done', status_detail = 'done' where id = $1::bigint`, [(await x.cita()).id]);
      r = await cancela(x); p = await x.pago(); ok(r.ok && p.n === 0 && !(await x.alerta()), 'la visita ya se hizo: no se devuelve', p);

      x = await pagado(); await estado(x.b, 'suspended'); await PL.barrerPlanes({ numero: x.num }); await q(`update operations set scheduled_at = greatest(now() - interval '1 hour', date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York') where id = $1::bigint`, [(await x.cita()).id]); // hoy, también de 12 a 1 de la madrugada
      await q(`update plan_subscriptions set next_visit_on = $2::date where id = $1::bigint`, [x.s0.id, hoy]);
      r = await cancela(x); p = await x.pago(); ok(r.ok && p.n === 0 && (await x.alerta()) && /revisa/.test(r.dinero.es), 'su hora pasó y nadie la cerró: lo decide el equipo, con su alerta', { r, p });

      x = await pagado(); await estado(x.b, 'suspended'); await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, simulated) values ($1, $2::bigint, $3::bigint, $4, 'hzl', 14900, true)`, [`dp_sim_vm_${RUN}`, (await x.pago()).id, x.s0.op, x.b]);
      r = await cancela(x); ok(r.ok && (await x.pago()).n === 0 && devs.length === 0, 'con una disputa abierta no se devuelve solo', r);

      x = await pagado(); await estado(x.b, 'suspended'); comoDev = { ok: false, codigo: 'red' }; r = await cancela(x); p = await x.pago();
      ok(r.ok && p.rst === 'pending' && p.dev === 0 && /va en camino/.test(r.dinero.es), 'la pasarela no contesta: queda anotada para el barrido y el texto lo dice', { r, p });
      const llave1 = devs[0]?.[2]; comoDev = null; devs = []; const RF = (await v1(`select id::text from refunds where payment_id = $1::bigint`, [p.id])).id; await L('cobros').ejecutarDevolucionPago(RF, { barrido: true }); p = await x.pago();
      ok(p.dev === 14900 && p.n === 1 && devs[0]?.[2] === llave1, 'el reintento va con la misma llave y la termina', { p, llave1, d: devs[0] });
      x = await pagado(); await estado(x.b, 'suspended'); comoDev = { ok: false, codigo: 'charge_disputed' }; r = await cancela(x); p = await x.pago(); comoDev = null;
      ok(r.ok && (await x.sub()).st === 'cancelled' && p.rst === 'failed' && p.dev === 0 && /no salió/.test(r.dinero.es) && !!(await v1(`select 1 as x from money_alerts where kind = 'refund_stuck' and business_id = $1`, [x.b])), 'la pasarela dice que no: el plan queda cancelado, alerta al equipo y el texto no promete', { r, p });

      // Un cobro anotado que nunca se mandó, y el negocio (o la persona) se va antes: no sale, se suelta.
      for (const [que, pon] of [['negocio', (y, si) => estado(y.b, si ? 'suspended' : 'active')], ['persona', (y, si) => borrar(yo, si)]]) {
        x = await pagado(false); s = x.s0; const a = await CF.anotarCobro({ kind: 'plan', ref: s.id, para: `periodo-${s.cobro}`, op: s.op, negocio: x.b, ciudad: 'hzl', payer: yo, monto: 14900, fee: 0, destino: `acct_sim_${x.b}`, pm: PM, idem: (k) => `plan-${s.id}-${s.cobro}-i${k}`, detalle: { meta: {}, next: s.cobro, day: 1 } });
        const n0 = fuera.length; await pon(x, true); await PL.terminarCobroPlan(a); const f = await v1(`select status as st, sent_at from offsession_charges where id = $1::bigint`, [a.id]);
        ok(f.st === 'failed' && !f.sent_at && fuera.length === n0 && !(await x.pago()) && (await x.sub()).ok === 0, `un cobro nunca enviado no sale si se fue: ${que}`, f); await pon(x, false);
      }
      P.devolver = d0;
    }

    console.log('2 · La renta');
    {
      const b = await negocio('NEG-HOGAR', '{svc,renta}');
      const art = async () => (await v1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro","en":"Drill"}', 3000, 5000, 'qty', 2, true, 'live') returning id::text`, [b])).id;
      const it = await art(), o = await RE.opcionesRenta(b, it), crear = (i = it) => RE.apartarRenta(yo, { negocio: b, item: i, dias: 1, recoger: o.dias[0].f, pm: PM, clave: id(), visto: { total: 3000, deposito: 5000 } }, E);
      const num = await motor('renta', b, crear, null, null);
      const queda = async (i) => (await v1(`select stock_left::int as n from items where id = $1::bigint`, [i])).n, renta = (x) => v1(`select r.status as st, r.cancelled_by as por from rentals r join operations o on o.id = r.operation_id where o.number = $1`, [x]);
      await estado(b, 'suspended'); const cobros = fuera.length, v = vivas.size; let r = await RE.rentaNegocio(b, num, { que: 'recogio' }, DU);
      ok(!r.ok && /No se cobró nada/.test(r.msg.es) && (await renta(num)).st === 'cancelled' && (await opDe(num)).st === 'cancelled' && (await queda(it)) === 2 && fuera.length === cobros && vivas.size === v, 'nadie la había recogido y el negocio se fue: se cancela, vuelve la unidad y no se cobra ni retiene nada', { r, x: await renta(num) });
      const av = avisados.filter((a) => a.u === yo && a.tpl === 'renta_devuelta').pop(); ok(av && !/suspend/i.test(JSON.stringify(av)), 'al cliente se le avisa, sin decirle por qué');
      await estado(b, 'active'); const it2 = await art(), n2 = (await crear(it2)).numero;
      // De noche, el primer día para recoger es mañana, y antes de su día no se entrega (S-70): se pone para hoy.
      await q(`update rentals r set pick_on = (now() at time zone ci.timezone)::date, due_on = (now() at time zone ci.timezone)::date + r.days from operations o join cities ci on ci.id = o.city_id where o.id = r.operation_id and o.number = $1`, [n2]);
      r = await RE.rentaNegocio(b, n2, { que: 'recogio' }, DU); ok(r.ok && (await renta(n2)).st === 'out', 'con el negocio, se recoge como siempre', r);
      await estado(b, 'suspended'); await borrar(yo, true); r = await RE.rentaNegocio(b, n2, { que: 'volvio' }, DU); if (!r.ok) r = await RE.rentaNegocio(b, n2, { que: 'devolvio' }, DU);
      ok(r.ok && (await renta(n2)).st === 'back', 'la recogida se devuelve y se cierra aunque los dos se hayan ido', r); await estado(b, 'active'); await borrar(yo, false);
    }

    console.log('3 · Citas, visitas, consultas, fiestas, viajes, noche e inscripciones');
    const CI = L('citas'), CF = L('citas-flujo'), VI = L('visitas'), SA = L('citas-salud'), PR = L('citas-pro'), FI = L('fiestas-reservas'), VJ = L('viajes'), NO = L('noche-reservas'), IN = L('inscripciones');
    const con = (await v1(`select id::text from business_members where business_id = 'barberia-el-primo' and status = 'active' and kind = 'owner' and takes_bookings limit 1`)).id;
    // Quien cancela ve antes cuánto le cuesta: si cuesta, la primera vez se lo dice y no cancela nada; aquí lo ve y decide.
    const viendo = (f) => async (x) => { const r = await f(x, 0), k = /cuesta \$([\d,.]+)\. Todavía no se canceló nada/.exec(r?.msg?.es ?? ''); return !r.ok && k ? f(x, Math.round(Number(k[1].replace(/,/g, '')) * 100)) : r; };
    const cita = [(b) => (x) => CF.citaPaso(b, x, 'confirmar', DU), () => viendo((x, v) => CF.citaCliente(yo, x, 'cancelar', undefined, 'user', v))];
    // La misma persona pide en todos los motores: los topes por persona, al máximo que deja Configuración (se deshace con lo demás; su prueba es tope-persona).
    await q(`insert into platform_config (key, value) select key, to_jsonb(max) from config_keys where key like 'tope\\_%' on conflict (key) do update set value = excluded.value`);
    const M = [
      ['belleza', 'barberia-el-primo', null, (s) => intenta(DI, HORAS, (i, m) => CI.enviarCita(yo, 'barberia-el-primo', { svc: s, opts: {}, adds: [], con, i, m, para: 'me', pm: PM, clave: id() }, E)), ...cita],
      ['auto', 'taller-hermanos-pena', 'diag', (s) => intenta(DI, HORAS, (i, m) => VI.enviarVisita(yo, 'taller-hermanos-pena', { svc: s, opts: {}, adds: [], z: null, w: null, n: 1, i, m, pm: PM, clave: id() }, E)), ...cita],
      ['hogar', 'hermanos-diaz-multiservicios', 'visita', (s) => intenta(DI, HORAS, (i, m) => VI.enviarVisita(yo, 'hermanos-diaz-multiservicios', { svc: s, opts: {}, adds: [], z: null, w: null, n: 1, i, m, acceso: 'casa', pm: PM, clave: id() }, E)), ...cita],
      ['salud', 'centro-medico-quisqueya', 'cons', (s) => intenta(DI, HORAS, (i, m) => SA.enviarCitaSalud(yo, 'centro-medico-quisqueya', { svc: s, con: 'any', i, m, seg: 'none', para: 'yo', clave: id() }, E)), ...cita],
      ['profesionales', 'bufete-almonte', 'cons', (s) => intenta(DI, HORAS, (i, m) => PR.enviarCitaPro(yo, 'bufete-almonte', { svc: s, con: 'any', i, m, modo: 'oficina', clave: id() }, E)), ...cita],
      ['fiestas', 'salon-imperial', 'fijo', (s) => intenta(DI.map((z) => z + 20), [600, 720, 840, 1080], (i, m) => FI.pedirFecha(yo, 'salon-imperial', { svc: s, day: mas(i), m, e: 'quince', g: 40, visto: { total: 9999900, deposito: 9999900 }, pm: PM, clave: id() }, E, null)), (b) => (x) => FI.responderFecha(b, x, 'confirmar', DU), () => viendo((x, v) => FI.fiestaCliente(yo, x, 'cancelar', v))],
      ['transporte', 'van-express-nyc', 'priv', (s) => intenta(DI.slice(0, 5), HORAS, (i, m) => VJ.reservarViaje(yo, 'van-express-nyc', { visto: { total: 9999999 }, svc: s, day: mas(i), m, adults: 2, kids: 0, bagsExtra: 0, pickup: dir, pm: PM, clave: id() }, E)), (b) => (x) => VJ.responderViaje(b, x, 'confirmar', DU), () => (x, visto = 0) => VJ.viajeCliente(yo, x, 'cancelar', visto)],
      ['noche', 'la-terraza-night', 'mesa', (s) => intenta(DI.slice(0, 6), [540, 570, 600, 630], (i, m) => NO.reservarNoche(yo, 'la-terraza-night', { svc: s, noche: mas(i), llega: m, pax: 2, pm: PM, visto: { total: 1e8, deposito: 1e8, cover: 1e8, hr: false }, clave: id() }, E)), (b) => (x) => NO.responderMesa(b, x, 'confirmar', DU), () => (x, visto = 0) => NO.nocheCliente(yo, x, 'cancelar', visto), '{"pax": 6, "tables": 4}'],
      ['educación', 'ingles-para-todos', 'curso', async (s) => IN.inscribirme(yo, 'ingles-para-todos', { svc: s, visto: await require('../lib/visto-insc.cjs')(v1, s), grupo: (await v1(`select id::text from class_groups where item_id = $1::bigint and status = 'open' limit 1`, [s]))?.id, para: 'yo', pm: PM, clave: id() }, E, null), (b) => (x) => IN.responderInsc(b, x, 'confirmar', DU), () => viendo((x, v) => IN.inscCliente(yo, x, 'cancelar', { cents: v, baja: false }))],
    ];
    await q(`insert into booking_policies (business_id, deposit_cents) select x, 2000 from unnest($1::text[]) x on conflict (business_id) do update set deposit_cents = 2000, deposit_kinds = '{}', deposit_min_price_cents = null, deposit_big_cents = null, deposit_big_over_cents = null, auto_approve = false`, [['barberia-el-primo', 'taller-hermanos-pena', 'hermanos-diaz-multiservicios']]);
    await q(`update booking_policies set auto_approve = false where business_id = any($1::text[])`, [['centro-medico-quisqueya', 'bufete-almonte']]);
    await q(`update business_members set chair_deposit_cents = null where business_id = 'barberia-el-primo'`);
    await q(`insert into fiesta_settings (business_id, deposit_cents) values ('salon-imperial', 20000) on conflict (business_id) do update set deposit_cents = 20000`);
    await q(`update class_groups g set seats_total = g.seats_total + 20 from items i where i.id = g.item_id and i.business_id = 'ingles-para-todos'`);
    for (const [m, b, k, crear, acepta, cancela, a] of M) {
      await dueno(b); await cuenta(b);
      const it = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra order by coalesce(svc_kind = $2, false) desc, items.id limit 1`, [b, k])).id;
      await q(`update items set svc_kind = $2, svc_attrs = $3::jsonb, svc_opts = '[]', price_cents = 6000, is_free = false, price_from = false, deposit_cents = 3000, duration_min = 60, sell = true where id = $1`, [it, k, a ?? '{}']);
      if (m === 'belleza') { await q(`update staff_services set price_cents = null where item_id = $1`, [it]); await q(`insert into staff_services (member_id, item_id) values ($1, $2) on conflict do nothing`, [con, it]); }
      await q(`update operations set sent_at = sent_at - interval '1 day' where user_id = $1 and sent_at > now() - interval '1 day'`, [yo]); // el tope de solicitudes por persona en 24 horas lo prueban otras
      const num = await motor(m, b, () => crear(it), acepta(b), cancela());
      if (!num) continue;
      // «Otra hora» sobre algo que nunca se aceptó, con la página sin publicar: un «no», no un error.
      if (m === 'belleza') { const r = await crear(it); await estado(b, 'suspended'); const x = await CF.citaPaso(b, r.numero, 'otra', DU); await estado(b, 'active'); ok(dice(x, 'negocio', 'negocio'), 'belleza · «Otra hora» con la página sin publicar: un «no» con su texto', x); const y = await CF.citaCliente(yo, r.numero, 'cancelar', undefined, 'user', 0); ok(y.ok, 'belleza · y la persona la cancela', y); }
      if (m === 'fiestas' || m === 'noche') { await estado(b, 'suspended'); const f = m === 'noche' ? await NO.nochePanel(b, num) : await FI.fiestaPanel(b, num); await estado(b, 'active'); ok(!!f, `${m} · la ficha del panel se abre con la página sin publicar`); }
    }

    console.log('4 · Pedidos, apartados, mesas y eventos privados');
    {
      const b = await negocio('NEG-FOOD', '{menu,pedidos,rsv}'), PED = L('pedir'), PP = L('pedidos'), MARG = L('margenes'), MC = L('margenes-calculo');
      await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pay_card = true`, [b]); await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [b]);
      await q(`update business_hours set ranges = '[["00:00","24:00"]]' where business_id = $1`, [b]);
      const sec = (await v1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [b])).id;
      const it = (await v1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [b, sec])).id;
      const RC = await MARG.reglaCargos({ query: q }, 'hzl'), k = MC.cargosDe(RC, 1000, true);
      await motor('pedido', b, () => PED.crearPedido(yo, { negocio: b, lineas: [{ item: it, opts: {}, q: 1 }], cuando: 'asap', clave: id(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: PM }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + k.servicio + k.pequeno } }, E), (x) => PP.cambiarPaso(b, x, 'aceptar', DU), null);

      const RS = L('reservas'); await q(`insert into reservation_settings (business_id) values ($1) on conflict do nothing`, [b]); await q(`update reservation_settings set auto_confirm = false where business_id = $1`, [b]);
      await q(`insert into restaurant_tables (business_id, name, seats, area) values ($1, '1', 4, 'salon'), ($1, '2', 4, 'salon'), ($1, '3', 4, 'salon')`, [b]).catch(() => undefined);
      const mesa = async () => { for (const i of [2, 3, 4]) for (const h of [720, 780, 1080, 1140]) { const s = await RS.rsvRetener(yo, b, i, h, 2, ''); if (s.ok) return s.hold; if (!/hora|ocup/i.test(s.msg.es)) return Promise.reject(new Error(s.msg.es)); } throw new Error('sin mesa'); };
      let hold = null; try { hold = await mesa(); } catch (e) { ok(false, `mesa · se guarda una hora (${e.message})`); }
      if (hold) await motor('mesa', b, () => RS.rsvEnviar(yo, hold, {}, E), (x) => RS.rsvPaso(b, x, 'confirmar', DU), (x) => RS.rsvCliente(yo, x, 'cancelar'), async () => RS.rsvEnviar(yo, await mesa(), {}, E));

      const EP = L('evento-privado'), EC = L('evento-privado-comun'), menu = [{ k: 'buffet', es: 'Buffet', en: 'Buffet', des: 'Arroz', desEn: 'Rice', cents: 2600 }];
      await q(`insert into private_event_settings select (jsonb_populate_record(s, jsonb_build_object('business_id', $1::text, 'city_id', 'hzl', 'menus', $2::jsonb))).* from private_event_settings s where s.business_id = 'sabor-dominicano'`, [b, JSON.stringify(menu)]);
      const aj = await EP.ajustesEvp(b), pedir = () => EP.pedirEvp(yo, b, { fecha: mas(30), m: EC.HORAS_EVP[12], horas: 3, personas: 20, occ: EC.OCASIONES(true)[0][0], area: aj.areas[0], menu: aj.menus[0].k, bud: EC.PRESUPUESTOS(true)[1][0], ext: [], clave: id() }, E);
      await motor('evento privado', b, pedir, null, null);
    }
    {
      const b = await negocio('NEG-TIENDA', '{shop,pedidos}'), AP = L('apartados'); await q(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [b]);
      await q(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`); await q(`insert into retail_settings (business_id, pay_pickup) values ($1, true) on conflict (business_id) do update set pay_pickup = true`, [b]).catch(() => undefined);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ($1, 'shop', '{"es":"Camisa","en":"Shirt"}', 2000, 0, true, 'live', 'none', 0) returning id::text`, [b])).id;
      const o = await AP.opcionesApartar(b, yo), d = [...o.dias].reverse().find((x) => x.horas.length), lineas = [{ item: it, qty: 1, v: null }];
      await motor('apartado', b, () => AP.apartar(yo, { negocio: b, lineas, dia: d.f, hora: d.horas[0], clave: id(), visto: 2000 }, E), (x) => AP.apartadoNegocio(b, x, { que: 'tengo' }, DU), (x) => AP.apartadoCliente(yo, x, { que: 'cancelar' }));
      if (o.pagoLinea) await motor('apartado pagado', b, () => AP.apartar(yo, { negocio: b, lineas, dia: d.f, hora: d.horas[0], pago: { pm: PM }, visto: 2000, clave: id() }, E), (x) => AP.apartadoNegocio(b, x, { que: 'tengo' }, DU), (x) => AP.apartadoCliente(yo, x, { que: 'cancelar' }));
      else ok(false, 'apartado pagado · la tienda lo ofrece', o);
    }

    console.log('5 · Ver una propiedad o un carro, el precio de una mudanza, la urgencia y el precio de una solicitud');
    {
      const VM = L('visitas-inm'); let sitio = null;
      for (const c of (await q(`select i.id::text, i.business_id as b from items i join businesses b on b.id = i.business_id where b.status = 'active' and b.category_id in ('NEG-INMUEBLE', 'NEG-DEALER') and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' order by i.id limit 60`)).rows) { const x = await VM.bookingVisita(c.b, c.id, yo); if (x?.horas.length && !x.pausa && !x.tope && x.item.que !== 'lote') { sitio = { ...c, que: x.item.que, visto: L('visitas-inm-comun').vistoDe(x.item.copia), h: x.horas[Math.min(2, x.horas.length - 1)].id }; break; } }
      ok(!!sitio, 'hay algo que se pueda ir a ver'); if (sitio) { await dueno(sitio.b); await motor('ver una propiedad o un carro', sitio.b, () => VM.pedirVisita(yo, sitio.b, { item: sitio.id, hora: sitio.h, que: sitio.que, visto: sitio.visto, licencia: true, casa: { calle: '100 W Broad St', zip: '18201' }, clave: id() }, E), (x) => VM.responderVisita(sitio.b, x, 'confirmar', DU), (x) => VM.cancelarVisita({ userId: yo }, x)); }

      const EN = L('envios'), b = await negocio('NEG-TRANS', '{svc}'), num = `V-${Date.now() % 1e9}`;
      // Con su servicio y su licencia, como llega de verdad: sin ellos no se acepta (Seguridad · S-37 y S-46).
      const mud = (await v1(`insert into items (business_id, module, name, price_cents, duration_min, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Mudanza","en":"Move"}', 0, 60, 'cotiza', '{"st":"PA"}', true, 'live') returning id::text`, [b])).id;
      await q(`insert into licenses (business_id, city_id, title, kind, number, status, verified_at, checked_at, expires_on) values ($1, 'hzl', (select title from license_kinds where key = 'pa_puc'), 'pa_puc', 'A-VIVO', 'valid', now(), now(), current_date + 300)`, [b]);
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, details, total_cents, pay_mode, respond_by, client_key, is_test) values ($1, 'trip', 'hzl', $2, $3, 'pending', 'precio', now() + interval '9 days', jsonb_build_object('k', 'cotiza', 'svcId', $4::text, 'svc', '{"es":"Mudanza","en":"Move"}'::jsonb), 0, 'app', now() + interval '1 day', gen_random_uuid(), true) returning id::text`, [num, b, yo, mud])).id;
      await q(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until, status) values ($1::bigint, $2, 'hzl', 1, 50000, 50000, now() + interval '1 day', 'sent')`, [op, b]);
      const acepta = () => EN.aceptarPrecio(yo, num, 1, PM, null, id()); await aceptarSeNiega('mudanza', b, num, acepta, 'cliente'); const r = await acepta(); ok(r.ok && (await opDe(num)).si, 'mudanza · con las dos partes se acepta', r);

      const S = L('solicitudes'), h = await negocio('NEG-HOGAR', '{svc}'); await q(`insert into trade_settings (business_id, h24) values ($1, true) on conflict (business_id) do update set h24 = true`, [h]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status) values ($1, 'svc', '{"es":"Urgencia","en":"Emergency"}', 9000, 'emer', true, 'live') returning id::text`, [h])).id;
      const sol = async (pre, modo, form) => { const x = await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, home_id) values ($1 || nextval('service_request_seq'), $2, $3, 'hzl', 'NEG-HOGAR', 'hogar', $4::jsonb, now() + interval '20 minutes', $5) returning id::text, number`, [pre, modo, yo, JSON.stringify(form), casa]); await q(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, $3::bigint)`, [x.id, h, it]); return x.number; };
      { const n = await sol('P-', 'pre', { nota: 'Se va' }); await borrar(yo, true); await PC.cerrarLoNoAceptado({ persona: yo }); await borrar(yo, false); const z = await v1(`select r.status as st, t.status as t from service_requests r join request_targets t on t.request_id = r.id where r.number = $1`, [n]); ok(z.st === 'cancelled' && z.t === 'cancelled', 'solicitud de precio · quien la pidió borra su cuenta: se cancela y el negocio deja de verla', z); }
      const em = await sol('E-', 'em', { ek: 'agua', nota: '', acceso: null, casa: { dir: '100 W Broad St', tenure: 'dueno' } });
      const rr = async (x) => (await v1(`select r.status as st, r.accepted_business_id as neg, t.status as t from service_requests r join request_targets t on t.request_id = r.id where r.number = $1`, [x]));
      for (const [que, parte, pon] of FALTA) { await pon(h, true); const a = await S.aceptarEm(h, em, DU, E).catch((e) => ({ ok: false, error: e.message })); await pon(h, false); const z = await rr(em); ok(dice(a, parte, 'negocio') && z.st === 'sent' && !z.neg, `urgencia · tomarla, ${que}: «no» con su texto y sigue libre`, { a, z }); }
      const a = await S.aceptarEm(h, em, DU, E); ok(a.ok, 'urgencia · con las dos partes se toma', a);
      const pre = await sol('P-', 'pre', { nota: 'Gotea' }), manda = () => S.responderSolicitud(h, pre, DU, { que: 'rng', lo: 5000, hi: 9000 });
      for (const [que, parte, pon] of FALTA) { await pon(h, true); const x = await manda().catch((e) => ({ ok: false, error: e.message })); await pon(h, false); ok(dice(x, parte, 'negocio') && (await rr(pre)).t === 'sent', `precio de una solicitud, ${que}: «no» con su texto y no se manda`, x); }
      await estado(h, 'suspended'); const nop = await S.responderSolicitud(h, await sol('P-', 'pre', { nota: 'Otra' }), DU, { que: 'no' }); await estado(h, 'active'); ok(nop.ok, 'decir que no lo hacen siempre se puede', nop);
      const x = await manda(); ok(x.ok, 'precio de una solicitud · con las dos partes se manda', x);
    }
    const sueltas = []; for (const pi of vivas) if (!(await v1(`select 1 from payments where stripe_payment_intent = $1`, [pi]))) sueltas.push(pi);
    ok(!sueltas.length, 'al final, ninguna retención quedó fuera del libro', sueltas);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} vivo-motores: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
