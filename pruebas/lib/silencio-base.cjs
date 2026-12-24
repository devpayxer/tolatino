// 24 dic (decisión KC) · Lo que comparten las pruebas de la cita que nadie marcó (cita-silencio y cita-silencio-respuestas): dos ciudades de prueba, una donde ahora es mediodía y otra donde es de madrugada (corre a
// cualquier hora), un negocio de cada categoría, el motor real, y el tiempo que pasa moviendo hacia atrás la cita y lo que se le dijo (pasa). ciudad: el prefijo de las dos ciudades, distinto en cada prueba.
const X = require('./citas-negocio-base.cjs');
const { cargarApp } = require('./ts-servidor.cjs');
const { sql, op, aviso, avisos, est, deOp } = X;
const huso = (hora) => { let k = hora - new Date().getUTCHours(); if (k > 14) k -= 24; if (k < -12) k += 24; return `Etc/GMT${k > 0 ? '-' : '+'}${Math.abs(k)}`; };

module.exports = async function preparar(br, ciudad) {
  const DIA = `${ciudad}-dia`, NOCHE = `${ciudad}-noche`;
  // Sin los disparadores (solo aquí): lo que estas citas dejaron en el libro pasa a Hazleton y las dos ciudades se borran.
  const quitaCiudades = () => sql(`do $$ declare r record; begin perform set_config('session_replication_role', 'replica', true);
    for r in select c.conrelid::regclass as t, a.attname as k from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] join pg_class z on z.oid = c.conrelid where c.contype = 'f' and c.confrelid = 'cities'::regclass and z.relispartition = false loop
      begin execute format('update %s set %I = ''hzl'' where %I in (''${DIA}'', ''${NOCHE}'')', r.t, r.k, r.k);
        exception when unique_violation then execute format('delete from %s where %I in (''${DIA}'', ''${NOCHE}'')', r.t, r.k); end; -- lo que el barrido hizo por ciudad y Hazleton ya tiene (los cierres del tablero)
    end loop; delete from cities where id in ('${DIA}', '${NOCHE}'); end $$`);
  for (const [id, h] of [[DIA, 12], [NOCHE, 3]]) sql(`insert into cities (id, name, state, center, tax_rate, timezone) select '${id}', 'Prueba ${id}', state, center, tax_rate, '${huso(h)}' from cities where id = 'hzl' on conflict (id) do update set timezone = excluded.timezone`);
  const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
  const N = { bell: X.negocio('NEG-BELL', 'smbell', Dora), hogar: X.negocio('NEG-HOGAR', 'smhogar', Dora), auto: X.negocio('NEG-AUTO', 'smauto', Dora), pro: X.negocio('NEG-PRO', 'smpro', Dora), salud: X.negocio('NEG-SALUD', 'smsalud', Dora) };
  sql(`update businesses set city_id = '${DIA}' where id in (${Object.values(N).map((n) => `'${n.id}'`).join(',')})`);
  const CF = cargarApp('apps/web/lib/citas-flujo.ts'), DS = cargarApp('apps/web/lib/devolucion-sola.ts');
  const CS = cargarApp('apps/web/lib/citas-salidas.ts'); // la pasada de todas lleva su reloj por proceso: esa sí se carga de nuevo
  const barre = (num, stubs) => (num && !stubs ? CS : cargarApp('apps/web/lib/citas-salidas.ts', stubs ?? {})).barrerSalidas(CF.AVISOS, num ?? undefined), neg = (n, num, p) => CF.citaPaso(n.id, num, p, Dora.id), yo = (num, que) => CF.citaCliente(Ana.id, num, que);
  // La franja de una visita, en la hora de su ciudad.
  const franja = (num) => sql(`update operations o set details = case when details ? 'win' and x.m + 120 < 1440 then jsonb_set(details, '{win}', to_jsonb(x.m + 120)) else details - 'win' end from (select o2.id, (extract(hour from o2.scheduled_at at time zone c.timezone) * 60 + extract(minute from o2.scheduled_at at time zone c.timezone))::int as m from operations o2 join cities c on c.id = o2.city_id) x where x.id = o.id and o.number = '${num}'`);
  const cita = (k, at, o = {}) => { const x = X.cita(N[k].id, Ana, { bell: '', hogar: 'hogar', auto: 'auto', pro: 'pro', salud: 'salud' }[k], at, { dep: 2000, ...o }); franja(x); return x; };
  const pasa = (num, h) => { sql(`update operations set scheduled_at = scheduled_at - interval '${h} hours', details = case when details ? 'sm' then jsonb_set(details, '{sm}', (select jsonb_object_agg(e.k, case when e.k in ('v', 'ep') then e.v else to_jsonb((e.v #>> '{}')::timestamptz - interval '${h} hours') end) from jsonb_each(details->'sm') e(k, v))) else details end where number = '${num}'`); franja(num); };
  const sm = (num, k) => op(num, `coalesce(details #>> '{sm,${k}}', '')`), debe = (num) => sql(`select count(*) || '|' || count(*) filter (where status = 'done') from refund_dues where operation_id = ${deOp(num)}`), devs = (num) => sql(`select count(*) || '|' || coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${deOp(num)} and r.status = 'done'`);
  const alerta = (num) => sql(`select count(*) || '|' || coalesce((select n.action from money_alert_notes n where n.alert_id = max(m.id) order by n.id desc limit 1), '') from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'cita:' || ${deOp(num)}`);
  /* Preguntada dos veces y con el plazo cumplido: falta la vuelta que la cierra. */
  const callada = async (k, o = {}) => { const x = cita(k, -180, o); await barre(x); pasa(x, 24); await barre(x); pasa(x, 30); return x; };
  const pon = { 'trabajo aprobado': (n) => sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values (${deOp(n)}, 'hzl', 1, 'answered', 0, 0, 0, 0, 0, now()) returning id, operation_id) insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts_cents, labor_hours, decision, decided_at) select id, operation_id, 1, 'now', '{"es":"Cambiar la llave","en":"Change the tap"}', '{"es":"Está goteando","en":"It is leaking"}', 2000, 1, 'ok', now() from e`),
    'una Ayuda abierta': (n) => sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) select 'H-' || nextval('help_request_number_seq'), id, business_id, city_id, user_id, 'medias', 'devolver', 'Prueba del silencio.', 'open' from operations where number = '${n}'`),
    'una disputa abierta': (n) => sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_sm_' || id, id, operation_id, business_id, city_id, 2000, 'needs_response', true from payments where operation_id = ${deOp(n)}`) };
  return { X, DIA, NOCHE, quitaCiudades, Ana, Dora, N, CF, DS, CS, barre, neg, yo, franja, cita, pasa, sm, debe, devs, alerta, callada, pon };
};
