import "server-only";
import { db } from "@/lib/db";
import { conectar, miPunto } from "@/lib/repartidor-ofertas";
import { enLinea as enLineaFila, sancionVigente } from "@/lib/repartidor";
import { tramoDelRepartidor, type TramoRepartidor } from "@/lib/reparto-envios";

/* 9w-7 · Lo que la app del repartidor lee y escribe de SU turno (quién es, de dónde recibe pedidos, si está conectado y el viaje que lleva).
   Todo es del repartidor con su sesión: cada consulta lleva su user_id; nada de aquí toca dinero ni el despacho (eso lo decide la base, 9w-4).
   · Fuentes: cada negocio donde es fijo (delivery_drivers.receiving) y «To'Latino» si es independiente aprobado (driver_profiles.indep_receiving).
   · Conectarse: el perfil (conectar, 9w-4) y, para sus filas de equipo, el interruptor de siempre (enLinea); la base deja en línea solo las que reciben. */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
const UUIDT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^\d{1,18}$/;

export type Fuente = { id: string; kind: "fixed" | "independent"; nombre: string | null; receiving: boolean; puede: boolean };
export type Turno = { perfil: boolean; enLinea: boolean; fuentes: Fuente[]; suspendido: boolean };

export async function miTurno(userId: string): Promise<Turno> {
  const [filas, perfil, sancion] = await Promise.all([
    db().query<{ id: string; kind: "fixed" | "independent"; nombre: string | null; receiving: boolean; online: boolean }>(
      `select d.id::text, d.kind, b.name as nombre, d.receiving, d.online from delivery_drivers d left join businesses b on b.id = d.business_id
        where d.user_id = $1 and d.status = 'active' order by d.kind, d.accepted_at`, [userId]),
    db().query<{ online: boolean; indep: string; recibe: boolean }>(`select online, indep_status as indep, indep_receiving as recibe from driver_profiles where user_id = $1`, [userId]),
    sancionVigente(userId),
  ]);
  const p = perfil.rows[0] ?? null;
  const fuentes = filas.rows.map((f): Fuente => f.kind === "independent"
    ? { id: f.id, kind: f.kind, nombre: null, receiving: !!p?.recibe, puede: p?.indep === "active" }
    : { id: f.id, kind: f.kind, nombre: f.nombre, receiving: f.receiving, puede: true });
  const enLinea = !!p?.online || filas.rows.some((f) => f.kind === "fixed" && f.online);
  return { perfil: !!p, enLinea, fuentes, suspendido: !!sancion };
}

/* Conectarse o desconectarse. Con un perfil, conectar() (9w-4); sus filas de equipo, por el interruptor de siempre (la base las deja en línea solo con «receiving»). */
export async function ponerEnLinea(userId: string, on: boolean): Promise<Res> {
  const t = await miTurno(userId);
  if (on && t.suspendido) return no("Tu cuenta de repartidor está suspendida: no puedes conectarte.", "Your driver account is suspended: you cannot go online.");
  if (on && !t.fuentes.some((f) => f.receiving && f.puede)) return no("Prende al menos un lugar de donde recibir pedidos.", "Turn on at least one place to receive orders from.");
  if (t.perfil) { const r = await conectar(userId, on); if (!r.ok) return r; }
  for (const f of t.fuentes) if (f.kind === "fixed" && (!on || f.receiving)) { const r = await enLineaFila(userId, f.id, on); if (!r.ok) return r; }
  return { ok: true };
}

/* «Recibir pedidos de»: prender o apagar una fuente (el interruptor es de la persona; la base lo respeta al ofrecer). */
export async function ponerFuente(userId: string, id: string, on: boolean): Promise<Res> {
  if (!UUIDT.test(String(userId)) || !ID.test(String(id))) return no("Esa fuente no existe.", "That source does not exist.");
  const f = (await db().query<{ kind: string }>(`select kind from delivery_drivers where id = $1::bigint and user_id = $2 and status = 'active'`, [id, userId])).rows[0];
  if (!f) return no("Ya no trabajas ahí.", "You no longer work there.");
  if (f.kind === "independent") {
    const r = await db().query(`update driver_profiles set indep_receiving = $2 where user_id = $1 and indep_status = 'active'`, [userId, !!on]);
    return r.rowCount ? { ok: true } : no("Tus pedidos de To'Latino todavía no están aprobados.", "Your To'Latino orders are not approved yet.");
  }
  await db().query(`update delivery_drivers set receiving = $3, online = online and $3 where id = $1::bigint and user_id = $2`, [id, userId, !!on]);
  return { ok: true };
}

/* El último punto (la base guarda SOLO el último; sin historial). */
export async function guardarPunto(userId: string, lat: number, lng: number): Promise<Res> {
  const r = await miPunto(userId, { lat, lng });
  return r.ok ? { ok: true } : r;
}

/* ── El viaje (tramo) que lleva ── */
export type Viaje = TramoRepartidor & { modo: "hand" | "door" };
/* El tramo en curso, o el que pidió la pantalla (?v=) si es suyo (para «Entregado»). Nunca el de otra persona (tramoDelRepartidor lo filtra). */
export async function miViaje(userId: string, pedido: string | null): Promise<Viaje | null> {
  if (!UUIDT.test(String(userId))) return null;
  const id = pedido && ID.test(pedido) ? pedido
    : (await db().query<{ id: string }>(
      `select l.id::text from delivery_legs l join delivery_drivers d on d.id = l.driver_id where d.user_id = $1 and l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning') order by l.id limit 1`, [userId])).rows[0]?.id ?? null;
  if (!id) return null;
  const v = await tramoDelRepartidor(userId, id);
  if (!v) return null;
  const modo = (await db().query<{ m: "hand" | "door" }>(`select delivery_mode as m from delivery_legs where id = $1::bigint`, [id])).rows[0]?.m ?? "hand";
  return { ...v, modo };
}

/* Lo acordado con su negocio (driver_terms vigentes): lo que se le muestra en la oferta de su equipo. Por nombre del negocio (la oferta de pedido lo trae así). */
export async function pagoPorNegocio(userId: string): Promise<Record<string, number>> {
  const r = await db().query<{ negocio: string; c: number }>(
    `select b.name as negocio, k.pay_per_delivery_cents as c from delivery_drivers d join driver_terms k on k.driver_id = d.id join businesses b on b.id = d.business_id
      where d.user_id = $1 and d.status = 'active' and k.accepted_at is not null and k.ended_at is null`, [userId]);
  return Object.fromEntries(r.rows.map((x) => [x.negocio, x.c]));
}
