// 23 dic (Citas · salidas, B4) · Lo que comparten las pruebas de las salidas de una cita (cita-negocio-salidas y cita-salidas-cierre): negocios propios de cada categoría con su equipo (por SQL, abiertos
// todo el día, con su cuenta de cobro del simulador), personas que entran de verdad con su código, citas con su depósito en el libro y en el simulador, y las acciones reales del servidor.
const ENT = require('./entorno.cjs');
const fs = require('fs');
const { telLibre, sql } = require('./negocio-nuevo.cjs');
const B = ENT.B, TZ = 'America/New_York', TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const RUN = Date.now().toString(36), negocios = [], citas = [];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const idDe = (nombre, archivo) => {
  const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
const msg = (r) => r?.msg?.es ?? r?.mensaje?.es ?? r?.mensaje ?? JSON.stringify(r);
const bien = (r, m) => { if (r?.ok !== true) throw new Error(`${m}: ${JSON.stringify(r)}`); return r; };
const malo = (r, re, m) => ok(r?.ok === false && re.test(msg(r)), `${m} («${msg(r)}»)`);
const primero = (x) => x.split('\n')[0];

/* Una persona con su cuenta, dentro de la app. */
async function persona(br, nombre) {
  const tel = telLibre(), id = primero(sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${nombre}', 'Prueba', 'hzl', true) returning id`));
  const p = await (await br.newContext(TEL)).newPage(); await entrar(p, tel); return { p, id, tel };
}
/* Un negocio activo de esa categoría, con su dueña, abierto todos los días de 0:00 a 23:59. chair: renta sillas. */
function negocio(cat, clave, duena, o = {}) {
  const id = `cn-${clave}-${RUN}`;
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, svc_model, address) values ('${id}', 'hzl', '${cat}', 'Negocio ${clave} CN', 'active', '{svc,citas}', '${duena.id}', '${o.chair ? 'chair' : 'emp'}', '412 N Wyoming St')`);
  sql(`insert into business_hours (business_id, module, weekday, open, ranges) select '${id}', '', d, true, '[["00:00","23:59"]]'::jsonb from generate_series(0, 6) d`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ('${id}', 'acct_sim_${id}', 'enabled', true, true, '[]'::jsonb, '7788', true) on conflict (business_id) do nothing`);
  negocios.push(id);
  const dueno = miembro(id, 'Dora Peña', { uid: duena.id, kind: 'owner', acc: 'all' });
  return { id, dueno, p: duena.p };
}
const miembro = (n, nombre, o = {}) => primero(sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status, takes_bookings, chair_seat, same_as_business_hours, weekly_schedule) values ('${n}', ${o.uid ? `'${o.uid}'` : 'null'}, '${o.kind ?? 'staff'}', '${nombre}', array['${o.acc ?? 'svc'}'], 'active', ${o.recibe !== false}, ${o.silla ?? 'null'}, ${!o.wk}, ${o.wk ? `'${JSON.stringify(o.wk)}'::jsonb` : 'null'}) returning id`));
const servicio = (n, k, cents) => primero(sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, sell, svc_attrs) values ('${n}', 'svc', '{"es":"Servicio CN","en":"Service CN"}', ${cents}, ${k ? `'${k}'` : 'null'}, 60, true, '{}'::jsonb) returning id`));
const hace = (item, ...quienes) => quienes.forEach((m) => sql(`insert into staff_services (item_id, member_id) values (${item}, '${m}')`));

/* n: el negocio · rubro: '' (Belleza), auto, hogar, salud, pro · at: minutos desde ahora, o { d, h } = dentro de d días a las h:00 en Hazleton. */
const M0 = (at) => `(extract(hour from (${at}) at time zone '${TZ}') * 60 + extract(minute from (${at}) at time zone '${TZ}'))::int`;
/* 25 dic · Los minutos para una cita de dentro de `min` que no cruce la medianoche: ningún horario cubre dos días y, de 10 a 11 PM, pasarla a otro contesta «no está libre». Si cruza, empieza justo
   para acabar a las 11:59 PM y, si ya no cabe, a las 12:01 AM: nunca a más de min + dur. */
const sinCruzar = (min, dur = 60) => { const quedan = 1440 - Number(sql(`select ${M0('now()')}`)); return quedan <= min || quedan > min + dur ? min : quedan > dur + 6 ? quedan - dur - 1 : quedan + 1; };
function cita(n, cli, rubro, at, o = {}) {
  const num = 'C-' + sql(`select nextval('operations_appt_seq')`), nom = { es: 'Servicio CN', en: 'Service CN' };
  const cuando = typeof at === 'number' ? `date_trunc('minute', now()) + interval '${at} minutes'` : `(((now() at time zone '${TZ}')::date + ${at.d} + make_interval(hours => ${at.h})) at time zone '${TZ}')`;
  const det = { ...(rubro ? { rubro } : {}), ...(o.svc ? { svcId: String(o.svc) } : {}), svc: nom, sms: true, ...(rubro === 'auto' ? { veh: { t: '2016 honda CR-V', size: 's' }, ...(o.dom ? { dom: true, w: 'dom' } : { w: 'deja' }) } : rubro === 'hogar' ? { casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' } } : {}), ...(o.det ?? {}) };
  const dur = o.dur ?? (rubro === 'hogar' || o.dom ? 120 : 60), total = o.total ?? 8900;
  const op = primero(sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       select '${num}', 'appointment', b.city_id, b.id, '${cli.id}', ${o.con ? `'${o.con}'` : `(select id from business_members where business_id = b.id and kind = 'owner' limit 1)`}, '${o.status ?? 'confirmed'}', nullif('${o.paso ?? ''}', ''), ${cuando}, ${dur}, ${o.buf ?? 0}, '${JSON.stringify(det)}'::jsonb
              || case when ${rubro === 'hogar'} then jsonb_build_object('win', ${M0(cuando)} + 120) else '{}'::jsonb end, ${total}, ${total}, ${o.dep ?? 0}, '${o.dep ? 'app' : 'local'}', now() - interval '1 day', now() - interval '1 day', gen_random_uuid(), true from businesses b where b.id = '${n}' returning id`));
  if (o.dep) {
    const st = o.pago ?? 'captured', real = o.sim ?? (st === 'held' ? 'requires_capture' : 'succeeded');
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('pi_sim_cn_${op}', ${o.dep}, 'acct_sim_${n}', '${real}', ${real === 'succeeded' ? o.dep : 0}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_cn_' || id, ${o.dep}, ${o.dep}, 0, '${st}', 'visa', '4242', now(), ${st === 'captured' ? 'now()' : 'null'}, true from operations where id = ${op}`);
  }
  citas.push(num); return num;
}
const deOp = (num) => `(select id from operations where number = '${num}')`;
const op = (num, que) => sql(`select ${que} from operations where number = '${num}'`);
const est = (num) => op(num, `status || '|' || coalesce(status_detail, '') || '|' || coalesce(cancel_reason, '')`);
const pago = (num) => sql(`select status || '|' || coalesce(refunded_cents, 0) from payments where kind = 'deposit' and operation_id = ${deOp(num)}`);
/* Lo que de verdad salió de la pasarela: cuántas devoluciones y cuánto. */
const salio = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from sim_refunds r where r.payment_intent in (select stripe_payment_intent from payments where operation_id = ${deOp(num)})`);
const cobros = (num) => sql(`select count(*) || '|' || coalesce(sum(amount_cents), 0) from payments where operation_id = ${deOp(num)}`);
const avisos = (num, tpl) => Number(sql(`select count(*) from notifications where tpl = '${tpl}' and ref_id = '${num}'`));
const aviso = (num, tpl) => sql(`select body from notifications where tpl = '${tpl}' and ref_id = '${num}' order by id desc limit 1`);
const eventos = (num, k) => Number(sql(`select count(*) from operation_events where kind = '${k}' and operation_id = ${deOp(num)}`));
const abiertas = (num) => sql(`select count(*) from change_proposals where status = 'open' and operation_id = ${deOp(num)}`);
const barrer = () => fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } }).then((r) => r.json());
/* KC (24 dic) · Una cita que nadie marcó, ya preguntada dos veces y con el plazo cumplido: falta la vuelta que la cierra. El camino entero, con sus avisos: pruebas/e2e/cita-silencio.cjs. */
const callada = (num, o = {}) => { sql(`update operations set details = details || jsonb_build_object('sm', jsonb_build_object('p1', now() - interval '2 days', 'p2', now() - interval '1 day', 'hasta', now() - interval '1 minute', 'v', ${o.v ?? 1})) where number = '${num}'`); return num; };
/* Una vuelta entera del barrido, sin fallos en esas tareas. */
async function barrido(...tareas) {
  let r; for (let i = 0; i < 40; i++) { r = await barrer(); if (r.corrio) break; await new Promise((s) => setTimeout(s, 500)); }
  const F = (r.fallas ?? []).filter((x) => tareas.includes(x.tarea));
  if (!r.corrio || F.length) throw new Error(`el barrido falló: ${JSON.stringify(F)}`);
}
/* Cambia un valor de Configuración y devuelve cómo dejarlo como estaba. */
function configurar(k, v) {
  const antes = sql(`select value::text from platform_config where key = '${k}'`);
  sql(`insert into platform_config (key, value, note) values ('${k}', to_jsonb(${v}), 'prueba') on conflict (key) do update set value = excluded.value`);
  return () => sql(antes ? `update platform_config set value = '${antes}'::jsonb where key = '${k}'` : `delete from platform_config where key = '${k}'`);
}
function limpiar() {
  if (citas.length) sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number in (${citas.map((x) => `'${x}'`).join(',')}) and status in ('pending', 'change_proposed', 'confirmed')`);
  for (const n of negocios) sql(`update businesses set status = 'closed' where id = '${n}'`);
}
module.exports = { sinCruzar, B, TZ, TEL, RUN, ENT, sql, ok, primero, entrar, idDe, accion, msg, bien, malo, persona, negocio, miembro, servicio, hace, cita, M0, deOp, op, est, pago, salio, cobros, avisos, aviso, eventos, abiertas, barrido, callada, configurar, limpiar };
