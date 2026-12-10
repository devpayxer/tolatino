// Prueba al revés del encargo «Puerta · base y concurrencia» (puerta-flujo-completo.md §9 pasos 2 y 3, migración 0319, lib/puerta-flujo.ts). Los
// guardianes nuevos: puertaRevocadaNoEscanea (revocado no escanea ni sube su cola; sin sesión viva o sin ser el negocio dueño no se marca nada; el aforo
// con el freno al 100 % no se pasa), puertaFlujoSinDatos (el panel no ve la nota interna; los CSV sin teléfonos, correos ni montos, con door_exports y
// csv(); la lista siempre con evento y fecha) y puertaLibrosSoloInsercion (línea de tiempo, entregas y exportaciones de solo inserción). Y de la revisión
// de 964cd51b: puertaCandadosEnOrden (un solo orden de candados event_dates → door_counts → door_counts_hourly; el escaneo en línea reintenta ante 40P01),
// puertaPanelConPermiso (cada acción de la puerta en el panel pasa por accesoPanel «evt»; en el Super Admin, por s.puede) y el IDOR del monitor, las
// mesas y el historial (reciben quién lee; la consulta pide events.business_id). Solo textos
// (sin base): cada caso siembra un defecto de la clase y el guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura
// siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/pta9a.cjs.
// Uso: node pruebas/alreves/alrevesPuertaFlujo.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0319_puerta_flujo_completo.sql', L = 'apps/web/lib/puerta-flujo.ts', AP = 'apps/web/app/panel/acciones-puerta.ts';
const F = (fn) => archivoUltimaFn(fn); // el defecto va donde hoy vive la función (alrevesSinDefinicionVieja)
const E = 'apps/web/lib/puerta-equipo.ts', P = 'apps/web/lib/puerta.ts', Y = 'apps/web/lib/puerta-sync.ts';
const DB = 'puertaIncidenciaDecideLaBase', RS = 'puertaReenvioSinTelefono', AV = 'puertaAvisoAforoReal';
const RV = 'puertaRevocadaNoEscanea', SD = 'puertaFlujoSinDatos', LI = 'puertaLibrosSoloInsercion', CO = 'puertaCandadosEnOrden', PP = 'puertaPanelConPermiso';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) Revocado no escanea; sin sesión no hay marca.
  [RV, 'revocar no cierra la sesión', F('puerta_revocar'), "  update door_sessions set ended_at = coalesce(ended_at, now()), ended_by = 'revoked', revoked_by = p_user,", "  update door_sessions set ended_by = 'revoked', revoked_by = p_user,", true],
  [RV, 'revocar la sesión de otro negocio', F('puerta_revocar'), '   where id = p_session and business_id = p_business and (ended_by is null', '   where id = p_session and (ended_by is null', true],
  [RV, 'revocar no deja la hora', F('door_sessions_antes'), "  if new.ended_by = 'revoked' and old.ended_by is distinct from 'revoked' then\n    new.revoked_at := now();", "  if new.ended_by = 'revoked' and old.ended_by is distinct from 'revoked' then\n    null;", true],
  [RV, 'un teléfono revocado sube su cola', F('puerta_sesion_cola'), "  if s.ended_by in ('removed', 'revoked') then raise exception 'puerta_revocada: este teléfono ya no puede subir escaneos de esa puerta'; end if;\n", '', true],
  [RV, 'puerta_contar sin sesión viva', F('puerta_contar'), "k int := least(greatest(coalesce(p_n, 1), 1), 20); dentro int;\nbegin\n  sc := puerta_repetido(p_scan);\n  if sc.id is not null then return sc; end if;\n  s := puerta_sesion(p_session, p_user);\n", "k int := least(greatest(coalesce(p_n, 1), 1), 20); dentro int;\nbegin\n  sc := puerta_repetido(p_scan);\n  if sc.id is not null then return sc; end if;\n  select * into s from door_sessions where id = p_session;\n", true],
  [RV, 'puerta_quien acepta la sesión de otra fecha', F('puerta_quien'), "    if s.event_date_id <> p_fecha then raise exception 'puerta_sin_acceso: esa fecha no es la de tu puerta'; end if;\n", '', true],
  [RV, 'puerta_quien acepta cualquier negocio', F('puerta_quien'), '  if p_business is null or not exists (select 1 from event_dates d join events e on e.id = d.event_id where d.id = p_fecha and e.business_id = p_business) then', '  if p_business is null then', true],
  [RV, 'una entrega sin puerta_quien', F('puerta_entrega'), "  s := puerta_quien(p_fecha, p_session, p_user, p_business);\n  perform pg_advisory_xact_lock(", "  s := null;\n  perform pg_advisory_xact_lock(", true],
  [RV, 'un id de entrega repetido devuelve los totales antes del permiso', F('puerta_entrega'), "  s := puerta_quien(p_fecha, p_session, p_user, p_business);\n  perform pg_advisory_xact_lock(hashtextextended('puerta-entrega:' || p_op::text, 0));\n  select * into h from table_handouts where op_id = p_op;\n", "  perform pg_advisory_xact_lock(hashtextextended('puerta-entrega:' || p_op::text, 0));\n  select * into h from table_handouts where op_id = p_op;\n  if found then return (select x from table_handout_totals x where x.ticket_id = h.ticket_id limit 1); end if;\n  s := puerta_quien(p_fecha, p_session, p_user, p_business);\n", true],
  [RV, 'un id de entrega de otra fecha o boleto devuelve sus totales', F('puerta_entrega'), "    if h.event_date_id <> p_fecha or h.ticket_id <> p_ticket or h.handout_type_id <> p_type then raise exception 'puerta_entrega: ese id de entrega es de otra'; end if;\n", '', true],
  [RV, 'el freno sin aforo puesto no frena (boletos)', F('puerta_registrar'), 'else coalesce(puerta_aforo(d.id), 0) end;', "when rg.capacity is not null then rg.capacity else 0 end;", true],
  [RV, 'la Noche no cuenta para el aforo', F('puerta_registrar'), '    cap := case when not coalesce(rg.capacity_stop, true) then 0', "    cap := case when p_kind = 'noche' then 0 when not coalesce(rg.capacity_stop, true) then 0", true],
  [RV, 'la Noche entra después de la hora de cerrar', F('puerta_noche'), "now() > coalesce(puerta_cierre_at(s.event_date_id), 'infinity'::timestamptz)", 'false', true],
  [RV, 'puerta_sesion lee la sesión sin «for share» (revocar a la vez se cuela)', F('puerta_sesion'), 'select * into s from door_sessions where id = p_session for share;', 'select * into s from door_sessions where id = p_session;', true],
  [RV, 'el aforo compara sin bloquear la fecha', F('puerta_registrar'), '    select * into d from event_dates where id = s.event_date_id for no key update;', '    select * into d from event_dates where id = s.event_date_id;', true],
  [RV, 'la fecha con «for update» (abrazo mortal entre dos puertas: el escaneo ya tiene su «key share»)', F('puerta_registrar'), '    select * into d from event_dates where id = s.event_date_id for no key update;', '    select * into d from event_dates where id = s.event_date_id for update;', true],
  [RV, 'el contador de la puerta antes que la fecha (orden de 964cd51b)', F('puerta_registrar'), "    select * into d from event_dates where id = s.event_date_id for no key update;\n    insert into door_counts (event_date_id, door_name, city_id) values (s.event_date_id, s.door_name, s.city_id) on conflict do nothing;\n    select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;\n", "    insert into door_counts (event_date_id, door_name, city_id) values (s.event_date_id, s.door_name, s.city_id) on conflict do nothing;\n    select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;\n    select * into d from event_dates where id = s.event_date_id for no key update;\n", true],
  [RV, 'el aforo compara sin bloquear el contador de la puerta', F('puerta_registrar'), 'select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;', 'select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name;', true],
  [RV, 'sin reglas, el freno al 100 % queda apagado', F('puerta_registrar'), 'when not coalesce(rg.capacity_stop, true) then 0', 'when not coalesce(rg.capacity_stop, false) then 0', true],
  [RV, 'el freno al 100 % viene apagado de fábrica', M, '  capacity_stop      boolean not null default true,', '  capacity_stop      boolean not null default false,', true],
  [RV, 'revocarSesion cierra con un update directo', L, 'select puerta_revocar($1::bigint, $2, $3, $4)', "update door_sessions set ended_by = 'revoked' where id = $1::bigint and $2::text is not null and $3::uuid is not null and $4::text is not null", true],
  [RV, 'con la puerta, la fecha sale del cliente', L, '{ fecha: m.puerta.fecha, user: m.puerta.userId, sesion: m.puerta.sesion, negocio: null }', '{ fecha: (m as unknown as { fecha: string }).fecha, user: m.puerta.userId, sesion: m.puerta.sesion, negocio: null }', true],
  [RV, 'entregar sin decir quién marca', L, '  const q = marca(m), d = Math.trunc(Number(delta));', '  const q = { fecha: ticketId, user: "", sesion: null, negocio: null }, d = Math.trunc(Number(delta)); void m;', true],
  // (2) El panel no ve la nota interna; CSV sin datos; la lista con evento y fecha.
  [SD, 'la vista del panel trae la columna internal', M, 'x.by_role, x.at\n    from door_incident_events x where not x.internal;', 'x.by_role, x.at, x.internal\n    from door_incident_events x where not x.internal;', true],
  [SD, 'la vista del panel trae las notas internas', M, '    from door_incident_events x where not x.internal;', '    from door_incident_events x;', true],
  [SD, 'quien escribe decide si es interna', F('door_incident_events_antes'), "new.internal := new.kind = 'nota_interna';", 'new.internal := coalesce(new.internal, false);', true],
  [SD, 'incidenciaNegocio lee la tabla con la nota interna', L, 'from door_incident_events_negocio x where x.incident_id = $1::bigint and x.business_id = $3', 'from door_incident_events x where x.incident_id = $1::bigint and x.business_id = $3', true],
  [SD, 'incidenciaNegocio sin SU negocio', L, 'from door_incident_events_negocio x where x.incident_id = $1::bigint and x.business_id = $3 order by', 'from door_incident_events_negocio x where x.incident_id = $1::bigint and $3::text is not null order by', true],
  [SD, 'el panel lee la línea de tiempo completa', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nexport async function evtNotas(id: string) { return (await db().query(`select body from door_incident_events where incident_id = $1::bigint`, [id])).rows; }', true],
  [SD, 'el panel llama a lo del Super Admin', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { incidenciaAdmin } from "@/lib/puerta-flujo";\nvoid incidenciaAdmin;', true],
  [SD, 'el CSV de asistencia trae el teléfono', L, "`select u.first_name as fn, u.last_name as ln, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, coalesce(", "`select u.first_name as fn, u.last_name as ln, u.phone as tel, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, coalesce(", true],
  [SD, 'el CSV del historial trae el correo', L, "h.first_name as fn, h.last_name as ln, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, right(t.code, 4) as c4\n         from ticket_scans_ef", "h.first_name as fn, h.last_name as ln, h.email as correo, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, right(t.code, 4) as c4\n         from ticket_scans_ef", true],
  [SD, 'las mesas traen el precio', L, 't.admits as de, coalesce(a.table_no, n.table_no) as numero', 't.admits as de, t.price_cents as p, coalesce(a.table_no, n.table_no) as numero', true],
  [SD, 'exportar del negocio sin door_exports', L, "      await c.query(`insert into door_exports (event_id, event_date_id, business_id, city_id, kind, by_user, by_role, rows_n, capped) values ($1::bigint, $2::bigint, '', '', $3, $4, 'negocio', $5, $6)`,\n        [eventoId, fecha, tipo, actorId, x.filas.length, x.tope]);\n", '', true],
  [SD, 'el CSV sin csv() (fórmulas sin neutralizar)', L, 'csv: csv(x.cab, x.filas), filas: x.filas.length, tope', 'csv: [x.cab, ...x.filas].map((f) => f.join(",")).join("\\n"), filas: x.filas.length, tope', true],
  [SD, 'exportarAdmin con un tipo que no existe (500 en vez de «no existe»)', L, '  if (!TIPOS.includes(tipo)) return no("Esa exportación no existe.", "That export does not exist.");\n', '', true],
  [SD, 'el CSV llega al tope y se corta en silencio', L, 'filas: x.filas.slice(0, TOPE), tope: x.filas.length > TOPE', 'filas: x.filas.slice(0, TOPE), tope: false', true],
  [SD, 'el tope no queda en door_exports', L, "by_role, rows_n, capped) values ($1::bigint, $2::bigint, '', '', $3, $4, 'negocio', $5, $6)`", "by_role, rows_n) values ($1::bigint, $2::bigint, '', '', $3, $4, 'negocio', $5)`", true],
  [SD, 'el Super Admin exporta sin evt:exportar', L, '  if (!s.puede("evt", "exportar")) return no("No tienes permiso para exportar.", "You are not allowed to export.");\n', '', true],
  [SD, 'el Super Admin exporta sin motivo', L, '  if (m.length < 5) return no(', '  if (m.length < 0) return no(', true],
  [SD, 'el negocio exporta la auditoría', L, 'if (!["asistencia", "cierre", "historial"].includes(tipo))', 'if (!["asistencia", "cierre", "historial", "auditoria_escaneos"].includes(tipo))', true],
  [SD, 'el negocio exporta otra fecha', L, 'and e.id = $2::bigint and e.business_id = $3`, [fecha, eventoId, negocio]', 'and e.id = $2::bigint and $3::text is not null`, [fecha, eventoId, negocio]', true],
  [SD, 'las mesas sin el negocio dueño (IDOR: basta el id de la fecha)', L, 'where t.event_id = $2::bigint and ev.business_id = $3 and bol_vale_en(t.id, $1::bigint)', 'where t.event_id = $2::bigint and $3::text is not null and bol_vale_en(t.id, $1::bigint)', true],
  [SD, 'las mesas con solo la fecha y el evento (firma vieja)', L, 'export async function mesasEntregas(q: Quien, fecha: string, eventoId: string, es: boolean) {', 'export async function mesasEntregas(fecha: string, eventoId: string, es: boolean, q: Quien = { negocio: "" }) {', true],
  [SD, 'el historial sin el negocio dueño', L, 'const DONDE = `x.event_id = $1::bigint and ev.business_id = $2 and x.event_date_id = $3::bigint and ', 'const DONDE = `x.event_id = $1::bigint and $2::text is not null and x.event_date_id = $3::bigint and ', true],
  [SD, 'el historial sin el evento', L, 'const DONDE = `x.event_id = $1::bigint and ev.business_id = $2 and x.event_date_id = $3::bigint and ', 'const DONDE = `$1::bigint is not null and ev.business_id = $2 and x.event_date_id = $3::bigint and ', true],
  [SD, 'las cifras por chip del historial sin lo común (otro negocio u otra fecha)', L, '${DE} where ${DONDE}`, P)', '${DE} where true`, P)', true],
  [SD, 'el monitor solo por la fecha', L, 'where d.id = $1::bigint and e.business_id = $2`, [fecha, neg]', 'where d.id = $1::bigint and $2::text is not null`, [fecha, neg]', true],
  [SD, 'el monitor por puerta sin el negocio dueño', L, 'from door_counts where event_date_id = $1::bigint and ${DE_NEG}', 'from door_counts where event_date_id = $1::bigint and true', true],
  [SD, 'la puerta lee otra fecha que la suya', L, 'if ("puerta" in q) return q.puerta.fecha === String(fecha) && (evento', 'if ("puerta" in q) return (evento', true],
  [SD, 'DE_NEG sin el negocio', L, 'where dn.id = $1::bigint and en.business_id = $2)`;', 'where dn.id = $1::bigint and $2::text is not null)`;', true],
  [SD, 'el veredicto de la puerta trae el código entero (infoBoleto)', 'apps/web/lib/puerta.ts', "`select right(t.code, 4) as code, t.admits, t.kind = 'comp' as comp,", "`select t.code, t.admits, t.kind = 'comp' as comp,", true],
  [SD, 'la lista de la puerta saca el código entero y lo corta en el cliente', 'apps/web/lib/puerta.ts', "select 'ticket' as kind, t.id::text as id, right(t.code, 4) as code,", "select 'ticket' as kind, t.id::text as id, t.code as code,", true],
  [SD, 'las incidencias de la fecha traen el código entero', 'apps/web/lib/puerta.ts', "'··' || right(t.code, 4) as code, i.auto", "t.code as code, i.auto", true],
  [SD, 'la nota de una mesa sin el freno de teléfonos en la base', M, "  check (body !~ '([0-9][ ().+-]*){7,}'),\n", '', true],
  [SD, 'control: otra consulta de la puerta con solo los últimos 4', 'apps/web/lib/puerta.ts', "'··' || right(t.code, 4) as code, i.auto", "'··' || right(t.code, 4) as code, right(t.code, 4) as c4, i.auto", false],
  // (3) Solo inserción.
  [LI, 'la línea de tiempo se puede cambiar (trigger solo de insert)', M, 'create trigger door_incident_events_antes before insert or update or delete on door_incident_events', 'create trigger door_incident_events_antes before insert on door_incident_events', true],
  [LI, 'una entrega se puede cambiar', F('table_handouts_antes'), "  if tg_op <> 'INSERT' then raise exception 'table_handouts es solo de inserción (se corrige con un contramovimiento)'; end if;\n", '', true],
  [LI, 'una exportación se puede borrar', F('door_exports_antes'), "  if tg_op <> 'INSERT' then raise exception 'door_exports es solo de inserción'; end if;", "  if tg_op = 'UPDATE' then raise exception 'door_exports es solo de inserción'; end if;", true],
  [LI, 'lo entregado puede pasar de lo esperado', M, 'constraint table_handout_totals_tope check (given_n between 0 and expected_n)', 'constraint table_handout_totals_tope check (given_n >= 0)', true],
  [LI, 'el total de lo entregado se escribe desde fuera', F('table_handout_totals_antes'), "  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'el total de lo entregado es derivado: lo lleva la base'; end if;\n", '', true],
  [LI, 'el contador por hora se escribe desde fuera', F('door_counts_hourly_antes'), "coalesce(current_setting('tl.puerta', true), '') <> 'si'", 'false', true],
  [LI, 'una entrega repetida cuenta dos veces (op_id sin unique)', M, '  op_id           uuid not null unique,', '  op_id           uuid not null,', true],
  [LI, 'ticket_scans_antes redefinida desde la de 0113 (sin la retención de 0134)', F('ticket_scans_antes'), "  if tg_op = 'UPDATE' and coalesce(current_setting('tl.retencion', true), '') = 'escaneos' and old.purged_at is null and new.purged_at is not null", "  if false and old.purged_at is null and new.purged_at is not null", true],
  [LI, 'ticket_scans_antes deja entrar un purged_at al insertar', F('ticket_scans_antes'), 'new.created_at := now(); new.purged_at := null;', 'new.created_at := now();', true],
  [LI, 'la app borra una entrega', L, '/* ── §3 pan-historial', 'export async function corregir(id: string) { await db().query(`delete from table_handouts where id = $1::bigint`, [id]); }\n/* ── §3 pan-historial', true],
  [LI, 'la app cambia una exportación', L, '/* ── §3 pan-historial', 'export async function tapar(id: string) { await db().query(`update door_exports set reason = null where id = $1::bigint`, [id]); }\n/* ── §3 pan-historial', true],
  [LI, 'una nota de mesa se puede cambiar o borrar', F('table_notes_antes'), "  if tg_op <> 'INSERT' then raise exception 'table_notes es solo de inserción (una nota nueva reemplaza a la anterior)'; end if;\n", '', true],
  [LI, 'el disparador de las notas solo mira el insert', M, 'create trigger table_notes_antes before insert or update or delete on table_notes', 'create trigger table_notes_antes before insert on table_notes', true],
  [LI, 'la app corrige una nota de mesa', L, '/* ── §3 pan-historial', 'export async function taparNota(id: string) { await db().query(`update table_notes set body = \'\' where id = $1::bigint`, [id]); }\n/* ── §3 pan-historial', true],
  // (4) Un solo orden de candados (event_dates → door_counts → door_counts_hourly) y el escaneo en línea reintenta.
  [CO, 'puerta_registrar toma el contador antes que la fecha', F('puerta_registrar'), "    select * into d from event_dates where id = s.event_date_id for no key update;\n    insert into door_counts (event_date_id, door_name, city_id) values (s.event_date_id, s.door_name, s.city_id) on conflict do nothing;\n    select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;\n", "    insert into door_counts (event_date_id, door_name, city_id) values (s.event_date_id, s.door_name, s.city_id) on conflict do nothing;\n    select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;\n    select * into d from event_dates where id = s.event_date_id for no key update;\n", true],
  [CO, 'ticket_scans_despues sin bloquear antes la fecha', F('ticket_scans_despues'), '  perform 1 from event_dates where id = new.event_date_id for no key update;', '  perform 1 from event_dates where id = new.event_date_id;', true],
  [CO, 'ticket_scan_fixes_despues (la subida de la cola) sin bloquear antes la fecha', F('ticket_scan_fixes_despues'), '  perform 1 from event_dates where id = sc.event_date_id for no key update;', '  perform 1 from event_dates where id = sc.event_date_id;', true],
  [CO, 'el contador de la hora antes que el de la puerta', F('ticket_scans_despues'), '  perform 1 from event_dates where id = new.event_date_id for no key update;', '  perform 1 from event_dates where id = new.event_date_id for no key update;\n  update door_counts_hourly set scans_n = scans_n where false;', true],
  [CO, 'una función nueva que bloquea el contador sin la fecha', M, '-- ══ Concurrencia del escaneo ══', "create or replace function puerta_x(f bigint) returns int language plpgsql as $$ declare n int; begin select inside_n into n from door_counts where event_date_id = f for update; return n; end $$;\n-- ══ Concurrencia del escaneo ══", true],
  [CO, 'un escaneo en línea sin reintento', 'apps/web/lib/puerta.ts', '(await conReintento(() => db().query<FilaScan>(`select ${SCAN} from puerta_contar(', '(await (db().query<FilaScan>(`select ${SCAN} from puerta_contar(', true],
  [CO, 'el reintento no mira el abrazo mortal (40P01)', 'apps/web/lib/puerta.ts', 'if ((code === "40P01" || code === "40001") && intento < 3) continue;', 'if (code === "40001" && intento < 3) continue;', true],
  [CO, 'la lista de la noche sin reintento', 'apps/web/lib/puerta.ts', 'return await conReintento(() => tx(async (c) => {', 'return await (() => tx(async (c) => {', true],
  // (5) Lo que cambia la puerta desde el panel o el Super Admin, con su permiso.
  [PP, 'una acción del panel sin accesoPanel', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { ponerReglasAforo } from "@/lib/puerta-flujo";\nexport async function aforoX(negocio: string, ev: string) { return ponerReglasAforo(negocio, "", ev, { aforo: 1, avisoPct: 90, freno: true, cierre: null }, null); }', true],
  [PP, 'una acción del panel con otro negocio que el que pasó el permiso', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { revocarSesion } from "@/lib/puerta-flujo";\nexport async function revocarX(negocio: string, otro: string, ses: string) { const a = await entrar(negocio); if (!a) return null; return revocarSesion(otro, "", ses, "motivo"); }', true],
  [PP, 'marcar una entrega como negocio sin accesoPanel', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { entregar } from "@/lib/puerta-flujo";\nexport async function entregarX(negocio: string, f: string, op: string, t: string, tp: string) { return entregar({ negocio, actorId: "", fecha: f }, op, t, tp, 1); }', true],
  [PP, 'una acción del Super Admin sin staff()', 'apps/web/app/admin/acciones-eventos.ts', 'import { idioma } from "@/lib/idioma";', 'import { idioma } from "@/lib/idioma";\nimport { exportarAdmin } from "@/lib/puerta-flujo";\nexport async function expX(f: string, s: never) { return exportarAdmin(s, f, "asistencia", "motivo"); }', true],
  [RV, 'la nota de una mesa sin puerta_quien', F('puerta_mesa_nota'), "  s := puerta_quien(p_fecha, p_session, p_user, p_business);\n  if char_length(m) > 120", "  s := null;\n  if char_length(m) > 120", true],
  [PP, 'una nota de mesa desde el panel sin accesoPanel', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { notaMesa } from "@/lib/puerta-flujo";\nexport async function notaX(negocio: string, f: string, t: string) { return notaMesa({ negocio, actorId: "", fecha: f }, t, "x"); }', true],
  [PP, 'la lib cambia el estado de una incidencia sin s.puede', L, '  if (!s.puede("evt", "aprobar")) return no("No tienes permiso para esto.", "You are not allowed to do this.");\n', '', true],
  // (6) Paso 7 y 9 · Quién decide una incidencia lo dice la base; el reenvío del código sin el teléfono; el aviso de aforo real, una vez y en cada entrada.
  [DB, 'pasar la incidencia a cualquiera del equipo (sin mirar a quién)', F('puerta_incidencia_admin'), "  if p_owner is not null and not puerta_puede_decidir(p_owner, i.city_id, i.business_id) then raise exception 'puerta_inc_dueno: esa persona no decide incidencias de esa ciudad o de ese negocio'; end if;\n", '', true],
  [DB, 'cambiar una incidencia sin ser quien la decide', F('puerta_incidencia_admin'), "  if not puerta_puede_decidir(p_user, i.city_id, i.business_id) then raise exception 'puerta_inc_decide: no decides incidencias de esa ciudad o de ese negocio'; end if;\n", '', true],
  [DB, 'decidir una incidencia de su propio negocio', F('puerta_puede_decidir'), '\n     and not es_su_negocio(p_user, array[p_business])', '', true],
  [DB, 'decidir sin evt:aprobar', F('puerta_puede_decidir'), "p.action = 'aprobar' and p.allowed", "p.action = 'ver' and p.allowed", true],
  [DB, 'decidir una incidencia de otra ciudad', F('puerta_puede_decidir'), '(cardinality(m.cities) = 0 or p_city = any(m.cities))', 'true', true],
  [DB, 'la nota de quien no decide esa incidencia', F('puerta_incidencia_nota'), "  if not puerta_puede_decidir(p_user, i.city_id, i.business_id) then raise exception 'puerta_inc_decide: no decides incidencias de esa ciudad o de ese negocio'; end if;\n", '', true],
  [DB, 'quien es de ese negocio ve la nota interna', L, 'and not ($3::boolean and x.internal) order by x.id', 'order by x.id', true],
  [DB, 'exportar las fechas de su propio negocio', L, '      if (d.suyo) return no(', '      if (false) return no(', true],
  [DB, 'exportar sin mirar de quién es el negocio', L, 'es_su_negocio($3::uuid, array[e.business_id]) as suyo', 'false as suyo', true],
  [DB, 'la auditoría de la incidencia sin ciudad', L, "'door_incident', i.id::text, i.city_id, $3::jsonb", "'door_incident', i.id::text, null, $3::jsonb", true],
  [DB, 'la auditoría de la incidencia con $2 como texto y como bigint', L, "'door_incident', i.id::text, i.city_id, $3::jsonb", "'door_incident', $2, i.city_id, $3::jsonb", true],
  [RS, 'la acción devuelve el teléfono del portero', AP, 'r.tel, r.codigo);\n  return { ok: true, codigo: r.codigo };', 'r.tel, r.codigo);\n  return { ok: true, codigo: r.codigo, tel: r.tel };', true],
  [RS, 'el registro anota el teléfono entero', AP, 'telefono: `··${r.tel4}`', 'telefono: r.tel', true],
  [RS, 'reenviar con otro negocio que el del permiso', AP, 'const r = await reenviarCodigo(a.negocio.id, a.yo.id,', 'const r = await reenviarCodigo(negocio, a.yo.id,', true],
  [RS, 'descifrar el teléfono en otra función', E, 'export async function avisarInvitacion(', 'export function telDe(x: Buffer) { return descifrar(x); }\nexport async function avisarInvitacion(', true],
  [RS, 'reenviar a un portero ya activo', E, "and status = 'invited' for update", "and status in ('invited', 'active') for update", true],
  [RS, 'reenviar sin tope del día', F('door_staff_resends_antes'), "  if n >= cfg_int('puerta_reenvio_dia_max') then raise exception 'puerta_reenvio_tope: ya se mandó % veces hoy', n; end if;\n", '', true],
  [AV, 'el aviso apagado sale igual', F('puerta_aviso_aforo'), '  if r.event_id is not null and not r.capacity_alert then return null; end if;\n', '', true],
  [AV, 'el aviso de aforo en cada escaneo (sin una vez por fecha)', F('puerta_aviso_aforo'), 'on conflict (event_date_id, capacity) do nothing returning * into x;', 'returning * into x;', true],
  [AV, 'el aviso de aforo una sola vez aunque el dueño suba el aforo', F('puerta_aviso_aforo'), 'on conflict (event_date_id, capacity) do nothing returning * into x;', 'on conflict (event_date_id) do nothing returning * into x;', true],
  [AV, 'el aviso que no salió no se vuelve a intentar', F('puerta_aviso_aforo'), '  if x.event_date_id is null then select * into x from door_capacity_alerts where event_date_id = p_fecha and capacity = a and sent_at is null; end if;\n', '', true],
  [AV, 'la marca del aviso antes de mandarlo', L, '    if (ok) await db().query(`select puerta_aviso_aforo_enviado($1::bigint, $2::int)`, [fecha, x.aforo]);\n', '', true],
  [AV, 'la marca del aviso aunque no salga', L, '    if (ok) await db().query(`select puerta_aviso_aforo_enviado(', '    await db().query(`select puerta_aviso_aforo_enviado(', true],
  [AV, 'el aviso de aforo se puede cambiar entero', F('door_capacity_alerts_antes'), 'if old.sent_at is null and new.sent_at is not null and (new.event_date_id', 'if (new.event_date_id', true],
  [AV, 'el aviso de aforo se puede borrar', F('door_capacity_alerts_antes'), "  if tg_op = 'DELETE' then raise exception 'el aviso de aforo no se borra'; end if;\n", '', true],
  [AV, 'el aviso de aforo por SMS', M, "('puerta_aforo', 'biz', null, false, 'nunca', true, 'negocio'", "('puerta_aforo', 'biz', null, true, 'siempre', true, 'negocio'", true],
  [AV, 'la entrada a mano no avisa del aforo', P, '[e.id, ctx.sesion, ctx.userId, ticketId, e.dir, e.n, m, e.at]))).rows[0]!;\n    await trasEntrar(ctx.fecha, sc.result, sc.direction, sc.admits_n);', '[e.id, ctx.sesion, ctx.userId, ticketId, e.dir, e.n, m, e.at]))).rows[0]!;', true],
  [AV, 'la cola sin conexión no avisa del aforo', Y, '    if (f) await (await import("./puerta-flujo")).avisoAforo(f);\n', '', true],
  [AV, 'el aviso al dueño sin la marca de una vez', L, 'unaVez: `puerta_aforo:${fecha}:${x.aforo}`', 'unaVez: undefined', true],
  // Controles: no deben caer.
  [DB, 'control: otro texto del error de quien la recibe', F('puerta_incidencia_admin'), 'puerta_inc_dueno: esa persona no decide incidencias', 'puerta_inc_dueno: esa persona no puede decidir incidencias', false],
  [RS, 'control: otro texto del aviso del tope', E, 'Ya le mandaste el código varias veces hoy. Prueba mañana.', 'Ya le mandaste el código varias veces hoy. Prueba otra vez mañana.', false],
  [AV, 'control: otro comentario en la subida de la cola', Y, '// Lo que entró sin señal también cuenta para el aviso', '// Lo que entró sin conexión también cuenta para el aviso', false],
  [PP, 'control: la acción del panel pasa por entrar() y usa ESE negocio', AP, 'import type { Res } from "./acciones";', 'import type { Res } from "./acciones";\nimport { ponerReglasAforo } from "@/lib/puerta-flujo";\nexport async function aforoX(negocio: string, ev: string) { const a = await entrar(negocio); if (!a) return null; return ponerReglasAforo(negocio, "", ev, { aforo: 1, avisoPct: 90, freno: true, cierre: null }, null); }', false],
  [PP, 'control: la acción del Super Admin con requerir("evt", …)', 'apps/web/app/admin/acciones-eventos.ts', 'import { idioma } from "@/lib/idioma";', 'import { idioma } from "@/lib/idioma";\nimport { exportarAdmin } from "@/lib/puerta-flujo";\nexport async function expX(f: string) { const s = await requerir("evt", "exportar"); return exportarAdmin(s, f, "asistencia", "motivo"); }', false],
  [CO, 'control: una función que solo lee el contador (sin bloquear)', M, '-- ══ Concurrencia del escaneo ══', "create or replace function puerta_x(f bigint) returns int language sql stable as $$ select inside_n from door_counts where event_date_id = f limit 1 $$;\n-- ══ Concurrencia del escaneo ══", false],
  [RV, 'control: otro comentario en la migración', M, '-- ══ 4 · Lo que se entrega en la puerta ══', '-- ══ 4 · Lo que se entrega en la puerta (pulseras, paquetes) ══', false],
  [SD, 'control: otro texto de error al exportar', L, 'return no("Esa exportación no existe.", "That export does not exist.");', 'return no("Esa exportación no existe todavía.", "That export does not exist yet.");', false],
  [SD, 'control: el Super Admin sí lee la línea de tiempo (incidenciaAdmin)', L, 'from door_incident_events x where x.incident_id = $1::bigint and not ($3::boolean and x.internal) order by x.id limit 200', 'from door_incident_events x where x.incident_id = $1::bigint and not ($3::boolean and x.internal) order by x.at, x.id limit 200', false],
  [LI, 'control: la app cierra una sesión (no es un libro)', L, '/* ── §3 pan-historial', 'export async function cerrarYa(id: string) { await db().query(`update door_sessions set ended_at = now() where id = $1::bigint`, [id]); }\n/* ── §3 pan-historial', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada defecto de la clase lo caza su guardián de la puerta (0319)');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
