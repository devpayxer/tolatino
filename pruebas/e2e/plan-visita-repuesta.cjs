// 24 dic (S-88, decisión KA) · La visita de un plan mensual que no se dio, por las funciones REALES (lib/planes.ts, citas-flujo.ts, citas-negocio.ts, ayuda-cita.ts) y con la pasarela simulada.
//   1 «No había nadie», primera del mes: se repone una semana después, el aviso y la cita dicen la fecha, la próxima visita es la nueva y no hay otro cobro
//   2 dos veces lo mismo: una sola reposición · 3 la siguiente del mes (y la que ya reponía a otra) cuenta como hecha; al mes siguiente vuelve a reponerse
//   4 la persona le cambia la hora a la que repone, y a la de siempre no · 5 cancela el negocio: el aviso dice la fecha nueva y «Próxima visita» no enseña la cancelada
//   6 no se puede reponer: lo sabe la persona y el equipo de dinero, una vez · 7 «Sí estaba»: la ayuda se abre 7 días, sin devolución que no existe; al aceptar «que vuelva», nace otra
//   8 una visita sin plan sigue igual · 10 cancelar, saltar o pausar el plan: la que repone a una ya pagada sigue en pie; la de un mes sin cobrar se quita, también si el banco dice que no
//   11 la que nadie marcó abre la ayuda · 12 «No llegó» avisa con la fecha · 13 la que repone cuenta en el mes de la original · 14 el equipo pone la visita desde Colas · 15 con el negocio ido, vuelve lo pagado · 18 «No ha llegado nadie» tras «Llegué»: se cancela y se repone una vez
//   Las consultas de la app corren con el rol de la app (tolatino_app); las de la prueba, no. Ningún aviso sale con un hueco vacío (el de «plan empezado» decía «con :»)
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Todo en UNA transacción que se deshace: corre dos veces seguidas.
// Uso: node pruebas/e2e/plan-visita-repuesta.cjs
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
  const qa = (t, p) => { const r = cola.then(async () => { const s = `a_${++n}`; await C.query(`savepoint ${s}`); try { await C.query('set local role tolatino_app'); const x = await C.query(t, p); await C.query('reset role'); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); await C.query('reset role'); throw e; } }); cola = r.catch(() => {}); return r; };
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; await C.query(`select set_config('tolatino.acceso', '', true), set_config('tolatino.acceso_firma', '', true)`); const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return qa(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: qa, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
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
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar que repone', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]);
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
      const fecha = (await PL.opcionesPlan(b, it)).dias[0].fechas[0], r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha, pm: PM, clave: id(), visto: { total: 14900 } }, E); if (!r.ok) throw new Error(r.msg.es); await require('../lib/plan-sin-meses.cjs')(q, r.numero);
      const num = r.numero;
      await q(`update operations set status = 'cancelled' where kind = 'appointment' and details->>'plan' = $1`, [num]);
      const c = { status: 'active', visit_months: meses, charge_day: DIA, next_visit_on: mas(9), paused_until: null, charges_ok: 0, fail_count: 0, ...x }, K = Object.keys(c);
      await q(`update plan_subscriptions s set ${K.map((k, i) => `${k} = $${i + 2}`).join(', ')} from operations o where o.id = s.operation_id and o.number = $1`, [num, ...K.map((k) => c[k])]);
      const sub = () => v1(`select s.id::text, s.operation_id::text as op, s.status as st, s.fail_count::int as fallos, s.next_visit_on::text as visita, s.next_charge_on::text as cobro, s.paused_until::text as hasta from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [num]);
      return { num, sub, fecha, pagos: async () => (await v1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'captured'`, [num])).n,
        vueltas: async (n) => { for (let i = 0; i < n; i++) await PL.barrerPlanes({ numero: num }); }, avisos: (tpl) => avisados.filter((a) => a.tpl === tpl),
        visita: (fecha, st = 'done', por = null) => q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, cancel_reason) values ($1, 'appointment', 'hzl', $2, $3, $4, ($5::date + time '10:00') at time zone 'America/New_York', $6::jsonb, 0, 0, 'app', gen_random_uuid(), true, $7)`,
          [`C-9${String(Date.now()).slice(-6)}${++n}`, b, yo, st, fecha, JSON.stringify({ k: 'plan', plan: num, rubro: 'hogar', svc: { es: 'Plan', en: 'Plan' } }), por]) };
    };
    const F = L('citas-flujo'), N = L('citas-negocio'), AY = L('ayuda-cita'), CC = L('cambio-cita');
    // La primera visita del plan, corrida a ahora (la franja ya empezó y nadie marcó «Llegué»): lo que el negocio ve cuando toca «No había nadie».
    const det = async (num) => (await v1(`select id::text, status as st, status_detail as sd, details as d, scheduled_at as at, (scheduled_at at time zone 'America/New_York')::date::text as ymd, cancel_reason as razon from operations where number = $1`, [num]));
    let cual = 0;
    // «No había nadie» pide 10 minutos desde la hora de la cita, y la visita de hoy no puede empezar antes de la medianoche: en los primeros 11 minutos del día se espera a que pasen.
    { const falta = (await v1(`select greatest(0, 660 - extract(epoch from now() at time zone c.timezone - (now() at time zone c.timezone)::date))::int as s from cities c where c.id = 'hzl'`)).s;
      if (falta) { console.log(`  (recién pasada la medianoche: espero ${falta} s)`); await new Promise((r) => setTimeout(r, falta * 1000)); } }
    const visita = async (x, cuando = `greatest(now() - interval '20 minutes', (now() at time zone (select timezone from cities where id = 'hzl'))::date::timestamp at time zone (select timezone from cities where id = 'hzl'))`, /* hoy, también pasada la medianoche */ extra = {}) => { const num = `C-8${String(Date.now()).slice(-5)}${String(++cual).padStart(2, '0')}`;
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', ${cuando}, 120, $4::jsonb, 0, 0, 'app', gen_random_uuid(), true)`,
        [num, b, yo, JSON.stringify({ k: 'plan', ...(x ? { plan: x.num } : {}), rubro: 'hogar', svc: { es: 'Plan', en: 'Plan' }, ...extra })]); return num; };
    // «Llegué» marcado a la hora de la cita, con la espera ya cumplida: antes de eso «No había nadie» no se acepta (0735).
    const llega = async (num) => { const o = await v1(`update operations set status_detail = 'in' where number = $1 and status = 'confirmed' and coalesce(status_detail, '') = '' returning id::text`, [num]); if (o) await q(`insert into operation_events (operation_id, kind, actor, at) select id, 'arrived', 'member', scheduled_at from operations where id = $1::bigint`, [o.id]); };
    const nadie = async (num) => { await llega(num); return F.citaPaso(b, num, 'nadie', DU); }, abre = async (p) => { avisados.length = 0; return p(); };
    const pinta = async (a) => { const t = await v1(`select title, body from notif_templates where key = $1`, [a.tpl]); if (!t) return { es: '¡sin plantilla!', en: '¡sin plantilla!' };
      const f = (l) => `${t.title[l]} · ${t.body[l]}`.replace(/\{(\w+)\}/g, (_, k) => { const y = a.v[k]; return y == null ? `{${k}}` : typeof y === 'object' ? y[l] : String(y); }); return { es: f('es'), en: f('en') }; };
    const limpio = (t) => [t.es, t.en].every((l) => !/[{}]| con :|with :| {2,}| [,.]|¡sin/.test(l));
    const alertas = async (op) => (await v1(`select count(*)::int as n from money_alerts where kind = 'plan_visit_lost' and subject_id = $1`, [`visita:${op}`])).n;
    const largo = (ymd) => ({ es: new Date(`${ymd}T12:00:00Z`).toLocaleDateString('es-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', ''), en: new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) });
    const lejos = { next_visit_on: mas(38), next_charge_on: mas(38) };

    console.log('0 · El aviso de «plan empezado»');
    { avisados.length = 0; const x = await plan(lejos), a = avisados.find((z) => z.tpl === 'plan_activo'), t = a && await pinta(a);
      ok(!!a && a.v.negocio === 'Hogar que repone' && limpio(t) && t.es.includes('con Hogar que repone'), 'dice con qué negocio', t ?? avisados); await x.sub(); }

    console.log('1 · «No había nadie», la primera del mes');
    const x = await plan({ ...lejos, charges_ok: 1 }), v1a = await visita(x), hoyV = (await det(v1a)).ymd; let rep;
    { const antes = await x.sub(), r = await abre(() => nadie(v1a)), o = await det(v1a); rep = o.d.repuesta; const w = rep && await det(rep), s = await x.sub();
      ok(r.ok && o.st === 'done' && o.sd === 'noshow', 'la visita se cierra como «no había nadie»', { r, o });
      ok(!!w && w.st === 'confirmed' && w.ymd === mas(7, hoyV) && w.d.repone === v1a && w.d.reponePor === 'nadie', 'nace la que la repone, una semana después, y dice a cuál', w);
      ok(s.cobro === antes.cobro && s.visita === antes.visita && (await x.pagos()) === 0, 'sin otro cobro y con el plan en la misma fecha', { antes, s });
      const a = avisados.filter((z) => z.u === yo), t = a[0] && await pinta(a[0]), f = largo(mas(7, hoyV));
      ok(a.length === 1 && a[0].tpl === 'plan_nadie_repone' && t.es.includes(f.es) && t.en.includes(f.en) && limpio(t), 'un aviso a la persona, con la fecha, en los dos idiomas', t ?? a);
      const p = await PL.planVista(yo, x.num); ok(p.proximas[0]?.cita === rep && p.proximas[0]?.fecha === w.ymd, '«Próxima visita» es la nueva', p.proximas);
      const K = (await PL.planesNegocio(b)).find((z) => z.numero === x.num); ok(K?.next === w.ymd, 'y en el panel del negocio, también', K);
    }
    console.log('2 · Lo mismo dos veces');
    { const o = await det(v1a), r = await D.tx((c) => PL.reponerVisita(c, o.id, 'nadie')), k = await v1(`select count(*)::int as n from operations where details->>'plan' = $1 and details->>'repone' = $2`, [x.num, v1a]);
      ok(r.repone === rep && r.dia === mas(7, hoyV) && k.n === 1, 'devuelve la que ya estaba y no nace otra', { r, k });
      const otra = await nadie(v1a); ok(!otra.ok, 'y el negocio no la marca otra vez', otra); }
    console.log('2 bis · HGR-62 · «Listo» de la visita de un plan');
    { const p = await plan(lejos), a = await visita(p); await llega(a); let r = await abre(() => F.citaPaso(b, a, 'listo', DU)), t = avisados[0] && await pinta(avisados[0]);
      ok(r.ok && avisados.length === 1 && avisados[0].tpl === 'cita_listo_plan' && limpio(t) && /la cubre tu plan/.test(t.es) && /your plan covers it/.test(t.en) && !/antes de|before/.test(t.es + t.en), 'el aviso dice que la cubre el plan, no «antes de pagar»', { r, t, avisados });
      const c = await visita(p); await llega(c); const e = (await v1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, answered_at) select id, city_id, 1, 'answered', 0, 0, 0, 0, now() from operations where number = $1 returning id::text, operation_id::text as op`, [c]));
      await q(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, line_total_cents, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, 'soon', '{"es":"Llave nueva","en":"New faucet"}', '{"es":"Gotea","en":"It drips"}', 5000, 0, 5000, true, 'ok', now())`, [e.id, e.op]);
      await q(`update operations set status_detail = 'work' where number = $1`, [c]); r = await abre(() => F.citaPaso(b, c, 'listo', DU)); ok(r.ok && avisados[0]?.tpl === 'cita_listo', 'con algo más aprobado, el aviso de siempre: eso sí se paga', { r, avisados });
      const s = await visita(null); await llega(s); r = await abre(() => F.citaPaso(b, s, 'listo', DU)); ok(r.ok && avisados[0]?.tpl === 'cita_listo', 'y una visita sin plan, también', { r, avisados });
      // 27 dic · Tampoco paga nada la que vuelve por garantía ni la gratis; una gratis con extras de pago, sí.
      const lista = async (det, cents = 0) => { const n = await visita(null); await q(`update operations set details = (details - 'plan') || $2::jsonb, total_cents = $3, subtotal_cents = $3 where number = $1`, [n, JSON.stringify(det), cents]); await llega(n); const x = await abre(() => F.citaPaso(b, n, 'listo', DU)); return { r: x, a: avisados[0], t: avisados[0] && await pinta(avisados[0]) }; };
      for (const det of [{ warr: 'H-0' }, { gratis: true }]) { const x = await lista(det); ok(x.r.ok && x.a?.tpl === 'cita_listo_gratis' && limpio(x.t) && /no le pagas nada/.test(x.t.es) && /you pay the business nothing/.test(x.t.en) && !/antes de|before/.test(x.t.es + x.t.en), `${Object.keys(det)[0]}: el aviso dice que no paga nada`, x); }
      const y = await lista({ gratis: true }, 4000); ok(y.r.ok && y.a?.tpl === 'cita_listo', 'con un total por pagar, el de siempre', y); }
    console.log('3 · La siguiente del mes');
    { const y = await visita(x), r = await abre(() => nadie(y)), o = await det(y), t = avisados[0] && await pinta(avisados[0]);
      ok(r.ok && o.d.cuenta === true && !o.d.repuesta, 'cuenta como hecha: no se repone', o.d);
      ok(avisados.length === 1 && avisados[0].tpl === 'plan_nadie_cuenta' && limpio(t), 'y el aviso lo dice', t ?? avisados);
      await q(`update operations set scheduled_at = now() - interval '20 minutes' where number = $1`, [rep]); await nadie(rep); const z = await det(rep);
      ok(z.d.cuenta === true && !z.d.repuesta, 'la que ya reponía a otra tampoco se repone, caiga en el mes que caiga', z.d);
      // Las de este mes pasan al anterior: el mes nuevo tiene la suya.
      const p2 = await plan(lejos), vieja = await visita(p2); await nadie(vieja); const vr = (await det(vieja)).d.repuesta;
      await q(`update operations set scheduled_at = scheduled_at - interval '40 days' where number = any($1)`, [[vieja, vr]]);
      const w = await visita(p2); await nadie(w); ok(!!(await det(w)).d.repuesta, 'al mes siguiente, la primera se repone otra vez', (await det(w)).d);
    }
    console.log('4 · La persona escoge la hora');
    { const p = await plan(lejos), a = await visita(p); await nadie(a); const o = await det((await det(a)).d.repuesta), dos = { dos: false, flota: false };
      ok(CC.noCambia(o.d, dos) === null, 'a la que repone le puede cambiar la hora');
      ok(CC.noCambia((await det(a)).d, dos) === 'plan', 'a la de siempre no: se salta desde el plan');
      // Si la mueve al día de la visita que toca, la que toca nace igual.
      await q(`update plan_subscriptions s set next_visit_on = $2::date from operations o where o.id = s.operation_id and o.number = $1`, [p.num, o.ymd]);
      await p.vueltas(1); const L4 = (await q(`select number, details ? 'repone' as rep from operations where details->>'plan' = $1 and status = 'confirmed' and (scheduled_at at time zone 'America/New_York')::date = $2::date`, [p.num, o.ymd])).rows;
      ok(L4.length === 2 && L4.filter((z) => !z.rep).length === 1, 'si cae el mismo día que la visita que toca, la que toca nace igual', L4);
    }
    console.log('5 · Cancela el negocio');
    { const p = await plan({ ...lejos, charges_ok: 1 }), f0 = p.fecha, a = await visita(p, `('${f0}'::date + time '10:00') at time zone 'America/New_York'`), dia = (await det(a)).ymd, r = await abre(() => N.cancelarCitaNegocio(b, a, 'Se nos dañó la camioneta', DU, true)), o = await det(a), w = o.d.repuesta && await det(o.d.repuesta);
      ok(r.ok && o.st === 'cancelled' && !!w && w.ymd === mas(7, dia), 'se cancela y nace la que la repone', { r, o: o.d });
      const u = avisados.filter((z) => z.u === yo), t = u[0] && await pinta(u[0]);
      ok(u.length === 1 && u[0].tpl === 'plan_cx_repone' && t.es.includes(largo(w.ymd).es) && t.en.includes(largo(w.ymd).en) && limpio(t), 'un aviso, con la fecha de la nueva', t ?? u);
      await q(`update plan_subscriptions s set next_visit_on = $2::date from operations o where o.id = s.operation_id and o.number = $1`, [p.num, dia]);
      const V = await PL.planVista(yo, p.num); ok(V.proximas[0]?.cita === o.d.repuesta && !V.proximas.some((z) => z.fecha === dia), '«Próxima visita» es la nueva y la cancelada no sale', V.proximas);
      // La gratis del mes no se gasta cuando falla el negocio.
      const z = await visita(p); await nadie(z); ok(!!(await det(z)).d.repuesta, 'y no gasta la reposición del mes', (await det(z)).d);
    }
    console.log('6 · No se puede reponer');
    { const p = await plan({ ...lejos, status: 'paused', paused_until: mas(30) }), a = await visita(p, `now() + interval '3 days'`), r = await abre(() => N.cancelarCitaNegocio(b, a, 'No hay personal', DU, true)), o = await det(a), t = avisados.find((z) => z.u === yo), tx1 = t && await pinta(t);
      ok(r.ok && !o.d.repuesta && t?.tpl === 'plan_cx_sin' && limpio(tx1), 'con el plan en pausa no nace otra y la persona lo sabe', tx1 ?? avisados);
      ok((await alertas(o.id)) === 1, 'el equipo de dinero tiene su alerta'); await D.tx((c) => PL.reponerVisita(c, o.id, 'negocio')); ok((await alertas(o.id)) === 1, 'una sola, aunque se intente otra vez');
      const c = await visita(p); await abre(() => nadie(c)); ok(avisados.some((z) => z.tpl === 'plan_nadie_sin') && (await alertas((await det(c)).id)) === 1, '«no había nadie» sin poder reponer: igual', avisados.map((z) => z.tpl)); }
    console.log('7 · «Sí estaba»');
    { const p = await plan(lejos), a = await visita(p); await nadie(a); const c = await visita(p); await nadie(c);
      const V = await AY.ayudaDeCita(yo, c), VR = await AY.ayudaDeCita(yo, a);
      ok(V.puede && V.plan?.nadie === true && V.plan.repuesta === false && VR.puede && VR.plan.repuesta === true, 'la ayuda está abierta en las dos', { V: V.plan, VR: VR.plan, m: V.motivo });
      const base = { reason: 'otro', body: 'Sí estaba en casa y nadie tocó ni llamó.' }, dv = await AY.pedirAyudaCita(yo, c, { ...base, wants: 'rev' });
      ok(!dv.ok && /tu plan/.test(dv.msg.es), 'no ofrece devolver un cobro que esta visita no tiene', dv);
      const pide = await AY.pedirAyudaCita(yo, c, { ...base, reason: 'nollego', wants: 'corr' }); ok(pide.ok, 'pide que vuelvan, con su motivo «Sí estaba en casa»', pide);
      const pn = await AY.ayudaCitaPanel(b, c);
      ok(pn?.reason === 'nollego' && pn.plan?.repuesta === false, 'el negocio ve ese motivo y que la visita la paga el plan', { r: pn?.reason, plan: pn?.plan });
      const cx = await visita(p); await N.cancelarCitaNegocio(b, cx, 'Camioneta rota', DU, true); const mal = await AY.pedirAyudaCita(yo, cx, { ...base, reason: 'nollego', wants: 'avis' });
      ok(!mal.ok, '«Sí estaba en casa» no cabe en una que canceló el negocio', mal);
      const r = await AY.responderAyudaCita(b, c, { decision: 'ok', texto: 'Volvemos sin cargo.', clave: id() }, DU, true), o = await det(c);
      ok(r.ok && !!o.d.repuesta && /repone/.test(r.mensaje?.es ?? '') && /makes it up/.test(r.mensaje?.en ?? ''), 'el negocio acepta y nace la visita', { r, d: o.d });
      const vieja = await visita(p); await nadie(vieja); await q(`update operations set done_at = now() - interval '8 days', updated_at = now() - interval '8 days' where number = $1`, [vieja]);
      const t = await AY.ayudaDeCita(yo, vieja); ok(!t.puede && t.motivo === 'tarde', 'a los 8 días ya no', { p: t.puede, m: t.motivo }); }
    console.log('8 · Sin plan');
    { const a = await visita(null); await abre(() => nadie(a)); const o = await det(a); ok(o.sd === 'noshow' && !o.d.repuesta && !o.d.cuenta && avisados.some((z) => z.tpl === 'cita_nadie'), 'una visita suelta sigue igual', avisados.map((z) => z.tpl)); }
    const cobrado = async (p, dia) => { const pi = `pi_sim_${id()}`; await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
        select o.id, $2, $3, 'hzl', 'plan', 'card', $4, 14900, 0, 'captured', ($5::date + time '12:00') at time zone 'America/New_York' from operations o where o.number = $1`, [p.num, yo, b, pi, dia]); };
    const repDe = async (p, cuando) => { const a = await visita(p, cuando); await N.cancelarCitaNegocio(b, a, 'Camioneta rota', DU, true); return (await det(a)).d.repuesta; };
    console.log('18 · «Cancelar» una visita ya pagada (KG)');
    { const CF = F, dentro = `now() + interval '2 days'`, hoyDe = async (v) => (await det(v)).ymd;
      const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p, dentro); await cobrado(p, await hoyDe(a));
      const r = await CF.citaCliente(yo, a, 'cancelar', undefined, 'user', 0); ok(!r.ok && /Ya la pagaste/.test(r.msg.es) && /already paid/.test(r.msg.en) && (await det(a)).st === 'confirmed', 'la pagada sigue en pie y dice por qué', r);
      const p2 = await plan({ ...lejos }), b2 = await visita(p2, dentro), r2 = await CF.citaCliente(yo, b2, 'cancelar', undefined, 'user', 0); ok(r2.ok && (await det(b2)).st === 'cancelled', 'la de un mes sin cobrar se cancela como siempre', r2);
      const p3 = await plan({ ...lejos, charges_ok: 1 }), c3 = await visita(p3, dentro); await cobrado(p3, mas(-40)); const r3 = await CF.citaCliente(yo, c3, 'cancelar', undefined, 'user', 0); ok(r3.ok, 'el cobro de otro mes no la paga', r3);
      const p4 = await plan({ ...lejos, charges_ok: 1 }), d4 = await visita(p4, dentro); await cobrado(p4, await hoyDe(d4)); await q(`update payments set status = 'refunded', refunded_cents = amount_cents where operation_id = (select id from operations where number = $1)`, [p4.num]);
      const r4 = await CF.citaCliente(yo, d4, 'cancelar', undefined, 'user', 0); ok(r4.ok, 'si ese cobro se devolvió entero, sí se cancela', r4);
      const p5 = await plan({ ...lejos, charges_ok: 1 }), v5 = await visita(p5); await cobrado(p5, hoy); await N.cancelarCitaNegocio(b, v5, 'Camioneta rota', DU, true); const rp5 = (await det(v5)).d.repuesta, r5 = await CF.citaCliente(yo, rp5, 'cancelar', undefined, 'user', 0);
      ok(!r5.ok && (await det(rp5)).st === 'confirmed', 'la que repone a una pagada, igual', r5);
      const s1 = await PL.planCliente(yo, p.num, 'cancelar'), v1a = await PL.planVista(yo, p.num); ok(s1.ok && (await det(a)).st === 'confirmed' && v1a.proximas.some((z) => z.cita === a), 'cancelar el plan deja en pie la pagada, y el plan la enseña', { s1, p: v1a.proximas });
      const p6 = await plan({ ...lejos }), v6 = await visita(p6, dentro), s6 = await PL.planCliente(yo, p6.num, 'cancelar'); ok(s6.ok && (await det(v6)).st === 'cancelled', 'y quita la que no se pagó', s6);
    }
    console.log('19 · HOG-6: lo pagado = una visita en pie o una alerta, en todos los órdenes de los botones');
    { const mesDe = (ymd, k) => { const d = new Date(`${ymd}T12:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1)).toISOString().slice(0, 7); };
      // Con el mes cobrado: su visita, mañana o pasado del mismo mes (el día 1 del mes de la visita ya se cobró).
      const caso = async () => { const v = mas(2), p = await plan({ next_visit_on: v, next_charge_on: `${mesDe(v, 1)}-05`, charge_day: 5, charges_ok: 1 }), cita = await visita(p, `('${v}'::date + time '10:00') at time zone 'America/New_York'`); await cobrado(p, `${v.slice(0, 7)}-01`); return { ...p, cita, v }; };
      const viva = async (x) => (await det(x.cita)).st === 'confirmed', aCola = async (x) => (await alertas((await det(x.cita)).id)) === 1, cubierto = async (x) => (await viva(x)) || (await aCola(x));
      const ordenes = [['saltar'], ['pausar'], ['cancelar'], ['saltar', 'cancelar'], ['pausar', 'cancelar'], ['pausar', 'reanudar'], ['pausar', 'reanudar', 'cancelar'], ['saltar', 'saltar', 'cancelar'], ['saltar', 'pausar', 'cancelar'], ['saltar', 'pausar', 'reanudar', 'cancelar'], ['pausar', 'reanudar', 'saltar', 'cancelar']];
      for (const O of ordenes) { const x = await caso(), R = []; for (const que of O) { const r = await PL.planCliente(yo, x.num, que); R.push(r.ok && (await viva(x))); }
        ok(R.every(Boolean) && (await x.pagos()) === 1, `${O.join(' → ')}: la pagada sigue en pie y no se cobra nada más`, { O, R }); }
      { const x = await caso(), r = await PL.planCliente(yo, x.num, 'saltar'), s = await x.sub(), V = (await PL.planVista(yo, x.num)).proximas;
        ok(r.ok && s.visita.slice(0, 7) === mesDe(x.v, 2) && s.cobro === `${mesDe(x.v, 2)}-05` && /ya está pagada y sigue en pie/.test(r.dicho?.es ?? '') && /still stands/.test(r.dicho?.en ?? ''), 'saltar vale desde el mes siguiente, con su cobro, y lo dice con las fechas', { r, s });
        ok(V[0].cita === x.cita && V[1].fecha === s.visita, 'el plan enseña la pagada y después la del mes en que sigue', V); }
      { avisados.length = 0; const x = await caso(), r = await PL.planCliente(yo, x.num, 'pausar'), s = await x.sub(), w = await PL.planVista(yo, x.num), t = avisados.find((z) => z.u === yo && z.tpl === 'plan_pausa_pagada');
        ok(r.ok && s.st === 'paused' && w.vuelve === s.visita && s.visita.slice(0, 7) === mesDe(x.v, 2) && w.proximas[0].cita === x.cita && !!t && limpio(await pinta(t)), 'pausar igual: «Vuelve el» es la visita con la que de verdad sigue', { r, s, w: [w.vuelve, w.proximas], a: avisados.map((z) => z.tpl) });
        const rr = await PL.planCliente(yo, x.num, 'reanudar'), s2 = await x.sub(); ok(rr.ok && s2.visita.slice(0, 7) === mesDe(x.v, 1) && s2.cobro === s2.visita, 'al reanudar sigue el mes siguiente a la pagada, y ese mes se cobra con su visita', s2); }
      { const v = mas(2), y = await plan({ next_visit_on: v, next_charge_on: v, charge_day: 5 }), c = await visita(y, `('${v}'::date + time '10:00') at time zone 'America/New_York'`), r = await PL.planCliente(yo, y.num, 'pausar'), s = await y.sub(), w = await PL.planVista(yo, y.num);
        ok(r.ok && !r.dicho && (await det(c)).st === 'cancelled' && w.vuelve === s.visita && w.proximas[0].fecha === s.visita && !w.proximas.some((z) => z.fecha === v), 'sin pagar se quita, y el plan enseña la fecha en que vuelve, no la que se quitó (HOG-7)', { r, s, w: [w.vuelve, w.proximas] }); }
      const saltada = async (x) => { await q(`update operations set status = 'cancelled', cancel_reason = 'plan', cancelled_by = 'user', cancelled_at = now() where number = $1`, [x.cita]); await q(`update plan_subscriptions s set next_visit_on = $2::date, next_charge_on = $3::date from operations o where o.id = s.operation_id and o.number = $1`, [x.num, `${mesDe(x.v, 1)}-20`, `${mesDe(x.v, 2)}-05`]); }; // como la dejaba «Saltar» antes
      { const x = await caso(); await saltada(x);
        const r = await PL.planCliente(yo, x.num, 'cancelar'); ok(r.ok && (await aCola(x)) && (await cubierto(x)), 'quien ya la había perdido: al cancelar, una alerta para el equipo de dinero', r);
        const y = await caso(); await saltada(y); await visita(y, `now() - interval '1 day'`); await q(`update operations set status = 'done', done_at = now() where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed'`, [y.num]);
        await PL.planCliente(yo, y.num, 'cancelar'); ok(!(await aCola(y)), 'si ese dinero ya se dio en otra visita, no hay alerta'); } }
    console.log('10 · Cancelar, saltar o pausar con una que repone');
    for (const que of ['cancelar', 'pausar', 'saltar']) {
      const p = await plan({ ...lejos, charges_ok: 1 }); await cobrado(p, hoy); const rp = await repDe(p, `now() + interval '3 days'`), r = await PL.planCliente(yo, p.num, que);
      ok(r.ok && !!rp && (await det(rp)).st === 'confirmed', `«${que}»: la que repone a una visita ya pagada sigue en pie`, { r, rp: rp && (await det(rp)).st });
      if (que === 'cancelar') { const V = (await PL.planVista(yo, p.num)).proximas; ok(V.length === 1 && V[0].cita === rp && V[0].repone === true, 'y el plan cancelado la enseña', V); }
      const p2 = await plan({ next_visit_on: mas(9), next_charge_on: mas(9) }), rn = await repDe(p2, `('${mas(9)}'::date + time '10:00') at time zone 'America/New_York'`), r2 = await PL.planCliente(yo, p2.num, que);
      ok(r2.ok && !!rn && (await det(rn)).st === 'cancelled' && (await p2.pagos()) === 0, `«${que}»: la de un mes que no se cobró se quita`, { r2, st: rn && (await det(rn)).st });
    }
    { const p = await plan({ next_visit_on: hoy, next_charge_on: hoy }), rp = await repDe(p, `now() + interval '2 hours'`), v = [P.cobrarFuera, P.cobrarDirecto];
      P.cobrarFuera = P.cobrarDirecto = async () => ({ ok: false, codigo: 'rechazada', mensaje: { es: 'no', en: 'no' } });
      for (let i = 0; i < 3; i++) { await p.vueltas(1); await q(`update plan_subscriptions s set retry_on = null from operations o where o.id = s.operation_id and o.number = $1`, [p.num]); }
      [P.cobrarFuera, P.cobrarDirecto] = v; const s = await p.sub();
      ok(s.st === 'paused' && !!rp && (await det(rp)).st === 'cancelled', 'tres «no» del banco: la que reponía a una sin pagar se quita con la pausa', { s, st: rp && (await det(rp)).st }); }
    console.log('11 · Nadie la marcó');
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p); await q(`update operations set status = 'expired', status_detail = 'sinmarcar', updated_at = now() where number = $1`, [a]);
      const V = await AY.ayudaDeCita(yo, a); ok(V.puede === true, 'la ayuda está abierta', { p: V.puede, m: V.motivo }); }
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p, `now() - interval '4 days'`), b = await visita(p, `now() - interval '4 days'`); await q(`update operations set details = details - 'plan' where number = $1`, [b]);
      // Primero se pregunta a los dos; se cierra cuando pasa la fecha que se les dijo sin que nadie conteste (cita-silencio).
      // De noche no se pregunta (cita-silencio, 7): mientras se pregunta, en su ciudad es mediodía. Todo se deshace al final.
      const zona = (await v1(`select timezone as t from cities where id = 'hzl'`)).t, u = new Date().getUTCHours() - 12; await q(`update cities set timezone = $1 where id = 'hzl'`, [`Etc/GMT${u < 0 ? u : `+${u}`}`]);
      for (const n of [a, b]) await F.vencerCitas({ numero: n }); await q(`update cities set timezone = $1 where id = 'hzl'`, [zona]); const pre = await det(a); ok(pre.st === 'confirmed' && !pre.d.repuesta && !!pre.d.sm?.p1, 'primero se pregunta: ni se cierra ni se repone todavía', pre.d);
      await q(`update operations set details = jsonb_set(details, '{sm}', details->'sm' || jsonb_build_object('p2', now() - interval '1 day', 'hasta', now() - interval '1 minute')) where number = any($1)`, [[a, b]]);
      await abre(async () => { for (const n of [a, a, b]) await F.vencerCitas({ numero: n }); });
      const o = await det(a), t = avisados.filter((z) => z.u === yo && z.tpl === 'plan_repone'), ob = await det(b);
      ok(o.st === 'expired' && !!o.d.repuesta && t.length === 1 && limpio(await pinta(t[0])), 'nadie la marcó: se cierra sola, nace una de repuesto y la persona recibe la fecha, una sola vez', { o, a: avisados.map((z) => z.tpl) });
      ok(ob.st === 'expired' && !ob.d.repuesta, 'control: la que no es de un plan se cierra sin repuesta', ob); }
    console.log('12 · «No llegó»');
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p, `now() - interval '1 day'`), r = await abre(() => F.citaCliente(yo, a, 'nollego')), o = await det(a), t = avisados.find((z) => z.u === yo && z.tpl === 'plan_repone'), tt = t && await pinta(t);
      ok(r.ok && !!o.d.repuesta && !!t && limpio(tt) && tt.es.includes(largo((await det(o.d.repuesta)).ymd).es), 'el aviso dice la fecha de la nueva', tt ?? { r, a: avisados.map((z) => z.tpl) });
      const p2 = await plan({ ...lejos, status: 'paused', paused_until: mas(30) }), c = await visita(p2, `now() - interval '1 day'`); await abre(() => F.citaCliente(yo, c, 'nollego'));
      const t2 = avisados.find((z) => z.u === yo && z.tpl === 'plan_sin_fecha'); ok(!!t2 && limpio(await pinta(t2)) && (await alertas((await det(c)).id)) === 1, 'con el plan en pausa: la persona lo sabe y el equipo tiene su alerta', avisados.map((z) => z.tpl)); }
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p, `now() + interval '3 hours'`); await q(`update operations set details = details || '{"lic_vencida": "2026-12-24T00:00:00Z"}' where number = $1`, [a]);
      const r = await abre(() => F.citaCliente(yo, a, 'cancelar', undefined, 'user', 0)), o = await det(a); ok(r.ok && o.st === 'cancelled' && !!o.d.repuesta && (await det(o.d.repuesta)).st === 'confirmed' && avisados.some((z) => z.u === yo && z.tpl === 'plan_repone'), 'venció la licencia del negocio: cancelar no cuesta y la visita del plan se repone, con su aviso', { r, o }); }
    console.log('18 · «No ha llegado nadie» tras «Llegué» (31 dic)');
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p); await llega(a); const pide = await AY.pedirAyudaCita(yo, a, { reason: 'noatendio', body: '', wants: 'rev' }); ok(pide.ok, 'la persona lo dice', pide);
      const vista = (await v1(`select extract(epoch from h.updated_at)::text as v from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [a])).v, r = await abre(() => AY.responderAyudaCita(b, a, { decision: 'ok', texto: 'Tienes razón, disculpa.', clave: id(), visto: vista }, DU, true)), o = await det(a), nueva = o.d.repuesta && (await det(o.d.repuesta));
      ok(r.ok && o.st === 'cancelled' && o.razon === 'nadie_vino' && nueva?.st === 'confirmed' && (await v1(`select count(*)::int as n from operations where details->>'repone' = $1`, [a])).n === 1, 'el negocio lo acepta: se cancela y nace una sola de repuesto', { r, o });
      const t = avisados.filter((z) => z.u === yo && z.tpl === 'plan_repone'), tt = t[0] && await pinta(t[0]), v = avisados.find((z) => z.u === yo && z.tpl === 'cita_nadie_vino'); ok(t.length === 1 && limpio(tt) && tt.es.includes(largo(nueva.ymd).es) && !!v && limpio(await pinta(v)), 'la persona recibe la fecha nueva, una vez', { tt, v });
      ok((await v1(`select count(*)::int as n from refund_dues d join operations o on o.id = d.operation_id where o.number = $1 and d.status <> 'done'`, [a])).n === 0, 'sin depósito propio no queda nada por devolver');
      const lista = /REPONEN_SQL = "(\([^"]*\))"/.exec(require('fs').readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/cita-razones.ts'), 'utf8'))[1]; ok((await v1(`select pg_get_functiondef('plan_meses_calcular'::regproc) as f`)).f.includes(`o.cancel_reason in ${lista}`), 'la cuenta de los meses usa las mismas razones que la app'); }
    console.log('13 · La que repone es del mes de la original');
    for (const rep13 of [true, false]) { const c0 = mas(-40), dd = Math.min(28, Number(c0.slice(8))), p = await plan({ next_visit_on: mas(20), next_charge_on: `${c0.slice(0, 8)}${String(dd).padStart(2, '0')}`, charge_day: dd, charges_ok: 1 });
      await p.visita(mas(-30)); if (rep13) await q(`update operations set details = details || jsonb_build_object('repone', 'C-1', 'reponeDe', $2::text) where kind = 'appointment' and details->>'plan' = $1 and status = 'done'`, [p.num, mas(-50)]);
      await p.vueltas(1); const k = await p.pagos(); ok(k === (rep13 ? 0 : 1), rep13 ? 'un mes parado cuya única visita repone a otra del anterior no se cobra' : 'control: con su propia visita, sí se cobra', { k, s: await p.sub() }); }
    console.log('14 · El equipo pone la visita desde Colas');
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p); await nadie(a); const c = await visita(p); await nadie(c);
      const pide = await AY.pedirAyudaCita(yo, c, { reason: 'otro', body: 'Sí estaba en casa y nadie tocó.', wants: 'corr' }), K = await persona('Karla'), h = await v1(`update help_requests h set status = 'escalated', escalated_by = 'user' from operations o where o.id = h.operation_id and o.number = $1 returning h.id::text`, [c]);
      await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, 'hzl', 'normal') on conflict do nothing`, [h.id, b]);
      const caso = (await v1(`select id::text from queue_items where queue = 'sop' and subject_id = $1`, [h.id])).id, aud = [], vio = async () => (await v1(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [caso])).v; // S-141 · la versión que enseñó la pantalla
      const ACO = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...STUBS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin-colas.ts': { exigirCola: async () => null, colasVisibles: () => ['sop'] },
        'apps/web/lib/admin.ts': { staff: async () => ({ id: K, cities: [], roles: ['admin'], puede: () => true }), auditar: async (_c, x) => { aud.push(x); } } }, REF);
      avisados.length = 0; const r = await ACO.reponerSop(caso, 'Revisamos tu visita: te ponemos otra sin costo.', await vio()), o = await det(c);
      ok(pide.ok && r.ok && !!o.d.repuesta && (await v1(`select status from help_requests where id = $1::bigint`, [h.id])).status === 'resolved', 'nace la visita y el caso queda resuelto', { pide, r, d: o.d });
      ok(aud.length === 1 && aud[0].action === 'soporte.reponer' && avisados.some((z) => z.u === yo && z.tpl === 'plan_repone'), 'queda en la auditoría y la persona recibe la fecha', { aud, a: avisados.map((z) => z.tpl) });
      const r2 = await ACO.reponerSop(caso, 'Otra vez.', await vio()); ok(!r2.ok, 'una sola vez', r2); }
    console.log('16 · El banco dice que no, y después sí');
    { const p = await plan({ next_visit_on: hoy, next_charge_on: hoy }), a = await visita(p); await nadie(a); const r1 = (await det(a)).d.repuesta, dia1 = (await det(r1)).ymd, v = [P.cobrarFuera, P.cobrarDirecto];
      P.cobrarFuera = P.cobrarDirecto = async () => ({ ok: false, codigo: 'rechazada', mensaje: { es: 'no', en: 'no' } });
      for (let i = 0; i < 3; i++) { await p.vueltas(1); await q(`update plan_subscriptions s set retry_on = null from operations o where o.id = s.operation_id and o.number = $1`, [p.num]); }
      [P.cobrarFuera, P.cobrarDirecto] = v; const o1 = await det(a), V = await AY.ayudaDeCita(yo, a), pv = await PL.planVista(yo, p.num);
      ok((await p.sub()).st === 'paused' && (await det(r1)).st === 'cancelled' && !o1.d.repuesta && o1.d.repuestaQuitada === r1 && V.plan?.repuesta === false, 'la pausa quita la repuesta y la original deja de prometerla', { d: o1.d, V: V.plan });
      ok(pv.visitas === 0, 'y no cuenta como una visita hecha', pv.visitas);
      const PM2 = await tarjeta(yo); avisados.length = 0; const t = await PL.planCliente(yo, p.num, 'tarjeta', PM2); await p.vueltas(2);
      const o2 = await det(a), r2 = o2.d.repuesta && await det(o2.d.repuesta), k = await v1(`select count(*)::int as n from operations where details->>'plan' = $1 and details->>'repone' = $2 and status = 'confirmed'`, [p.num, a]);
      ok(t.ok && (await p.pagos()) === 1 && k.n === 1 && r2?.st === 'confirmed' && r2.ymd === dia1 && !o2.d.repuestaQuitada, 'con la tarjeta nueva: un cobro y la visita vuelve, una sola', { t, pagos: await p.pagos(), k, r2, d: o2.d });
      ok(o2.d.repuestaPor === 'nadie' && avisados.filter((z) => z.u === yo && z.tpl === 'plan_repone').length === 1, 'sigue siendo la gratis del mes y la persona recibe la fecha una vez', avisados.map((z) => z.tpl)); }
    { const p = await plan({ next_visit_on: hoy, next_charge_on: hoy }), a = await visita(p); await q(`update plan_subscriptions s set next_charge_on = $2::date from operations o where o.id = s.operation_id and o.number = $1`, [p.num, mas(3)]); await nadie(a); await PL.planCliente(yo, p.num, 'saltar'); const s0 = await det(a);
      await cobrado(p, hoy); await p.vueltas(2); // un cobro de ese mes que llega después: ni así vuelve la que quitó la persona
      const o = await det(a); ok(!!s0.d.repuestaQuitada && !o.d.repuesta && o.d.repuestaVuelve === false, 'la que quitó la persona al saltar no vuelve', { s0: s0.d, d: o.d }); }
    console.log('17 · El mes de la gratis es el de la original');
    { const p = await plan({ ...lejos, charges_ok: 1 }), a = await visita(p); await N.cancelarCitaNegocio(b, await visita(p, `now() + interval '2 days'`), 'Camioneta rota', DU, true); await nadie(a); const ra = (await det(a)).d.repuesta;
      // La de este mes que reponía a una del mes pasado ya gastó la del mes pasado, no la de este.
      await q(`update operations set details = details || jsonb_build_object('reponeDe', $2::text, 'repone', 'C-1') where number = $1`, [a, mas(-40)]); const c = await visita(p); await nadie(c);
      ok(!!ra && !!(await det(c)).d.repuesta && !(await det(c)).d.cuenta, 'la propia de este mes se repone', (await det(c)).d); }
    console.log('15 · Se cancela con el negocio ido');
    const deAntes = await plan({ ...lejos, charges_ok: 2 }); await cobrado(deAntes, hoy); await q(`update payments set seq = 2 where operation_id = (select id from operations where number = $1)`, [deAntes.num]); await cobrado(deAntes, mas(-35)); const vAntes = await visita(deAntes); await nadie(vAntes); const rAntes = (await det(vAntes)).d.repuesta;
    await q(`update operations set details = details || jsonb_build_object('reponeDe', $2::text) where number = $1`, [rAntes, mas(-34)]); await q(`update operations set scheduled_at = scheduled_at - interval '34 days' where number = $1`, [vAntes]);
    const saltados = []; for (const que of ['saltar', 'pausar']) { const v = mas(2), p = await plan({ next_visit_on: v, next_charge_on: mas(30), charge_day: DIA, charges_ok: 1 }), a = await visita(p, `('${v}'::date + time '10:00') at time zone 'America/New_York'`); await cobrado(p, `${v.slice(0, 7)}-01`); const r = await PL.planCliente(yo, p.num, que); saltados.push({ p, a, que, ok: r.ok }); }
    { const p = await plan({ ...lejos, charges_ok: 1 }); await cobrado(p, hoy); const a = await visita(p); await nadie(a); const rp = (await det(a)).d.repuesta;
      await q(`update businesses set status = 'closed' where id = $1`, [b]); const ido = (await v1(`select negocio_se_fue($1) as x`, [b])).x, r = await PL.planCliente(yo, p.num, 'cancelar');
      const dv = (await v1(`select coalesce(sum(rf.amount_cents), 0)::int as n from refunds rf join payments y on y.id = rf.payment_id join operations o on o.id = y.operation_id where o.number = $1`, [p.num])).n;
      ok(ido && r.ok && dv === 14900 && (await det(rp)).st === 'cancelled', '«no había nadie» repuesto y nunca dado: vuelve el mes entero y la nueva se quita', { ido, r, dv, st: (await det(rp)).st });
      const r2 = await PL.planCliente(yo, deAntes.num, 'cancelar'), d2 = (await v1(`select coalesce(sum(rf.amount_cents), 0)::int as n from refunds rf join payments y on y.id = rf.payment_id join operations o on o.id = y.operation_id where o.number = $1`, [deAntes.num])).n;
      ok(r2.ok && d2 === 14900 && (await alertas((await det(rAntes)).id)) === 1, 'la que reponía a una de un mes anterior: vuelve el último mes y el equipo tiene la alerta de la otra', { r2, d2, a: await alertas((await det(rAntes)).id) });
      const dos = / Los otros \$149 los estamos revisando y te avisamos\.$/, dosEn = / We are reviewing the other \$149 and will let you know\.$/, av = avisados.filter((z) => z.u === yo && z.tpl === 'plan_cancelado_dev').pop()?.v.dinero;
      ok(r2.dinero?.es.replace(dos, '') === r.dinero?.es && dos.test(r2.dinero.es) && dosEn.test(r2.dinero.en), 'el resultado dice cómo quedó la devolución y lo que se revisa, y solo si hay de los dos', { r2: r2.dinero, r: r.dinero });
      ok(dos.test(av?.es) && dosEn.test(av?.en), 'y el aviso también', av);
      for (const x of saltados) { const r3 = await PL.planCliente(yo, x.p.num, 'cancelar'), d3 = (await v1(`select coalesce(sum(rf.amount_cents), 0)::int as n from refunds rf join payments y on y.id = rf.payment_id join operations o on o.id = y.operation_id where o.number = $1`, [x.p.num])).n;
        ok(x.ok && r3.ok && d3 === 14900 && (await det(x.a)).st === 'cancelled', `«${x.que}» con la próxima pagada, el negocio se va y cancela: vuelve el mes entero`, { x, r3, d3, st: (await det(x.a)).st }); } }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
