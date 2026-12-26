import "server-only";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import { csv } from "./csv";
import { db, enTx, tx } from "./db";
import { NEGOCIO_DELICADO, rotuloReservado } from "./delicado-equipo";
import type { CtxPuerta } from "./puerta";
import { hora12, hora12s, MOTIVOS_DESHACER, nombreCorto, puertaClave, type Bi, type Resultado } from "./puerta-comun";

/* 9 dic · La Puerta, flujo completo: lo del servidor que usarán la app del portero, el panel del negocio y el Super Admin (docs/diseno/plan/
   puerta-flujo-completo.md §1–§5, §7; migración 0319). Las pantallas se conectan en otros encargos; aquí solo funciones del servidor.
   - Quién: el portero llega con su CtxPuerta (accesoPuerta) y la base vuelve a revisar SU sesión viva (puerta_sesion); el negocio llega con su id
     ya revisado por accesoPanel(negocio, "evt") en la acción, y la base vuelve a revisar que el evento sea suyo; el Super Admin llega con Staff
     (requerir) y cada función mira su permiso y sus ciudades; la base exige además que sea del equipo (y evt:exportar para exportar).
   - Lo que se ve de una persona: nombre + inicial, tipo de boleto y los últimos 4 del código. Nunca teléfonos, correos ni montos (D1; guardianes
     sinVentaEnLaPuerta y puertaFlujoSinDatos). La nota interna del Super Admin nunca sale por el panel: el panel lee door_incident_events_negocio.
   - El monitor lee contadores que lleva la base (door_counts, door_counts_hourly, event_dates): nunca cuenta escaneos al cargar.
   - Todo lo que cambia queda: auditoría en la misma transacción (audit_entries) o tablas de solo inserción (door_incident_events, table_handouts,
     door_exports). */
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const limpio = (t: unknown, max: number) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/* Un error de la base de la puerta → mensaje para la persona (sin detalles internos). Lo que no es de la puerta se lanza. */
function errBase(e: unknown): No {
  const m = String((e as { message?: string })?.message ?? "");
  const T: [RegExp, string, string][] = [
    [/puerta_cerrada|puerta_sin_acceso/, "Ya no tienes acceso a esta puerta.", "You no longer have access to this door."],
    [/puerta_evento_ajeno|puerta_inc_ajena|puerta_revocar/, "Eso no es de tu negocio o ya cambió.", "That is not yours or it already changed."],
    [/puerta_inc_escalada/, "Esa incidencia ya está con To’Latino.", "That incident is already with To’Latino."],
    [/puerta_inc_cerrada/, "Esa incidencia ya se cerró.", "That incident is already closed."],
    [/puerta_inc_no_escalada/, "Esa incidencia no está escalada.", "That incident is not escalated."],
    [/puerta_inc_resuelta/, "Esa incidencia ya se resolvió.", "That incident is already resolved."],
    [/puerta_no_equipo/, "Solo el equipo de To’Latino.", "To’Latino team only."],
    [/puerta_inc_decide/, "No decides incidencias de esa ciudad o de ese negocio.", "You do not handle incidents in that city or for that business."],
    [/puerta_inc_dueno/, "Esa persona no puede tenerla: no decide incidencias de esa ciudad o es de ese negocio.", "That person cannot take it: they do not handle incidents in that city or they belong to that business."],
    [/puerta_reenvio_tope/, "Ya le mandaste el código varias veces hoy. Prueba mañana.", "You already sent the code several times today. Try tomorrow."],
    [/puerta_reenvio/, "Ese portero ya no está invitado.", "That door staffer is no longer invited."],
    [/puerta_motivo/, "Escribe el motivo.", "Write the reason."],
    [/puerta_nota/, "Escribe el mensaje.", "Write the message."],
    [/puerta_estado/, "Ese estado no existe.", "That status does not exist."],
    [/puerta_entrega_tope/, "Ya se entregó todo lo que le toca (o no hay nada que quitar).", "Everything owed was already handed out (or there is nothing to take back)."],
    [/puerta_entrega_no_aplica/, "Eso no se le entrega a este boleto.", "That is not handed out to this ticket."],
    [/puerta_entrega_ajena/, "Esas mesas o tipos no son de este evento.", "Those tables or types are not from this event."],
    [/puerta_entrega(:|_)/, "No se pudo registrar la entrega.", "The handout could not be recorded."],
    [/puerta_mesa/, "Ese grupo no tiene mesa en esta fecha.", "That group has no table on this date."],
    [/puerta_exportar/, "No tienes permiso para exportar.", "You are not allowed to export."],
  ];
  for (const [re, es, en] of T) if (re.test(m)) return no(es, en);
  throw e;
}

/* Quién lee una fecha: el negocio dueño (su id: la consulta pide events.business_id) o la puerta (CtxPuerta: SU fecha y SU evento, nunca los que mande
   el cliente). Sin esto, conocer el id de una fecha bastaba para leer el monitor, las mesas o el historial de otro negocio (IDOR). */
export type Quien = { negocio: string } | { puerta: CtxPuerta };
const DE_NEG = `exists (select 1 from event_dates dn join events en on en.id = dn.event_id where dn.id = $1::bigint and en.business_id = $2)`;
function dueno(q: Quien, fecha: string, evento?: string): string | null {
  if ("puerta" in q) return q.puerta.fecha === String(fecha) && (evento === undefined || q.puerta.evento === String(evento)) ? q.puerta.negocio : null;
  return q.negocio || null;
}

/* ── §7.10 · El monitor en vivo: cuatro cifras, por puerta, por hora y el aforo vigente (solo contadores de la base) ── */
export type Monitor = {
  adentro: number; entraron: number; rechazados: number; repetidos: number; aforo: number; pct: number; aviso: boolean; alertaPct: number; alerta: boolean; lleno: boolean; freno: boolean;
  puertas: { puerta: string; adentro: number; entraron: number; rechazados: number; repetidos: number; cap: number }[];
  horas: { h: string; entraron: number; salieron: number; rechazados: number }[];
};
export async function monitorPuerta(q: Quien, fecha: string): Promise<Monitor | null> {
  const neg = dueno(q, fecha);
  if (!ID.test(String(fecha ?? "")) || !neg) return null;
  const [F, P, H] = await Promise.all([
    db().query<{ adentro: number; entraron: number; aforo: number; aviso: boolean; alerta: number; freno: boolean; caps: Record<string, number> }>(
      `select d.inside_n as adentro, d.entered_n as entraron, puerta_aforo(d.id) as aforo, coalesce(r.capacity_alert, true) as aviso, coalesce(r.capacity_alert_pct, cfg_int('puerta_aforo_alerta_pct'))::int as alerta,
              coalesce(r.capacity_stop, true) as freno, e.door_caps as caps
         from event_dates d join events e on e.id = d.event_id left join event_door_rules r on r.event_id = e.id where d.id = $1::bigint and e.business_id = $2`, [fecha, neg]),
    db().query<{ puerta: string; adentro: number; entraron: number; rechazados: number; repetidos: number }>(
      `select door_name as puerta, inside_n as adentro, entered_n as entraron, rejected_n as rechazados, dup_n as repetidos from door_counts where event_date_id = $1::bigint and ${DE_NEG} order by entered_n desc, door_name limit 12`, [fecha, neg]),
    db().query<{ h: string; entraron: number; salieron: number; rechazados: number }>(
      `select to_char(h.hour_at at time zone c.timezone, 'HH24:MI') as h, sum(h.entered_n)::int as entraron, sum(h.exited_n)::int as salieron, sum(h.rejected_n)::int as rechazados
         from door_counts_hourly h join cities c on c.id = h.city_id where h.event_date_id = $1::bigint and ${DE_NEG} group by h.hour_at, c.timezone order by h.hour_at limit 48`, [fecha, neg]),
  ]);
  const f = F.rows[0];
  if (!f) return null;
  const rech = P.rows.reduce((a, x) => a + x.rechazados, 0), rep = P.rows.reduce((a, x) => a + x.repetidos, 0);
  const pct = f.aforo > 0 ? Math.round((f.adentro * 100) / f.aforo) : 0;
  return { adentro: f.adentro, entraron: f.entraron, rechazados: rech, repetidos: rep, aforo: f.aforo, pct, aviso: f.aviso, alertaPct: f.alerta, alerta: f.aviso && f.aforo > 0 && pct >= f.alerta,
    lleno: f.aforo > 0 && f.adentro >= f.aforo, freno: f.freno, puertas: P.rows.map((x) => ({ ...x, cap: Number(f.caps?.[x.puerta] ?? 0) })),
    horas: H.rows.map((x) => ({ ...x, h: hora12(x.h) })) };
}

/* ── §7.3 · Reglas de aforo y hora de cerrar (el negocio). Cambiar el aforo pide motivo; antes y después quedan en audit_entries (la base). ── */
export type ReglasAforo = { aforo: number | null; aviso: boolean; avisoPct: number; freno: boolean; cierre: string | null };
export async function reglasAforo(negocio: string, eventoId: string, cx?: PoolClient /* con cx: cierra el evento hasta el final de esa transacción */): Promise<ReglasAforo | null> {
  if (!ID.test(String(eventoId ?? ""))) return null;
  // El candado va en su propia consulta, ANTES: quien espera tiene que leer las reglas ya guardadas por el otro, no la foto de antes de esperar.
  if (cx) await cx.query(`select 1 from events where id = $1::bigint for no key update`, [eventoId]);
  const r = (await (cx ?? db()).query<{ ok: boolean; aforo: number | null; on: boolean | null; aviso: number; freno: boolean | null; cierre: string | null }>(
    `select true as ok, r.capacity as aforo, r.capacity_alert as on, coalesce(r.capacity_alert_pct, cfg_int('puerta_aforo_alerta_pct'))::int as aviso, r.capacity_stop as freno, to_char(r.door_close_at, 'HH24:MI') as cierre
       from events e left join event_door_rules r on r.event_id = e.id where e.id = $1::bigint and e.business_id = $2`, [eventoId, negocio])).rows[0];
  if (!r) return null;
  return { aforo: r.aforo, aviso: r.on ?? true, avisoPct: r.aviso, freno: r.freno ?? true, cierre: r.cierre };
}
export async function ponerReglasAforo(negocio: string, actorId: string, eventoId: string, x: ReglasAforo, motivo: string | null, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!ID.test(String(eventoId ?? ""))) return no("Ese evento no existe.", "That event does not exist.");
  const aforo = x.aforo == null ? null : Math.floor(Number(x.aforo)), aviso = Math.floor(Number(x.avisoPct));
  if (aforo !== null && !(aforo >= 1 && aforo <= 100000)) return no("El aforo va de 1 a 100,000.", "Capacity goes from 1 to 100,000.");
  if (!(aviso >= 50 && aviso <= 100)) return no("El aviso va del 50 % al 100 %.", "The alert goes from 50% to 100%.");
  const cierre = x.cierre == null ? null : String(x.cierre);
  if (cierre !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cierre)) return no("La hora de cerrar va como 01:30.", "Closing time goes like 01:30.");
  try {
    await enTx(cx, (c) => c.query(`select puerta_reglas_poner($1::bigint, $2, $3, $4, $5, $6, $7::time, $8, $9)`, [eventoId, negocio, actorId, aforo, aviso, !!x.freno, cierre, motivo ? limpio(motivo, 300) : null, x.aviso !== false]));
    return { ok: true };
  } catch (e) { return errBase(e); }
}
/* Cada interruptor del panel cambia SOLO lo suyo, sobre lo que hay guardado en ese momento y con el evento cerrado: una pantalla sin refrescar (o dos personas a la
   vez) no puede devolver las otras reglas a como estaban; el freno al 100 % no se apaga por tocar el aviso (pta9c, 23 dic). */
export async function cambiarReglasAforo(negocio: string, actorId: string, eventoId: string, cambio: Partial<ReglasAforo>, motivo: string | null, cx?: PoolClient): Promise<{ ok: true } | No> {
  return enTx(cx, async (c) => {
    const r = await reglasAforo(negocio, eventoId, c);
    return r ? ponerReglasAforo(negocio, actorId, eventoId, { ...r, ...cambio }, motivo, c) : no("Ese evento no es de tu negocio.", "That event is not yours.");
  });
}
/* El aviso al dueño al llegar al % del aforo (push y campana del panel; sin SMS): una vez por fecha. La base decide si toca (encendido, con aforo, adentro ≥ %)
   y deja la marca en la misma sentencia (door_capacity_alerts: dos puertas a la vez → un aviso); aquí solo se manda lo que la base devolvió. Lo llaman las
   entradas de la puerta (QR, a mano, RSVP, contador, la Noche y la cola sin conexión) después de escribir; nunca rompe la entrada. */
export async function avisoAforo(fecha: string): Promise<boolean> {
  if (!ID.test(String(fecha ?? ""))) return false;
  try {
    const x = (await db().query<{ neg: string; ev: string; titulo: Bi; pct: number; adentro: number; aforo: number }>(
      `select a.business_id as neg, a.event_id::text as ev, e.title as titulo, a.pct, a.inside_n as adentro, a.capacity as aforo
         from puerta_aviso_aforo($1::bigint) a join events e on e.id = a.event_id where a.event_date_id is not null`, [fecha])).rows[0];
    if (!x) return false;
    // Una vez por fecha y aforo (notif_once); solo si salió se marca (sent_at): si falla, la próxima entrada lo vuelve a intentar.
    const ok = await (await import("./avisos")).avisarNegocio(x.neg, "puerta_aforo", { evento: x.titulo, pct: String(x.pct), adentro: String(x.adentro), aforo: String(x.aforo) },
      { href: `/panel/${x.neg}/eventos?det=door:${x.ev}@${fecha}.vivo`, ref: ["event_date", String(fecha)], unaVez: `puerta_aforo:${fecha}:${x.aforo}` });
    if (ok) await db().query(`select puerta_aviso_aforo_enviado($1::bigint, $2::int)`, [fecha, x.aforo]);
    return ok;
  } catch (e) { console.error(`[puerta] aviso de aforo ${fecha}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; }
}
/* «Subir el aforo» desde el monitor: lo demás de las reglas queda igual; el cambio y su motivo quedan en el registro del negocio. */
export async function subirAforo(negocio: string, actorId: string, eventoId: string, nuevo: number, motivo: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (limpio(motivo, 300).length < 3) return no("Escribe por qué cambias el aforo.", "Write why you are changing the capacity.");
  return cambiarReglasAforo(negocio, actorId, eventoId, { aforo: Math.floor(Number(nuevo)) }, motivo, cx);
}

/* ── §7.1–2 · Incidencias: el negocio escala y responde; el Super Admin cambia estado, dueño y escribe (nota interna o al negocio) ── */
export async function subirIncidenciaATolatino(negocio: string, actorId: string, id: string, motivo: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!ID.test(String(id ?? ""))) return no("Esa incidencia no existe.", "That incident does not exist.");
  try { await enTx(cx, (c) => c.query(`select puerta_escalar($1::bigint, $2, $3, $4)`, [id, negocio, actorId, limpio(motivo, 300)])); return { ok: true }; }
  catch (e) { return errBase(e); }
}
export async function responderIncidencia(negocio: string, actorId: string, id: string, texto: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!ID.test(String(id ?? ""))) return no("Esa incidencia no existe.", "That incident does not exist.");
  try { await enTx(cx, (c) => c.query(`select puerta_incidencia_responder($1::bigint, $2, $3, $4)`, [id, negocio, actorId, String(texto ?? "").trim().slice(0, 1000)])); return { ok: true }; }
  catch (e) { return errBase(e); }
}
export type Linea = { kind: string; de: string | null; a: string | null; texto: string; quien: string; hora: string };
/* El PANEL: la incidencia de SU negocio con su línea de tiempo SIN la nota interna (la vista door_incident_events_negocio no la trae). */
export async function incidenciaNegocio(negocio: string, id: string) {
  if (!ID.test(String(id ?? ""))) return null;
  const i = (await db().query<{ id: string; kind: string; nota: string; st: string; escalada: boolean; estado: string | null; vence: string | null; tz: string }>(
    `select i.id::text, i.kind, i.note as nota, i.status as st, i.escalated_at is not null as escalada, i.admin_state as estado,
            to_char(i.due_at at time zone c.timezone, 'HH24:MI') as vence, c.timezone as tz
       from door_incidents i join cities c on c.id = i.city_id where i.id = $1::bigint and i.business_id = $2`, [id, negocio])).rows[0];
  if (!i) return null;
  const L = (await db().query<Linea>(
    `select x.kind, x.from_state as de, x.to_state as a, x.body as texto, x.by_role as quien, to_char(x.at at time zone $2, 'HH24:MI') as hora
       from door_incident_events_negocio x where x.incident_id = $1::bigint and x.business_id = $3 order by x.id limit 200`, [id, i.tz, negocio])).rows;
  return { ...i, vence: hora12(i.vence), linea: L.map((x) => ({ ...x, hora: hora12(x.hora) })) };
}

export type FilaCola = { id: string; kind: string; titulo: string; estado: string; prioridad: string; vence: string; vencida: boolean; negocio: string; evento: Bi; ciudad: string; origen: string; dueno: string | null; cursor: string };
const CIUDAD = `(cardinality($1::text[]) = 0 or i.city_id = any($1::text[]))`;
/* Los tipos de la cola (pantalla 42, chips «TIPO»): cada uno, qué incidencias junta. «Sin conexión» = lo que la puerta dejó entrar sin señal y no valía (sin_valor) o
   ya había entrado (el duplicado automático); «Duplicado o reventa» = el duplicado que reportó alguien y los intentos en serie con el mismo QR. */
export const TIPOS_COLA = ["seguridad", "duplicado", "sin_conexion", "devolucion", "edad"] as const;
const COND_TIPO: Record<(typeof TIPOS_COLA)[number], string> = {
  seguridad: "i.kind = 'seguridad'", duplicado: "(i.kind = 'serie' or (i.kind = 'duplicado' and not i.auto))", sin_conexion: "(i.kind = 'sin_valor' or (i.kind = 'duplicado' and i.auto))",
  devolucion: "i.kind = 'devolucion'", edad: "i.kind = 'edad'",
};
/* El Super Admin · cola de incidencias escaladas de todas sus ciudades: por plazo (la que vence antes primero), con cursor (due_at en µs|id). Usa los
   índices de 0319 (door_incidents_cola_idx: abiertas por (due_at, id); door_incidents_cola_estado_idx: por estado), sin ordenar por una expresión.
   Las resueltas son las de los últimos 7 días (lo mismo que cuenta «RESUELTAS · 7 DÍAS»; las viejas siguen en la auditoría de su fecha).
   El título es lo que escribió quien la abrió (la nota del portero o del negocio; nunca la nota interna, que vive en la línea de tiempo). */
export async function colaIncidencias(s: Staff, estado: string | null, cursor: string | null, tipo: string | null = null): Promise<{ filas: FilaCola[]; siguiente: string | null }> {
  if (!s.puede("evt", "ver")) return { filas: [], siguiente: null };
  const E = ["nueva", "en_revision", "esperando_negocio", "resuelta"];
  const est = estado && E.includes(estado) ? estado : null;
  const tp = tipo && (TIPOS_COLA as readonly string[]).includes(tipo) ? (tipo as (typeof TIPOS_COLA)[number]) : null;
  const cur = cursor && /^\d{13,17}\|\d{1,18}$/.test(cursor) ? cursor.split("|") : null;
  const r = (await db().query<FilaCola & { ms: string }>(
    `select i.id::text, i.kind, i.note as titulo, i.admin_state as estado, i.priority as prioridad, to_char(i.due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, i.due_at < now() as vencida,
            b.name as negocio, e.title as evento, c.name as ciudad, i.source as origen, f.first_name as dueno, (extract(epoch from i.due_at) * 1000000)::bigint::text as ms
       from door_incidents i join businesses b on b.id = i.business_id join events e on e.id = i.event_id join cities c on c.id = i.city_id left join users f on f.id = i.admin_owner_id
      where i.escalated_at is not null and ${CIUDAD} and ${est ? "i.admin_state = $2" : "i.admin_state <> 'resuelta' and $2::text is null"} and ${tp ? COND_TIPO[tp] : "true"}
        and (i.admin_state <> 'resuelta' or i.resolved_at > now() - interval '7 days')
        and ($3::bigint is null or (i.due_at, i.id) > (timestamptz 'epoch' + $3::bigint * interval '1 microsecond', $4::bigint))
      order by i.due_at, i.id limit 51`, [s.cities, est, cur?.[0] ?? null, cur?.[1] ?? null])).rows;
  const L = r.slice(0, 50).map(({ ms, ...x }) => ({ ...x, cursor: `${ms}|${x.id}` }));
  return { filas: L, siguiente: r.length > 50 ? L.at(-1)!.cursor : null };
}
/* El detalle en el Super Admin (pantalla 43): con la nota interna (el negocio nunca la ve), los escaneos del boleto relacionados, la línea de tiempo y, en la
   MISMA consulta, la ciudad, quién la tiene, quién la escaló, la puerta y el portero, el plazo exacto, lo que se dijo al resolverla y si es de un negocio de
   quien mira (la base: es_su_negocio). Solo de una incidencia escalada de las ciudades del equipo. Si es de un negocio de quien mira (dueño o de su equipo),
   la línea de tiempo sale SIN la nota interna, filtrada en la consulta: lo que el equipo escribe sobre ese negocio no lo lee su propia gente (clase de la 0260). */
export async function incidenciaAdmin(s: Staff, id: string) {
  if (!s.puede("evt", "ver") || !ID.test(String(id ?? ""))) return null;
  const i = (await db().query<{ id: string; kind: string; nota: string; st: string; estado: string; prioridad: string; vence: string; negocio: string; evento: Bi; tz: string; code4: string | null; tid: string | null; fecha: string;
    ciudad: string; dn: string | null; dl: string | null; duenoId: string | null; en: string | null; el: string | null; motivoEscala: string | null; puerta: string | null; portero: string | null; origen: string; dia: string; h0: string;
    venceIso: string; resolucion: string | null; deSuNegocio: boolean }>(
    `select i.id::text, i.kind, i.note as nota, i.status as st, i.admin_state as estado, i.priority as prioridad, to_char(i.due_at at time zone c.timezone, 'HH24:MI') as vence,
            b.name as negocio, e.title as evento, c.timezone as tz, right(t.code, 4) as code4, i.ticket_id::text as tid, i.event_date_id::text as fecha,
            c.name as ciudad, ow.first_name as dn, ow.last_name as dl, i.admin_owner_id::text as "duenoId", esc.first_name as en, esc.last_name as el, i.escalation_reason as "motivoEscala",
            ss.door_name as puerta, coalesce(ds.display_name, nullif(pu.first_name, '')) as portero, i.source as origen, d.local_date::text as dia, to_char(d.starts_at at time zone c.timezone, 'HH24:MI') as h0,
            to_char(i.due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "venceIso", i.resolution_reason as resolucion, es_su_negocio($3::uuid, array[i.business_id]) as "deSuNegocio"
       from door_incidents i join businesses b on b.id = i.business_id join events e on e.id = i.event_id join cities c on c.id = i.city_id join event_dates d on d.id = i.event_date_id
       left join tickets t on t.id = i.ticket_id left join users ow on ow.id = i.admin_owner_id left join users esc on esc.id = i.escalated_by
       left join door_sessions ss on ss.id = i.session_id left join door_staff ds on ds.id = ss.door_staff_id left join users pu on pu.id = ss.user_id
      where i.id = $2::bigint and i.escalated_at is not null and ${CIUDAD}`, [s.cities, id, s.id])).rows[0];
  if (!i) return null;
  const [L, S] = await Promise.all([
    db().query<Linea & { interna: boolean }>(
      `select x.kind, x.from_state as de, x.to_state as a, x.body as texto, x.by_role as quien, to_char(x.at at time zone $2, 'HH24:MI') as hora, x.internal as interna
         from door_incident_events x where x.incident_id = $1::bigint and not ($3::boolean and x.internal) order by x.id limit 200`, [id, i.tz, i.deSuNegocio]),
    i.tid ? db().query<{ res: Resultado; puerta: string; hora: string; offline: boolean; primero: boolean }>(
      `select x.result as res, x.door_name as puerta, to_char(x.at_eff at time zone $3, 'HH24:MI') as hora, x.offline, x.first_scan_id is null and x.resolution = 'accepted' as primero
         from ticket_scans_ef x where x.ticket_id = $1::bigint and x.event_date_id = $2::bigint order by x.at_eff, x.at_server, x.id limit 50`, [i.tid, i.fecha, i.tz]) : Promise.resolve({ rows: [] }),
  ]);
  const { dn, dl, en, el, ...x } = i;
  return { ...x, vence: hora12(i.vence), h0: hora12(i.h0), dueno: dn ? nombreCorto(dn, dl) : null, escalo: en ? nombreCorto(en, el) : null,
    linea: L.rows.map((y) => ({ ...y, hora: hora12(y.hora) })), escaneos: S.rows.map((y) => ({ ...y, hora: hora12(y.hora) })) };
}
async function enCiudad(s: Staff, id: string): Promise<boolean> {
  return !!(await db().query(`select 1 from door_incidents i where i.id = $2::bigint and ${CIUDAD}`, [s.cities, id])).rowCount;
}
/* Cambiar estado (en_revision · esperando_negocio · resuelta con motivo) y/o dueño. evt:aprobar; la base exige que sea del equipo. */
export async function estadoIncidencia(s: Staff, id: string, estado: string | null, dueno: string | null, motivo: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!s.puede("evt", "aprobar")) return no("No tienes permiso para esto.", "You are not allowed to do this.");
  if (!ID.test(String(id ?? "")) || !(await enCiudad(s, id))) return no("Esa incidencia no existe.", "That incident does not exist.");
  if (dueno !== null && !UUID.test(dueno) && !/^[0-9a-f-]{36}$/i.test(dueno)) return no("Ese dueño no existe.", "That owner does not exist.");
  try {
    await enTx(cx, async (c) => {
      await c.query(`select puerta_incidencia_admin($1::bigint, $2, $3, $4::uuid, $5)`, [id, s.id, estado, dueno, limpio(motivo, 300)]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
                     select 'staff', $1, 'puerta.incidencia', 'door_incident', i.id::text, i.city_id, $3::jsonb, $4 from door_incidents i where i.id = $2::bigint`,
        [s.id, id, JSON.stringify({ estado, dueno }), limpio(motivo, 300) || null]);
    });
    return { ok: true };
  } catch (e) { return errBase(e); }
}
/* Nota interna (solo el equipo) o mensaje al negocio. */
export async function notaIncidencia(s: Staff, id: string, tipo: "nota_interna" | "mensaje_negocio", texto: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!s.puede("evt", "aprobar")) return no("No tienes permiso para esto.", "You are not allowed to do this.");
  if (!ID.test(String(id ?? "")) || !(await enCiudad(s, id))) return no("Esa incidencia no existe.", "That incident does not exist.");
  if (tipo !== "nota_interna" && tipo !== "mensaje_negocio") return no("Ese tipo no existe.", "That type does not exist.");
  try { await enTx(cx, (c) => c.query(`select puerta_incidencia_nota($1::bigint, $2, $3, $4)`, [id, s.id, tipo, String(texto ?? "").trim().slice(0, 1000)])); return { ok: true }; }
  catch (e) { return errBase(e); }
}

/* ── §7.7 · Revocar el teléfono de un portero (el negocio), con quién y por qué ── */
export async function revocarSesion(negocio: string, actorId: string, sesion: string, motivo: string, cx?: PoolClient): Promise<{ ok: true } | No> {
  if (!ID.test(String(sesion ?? ""))) return no("Esa puerta no existe.", "That door does not exist.");
  // S-67 · Primero el candado de los aparatos y después la fila, igual que al abrir: ni bloqueo mutuo ni una puerta que nace mientras se revoca.
  try { await enTx(cx, async (c) => { await c.query(`select pg_advisory_xact_lock(hashtextextended('puerta-aparatos:' || $1, 0))`, [negocio]); return c.query(`select puerta_revocar($1::bigint, $2, $3, $4)`, [sesion, negocio, actorId, limpio(motivo, 200)]); }); return { ok: true }; }
  catch (e) { return errBase(e); }
}

/* ── §7.4–6 · Mesas: qué se entrega, la llegada y las entregas (la puerta con su sesión o el negocio desde el panel) ── */
export type TipoEntrega = { id?: string; nombre: Bi; por: "persona" | "mesa"; cantidad: number; mesas: string[]; tipos: string[]; activo: boolean };
export async function entregasDe(negocio: string, eventoId: string): Promise<(TipoEntrega & { id: string })[]> {
  if (!ID.test(String(eventoId ?? ""))) return [];
  return (await db().query<TipoEntrega & { id: string }>(
    `select h.id::text, h.name as nombre, h.per as por, h.qty as cantidad, h.table_ids::text[] as mesas, h.ticket_type_ids::text[] as tipos, h.status = 'active' as activo
       from event_handout_types h join events e on e.id = h.event_id where h.event_id = $1::bigint and e.business_id = $2 order by h.sort, h.id limit 20`, [eventoId, negocio])).rows;
}
/* Crear o cambiar una (sin id = nueva). Apagar = activo false (nunca se borra). */
export async function ponerEntrega(negocio: string, actorId: string, eventoId: string, x: TipoEntrega, cx?: PoolClient): Promise<{ ok: true; id: string } | No> {
  if (!ID.test(String(eventoId ?? "")) || (x.id != null && !ID.test(String(x.id)))) return no("Ese evento no existe.", "That event does not exist.");
  const es = limpio(x.nombre?.es, 30), en = limpio(x.nombre?.en, 30), n = Math.floor(Number(x.cantidad));
  if (!es) return no("Ponle nombre (pulsera, paquete…).", "Name it (wristband, package…).");
  if (!(n >= 1 && n <= 20) || !["persona", "mesa"].includes(x.por)) return no("La cantidad va de 1 a 20, por persona o por mesa.", "Quantity goes from 1 to 20, per person or per table.");
  const mesas = (x.mesas ?? []).filter((v) => ID.test(String(v))).slice(0, 30), tipos = (x.tipos ?? []).filter((v) => ID.test(String(v))).slice(0, 30);
  try {
    return await enTx(cx, async (c) => {
      if (!(await c.query(`select 1 from events where id = $1::bigint and business_id = $2`, [eventoId, negocio])).rowCount) return no("Ese evento no es de tu negocio.", "That event is not yours.");
      const nombre = JSON.stringify({ es, en });
      const r = x.id
        ? (await c.query<{ id: string }>(`update event_handout_types set name = $3::jsonb, per = $4, qty = $5, table_ids = $6::bigint[], ticket_type_ids = $7::bigint[], status = $8
                                            where id = $1::bigint and event_id = $2::bigint returning id::text`, [x.id, eventoId, nombre, x.por, n, mesas, tipos, x.activo ? "active" : "inactive"])).rows[0]
        : (await c.query<{ id: string }>(`insert into event_handout_types (event_id, business_id, city_id, name, per, qty, table_ids, ticket_type_ids, created_by)
                                            select e.id, e.business_id, e.city_id, $2::jsonb, $3, $4, $5::bigint[], $6::bigint[], $7 from events e where e.id = $1::bigint returning id::text`, [eventoId, nombre, x.por, n, mesas, tipos, actorId])).rows[0];
      if (!r) return no("Eso ya no existe.", "That no longer exists.");
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after) values ('user', $1, 'puerta.entregas', 'event', $2, $3::jsonb)`,
        [actorId, eventoId, JSON.stringify({ id: r.id, nombre: { es, en }, por: x.por, cantidad: n, activo: !!x.activo })]);
      return { ok: true as const, id: r.id };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return no("Ya tienes una con ese nombre.", "You already have one with that name.");
    return errBase(e);
  }
}
/* Quién marca: la puerta (CtxPuerta: la base revisa su sesión viva) o el negocio (su id; la base revisa que el evento sea suyo). */
export type Marca = { puerta: CtxPuerta } | { negocio: string; actorId: string; fecha: string };
const marca = (m: Marca) => ("puerta" in m ? { fecha: m.puerta.fecha, user: m.puerta.userId, sesion: m.puerta.sesion, negocio: null } : { fecha: m.fecha, user: m.actorId, sesion: null, negocio: m.negocio });
export async function llegadaMesa(m: Marca, ticketId: string, numero: number | null): Promise<{ ok: true; numero: number | null } | No> {
  const q = marca(m), n = numero == null ? null : Math.floor(Number(numero));
  if (!ID.test(String(q.fecha ?? "")) || !ID.test(String(ticketId ?? "")) || (n !== null && !(n >= 1 && n <= 60))) return no("Esa mesa no existe.", "That table does not exist.");
  try {
    const r = (await db().query<{ table_no: number | null }>(`select (a).table_no from (select puerta_llegada_mesa($1::bigint, $2::bigint, $3, $4::bigint, $5, $6::smallint) as a) z`,
      [q.fecha, ticketId, q.user, q.sesion, q.negocio, n])).rows[0];
    return { ok: true, numero: r?.table_no ?? null };
  } catch (e) { return errBase(e); }
}
/* El motivo: la puerta manda la CLAVE (MOTIVOS_DESHACER; se guarda la clave y el texto sale en ES/EN al mostrarla); el negocio puede escribir el suyo. */
export async function deshacerLlegada(m: Marca, ticketId: string, motivo: string): Promise<{ ok: true } | No> {
  const q = marca(m), k = MOTIVOS_DESHACER.find((x) => x.k === motivo)?.k ?? null;
  if (!ID.test(String(q.fecha ?? "")) || !ID.test(String(ticketId ?? ""))) return no("Esa mesa no existe.", "That table does not exist.");
  if ("puerta" in m && !k) return no("Elige por qué se deshace.", "Choose why it is being undone.");
  try { await db().query(`select puerta_llegada_deshacer($1::bigint, $2::bigint, $3, $4::bigint, $5, $6)`, [q.fecha, ticketId, q.user, q.sesion, q.negocio, k ?? limpio(motivo, 200)]); return { ok: true }; }
  catch (e) { return errBase(e); }
}
/* La nota para el equipo de una mesa (pantalla 30): opcional, hasta 120 caracteres, sin teléfonos (lo revisa la base); cada cambio queda (table_notes,
   solo inserción, con quién, desde qué puerta y city_id). */
export async function notaMesa(m: Marca, ticketId: string, texto: string): Promise<{ ok: true; nota: string } | No> {
  const q = marca(m), t = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (!ID.test(String(q.fecha ?? "")) || !ID.test(String(ticketId ?? ""))) return no("Esa mesa no existe.", "That table does not exist.");
  if (t.length > 120) return no("La nota va hasta 120 caracteres.", "The note is up to 120 characters.");
  if (/([0-9][ ().+-]*){7,}/.test(t)) return no("La nota no lleva teléfonos.", "The note cannot include phone numbers.");
  try {
    const r = (await db().query<{ body: string }>(`select (n).body from (select puerta_mesa_nota($1::bigint, $2::bigint, $3, $4::bigint, $5, $6) as n) z`, [q.fecha, ticketId, q.user, q.sesion, q.negocio, t])).rows[0];
    return { ok: true, nota: r?.body ?? t };
  } catch (e) { return errBase(e); }
}
/* + o − (contramovimiento). opId lo genera quien marca (uuid): repetir no cuenta dos veces. Devuelve N de M. */
export async function entregar(m: Marca, opId: string, ticketId: string, tipoId: string, delta: number): Promise<{ ok: true; dados: number; de: number } | No> {
  const q = marca(m), d = Math.trunc(Number(delta));
  if (!UUID.test(String(opId ?? "")) || !ID.test(String(q.fecha ?? "")) || !ID.test(String(ticketId ?? "")) || !ID.test(String(tipoId ?? "")) || !d || Math.abs(d) > 50) return no("Esa entrega no es válida.", "That handout is not valid.");
  try {
    const r = (await db().query<{ dados: number; de: number }>(`select (x).given_n as dados, (x).expected_n as de from (select puerta_entrega($1::uuid, $2::bigint, $3::bigint, $4::bigint, $5, $6, $7::bigint, $8) as x) z`,
      [opId.toLowerCase(), q.fecha, ticketId, tipoId, d, q.user, q.sesion, q.negocio])).rows[0]!;
    return { ok: true, dados: r.dados, de: r.de };
  } catch (e) { return errBase(e); }
}
/* Las mesas de una fecha con su llegada y lo entregado (N de M por cosa): todo de los totales derivados, sin sumar movimientos. */
export async function mesasEntregas(q: Quien, fecha: string, eventoId: string, es: boolean) {
  const neg = dueno(q, fecha, eventoId);
  if (!ID.test(String(fecha ?? "")) || !ID.test(String(eventoId ?? "")) || !neg) return [];
  const r = (await db().query<{ id: string; fn: string | null; ln: string | null; hn: string | null; zona: Bi; de: number; numero: number | null; llego: string | null; tz: string; c4: string;
    afn: string | null; aln: string | null; apuerta: string | null; nota: string | null;
    entregas: { tipo: string; nombre: Bi; dados: number; de: number }[] | null }>(
    `select t.id::text, u.first_name as fn, u.last_name as ln, t.holder_name as hn, et.zone as zona, t.admits as de, coalesce(a.table_no, n.table_no) as numero,
            to_char(a.arrived_at at time zone c.timezone, 'HH24:MI') as llego, c.timezone as tz, right(t.code, 4) as c4,
            ua.first_name as afn, ua.last_name as aln, a.door_name as apuerta,
            (select tn.body from table_notes tn where tn.event_date_id = $1::bigint and tn.ticket_id = t.id order by tn.id desc limit 1) as nota,
            (select json_agg(json_build_object('tipo', h.id::text, 'nombre', h.name, 'dados', coalesce(x.given_n, 0), 'de', coalesce(x.expected_n, puerta_entrega_esperada(h.id, t.id))) order by h.sort, h.id)
               from event_handout_types h left join table_handout_totals x on x.handout_type_id = h.id and x.ticket_id = t.id and x.event_date_id = $1::bigint
              where h.event_id = t.event_id and h.status = 'active' and puerta_entrega_esperada(h.id, t.id) > 0) as entregas
       from tickets t join event_tables et on et.id = t.table_id join cities c on c.id = t.city_id left join users u on u.id = t.holder_user_id
       left join table_arrivals a on a.ticket_id = t.id and a.event_date_id = $1::bigint and a.undone_at is null left join users ua on ua.id = a.by_user
       left join door_table_numbers n on n.ticket_id = t.id and n.event_date_id = $1::bigint and n.released_at is null
       join events ev on ev.id = t.event_id
      where t.event_id = $2::bigint and ev.business_id = $3 and bol_vale_en(t.id, $1::bigint) and t.status in ('valid', 'used') order by (a.id is null), t.id limit 200`, [fecha, eventoId, neg])).rows;
  return r.map((x) => ({ id: x.id, nombre: x.hn ? nombreCorto(x.hn) : nombreCorto(x.fn, x.ln), zona: es ? x.zona.es : x.zona.en || x.zona.es, de: x.de, numero: x.numero, llego: hora12(x.llego), c4: x.c4,
    // Quién marcó la llegada (nombre + inicial) y en qué puerta («10:31 PM · la marcó Junior A. en Principal»); sin puerta = desde el panel.
    llegoQuien: x.llego ? nombreCorto(x.afn, x.aln) : null, llegoPuerta: x.llego ? x.apuerta : null, nota: x.nota || "",
    entregas: (x.entregas ?? []).map((y) => ({ tipo: y.tipo, nombre: es ? y.nombre.es : y.nombre.en || y.nombre.es, dados: y.dados, de: y.de })) }));
}

/* ── §3 pan-historial · Quién escaneó qué, cuándo, en qué puerta y cómo (resolución vigente). Cursor por (at_server, id): índice 0319. ──
   Los filtros (y sus cifras) son los MISMOS que las de la base: «rechazados» = resolution 'rejected' (door_counts.rejected_n), «repetidos» = 'duplicate' o
   «ya entró» (door_counts.dup_n), «no entraron» = todo lo no aceptado. La búsqueda (nombre, últimos 4 del código o portero) va en el servidor sobre TODA la fecha. */
export const FILTROS_HIST = ["entradas", "salidas", "rechazados", "repetidos", "no_entraron", "manual", "offline"] as const;
export type FiltroHist = (typeof FILTROS_HIST)[number];
const COND_HIST: Record<FiltroHist, string> = {
  entradas: "x.direction = 'in' and x.resolution = 'accepted'", salidas: "x.direction = 'out' and x.resolution = 'accepted'", rechazados: "x.resolution = 'rejected'",
  repetidos: "(x.resolution = 'duplicate' or x.result = 'already_used')", no_entraron: "x.resolution <> 'accepted'", manual: "x.manual_reason is not null", offline: "x.offline",
};
export type FiltrosHist = { res?: string | null; puerta?: string | null; portero?: string | null; q?: string | null; antes?: string | null };
export type ConteoHist = Record<FiltroHist | "todos", number>;
export type FilaHistorial = { id: string; hora: string; seg: string; puerta: string; portero: string; res: Resultado; resolucion: string; dir: "in" | "out"; como: "qr" | "manual" | "offline" | "grupo";
  motivo: string | null; llego: string | null; nombre: string; tipo: string; c4: string | null; k: number; primero: string | null; primeroPuerta: string | null; primeroHora: string | null; cursor: string };
export type Porteros = { k: string; nombre: string }[];
const quienEscaneo = `coalesce('f' || s.door_staff_id::text, 'u' || s.user_id::text)`;
export async function historial(q: Quien, fecha: string, eventoId: string, f: FiltrosHist, es: boolean): Promise<{ filas: FilaHistorial[]; siguiente: string | null; conteo: ConteoHist; porteros: Porteros }> {
  const vacio = { filas: [], siguiente: null, conteo: { todos: 0, entradas: 0, salidas: 0, rechazados: 0, repetidos: 0, no_entraron: 0, manual: 0, offline: 0 }, porteros: [] };
  const neg = dueno(q, fecha, eventoId);
  if (!ID.test(String(fecha ?? "")) || !ID.test(String(eventoId ?? "")) || !neg) return vacio;
  const cur = f.antes && /^\d{10,17}\|[0-9a-f-]{36}$/i.test(f.antes) ? f.antes.split("|") : null;
  const res = (FILTROS_HIST as readonly string[]).includes(String(f.res)) ? (f.res as FiltroHist) : null;
  const portero = f.portero && /^(f\d{1,18}|u[0-9a-f-]{36})$/i.test(f.portero) ? f.portero : null;
  const qt = limpio(f.q, 60), c4 = /([2-9]{4})$/.exec(qt.replace(/[\s-]/g, ""))?.[1] ?? null;
  const like = qt.length >= 2 ? `%${qt.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  // Lo común de la consulta y de las cifras: la fecha de ESTE negocio, la puerta, el portero y la búsqueda (no el filtro de resultado: las cifras son por chip).
  const DONDE = `x.event_id = $1::bigint and ev.business_id = $2 and x.event_date_id = $3::bigint and ($4::text is null or puerta_clave(x.door_name) = $4) and ($5::text is null or ${quienEscaneo} = $5)
        and ($6::text is null or t.holder_name ilike $6 or h.first_name ilike $6 or h.last_name ilike $6 or t.comp_name ilike $6 or f.display_name ilike $6 or u.first_name ilike $6
             or ($7::text is not null and right(t.code, 4) = $7))`;
  const DE = `from ticket_scans_ef x join events ev on ev.id = x.event_id join cities c on c.id = x.city_id join door_sessions s on s.id = x.session_id left join door_staff f on f.id = s.door_staff_id
       left join users u on u.id = x.user_id left join tickets t on t.id = x.ticket_id left join users h on h.id = t.holder_user_id`;
  const P = [eventoId, neg, fecha, f.puerta ? puertaClave(limpio(f.puerta, 30)) : null, portero, like, c4];
  const [r, K, PO] = await Promise.all([
    db().query<Omit<FilaHistorial, "nombre" | "tipo" | "cursor" | "hora" | "seg" | "llego" | "primeroHora" | "como"> & { hora: string; seg: string; llego: string; fn: string | null; ln: string | null; hn: string | null; cn: string | null; comp: boolean | null;
      tipoB: Bi | null; mesaB: Bi | null; asked: number | null; offline: boolean; us: string; ph: string | null }>(
      `select x.id::text, to_char(x.at_eff at time zone c.timezone, 'HH24:MI') as hora, to_char(x.at_server at time zone c.timezone, 'HH24:MI:SS') as seg, to_char(x.at_server at time zone c.timezone, 'HH24:MI') as llego,
              x.door_name as puerta, coalesce(f.display_name, nullif(u.first_name, ''), 'Equipo') as portero, x.result as res, x.resolution as resolucion, x.direction as dir, x.admits_n as k, x.asked_n as asked,
              x.manual_reason as motivo, x.offline, x.first_scan_id::text as primero, p1.door_name as "primeroPuerta", to_char(p1.at_eff at time zone c.timezone, 'HH24:MI') as ph,
              h.first_name as fn, h.last_name as ln, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, tt.name as "tipoB", et.zone as "mesaB", right(t.code, 4) as c4,
              (extract(epoch from x.at_server) * 1000000)::bigint::text as us
         ${DE} left join ticket_types tt on tt.id = t.ticket_type_id left join event_tables et on et.id = t.table_id left join ticket_scans p1 on p1.id = x.first_scan_id
        where ${DONDE} and ${res ? COND_HIST[res] : "true"}
          and ($8::bigint is null or (x.at_server, x.id) < (timestamptz 'epoch' + $8::bigint * interval '1 microsecond', $9::uuid))
        order by x.at_server desc, x.id desc limit 51`, [...P, cur?.[0] ?? null, cur?.[1] ?? null]),
    db().query<ConteoHist>(`select count(*)::int as todos, (count(*) filter (where ${COND_HIST.entradas}))::int as entradas, (count(*) filter (where ${COND_HIST.salidas}))::int as salidas,
              (count(*) filter (where ${COND_HIST.rechazados}))::int as rechazados, (count(*) filter (where ${COND_HIST.repetidos}))::int as repetidos,
              (count(*) filter (where ${COND_HIST.no_entraron}))::int as no_entraron, (count(*) filter (where ${COND_HIST.manual}))::int as manual, (count(*) filter (where ${COND_HIST.offline}))::int as offline
         ${DE} where ${DONDE}`, P),
    // Los porteros de la fecha (para el chip «PUERTA Y PORTERO»): una fila por persona que abrió una puerta, sin teléfono.
    db().query<{ k: string; nombre: string }>(
      `select ${quienEscaneo} as k, min(coalesce(f.display_name, nullif(u.first_name || ' ' || left(coalesce(u.last_name, ''), 1), ' '), 'Equipo')) as nombre
         from door_sessions s join events ev on ev.id = s.event_id left join door_staff f on f.id = s.door_staff_id left join users u on u.id = s.user_id
        where s.event_date_id = $1::bigint and s.event_id = $2::bigint and ev.business_id = $3 group by 1 order by 2 limit 30`, [fecha, eventoId, neg]),
  ]);
  const L = r.rows.slice(0, 50).map((x) => ({ id: x.id, hora: hora12(x.hora), seg: hora12s(x.seg), puerta: x.puerta, portero: x.portero, res: x.res, resolucion: x.resolucion, dir: x.dir, k: x.k, c4: x.c4,
    motivo: x.motivo, llego: x.offline ? hora12(x.llego) : null, primero: x.primero, primeroPuerta: x.primero ? x.primeroPuerta : null, primeroHora: x.primero ? hora12(x.ph) : null,
    como: (x.offline ? "offline" : x.motivo ? "manual" : (x.asked ?? 1) > 1 || x.k > 1 ? "grupo" : "qr") as FilaHistorial["como"],
    nombre: x.comp ? String(x.cn ?? "—") : x.hn ? nombreCorto(x.hn) : x.fn ? nombreCorto(x.fn, x.ln) : "—",
    tipo: x.comp ? (es ? "Cortesía" : "Comp") : x.tipoB ? (es ? x.tipoB.es : x.tipoB.en || x.tipoB.es) : x.mesaB ? (es ? x.mesaB.es : x.mesaB.en || x.mesaB.es) : "", cursor: `${x.us}|${x.id}` }));
  return { filas: L, siguiente: r.rows.length > 50 ? L.at(-1)!.cursor : null, conteo: K.rows[0] ?? vacio.conteo, porteros: PO.rows };
}

/* ── §7.9 · Exportar CSV (sin teléfonos, correos ni montos): el negocio (asistencia, cierre, historial) y el Super Admin (con evt:exportar y motivo,
   también la auditoría: escaneos, sesiones y lo que hizo el negocio). Cada exportación queda en door_exports EN LA MISMA transacción. ── */
export type TipoExport = "asistencia" | "cierre" | "historial" | "auditoria_escaneos" | "auditoria_sesiones" | "auditoria_negocio";
const TOPE = 50000;
const TIPOS: TipoExport[] = ["asistencia", "cierre", "historial", "auditoria_escaneos", "auditoria_sesiones", "auditoria_negocio"];
/* Cada consulta pide TOPE + 1: si llega, el CSV va con las primeras TOPE, la persona recibe el aviso y door_exports lo dice (capped). Nunca en silencio. */
/* Seguridad · S-99 · `tapar`: el archivo que saca el equipo de un evento reservado va sin nombres ni textos escritos a mano; el del negocio no cambia. */
async function armarCsv(c: PoolClient, tipo: TipoExport, eventoId: string, fecha: string, tapar = false): Promise<{ cab: string[]; filas: unknown[][]; tope: boolean }> {
  const x = await armarCsvTodo(c, tipo, eventoId, fecha);
  if (tapar) {
    const con: Record<string, unknown> = { nombre: await rotuloReservado(), motivo_manual: "", motivo: "", antes: "", despues: "" };
    x.filas = x.filas.map((f) => f.map((v, i) => { const k = x.cab[i]!; return k.startsWith("codigo") ? "" : Object.hasOwn(con, k) ? con[k] : k === "como" && String(v).startsWith("a mano") ? "a mano" : v; }));
  }
  return { cab: x.cab, filas: x.filas.slice(0, TOPE), tope: x.filas.length > TOPE };
}
const AVISO_TOPE: Bi = { es: `El archivo llegó al tope de ${TOPE.toLocaleString("en-US")} filas: filtra por fecha o puerta para ver el resto.`, en: `The file reached the ${TOPE.toLocaleString("en-US")}-row limit: filter by date or door to see the rest.` };
async function armarCsvTodo(c: PoolClient, tipo: TipoExport, eventoId: string, fecha: string): Promise<{ cab: string[]; filas: unknown[][] }> {
  if (tipo === "asistencia") {
    const r = (await c.query<{ fn: string | null; ln: string | null; hn: string | null; cn: string | null; comp: boolean; tipo: string; c4: string; de: number; entraron: number; adentro: number; puerta: string | null; hora: string | null; mesa: number | null }>(
      `select u.first_name as fn, u.last_name as ln, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, coalesce(tt.name->>'es', et.zone->>'es', '') as tipo, right(t.code, 4) as c4,
              t.admits as de, coalesce(x.entered_n, 0) as entraron, coalesce(x.inside_n, 0) as adentro, x.first_door as puerta, to_char(x.first_at at time zone ci.timezone, 'HH24:MI') as hora,
              a.table_no as mesa
         from tickets t join event_dates d on d.id = $2::bigint join events e on e.id = t.event_id join cities ci on ci.id = d.city_id left join users u on u.id = t.holder_user_id
         left join ticket_types tt on tt.id = t.ticket_type_id left join event_tables et on et.id = t.table_id
         left join ticket_entries x on x.ticket_id = t.id and x.event_date_id = d.id left join table_arrivals a on a.ticket_id = t.id and a.event_date_id = d.id and a.undone_at is null
        where t.event_id = $1::bigint and t.status in ('valid', 'used') and (t.event_date_id = d.id or (e.kind = 'span' and d.day_index = any(t.valid_days)))
        order by lower(coalesce(t.comp_name, t.holder_name, u.first_name, '')), t.id limit ${TOPE + 1}`, [eventoId, fecha])).rows;
    return { cab: ["nombre", "tipo", "codigo_ultimos4", "entradas", "entraron", "adentro", "primera_puerta", "primera_hora", "mesa"],
      filas: r.map((x) => [x.comp ? x.cn ?? "—" : x.hn ? nombreCorto(x.hn) : nombreCorto(x.fn, x.ln), x.comp ? "Cortesía" : x.tipo, x.c4, x.de, x.entraron, x.adentro, x.puerta ?? "", hora12(x.hora), x.mesa ?? ""]) };
  }
  if (tipo === "cierre") {
    const P = (await c.query<{ puerta: string; adentro: number; entraron: number; rechazados: number; repetidos: number }>(
      `select door_name as puerta, inside_n as adentro, entered_n as entraron, rejected_n as rechazados, dup_n as repetidos from door_counts where event_date_id = $1::bigint order by door_name`, [fecha])).rows;
    const H = (await c.query<{ h: string; puerta: string; entraron: number; salieron: number; rechazados: number }>(
      `select to_char(h.hour_at at time zone ci.timezone, 'HH24:MI') as h, h.door_name as puerta, h.entered_n as entraron, h.exited_n as salieron, h.rejected_n as rechazados
         from door_counts_hourly h join cities ci on ci.id = h.city_id where h.event_date_id = $1::bigint order by h.hour_at, h.door_name`, [fecha])).rows;
    const E = (await c.query<{ cosa: string; dados: number; de: number }>(
      `select h.name->>'es' as cosa, sum(x.given_n)::int as dados, sum(x.expected_n)::int as de from table_handout_totals x join event_handout_types h on h.id = x.handout_type_id
        where x.event_date_id = $1::bigint group by h.id, h.name order by h.id`, [fecha])).rows;
    const I = (await c.query<{ kind: string; n: number }>(`select kind, count(*)::int as n from door_incidents where event_date_id = $1::bigint group by kind order by kind`, [fecha])).rows;
    return { cab: ["seccion", "clave", "adentro", "entraron", "salieron", "rechazados", "repetidos", "entregados", "de"],
      filas: [...P.map((x) => ["puerta", x.puerta, x.adentro, x.entraron, "", x.rechazados, x.repetidos, "", ""]),
        ...H.map((x) => ["hora", `${hora12(x.h)} · ${x.puerta}`, "", x.entraron, x.salieron, x.rechazados, "", "", ""]),
        ...E.map((x) => ["entrega", x.cosa, "", "", "", "", "", x.dados, x.de]), ...I.map((x) => ["incidencia", x.kind, "", "", "", "", x.n, "", ""])] };
  }
  if (tipo === "historial" || tipo === "auditoria_escaneos") {
    const r = (await c.query<{ hora: string; llego: string; tel: string | null; puerta: string; portero: string; res: string; resolucion: string; k: number; manual: string | null; offline: boolean; desfase: number | null; fn: string | null; ln: string | null; hn: string | null; cn: string | null; comp: boolean | null; c4: string | null; corr: boolean; primero: string | null; id: string }>(
      `select x.id::text, to_char(x.at_eff at time zone ci.timezone, 'YYYY-MM-DD HH24:MI:SS') as hora, to_char(x.at_server at time zone ci.timezone, 'YYYY-MM-DD HH24:MI:SS') as llego,
              to_char(x.at_device at time zone ci.timezone, 'YYYY-MM-DD HH24:MI:SS') as tel, x.door_name as puerta, coalesce(f.display_name, nullif(u.first_name, ''), 'Equipo') as portero,
              x.result as res, x.resolution as resolucion, x.admits_n as k, x.manual_reason as manual, x.offline, x.clock_offset_ms as desfase, x.corrected as corr, x.first_scan_id::text as primero,
              h.first_name as fn, h.last_name as ln, t.holder_name as hn, t.comp_name as cn, t.kind = 'comp' as comp, right(t.code, 4) as c4
         from ticket_scans_ef x join cities ci on ci.id = x.city_id join door_sessions s on s.id = x.session_id left join door_staff f on f.id = s.door_staff_id left join users u on u.id = x.user_id
         left join tickets t on t.id = x.ticket_id left join users h on h.id = t.holder_user_id
        where x.event_id = $1::bigint and x.event_date_id = $2::bigint order by x.at_server, x.id limit ${TOPE + 1}`, [eventoId, fecha])).rows;
    const nom = (x: (typeof r)[number]) => (x.comp ? x.cn ?? "—" : x.hn ? nombreCorto(x.hn) : x.fn ? nombreCorto(x.fn, x.ln) : "—");
    if (tipo === "historial") return { cab: ["hora", "puerta", "portero", "resultado", "resolucion", "entraron", "como", "nombre", "codigo_ultimos4"],
      filas: r.map((x) => [x.hora, x.puerta, x.portero, x.res, x.resolucion, x.k, x.offline ? "sin conexión" : x.manual ? `a mano: ${x.manual}` : "QR", nom(x), x.c4 ?? ""]) };
    return { cab: ["escaneo", "hora_que_cuenta", "hora_servidor", "hora_telefono", "desfase_ms", "puerta", "portero", "resultado", "resolucion", "corregido", "primer_escaneo", "entraron", "motivo_manual", "sin_conexion", "nombre", "codigo_ultimos4"],
      filas: r.map((x) => [x.id, x.hora, x.llego, x.tel ?? "", x.desfase ?? "", x.puerta, x.portero, x.res, x.resolucion, x.corr ? "sí" : "no", x.primero ?? "", x.k, x.manual ?? "", x.offline ? "sí" : "no", nom(x), x.c4 ?? ""]) };
  }
  if (tipo === "auditoria_sesiones") {
    const r = (await c.query<{ id: string; portero: string; puerta: string; desde: string; hasta: string | null; por: string | null; revocada: string | null; motivo: string | null; desfase: number | null; escaneos: number }>(
      `select s.id::text, coalesce(f.display_name, nullif(u.first_name, ''), 'Equipo') as portero, s.door_name as puerta, to_char(s.started_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as desde,
              to_char(s.ended_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as hasta, s.ended_by as por, to_char(s.revoked_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as revocada,
              s.revoke_reason as motivo, s.clock_offset_ms as desfase, (select count(*)::int from ticket_scans x where x.session_id = s.id) as escaneos
         from door_sessions s join cities ci on ci.id = s.city_id left join door_staff f on f.id = s.door_staff_id left join users u on u.id = s.user_id
        where s.event_id = $1::bigint and s.event_date_id = $2::bigint order by s.started_at limit ${TOPE + 1}`, [eventoId, fecha])).rows;
    return { cab: ["sesion", "portero", "puerta", "desde", "hasta", "cerrada_por", "revocada", "motivo", "desfase_ms", "escaneos"],
      filas: r.map((x) => [x.id, x.portero, x.puerta, x.desde, x.hasta ?? "", x.por ?? "", x.revocada ?? "", x.motivo ?? "", x.desfase ?? "", x.escaneos]) };
  }
  const r = (await c.query<{ at: string; accion: string; antes: unknown; despues: unknown; motivo: string | null }>(
    `select to_char(a.at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI:SS') as at, a.action as accion, a.before as antes, a.after as despues, a.reason as motivo
       from audit_entries a join events e on e.id = $1::bigint join cities ci on ci.id = e.city_id
      where a.action like 'puerta.%' and ((a.target_kind = 'event' and a.target_id = $1::text) or (a.target_kind = 'business' and a.target_id = e.business_id))
      order by a.at limit ${TOPE + 1}`, [eventoId])).rows;
  return { cab: ["hora", "accion", "antes", "despues", "motivo"], filas: r.map((x) => [x.at, x.accion, x.antes ?? "", x.despues ?? "", x.motivo ?? ""]) };
}
export type Exportado = { ok: true; csv: string; filas: number; tope: boolean; aviso: Bi | null };
export async function exportarNegocio(negocio: string, actorId: string, eventoId: string, fecha: string, tipo: TipoExport): Promise<Exportado | No> {
  if (!["asistencia", "cierre", "historial"].includes(tipo)) return no("Esa exportación no existe.", "That export does not exist.");
  if (!ID.test(String(eventoId ?? "")) || !ID.test(String(fecha ?? ""))) return no("Esa fecha no existe.", "That date does not exist.");
  try {
    return await tx(async (c) => {
      if (!(await c.query(`select 1 from event_dates d join events e on e.id = d.event_id where d.id = $1::bigint and e.id = $2::bigint and e.business_id = $3`, [fecha, eventoId, negocio])).rowCount)
        return no("Esa fecha no es de tu negocio.", "That date is not yours.");
      const x = await armarCsv(c, tipo, eventoId, fecha);
      await c.query(`insert into door_exports (event_id, event_date_id, business_id, city_id, kind, by_user, by_role, rows_n, capped) values ($1::bigint, $2::bigint, '', '', $3, $4, 'negocio', $5, $6)`,
        [eventoId, fecha, tipo, actorId, x.filas.length, x.tope]);
      return { ok: true as const, csv: csv(x.cab, x.filas), filas: x.filas.length, tope: x.tope, aviso: x.tope ? AVISO_TOPE : null };
    });
  } catch (e) { return errBase(e); }
}
export async function exportarAdmin(s: Staff, fecha: string, tipo: TipoExport, motivo: string): Promise<Exportado | No> {
  if (!s.puede("evt", "exportar")) return no("No tienes permiso para exportar.", "You are not allowed to export.");
  if (!TIPOS.includes(tipo)) return no("Esa exportación no existe.", "That export does not exist.");
  const m = limpio(motivo, 300);
  if (m.length < 5) return no("Escribe el motivo de la exportación.", "Write the reason for the export.");
  if (!ID.test(String(fecha ?? ""))) return no("Esa fecha no existe.", "That date does not exist.");
  try {
    return await tx(async (c) => {
      const d = (await c.query<{ ev: string; city: string; suyo: boolean; del: boolean }>(
        `select ${NEGOCIO_DELICADO("e.business_id")} as del, d.event_id::text as ev, d.city_id as city, es_su_negocio($3::uuid, array[e.business_id]) as suyo from event_dates d join events e on e.id = d.event_id
          where d.id = $2::bigint and (cardinality($1::text[]) = 0 or d.city_id = any($1::text[]))`, [s.cities, fecha, s.id])).rows[0];
      if (!d) return no("Esa fecha no existe.", "That date does not exist.");
      // Lo de un negocio de quien exporta (dueño o de su equipo) lo exporta otra persona del equipo (clase de la 0260): ni lista, ni auditoría, ni lo que hizo el negocio.
      if (d.suyo) return no("Esa fecha es de un negocio tuyo: la exporta otra persona del equipo.", "That date belongs to a business of yours: another team member exports it.");
      const x = await armarCsv(c, tipo, d.ev, fecha, d.del);
      await c.query(`insert into door_exports (event_id, event_date_id, business_id, city_id, kind, by_user, by_role, reason, rows_n, capped) values ($1::bigint, $2::bigint, '', '', $3, $4, 'admin', $5, $6, $7)`,
        [d.ev, fecha, tipo, s.id, m, x.filas.length, x.tope]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, 'puerta.exportar', 'event_date', $2, $3, $4::jsonb, $5)`,
        [s.id, fecha, d.city, JSON.stringify({ tipo, filas: x.filas.length, tope: x.tope }), m]);
      return { ok: true as const, csv: csv(x.cab, x.filas), filas: x.filas.length, tope: x.tope, aviso: x.tope ? AVISO_TOPE : null };
    });
  } catch (e) { return errBase(e); }
}
