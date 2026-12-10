// Prueba al revés del encargo «Puerta · base y concurrencia» (puerta-flujo-completo.md §9 pasos 2 y 3, migración 0319, lib/puerta-flujo.ts). Tres
// guardianes nuevos: puertaRevocadaNoEscanea (revocado no escanea ni sube su cola; sin sesión viva o sin ser el negocio dueño no se marca nada; el aforo
// con el freno al 100 % no se pasa), puertaFlujoSinDatos (el panel no ve la nota interna; los CSV sin teléfonos, correos ni montos, con door_exports y
// csv(); la lista siempre con evento y fecha) y puertaLibrosSoloInsercion (línea de tiempo, entregas y exportaciones de solo inserción). Solo textos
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
const RV = 'puertaRevocadaNoEscanea', SD = 'puertaFlujoSinDatos', LI = 'puertaLibrosSoloInsercion';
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
  [RV, 'una entrega sin puerta_quien', F('puerta_entrega'), "  s := puerta_quien(p_fecha, p_session, p_user, p_business);\n  if p_delta is null", "  s := null;\n  if p_delta is null", true],
  [RV, 'el aforo compara sin bloquear la fecha', F('puerta_registrar'), '    select * into d from event_dates where id = s.event_date_id for no key update;', '    select * into d from event_dates where id = s.event_date_id;', true],
  [RV, 'la fecha con «for update» (abrazo mortal entre dos puertas: el escaneo ya tiene su «key share»)', F('puerta_registrar'), '    select * into d from event_dates where id = s.event_date_id for no key update;', '    select * into d from event_dates where id = s.event_date_id for update;', true],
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
  [SD, 'exportar del negocio sin door_exports', L, "      await c.query(`insert into door_exports (event_id, event_date_id, business_id, city_id, kind, by_user, by_role, rows_n) values ($1::bigint, $2::bigint, '', '', $3, $4, 'negocio', $5)`,\n        [eventoId, fecha, tipo, actorId, x.filas.length]);\n", '', true],
  [SD, 'el CSV sin csv() (fórmulas sin neutralizar)', L, 'csv: csv(x.cab, x.filas), filas: x.filas.length };', 'csv: [x.cab, ...x.filas].map((f) => f.join(",")).join("\\n"), filas: x.filas.length };', true],
  [SD, 'el Super Admin exporta sin evt:exportar', L, '  if (!s.puede("evt", "exportar")) return no("No tienes permiso para exportar.", "You are not allowed to export.");\n', '', true],
  [SD, 'el Super Admin exporta sin motivo', L, '  if (m.length < 5) return no(', '  if (m.length < 0) return no(', true],
  [SD, 'el negocio exporta la auditoría', L, 'if (!["asistencia", "cierre", "historial"].includes(tipo))', 'if (!["asistencia", "cierre", "historial", "auditoria_escaneos"].includes(tipo))', true],
  [SD, 'el negocio exporta otra fecha', L, 'and e.id = $2::bigint and e.business_id = $3`, [fecha, eventoId, negocio]', 'and e.id = $2::bigint and $3::text is not null`, [fecha, eventoId, negocio]', true],
  [SD, 'las mesas de una fecha sin el evento', L, 'where t.event_id = $2::bigint and t.event_date_id = $1::bigint and t.status in', 'where t.event_date_id = $1::bigint and $2::bigint is not null and t.status in', true],
  [SD, 'el historial sin el evento', L, "where x.event_id = $1::bigint and x.event_date_id = $2::bigint and ($3::text is null", "where x.event_date_id = $2::bigint and $1::bigint is not null and ($3::text is null", true],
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
  // Controles: no deben caer.
  [RV, 'control: otro comentario en la migración', M, '-- ══ 4 · Lo que se entrega en la puerta ══', '-- ══ 4 · Lo que se entrega en la puerta (pulseras, paquetes) ══', false],
  [SD, 'control: otro texto de error al exportar', L, 'return no("Esa exportación no existe.", "That export does not exist.");', 'return no("Esa exportación no existe todavía.", "That export does not exist yet.");', false],
  [SD, 'control: el Super Admin sí lee la línea de tiempo completa (incidenciaAdmin)', L, 'from door_incident_events x where x.incident_id = $1::bigint order by x.id limit 200', 'from door_incident_events x where x.incident_id = $1::bigint order by x.at, x.id limit 200', false],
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
