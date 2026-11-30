#!/usr/bin/env node
/* Colas · Siembra casos abiertos para medir y comparar la lista de Super Admin › Colas (listaCasos). Base DESECHABLE (candado: semilla del sandbox).
   Con CARGA_ESCALA=1: ~61 000 casos abiertos (9 000 recomendaciones, 9 000 tickets con su caso de Soporte, 5 000 cambios sensibles de personas y 38 000 de las
   demás colas), 30 000 personas nuevas, las cinco ciudades, ~1/3 asignados a 20 personas, ~1/7 con prioridad alta, edades de 0 a ~21 días (vencidos y no).
   Uso: DATABASE_URL=postgres://…@127.0.0.1:…/… [CARGA_ESCALA=0.1] node scripts/carga/colas-semilla.mjs
   Medida del 30 nov: con escala 1, la consulta de la página bajó de 1 292 ms a 163 ms (explain analyze) al pedir primero los ids. Para comparar versiones:
   node scripts/carga/colas-comparar.mjs --ref <commit>  (escala 0.1 basta: recorre todas las páginas). */
import { candado, n, pool, fin } from "./lib/comun.mjs";

await candado();
const U = n(30000), REC = n(9000), TK = n(9000), CS = n(5000), RESTO = n(38000);
const c = await pool.connect();
const colas = [["sello", "verification_request"], ["nuevo", "business"], ["lic", "license"], ["medios", "media"], ["sop", "help_request"], ["chat", "chat_thread"], ["disputa", "dispute"], ["renta", "rental"],
  ["mesa", "business"], ["noid", "business"], ["cuidado", "help_request"], ["salir", "help_request"], ["grupo", "business"], ["plantones", "business"], ["estafa", "help_request"], ["vivienda", "business"],
  ["repUsr", "user"], ["apel", "appeal"], ["evt", "event"], ["evtcx", "business"], ["evtpago", "event_settlement"], ["entrega", "delivery_incident"], ["rep", "review"], ["rep", "com_post"], ["chat", "dm_thread"], ["medios", "business_video"]];
const colasJson = JSON.stringify(colas);
try {
  await c.query("begin");
  await c.query(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test)
    select '+1998' || lpad(g::text, 7, '0'), 'Vec' || g, 'L' || g, (array['hzl','alw','wbr','scr','rdg'])[1 + g % 5], 'es', true from generate_series(1, $1::int) g on conflict (phone) do nothing`, [U]);
  await c.query(`create temp table us as select row_number() over (order by id) k, id from users`);
  await c.query(`create temp table bz as select row_number() over (order by id) k, id from businesses`);
  await c.query(`create temp table ct as select (array['hzl','alw','wbr','scr','rdg'])[i] id, i - 1 k from generate_series(1, 5) i`);
  await c.query(`create temp table cats as select row_number() over (order by id) - 1 k, id from categories`);
  await c.query(`create index on us (k); create index on bz (k)`);
  await c.query(`create temp table staffs as select id, k from us where k <= 20`);
  const nu = (await c.query(`select count(*)::int as n from us`)).rows[0].n, nb = (await c.query(`select count(*)::int as n from bz`)).rows[0].n, ncat = (await c.query(`select count(*)::int as n from cats`)).rows[0].n;
  await c.query(`insert into recommendations (by_user_id, city_id, business_name, category_id, status)
    select (select id from us where k = 1 + g % $1::int), (select id from ct where k = g % 5), 'Rec negocio ' || g, (select id from cats where k = g % $2::int), 'sent' from generate_series(1, $3::int) g`, [nu, ncat, REC]);
  // Un caso de Soporte abre su caso en la cola «ticket» por un disparador de la base.
  await c.query(`insert into support_cases (number, user_id, business_id, city_id, topic, sla_due_at, created_at)
    select 'TK-' || (900000 + g), (select id from us where k = 1 + (g * 7) % $1::int), case when g % 4 = 0 then null else (select id from bz where k = 1 + g % $2::int) end, (select id from ct where k = g % 5),
           (array['pedido','cita','pago','negocio','cuenta','tecnico','sugerencia','seguridad'])[1 + g % 8], now() + make_interval(hours => (g % 80) - 30), now() - make_interval(hours => g % 120)
      from generate_series(1, $3::int) g on conflict do nothing`, [nu, nb, TK]);
  await c.query(`update queue_items q set priority = case when q.id % 7 = 0 then 'alta' else 'normal' end, opened_at = now() - make_interval(hours => (q.id % 150)::int, mins => (q.id % 59)::int),
      assigned_to = case when q.id % 4 = 0 then (select id from staffs where k = 1 + q.id % 20) end
    where q.queue = 'ticket' and q.subject_id::bigint in (select id from support_cases where number ~ '^TK-9[0-9]{5}$')`);
  await c.query(`insert into sensitive_changes (id, type, target_kind, target_id, city_id, reason, requested_by)
    select 'CS-X' || g, (array['deleteUser','mergeUser','transferOwner'])[1 + g % 3], 'user', (select id::text from us where k = 1 + (g * 13) % $1::int), (select id from ct where k = g % 5), 'carga', (select id from us where k = 1 + g % 20)
      from generate_series(1, $2::int) g on conflict do nothing`, [nu, CS]);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority, opened_at, assigned_to)
    select 'rec', 'recommendation', r.id::text, null, case when r.id % 23 = 0 then null else r.city_id end, case when r.id % 9 = 0 then 'alta' else 'normal' end, now() - make_interval(hours => (r.id % 400)::int, mins => (r.id % 59)::int),
           case when r.id % 3 = 0 then (select id from staffs where k = 1 + r.id % 20) end
      from recommendations r where r.business_name like 'Rec negocio %' on conflict do nothing`);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority, opened_at, assigned_to)
    select 'cambio', 'sensitive_change', s.id, null, s.city_id, 'normal', now() - make_interval(hours => (abs(hashtext(s.id)) % 300), mins => (abs(hashtext(s.id)) % 59)),
           case when abs(hashtext(s.id)) % 3 = 0 then (select id from staffs where k = 1 + abs(hashtext(s.id)) % 20) end
      from sensitive_changes s where s.id like 'CS-X%' on conflict do nothing`);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority, opened_at, assigned_to)
    select (j -> (g % jsonb_array_length(j)))->>0, (j -> (g % jsonb_array_length(j)))->>1, (1000000 + g)::text, case when g % 5 = 0 then null else (select id from bz where k = 1 + g % $2::int) end,
           case when g % 29 = 0 then null else (select id from ct where k = g % 5) end, case when g % 6 = 0 then 'alta' else 'normal' end,
           now() - make_interval(hours => (g * 37 % 500), mins => (g % 59)), case when g % 3 = 1 then (select id from staffs where k = 1 + g % 20) end
      from generate_series(1, $3::int) g cross join (select $1::jsonb as j) x on conflict do nothing`, [colasJson, nb, RESTO]);
  await c.query("commit");
} catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
await pool.query("analyze");
const t = (await pool.query(`select count(*)::int as n from queue_items where status = 'open'`)).rows[0].n;
console.log('[colas-semilla] casos abiertos:', t);
await fin();
