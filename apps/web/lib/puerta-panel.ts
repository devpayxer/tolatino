import "server-only";
import { db } from "./db";
import { cierre } from "./puerta";
import { hora12, type Bi } from "./puerta-comun";
import type { PuertaPanel } from "./puerta-equipo";
import { entregasDe, historial, incidenciaNegocio, mesasEntregas, monitorPuerta, reglasAforo, type FilaHistorial, type Monitor, type ReglasAforo, type TipoEntrega } from "./puerta-flujo";

/* 9a · Panel › Eventos › PUERTA (pasos 7 y 8 del plan, pantallas 36 a 41 de /diseno-puerta): lo que las cinco pestañas leen de lib/puerta-flujo.ts.
   El negocio del panel se resuelve UNA vez (accesoPanel en la página o en la acción) y llega aquí ya revisado. Esta capa hace dos cosas:
   (1) la base vuelve a comprobar que el evento y la fecha son de ESE negocio antes de leer nada (fechaPropia);
   (2) llama a las lecturas de puerta-flujo.ts SOLO a través de `lecturas(negocio)`: si esas firmas pasan a pedir el negocio, el cambio es de una línea
       aquí (cada adaptador) y no toca ni la página ni las acciones ni las pantallas.
   Nada de esto trae teléfonos, correos ni montos; la incidencia se lee por incidenciaNegocio (vista door_incident_events_negocio: sin la nota interna). */
export type TabPuerta = "reglas" | "vivo" | "historial" | "mesas" | "cierre";
export const TABS_PUERTA: TabPuerta[] = ["reglas", "vivo", "historial", "mesas", "cierre"];

const ID = /^\d{1,18}$/;

/* UN solo lugar donde se pasa el negocio a las lecturas de la puerta. */
export const lecturas = (negocio: string) => {
  void negocio; // hoy esas lecturas se filtran por la fecha ya comprobada con fechaPropia; si piden el negocio, se pasa aquí.
  return {
    monitor: (fecha: string) => monitorPuerta(fecha),
    mesas: (fecha: string, evento: string, es: boolean) => mesasEntregas(fecha, evento, es),
    historial: (fecha: string, evento: string, f: { res?: string | null; puerta?: string | null; antes?: string | null }, es: boolean) => historial(fecha, evento, f, es),
  };
};

/* ¿El evento y la fecha son de este negocio? (la base, no la pantalla, lo dice) */
export async function fechaPropia(negocio: string, evento: string, fecha: string): Promise<boolean> {
  if (!ID.test(String(evento ?? "")) || !ID.test(String(fecha ?? ""))) return false;
  return !!(await db().query(`select 1 from event_dates d join events e on e.id = d.event_id where d.id = $1::bigint and e.id = $2::bigint and e.business_id = $3`, [fecha, evento, negocio])).rowCount;
}

export type MesaFila = Awaited<ReturnType<typeof mesasEntregas>>[number] & { entraron: number };
export type Escalada = { estado: string | null; vence: string | null; mensaje: string | null; quienes: number };
export type Cierre = {
  c: Awaited<ReturnType<typeof cierre>>; salieron: number; pico: { n: number; hora: string } | null; porTipo: { tipo: Bi; comp: boolean; de: number; entraron: number }[];
  manual: number; sinConexion: number; incidencias: { total: number; abiertas: number; escaladas: number }; cerro: string | null;
};
export type PuertaFlujo = {
  tab: TabPuerta; reglas: ReglasAforo | null; entregas: (TipoEntrega & { id: string })[];
  opciones: { tipos: { id: string; nombre: Bi }[]; mesas: { id: string; nombre: Bi }[] };
  escaladas: Record<string, Escalada>; monitor: Monitor | null; mesas: MesaFila[] | null;
  historial: { filas: FilaHistorial[]; siguiente: string | null } | null; cierre: Cierre | null;
};

/* Lo que lee la página del panel: lo de siempre (puerta-equipo) + lo del flujo completo. */
export type PuertaPanelX = PuertaPanel & { flujo: PuertaFlujo | null };

export async function flujoPanel(negocio: string, eventoId: string, fecha: string | null, tab: TabPuerta, es: boolean): Promise<PuertaFlujo | null> {
  if (!ID.test(String(eventoId ?? ""))) return null;
  const reglas = await reglasAforo(negocio, eventoId);
  if (!reglas) return null;
  const L = lecturas(negocio), propia = fecha ? await fechaPropia(negocio, eventoId, fecha) : false;
  const [entregas, tipos, mesasEv] = await Promise.all([
    entregasDe(negocio, eventoId),
    db().query<{ id: string; nombre: Bi }>(`select t.id::text, t.name as nombre from ticket_types t join events e on e.id = t.event_id where t.event_id = $1::bigint and e.business_id = $2 order by t.sort, t.id limit 30`, [eventoId, negocio]),
    db().query<{ id: string; nombre: Bi }>(`select t.id::text, t.zone as nombre from event_tables t join events e on e.id = t.event_id where t.event_id = $1::bigint and e.business_id = $2 order by t.sort, t.id limit 30`, [eventoId, negocio]),
  ]);
  const out: PuertaFlujo = { tab, reglas, entregas, opciones: { tipos: tipos.rows, mesas: mesasEv.rows }, escaladas: {}, monitor: null, mesas: null, historial: null, cierre: null };
  if (!fecha || !propia) return out;
  if (tab === "vivo" || tab === "historial" || tab === "cierre") out.monitor = await L.monitor(fecha);
  if (tab === "vivo") {
    // Lo escalado: estado, plazo y el último mensaje DE To'Latino (la línea sale de la vista del negocio: nunca la nota interna).
    const inc = (await db().query<{ id: string; estado: string | null }>(`select i.id::text, i.admin_state as estado from door_incidents i where i.event_date_id = $1::bigint and i.business_id = $2 and i.escalated_at is not null order by i.at desc limit 10`, [fecha, negocio])).rows;
    for (const i of inc) {
      const x = await incidenciaNegocio(negocio, i.id);
      const m = x?.linea.filter((l) => l.kind === "mensaje_negocio").at(-1);
      out.escaladas[i.id] = { estado: x?.estado ?? i.estado, vence: x?.vence || null, mensaje: m?.texto ?? null, quienes: x?.linea.length ?? 0 };
    }
  }
  if (tab === "historial") out.historial = await L.historial(fecha, eventoId, {}, es);
  if (tab === "mesas" || tab === "vivo" || tab === "cierre") {
    const filas = await L.mesas(fecha, eventoId, es);
    const ent = filas.length ? (await db().query<{ id: string; n: number }>(`select ticket_id::text as id, entered_n::int as n from ticket_entries where event_date_id = $1::bigint and ticket_id = any($2::bigint[])`, [fecha, filas.map((x) => x.id)])).rows : [];
    const por = new Map(ent.map((x) => [x.id, x.n]));
    out.mesas = filas.map((x) => ({ ...x, entraron: por.get(x.id) ?? 0 }));
  }
  if (tab === "cierre") out.cierre = await cierreNoche(negocio, eventoId, fecha, out.monitor);
  return out;
}

/* El cierre de la noche: lo que ya calcula la base (door_counts, door_counts_hourly, ticket_entries) sin recontar escaneos. El pico adentro se
   saca de las horas (entraron − salieron, acumulado al cerrar cada hora): es por hora, no al minuto. */
async function cierreNoche(negocio: string, eventoId: string, fecha: string, m: Monitor | null): Promise<Cierre> {
  const d = (await db().query<{ idx: number; tz: string }>(`select d.day_index as idx, c.timezone as tz from event_dates d join cities c on c.id = d.city_id where d.id = $1::bigint`, [fecha])).rows[0]!;
  const [c, tipos, e, inc, ses] = await Promise.all([
    cierre(fecha, eventoId, d.idx),
    db().query<{ tipo: Bi; comp: boolean; de: number; entraron: number }>(
      `select coalesce(tt.name, et.zone, '{"es":"Otro","en":"Other"}'::jsonb) as tipo, t.kind = 'comp' as comp, sum(t.admits)::int as de, coalesce(sum(x.entered_n), 0)::int as entraron
         from tickets t join events e on e.id = t.event_id join event_dates d on d.id = $2::bigint left join ticket_types tt on tt.id = t.ticket_type_id left join event_tables et on et.id = t.table_id
         left join ticket_entries x on x.ticket_id = t.id and x.event_date_id = d.id
        where t.event_id = $1::bigint and e.business_id = $3 and t.status in ('valid', 'used') and (t.event_date_id = d.id or (e.kind = 'span' and d.day_index = any(t.valid_days)))
        group by 1, 2 order by sum(t.admits) desc limit 8`, [eventoId, fecha, negocio]),
    db().query<{ manual: number; off: number }>(`select count(*) filter (where manual_reason is not null)::int as manual, count(*) filter (where offline)::int as off from ticket_scans_ef where event_date_id = $1::bigint and event_id = $2::bigint`, [fecha, eventoId]),
    db().query<{ total: number; abiertas: number; escaladas: number }>(`select count(*)::int as total, count(*) filter (where status = 'open')::int as abiertas, count(*) filter (where escalated_at is not null)::int as escaladas from door_incidents where event_date_id = $1::bigint and business_id = $2`, [fecha, negocio]),
    db().query<{ cerro: string | null }>(`select to_char(max(s.ended_at) at time zone $2, 'HH24:MI') as cerro from door_sessions s where s.event_date_id = $1::bigint and s.business_id = $3 and s.ended_at is not null`, [fecha, d.tz, negocio]),
  ]);
  let dentro = 0, pico: Cierre["pico"] = null, salieron = 0;
  for (const h of m?.horas ?? []) { dentro += h.entraron - h.salieron; salieron += h.salieron; if (!pico || dentro > pico.n) pico = { n: dentro, hora: h.h }; }
  return { c, salieron, pico: pico && pico.n > 0 ? pico : null, porTipo: tipos.rows, manual: e.rows[0]?.manual ?? 0, sinConexion: e.rows[0]?.off ?? 0,
    incidencias: inc.rows[0] ?? { total: 0, abiertas: 0, escaladas: 0 }, cerro: hora12(ses.rows[0]?.cerro) || null };
}
