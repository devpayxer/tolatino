// H-1b, pieza 3 (docs/diseno/plan/hogar-1b.md, P3) · Las promesas de Hogar, por las funciones REALES del servidor (lib/planes.ts, lib/oficios-publico.ts,
// lib/solicitudes.ts, lib/visitas.ts, lib/catalogo-sub.ts, lib/onb/alta-catalogo.ts y las acciones del panel). Comprobaciones 9 y 10 del plan:
//   9. Un plan que no es de una vez al mes (cada semana, cada dos semanas, cada tres meses, por nevada…): ni en la ficha, ni por la función que contrata, ni en los
//      sugeridos, ni encendido desde el panel. El de cada mes sigue igual. «Por temporada» que ya existía: en la ficha (con «Llamar»), sin contratarse; nuevo, no se
//      puede. El ya contratado sigue: su visita y su cobro no cambian.
//  10. Un pre-estimado de hace más de 7 días: lo dice, no se reserva con él ni por la función del servidor, y se pide otra vez (vuelve a quien contestó, sin la
//      respuesta vieja). Con cotizaciones de Auto, igual.
//   Además: «Lo hacen en tu ciudad» solo trae a quien hace esa subcategoría y llega a la casa.
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/hogar-promesas.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify, id = randomUUID, PM = `pm_prueba_${RUN}`;
// Un punto lejos de la semilla: aquí solo están los negocios de esta prueba. Una milla de latitud son ~0.01449 grados.
const LAT = 41.9, LNG = -76.9, MI = 0.01449;

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión, una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como emergencia-llamar).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); } // los del propio servidor
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, L = (f) => cargarApp(`apps/web/lib/${f}.ts`, base);
  try {
    await C.query('begin');
    // 23 dic (H-2) · «Hasta 3» se pide y se reenvía por el servicio de presupuesto de cada negocio, y cada reenvío cuenta en el día: aquí el tope del día no es lo que se prueba (hogar-hasta-3).
    await q(`insert into platform_config (key, value) values ('sol_hg_dia', '20') on conflict (key) do update set value = excluded.value`);
    const S = L('solicitudes'), OP = L('oficios-publico'), PL = L('planes'), V = L('visitas'), CS = L('catalogo-sub'), AC = L('onb/alta-catalogo'), OF = L('oficios'), TX = L('oficios-texto');
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), otra = await persona('Olga'), DU = await persona('Dora');
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [yo, LNG, LAT])).id;
    const casa = (await v1(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true) returning id::text`, [yo, dir])).id;
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [yo, PM]);
    const negocio = async (nom, { cat = 'NEG-HOGAR', subs = ['NEG-HOGAR-41'], mi = 1, zona = 20 } = {}) => {
      const b = `hpr-${RUN}-${++n}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::text[], '+15705550999', $5, st_setsrid(st_point($6::float8, $7::float8), 4326)::geography)`, [b, cat, `${nom} ${RUN}`, subs, zona, LNG, LAT + mi * MI]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b;
    };
    const servicio = async (b, nom, k, a = {}, { cents = 14900, sub = null, tpl = null } = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, true, 'live', $6, $7::bigint) returning id::text`,
      [b, J({ es: nom, en: nom }), cents, k, J(a), sub, tpl])).id;

    console.log('9 · Un plan que no es de una vez al mes no se ofrece ni se contrata');
    const T = new Map((await q(`select key, id::text, plan_cada as cada from service_templates where svc_kind = 'plan'`)).rows.map((t) => [t.key, t]));
    const lp = await negocio('Limpieza Clara');
    const plan = { mes: await servicio(lp, 'Plan del mes', 'plan', { fr: 'mes' }), sinDecir: await servicio(lp, 'Plan de siempre', 'plan'), semana: await servicio(lp, 'Cada semana', 'plan', { fr: 'semana' }),
      quincena: await servicio(lp, 'Cada dos semanas', 'plan', { fr: 'quincena' }), nevada: await servicio(lp, 'Por nevada', 'plan', { fr: 'nevada' }), temp: await servicio(lp, 'Por temporada', 'plan', { fr: 'temp' }) };
    // Lo que salió de un sugerido se guardaba como «cada mes»: la frecuencia la dice la plantilla, en la base.
    const deTpl = async (k, sub) => servicio(lp, k, 'plan', { fr: 'mes' }, { sub, tpl: T.get(k).id });
    const tSem = await deTpl('limpieza_cada_semana', 'NEG-HOGAR-41'), tMes = await deTpl('limpieza_mensual', 'NEG-HOGAR-41'), tTri = await deTpl('limpieza_de_ventanas_cada_temporada', 'NEG-HOGAR-44'), tOfi = await deTpl('limpieza_de_oficina', 'NEG-HOGAR-43');
    const NO = [plan.semana, plan.quincena, plan.nevada, tSem, tTri, tOfi], SI = [plan.mes, plan.sinDecir, tMes];
    const ficha = async () => (await OP.oficiosPublico(lp, null)).servicios, F = (await ficha()).map((x) => x.id);
    ok(NO.every((x) => !F.includes(x)), 'la ficha no trae el de cada semana, cada dos semanas, por nevada, cada tres meses ni varias veces por semana', { F, NO });
    ok(SI.every((x) => F.includes(x)) && F.includes(plan.temp), 'sí el de cada mes (dicho o sin decir) y el «por temporada» que ya existía', { F, SI });
    const contrata = async (svc, fecha, quien = yo) => PL.empezarPlan(quien, { negocio: lp, svc, fecha, pm: PM, clave: id(), visto: { total: 14900 } }, 'pruebas');
    const op = await PL.opcionesPlan(lp, plan.mes), fecha = op?.dias[0]?.fechas[0];
    ok(!!fecha && !!(await PL.opcionesPlan(lp, tMes)) && !!(await PL.opcionesPlan(lp, plan.sinDecir)), 'el de cada mes tiene días para empezar', op);
    const cuantos = async () => (await v1(`select (select count(*) from plan_subscriptions where business_id = $1)::int as s, (select count(*) from operations where business_id = $1)::int as o`, [lp])), a0 = await cuantos();
    for (const [que, x] of [['cada semana', plan.semana], ['cada dos semanas', plan.quincena], ['por nevada', plan.nevada], ['por temporada', plan.temp], ['cada semana, de plantilla', tSem], ['cada tres meses, de plantilla', tTri], ['varias veces por semana, de plantilla', tOfi]]) {
      const r = await contrata(x, fecha); ok((await PL.opcionesPlan(lp, x)) === null && !r.ok && r.msg.es === 'Ese plan ya no está.' && !!r.msg.en, `${que}: ni días ni contrato por la función del servidor`, r); }
    ok(J(await cuantos()) === J(a0), 'no quedó ninguna suscripción ni operación', await cuantos());
    // El candado vuelve a mirar: dejó de ser de una vez al mes entre leer las opciones y contratar.
    const PLc = cargarApp('apps/web/lib/planes.ts', { ...base, 'apps/web/lib/db.ts': { ...D, tx: async (f) => { await q(`update items set svc_attrs = '{"fr":"semana"}' where id = $1::bigint`, [plan.sinDecir]); return tx(f); } } });
    const rc = await PLc.empezarPlan(yo, { negocio: lp, svc: plan.sinDecir, fecha, pm: PM, clave: id(), visto: { total: 14900 } }, 'pruebas'); ok(!rc.ok && J(await cuantos()) === J(a0), 'si cambia mientras se contrata, tampoco', rc);

    // H-7 (0840) · quita la casa en otra pestaña justo antes de que nazca el plan.
    const PLq = cargarApp('apps/web/lib/planes.ts', { ...base, 'apps/web/lib/db.ts': { ...D, tx: (f) => tx((c) => f({ ...c, query: async (t, p) => { if (/insert into plan_subscriptions/.test(String(t))) await c.query(`update user_homes set removed_at = now(), is_default = false where id = $1`, [casa]); return c.query(t, p); } })) } });
    const av0 = avisados.length, rq = await PLq.empezarPlan(yo, { negocio: lp, svc: plan.mes, fecha, pm: PM, clave: id(), visto: { total: 14900 } }, 'pruebas'); ok(!rq.ok && rq.msg.es === 'Esa casa ya no está. Elige otra.' && J(await cuantos()) === J(a0) && avisados.length === av0, 'si quita la casa mientras contrata, se lo dice, y no queda ni plan, ni visita, ni aviso', rq);

    const rm = await contrata(plan.mes, fecha); ok(rm.ok, 'el de cada mes se contrata', rm);
    const sub = () => v1(`select s.status as st, s.next_visit_on::text as visita, s.next_charge_on::text as cobro, s.price_cents as cents, o.status as op, (select count(*)::int from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number) as visitas from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [rm.numero]);
    const s0 = await sub(); await q(`update items set svc_attrs = '{"fr":"semana"}' where id = $1::bigint`, [plan.mes]);
    ok((await PL.opcionesPlan(lp, plan.mes)) === null && !(await ficha()).some((x) => x.id === plan.mes), 'el mismo plan, ahora de cada semana, ya no se ofrece');
    ok(J(await sub()) === J(s0) && s0.visitas === 1 && s0.st !== 'cancelled', 'y el ya contratado sigue: su visita, su fecha de cobro y su precio', { s0, s1: await sub() });
    ok(!!(await PL.planVista(yo, rm.numero)), 'y la persona lo sigue viendo');

    console.log('9 · Los sugeridos y el panel');
    const noMes = [...T.values()].filter((t) => t.cada && t.cada !== 'mes').map((t) => t.id); ok(noMes.length === 16 && [...T.values()].every((t) => t.cada), 'las 19 plantillas de plan dicen cada cuánto, y 16 no son de cada mes', noMes.length);
    const subs = (await q(`select distinct subcategory_id as s from service_templates where svc_kind = 'plan'`)).rows.map((x) => x.s);
    const sug = await CS.plantillasDe(subs), alta = await AC.plantillasCat('NEG-HOGAR', null, { query: q }), admin = await CS.plantillasDe(subs, false);
    ok(!sug.some((t) => noMes.includes(t.id)) && sug.some((t) => t.id === T.get('limpieza_mensual').id), 'el panel no sugiere los que no son de cada mes; sí la limpieza mensual');
    ok(!alta.some((t) => noMes.includes(t.id)) && alta.some((t) => t.id === T.get('limpieza_mensual').id), 'el alta, igual');
    ok(noMes.every((x) => admin.some((t) => t.id === x)), 'el Super Admin los sigue viendo todos');
    const pan = await OF.oficiosPanel(lp, 'NEG-HOGAR'), fuera = pan.servicios.filter((x) => x.fuera).map((x) => x.id);
    ok(NO.every((x) => fuera.includes(x)) && !fuera.includes(tMes) && !fuera.includes(plan.temp), 'el panel sabe cuáles no salen', fuera);
    const st = { ...base, 'next/cache': { revalidatePath() {}, revalidateTag() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: lp, city_id: 'hzl' }, yo: { id: DU }, partes: ['all'] }) },
      'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: DU }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } };
    const AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', st), AS = cargarApp('apps/web/app/panel/acciones-servicios.ts', st);
    const forma = (x) => ({ name: 'Plan prueba', en: '', desc: '', descEn: '', sec: '', newSec: 'Planes', k: 'plan', cents: 12000, dur: 60, a: { fr: 'mes' }, foto: null, visible: true, ...x });
    for (const fr of ['temp', 'semana', 'quincena', 'nevada']) { const r = await AO.oficioGuardar(lp, 'new', forma({ a: { fr } })); ok(!r.ok && /una visita y un cobro cada mes/.test(r.es ?? r.msg?.es ?? J(r)), `un plan nuevo «${fr}» no se guarda`, r); }
    const fr = async (x) => (await v1(`select svc_attrs->>'fr' as fr from items where id = $1::bigint`, [x])).fr;
    ok(!(await AO.oficioGuardar(lp, tMes, forma({ a: { fr: 'temp' } }))).ok && (await fr(tMes)) === 'mes', 'ni uno de cada mes pasa a «por temporada»');
    let r = await AO.oficioGuardar(lp, plan.temp, forma({ a: { fr: 'temp' } })); ok(r.ok && (await fr(plan.temp)) === 'temp', 'el que ya era «por temporada» se edita y lo sigue siendo', r);
    r = await AO.oficioGuardar(lp, plan.quincena, forma({ a: { fr: 'quincena' } })); ok(r.ok && (await fr(plan.quincena)) === 'quincena' && !(await ficha()).some((x) => x.id === plan.quincena), 'editar el de cada dos semanas no lo vuelve de cada mes sin querer', r);
    r = await AS.servicioVisible(lp, tSem, false); ok(r.ok, 'se puede apagar', r); r = await AS.servicioVisible(lp, tSem, true); ok(!r.ok && !(await ficha()).some((x) => x.id === tSem), 'y no se enciende como si saliera', r);
    r = await AO.oficioGuardar(lp, 'new', forma({ subcategory_id: 'NEG-HOGAR-41', template_id: T.get('limpieza_cada_semana').id })); ok(!r.ok, 'ni se agrega el sugerido de cada semana con la petición a mano', r);
    const det = (a) => [TX.detalleL('hogar', { k: 'plan', cents: 100, dur: 60, a }, true), TX.detalleL('hogar', { k: 'plan', cents: 100, dur: 60, a }, false)].join(' | ');
    ok(/cancelas cuando quieras.*cancel any time/.test(det({ fr: 'mes' })) && !/cancel/i.test(det({ fr: 'temp' })), '«Cancelas cuando quieras» solo en el de cada mes', det({ fr: 'temp' }));

    // El filtro «Planes» guardado: la 0592 se lo quita, una vez y sin tocar las demás etiquetas, a quien no vende un plan de cada mes; repetida, no cambia nada.
    const SQL92 = /update businesses b set filter_values = [\s\S]*?;/.exec(require('fs').readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0592_planes_con_su_frecuencia.sql'), 'utf8'))[0], fl = {};
    for (const [k, cat, fr] of [['mes', 'NEG-HOGAR', 'mes'], ['temp', 'NEG-HOGAR', 'temp'], ['nada', 'NEG-AUTO', null], ['otra', 'NEG-BELL', null]]) { fl[k] = await negocio(`Filtro ${k}`, { cat }); if (fr) await servicio(fl[k], 'Plan', 'plan', { fr }, { cents: 5000 }); await q(`update businesses set filter_values = '{plan,h24}' where id = $1`, [fl[k]]); }
    const lee = async () => { const o = {}; for (const k in fl) o[k] = (await v1(`select filter_values as f from businesses where id = $1`, [fl[k]])).f.includes('plan'); return J(o); };
    await q(SQL92); const f1 = await lee(), r92 = await q(SQL92); ok(f1 === '{"mes":true,"temp":false,"nada":false,"otra":true}' && r92.rowCount === 0 && (await v1(`select filter_values as f from businesses where id = $1`, [fl.temp])).f.includes('h24'), 'el filtro «Planes» guardado queda solo en quien vende uno de cada mes', f1);
    await q(`update businesses set status = 'hidden' where id = any($1::text[])`, [Object.values(fl)]);

    console.log('10 · Un pre-estimado vencido no se reserva');
    const pl = await negocio('Plomería Uno', { subs: ['NEG-HOGAR-03'] }), visita = await servicio(pl, 'Visita', 'visita', {}, { cents: 8900, sub: 'NEG-HOGAR-03' });
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, true, 0) on conflict (business_id) do update set auto_approve = true, deposit_cents = 0`, [pl]);
    // La solicitud nace como la deja pedirPre y la contesta la función real del negocio.
    const pide = async (b, item, { mode = 'pre', num = `P-9${String(++n).padStart(7, '0')}`, quien = yo, rubro = 'hogar', mas = [] } = {}) => {
      const s = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by) values ($1, $2, $3, 'hzl', $4, $5, $6::uuid, $7::jsonb, now() + interval '4 hours') returning id::text`,
        [num, mode, quien, rubro === 'auto' ? 'NEG-AUTO' : 'NEG-HOGAR', rubro, quien === yo && rubro === 'hogar' ? casa : null, J({ clave: id(), svc: { es: 'Fuga', en: 'Leak' }, k: 'visita', nota: 'Gotea bajo el fregadero', ...(rubro === 'auto' ? { origen: item } : {}) })])).id;
      for (const [x, it] of [[b, item], ...mas]) await q(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, $3::bigint)`, [s, x, it]);
      return num; };
    const contesta = (b, num, que = 'rng') => S.responderSolicitud(b, num, DU, { que, lo: 10000, hi: 15000, inc: ['Mano de obra'], chg: [], nota: 'Con las fotos sale en ese rango' });
    const pasan = (num, d) => q(`update service_requests set valid_until = valid_until - make_interval(days => $2) where number = $1`, [num, d]);
    const P = await pide(pl, visita); r = await contesta(pl, P); ok(r.ok, 'el negocio contesta con un rango', r);
    let vi = await S.solicitudVista(yo, P); ok(vi.vencida === false && !!(await S.preVigente(yo, P, pl, visita)), 'los primeros 7 días vale', vi.vencida);
    await pasan(P, 6); ok((await S.solicitudVista(yo, P)).vencida === false, 'a los 6 días, también'); await pasan(P, 2);
    vi = await S.solicitudVista(yo, P); ok(vi.vencida === true && vi.st === 'answered' && !!vi.valida, 'pasados los 7 días: vencido, con la fecha hasta la que valía', vi.vencida);
    ok((await S.preVigente(yo, P, pl, visita)) === null, 'el Booking ya no lo toma');
    const reserva = async (pre) => { let x; for (let i = 1; i < 6; i++) for (let m = 480; m < 1140; m += 30) { x = await V.enviarVisita(yo, pl, { svc: visita, opts: {}, adds: [], z: null, w: null, n: 1, i, m, acceso: 'casa', pm: PM, clave: id(), pre }, 'pruebas'); if (x.ok || !x.hora) return x; } return x; };
    const citas = async () => (await v1(`select count(*)::int as n from operations where business_id = $1`, [pl])).n;
    r = await reserva(P); ok(!r.ok && /ya no está vigente/.test(r.msg.es) && /no longer valid/.test(r.msg.en) && (await citas()) === 0, 'reservar con él, por la función del servidor: no, y no nace ninguna cita', r);
    ok(!(await S.solicitudCliente(otra, P, 'reenviar')).ok, 'otra persona no lo manda otra vez');
    avisados.length = 0; r = await S.solicitudCliente(yo, P, 'reenviar'); vi = await S.solicitudVista(yo, P);
    const fila = await v1(`select r.status as st, r.valid_until as v, r.respond_by > now() as plazo, t.status as t, t.reply, t.answered_at as at from service_requests r join request_targets t on t.request_id = r.id where r.number = $1`, [P]);
    ok(r.ok && vi.st === 'sent' && !vi.vencida && fila.t === 'sent' && fila.v === null && fila.plazo && fila.reply === null && fila.at === null, 'pedirlo otra vez: vuelve a esperar, sin la respuesta vieja y con plazo nuevo', { r, fila });
    ok(avisados.length === 1 && avisados[0].b === pl && avisados[0].tpl === 'biz_preest', 'y al negocio le llega', avisados);
    const rastro = async (num) => (await q(`select actor_id, target_id as b, before from audit_entries where action = 'solicitud.reenviar' and before->>'solicitud' = $1 order by id`, [num])).rows, au = await rastro(P);
    ok(au.length === 1 && au[0].b === pl && au[0].actor_id === yo && au[0].before.estado === 'rng' && au[0].before.respuesta.lo === 10000 && au[0].before.respuesta.hi === 15000 && au[0].before.respuesta.nota === 'Con las fotos sale en ese rango' && !!au[0].before.respondida, 'la respuesta que se limpia queda entera en la auditoría', au);
    ok(!(await S.solicitudCliente(yo, P, 'reenviar')).ok, 'mientras espera no se manda dos veces');
    r = await contesta(pl, P, 'see'); vi = await S.solicitudVista(yo, P); ok(r.ok && !vi.vencida && (await v1(`select valid_until > now() + interval '6 days' as v from service_requests where number = $1`, [P])).v, 'contesta de nuevo y vale 7 días más', r);
    r = await reserva(P); ok(r.ok && (await citas()) === 1 && (await S.solicitudVista(yo, P)).st === 'used', 'con el vigente sí se reserva', r);
    const Pv = await pide(pl, visita); await contesta(pl, Pv); ok(!(await S.solicitudCliente(yo, Pv, 'reenviar')).ok, 'uno que todavía vale no se manda otra vez');
    // Hasta 3 presupuestos: vuelve a quien contestó y a quien no; no a quien dijo que no lo hace.
    const p2 = await negocio('Plomería Dos', { subs: ['NEG-HOGAR-03'] }), v2 = await servicio(p2, 'Visita', 'visita', {}, { cents: 5000 }), p3 = await negocio('Plomería Tres', { subs: ['NEG-HOGAR-03'] }), v3 = await servicio(p3, 'Visita', 'visita', {}, { cents: 5000 });
    const pre1 = await servicio(pl, 'Presupuesto', 'pres'), pre2 = await servicio(p2, 'Presupuesto', 'pres'), pre3 = await servicio(p3, 'Presupuesto', 'pres'); for (const x of [pl, p2, p3]) await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [x]);
    const Q = await pide(pl, pre1, { mode: 'pq', num: `Q-9${String(++n).padStart(7, '0')}`, mas: [[p2, pre2], [p3, pre3]] }); await contesta(pl, Q); await contesta(p2, Q, 'no'); await pasan(Q, 8); await q(`update service_requests set respond_by = now() - interval '5 days' where number = $1`, [Q]);
    vi = await S.solicitudVista(yo, Q); r = await S.solicitudCliente(yo, Q, 'reenviar');
    const de = Object.fromEntries((await q(`select t.business_id as b, t.status as st from request_targets t join service_requests r on r.id = t.request_id where r.number = $1`, [Q])).rows.map((x) => [x.b, x.st]));
    ok(vi.vencida && r.ok && de[pl] === 'sent' && de[p3] === 'sent' && de[p2] === 'no', 'hasta 3 presupuestos: vuelve a quien contestó y a quien no; no a quien dijo que no', { v: vi.vencida, r, de });
    // AUT-23 · Dos negocios contestan con cinco días de diferencia: cada precio vale sus 7 días, y la solicitud sigue abierta mientras valga alguno.
    const Qd = await pide(pl, pre1, { mode: 'pq', num: `Q-9${String(++n).padStart(7, '0')}`, mas: [[p2, pre2]] }); await contesta(pl, Qd);
    const atras = (num, b, d) => q(`update request_targets t set reply = jsonb_set(t.reply, '{hasta}', to_jsonb((t.reply->>'hasta')::timestamptz - make_interval(days => $3))) from service_requests r where r.id = t.request_id and r.number = $1 and t.business_id = $2`, [num, b, d]);
    await pasan(Qd, 5); await atras(Qd, pl, 5); r = await contesta(p2, Qd, 'see'); const fe = async () => Object.fromEntries((await S.solicitudVista(yo, Qd)).destinos.map((x) => [x.negocio.id, x])); let dq = await fe();
    ok(r.ok && dq[pl].vale && dq[p2].vale && dq[pl].vale.es !== dq[p2].vale.es && (await v1(`select valid_until > now() + interval '6 days' as v from service_requests where number = $1`, [Qd])).v, 'cada respuesta dice su propia fecha, y la solicitud dura lo que la última', [dq[pl].vale, dq[p2].vale]);
    await atras(Qd, pl, 3); dq = await fe(); vi = await S.solicitudVista(yo, Qd);
    ok(!vi.vencida && dq[pl].st === 'expired' && dq[p2].st === 'see' && (await S.preVigente(yo, Qd, pl, pre1)) === null && !!(await S.preVigente(yo, Qd, p2, pre2)) && (await S.solicitudPanel(pl, Qd)).vivo === false && (await S.solicitudPanel(p2, Qd)).vivo === true, 'a los 8 días del primero: ese venció y no se reserva; el segundo sí', [vi.vencida, dq[pl].st, dq[p2].st]);
    ok(S.precioVencido(vi, pl) && !S.precioVencido(vi, p2), 'reservar con el que venció vuelve a la solicitud; con el otro, no');
    ok((await S.solicitudesRespondidas(pl)).filas.find((x) => x.numero === Qd)?.estado === 'vencida' && (await S.solicitudesRespondidas(p2)).filas.find((x) => x.numero === Qd)?.estado === 'vista', 'y cada negocio lo ve así en «Respondidas»');
    await atras(Qd, p2, 8); vi = await S.solicitudVista(yo, Qd); r = await S.solicitudCliente(yo, Qd, 'reenviar'); ok(vi.vencida && r.ok, 'sin ninguno que valga, está vencida y se pide otra vez', [vi.vencida, r]);
    await S.solicitudCliente(yo, Qd, 'cancelar');
    // Uno de los que contestó ya no da servicio: no se le manda, su respuesta queda guardada y cerrada, y no vuelve a valer cuando conteste otro.
    const p4 = await negocio('Plomería Cuatro', { subs: ['NEG-HOGAR-03'] }), v4 = await servicio(p4, 'Visita', 'visita', {}, { cents: 5000 }), pre4 = await servicio(p4, 'Presupuesto', 'pres'), R = await pide(pl, pre1, { mode: 'pq', num: `Q-9${String(++n).padStart(7, '0')}`, mas: [[p4, pre4]] }); await contesta(pl, R); await contesta(p4, R); await pasan(R, 8);
    await q(`update businesses set status = 'suspended', status_at = now() where id = $1`, [p4]); r = await S.solicitudCliente(yo, R, 'reenviar');
    const deR = async () => Object.fromEntries((await q(`select t.business_id as b, t.status as st, t.reply from request_targets t join service_requests r on r.id = t.request_id where r.number = $1`, [R])).rows.map((x) => [x.b, x])); let dR = await deR();
    ok(r.ok && dR[pl].st === 'sent' && dR[pl].reply === null && dR[p4].st === 'expired' && dR[p4].reply?.lo === 10000 && (await rastro(R)).map((x) => x.b).join() === pl, 'quien quedó fuera del reenvío: vencido, con su respuesta guardada', { r, dR });
    await q(`update businesses set status = 'active' where id = $1`, [p4]); await contesta(pl, R); dR = await deR(); ok(dR[pl].st === 'rng' && dR[p4].st === 'expired' && (await S.preVigente(yo, R, p4, v4)) === null, 'contesta el otro y este vuelve: su precio viejo no se reserva', dR); await q(`update businesses set status = 'hidden' where id = $1`, [p4]);
    // Lo que nadie contestó con precio no «vence»: sigue diciendo que no lo hacen.
    const N = await pide(pl, visita); await contesta(pl, N, 'no'); await pasan(N, 8); vi = await S.solicitudVista(yo, N); ok(!vi.vencida && !(await S.solicitudCliente(yo, N, 'reenviar')).ok, '«no lo hacemos» no vence ni se le manda otra vez al mismo');

    console.log('Lo hacen en tu ciudad: la misma subcategoría y que llegue a la casa');
    ok(J(vi.otros.map((x) => x.id).sort()) === J([p2, p3].sort()), 'salen los dos plomeros que llegan', vi.otros);
    const lejos = await negocio('Plomería Lejana', { subs: ['NEG-HOGAR-03'], mi: 15, zona: 10 }), elec = await negocio('Electricidad', { subs: ['NEG-HOGAR-09'] }), pausa = await negocio('Plomería Cerrada', { subs: ['NEG-HOGAR-03'] });
    for (const b of [lejos, elec, pausa]) await servicio(b, 'Visita', 'visita', {}, { cents: 5000 });
    // Hace plomería, pero lo que tiene con visita es de otra cosa.
    const dos = await negocio('Dos Oficios', { subs: ['NEG-HOGAR-03', 'NEG-HOGAR-09'] }); await servicio(dos, 'Visita eléctrica', 'visita', {}, { cents: 5000, sub: 'NEG-HOGAR-09' });
    await q(`update businesses set status = 'suspended' where id = $1`, [pausa]); await q(`update businesses set status = 'suspended' where id = $1`, [p3]);
    vi = await S.solicitudVista(yo, N); ok(J(vi.otros.map((x) => x.id)) === J([p2]), 'no el que queda lejos, el de otro oficio, el que esa visita la hace de otra cosa ni los suspendidos', vi.otros);
    // Un servicio sin subcategoría: vale cualquiera de las del negocio al que se lo pidió.
    await q(`update businesses set status = 'active' where id = $1`, [p3]); const sinSub = await servicio(pl, 'Visita suelta', 'visita', {}, { cents: 5000 }), N2 = await pide(pl, sinSub); await contesta(pl, N2, 'no');
    vi = await S.solicitudVista(yo, N2); ok(J(vi.otros.map((x) => x.id).sort()) === J([p2, p3].sort()), 'si el servicio no dice su subcategoría, valen las del negocio', vi.otros);

    console.log('Auto: la misma regla de los 7 días');
    const ta = await negocio('Taller Uno', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-01'] }), mot = await servicio(ta, 'Motor', 'desde', {}, { cents: 20000, sub: 'NEG-AUTO-01' }), A = await pide(ta, mot, { rubro: 'auto' });
    await contesta(ta, A); await pasan(A, 8); vi = await S.solicitudVista(yo, A); ok(vi.vencida && (await S.preVigente(yo, A, ta, mot)) === null, 'vencido, y el Booking no lo toma', vi.vencida);
  } catch (e) { fallas++; console.error('✗ reventó:', e.stack || e); } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(fallas ? `\n✗ ${fallas} de ${checks} con fallas` : `\n✓ ${checks} comprobaciones`); process.exit(fallas ? 1 : 0);
})();
