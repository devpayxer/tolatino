import "server-only";
import { db } from "@/lib/db";
import { qAcceso } from "@/lib/acceso-db";
import { conectar, latido, miPunto, PAGO_SQL } from "@/lib/repartidor-ofertas";
import { enLinea as enLineaFila, sancionVigente } from "@/lib/repartidor";
import { BLOQUEO_SQL, tramoDelRepartidor, type Bloqueo, type TramoRepartidor } from "@/lib/reparto-envios";
import { contactoDelViaje, type Contacto } from "@/lib/repartidor-tramo";
import { valores } from "@/lib/config";
import { ultimoPuntoConHora } from "@/lib/ruta";
import { anotarSenales, senalesDeUbicacion, type Lectura } from "@/lib/ubicacion-senales";

/* 9w-7 · Lo que la app del repartidor lee y escribe de SU turno (quién es, de dónde recibe pedidos, si está conectado y el viaje que lleva).
   Todo es del repartidor con su sesión: cada consulta lleva su user_id; nada de aquí toca dinero ni el despacho (eso lo decide la base, 9w-4).
   · Fuentes: cada negocio donde es fijo (delivery_drivers.receiving) y «To'Latino» si es independiente aprobado (driver_profiles.indep_receiving).
   · Conectarse: el perfil (conectar, 9w-4) y, para sus filas de equipo, el interruptor de siempre (enLinea); la base deja en línea solo las que reciben. */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
const UUIDT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^\d{1,18}$/;

export type Fuente = { id: string; kind: "fixed" | "independent"; nombre: string | null; receiving: boolean; puede: boolean; estado?: string | null };
export type Turno = { perfil: boolean; enLinea: boolean; fuentes: Fuente[]; suspendido: boolean };

export async function miTurno(userId: string): Promise<Turno> {
  const [filas, perfil, sancion] = await Promise.all([
    db().query<{ id: string; kind: "fixed" | "independent"; nombre: string | null; receiving: boolean; online: boolean }>(
      `select d.id::text, d.kind, b.name as nombre, d.receiving, d.online from delivery_drivers d left join businesses b on b.id = d.business_id
        where d.user_id = $1 and d.status = 'active' order by d.kind, d.accepted_at`, [userId]),
    qAcceso<{ online: boolean; indep: string; recibe: boolean }>({ usuario: userId }, `select online, driver_indep_visible(user_id) as indep, indep_receiving as recibe from driver_profiles where user_id = $1`, [userId]),
    sancionVigente(userId),
  ]);
  const p = perfil.rows[0] ?? null;
  const fuentes = filas.rows.map((f): Fuente => f.kind === "independent"
    ? { id: f.id, kind: f.kind, nombre: null, receiving: !!p?.recibe, puede: p?.indep === "active", estado: p?.indep ?? null }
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

/* 5 dic (9w-12b) · El latido mientras está conectado (solo la hora, nunca un punto): si la app se cierra sin decirlo, el barrido lo desconecta pasado
   despacho_latido_min. Devuelve si sigue en línea (si el barrido ya lo desconectó, la pantalla se vuelve a pintar). */
export async function darLatido(userId: string): Promise<Res & { enLinea?: boolean }> {
  const r = await latido(userId);
  return r.ok ? { ok: true, enLinea: r.enLinea } : r;
}

/* El último punto (la base guarda SOLO el último; sin historial). Seguridad · S-10 · Antes de pisarlo se lee el anterior: un salto de lugar que no es
   posible con un viaje en curso queda como señal de ubicación de ese viaje (lib/ubicacion-senales.ts; no cambia lo que se guarda ni lo que se dice). */
export async function guardarPunto(userId: string, lat: number, lng: number): Promise<Res> {
  const antes = await ultimoPuntoConHora(userId).catch(() => null);
  const r = await miPunto(userId, { lat, lng });
  if (r.ok && antes) await senalDelPunto(userId, { ...antes, acc: null, vel: null }, { at: Date.now(), lat, lng, acc: null, vel: null }).catch(() => undefined);
  return r.ok ? { ok: true } : r;
}
async function senalDelPunto(userId: string, previa: Lectura, ahora: Lectura): Promise<void> {
  const { ubic_vel_max_mps: vmax } = await valores("ubic_vel_max_mps");
  const s = senalesDeUbicacion([ahora], previa, vmax);
  if (!s.length) return;
  const v = (await db().query<{ leg: string; op: string }>(
    `select l.id::text as leg, l.operation_id::text as op from delivery_legs l join delivery_drivers d on d.id = l.driver_id
      where d.user_id = $1::uuid and (d.business_id is not null or d.kind = 'independent') and l.status in ${EN_CURSO} order by l.id desc limit 1`, [userId])).rows[0];
  if (v) await anotarSenales(v.op, v.leg, userId, "punto", s);
}

/* ── El viaje (tramo) que lleva ── */
/* Lo que ve la pantalla del viaje: la vista del tramo (tramoDelRepartidor) SIN el pago de la cotización, y lo que el servidor decide aquí: la forma de
   entrega, las pruebas que ya quedaron (para no pedir otra foto del mismo paso) y el pago del viaje SOLO si hay un monto confirmado: al independiente, lo
   que su libro ya le asentó por este tramo (driver_ledger: entrega y vuelta); al fijo, lo acordado con su negocio (PAGO_SQL, el MISMO criterio que la
   oferta: driver_terms vigentes). Sin eso, null y la pantalla no pone cifra: ni lo retenido ni la cotización son un pago hecho (revisión de Fable,
   9w-7b). La pantalla solo lo formatea (guardián viajeSoloDelRepartidor). */
// 9w-12i1 · `contacto`: los intentos (mensajes fijos y «Llamar») desde «Llegué» o desde que empezó la vuelta, los mensajes que le quedan y a quién puede
// llamar (lib/repartidor-tramo.ts › contactoDelViaje). La base vuelve a exigir el intento: la pantalla solo lo muestra.
// COD (QA de Mandao) · `bloqueo`: el código de entrega bloqueado (nunca el código; BLOQUEO_SQL): la pantalla deja de pedirlo y dice qué hacer (guardián codigoBloqueadoSeDice).
export type Viaje = Omit<TramoRepartidor, "pagoCents"> & { modo: "hand" | "door"; pruebas: string[]; pago: { cents: number | null; de: "tolatino" | "negocio" }; contacto: Contacto; bloqueo: Bloqueo | null };
const EN_CURSO = `('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')`;
const EN_CURSO_O_TERMINADO = `('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning', 'delivered', 'returned')`;
const PAGO_DEL_VIAJE = `case when d.kind = 'independent' then
    (select sum(g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind in ('delivery_pay', 'return_pay'))
    else ${PAGO_SQL} end`;
/* El tramo SUYO: el que lleva en curso, o el que pidió la pantalla (?v=) si es suyo y está en curso, entregado o devuelto (para «Entregado»). Un tramo
   ajeno —buscando, ofrecido a otros, de otra persona, cancelado— no sale nunca por aquí (A1, 9w-7b): con un ?v= que no es suyo, su viaje en curso o nada. */
export async function miViaje(userId: string, pedido: string | null): Promise<Viaje | null> {
  if (!UUIDT.test(String(userId))) return null;
  type F = { id: string; modo: "hand" | "door"; pruebas: string[]; cents: number | null; de: "tolatino" | "negocio"; bloqueo: Bloqueo | null };
  const leer = async (id: string | null) => (await db().query<F>(
    `select l.id::text, l.delivery_mode as modo, ${PAGO_DEL_VIAJE} as cents, case when d.kind = 'independent' then 'tolatino' else 'negocio' end as de,
            case when l.status = 'at_dropoff' then ${BLOQUEO_SQL("l.id")} end as bloqueo,
            coalesce((select array_agg(p.kind order by p.kind) from delivery_leg_proofs p where p.leg_id = l.id and p.driver_id = l.driver_id), '{}') as pruebas
       from delivery_legs l join delivery_drivers d on d.id = l.driver_id left join delivery_quotes q on q.id = l.quote_id
      where d.user_id = $1::uuid and case when $2::bigint is null then l.status in ${EN_CURSO}
                                          else l.id = $2::bigint and l.status in ${EN_CURSO_O_TERMINADO} end
      order by l.id limit 1`, [userId, id])).rows[0] ?? null;
  const f = (pedido && ID.test(pedido) ? await leer(pedido) : null) ?? await leer(null);
  if (!f) return null;
  const v = await tramoDelRepartidor(userId, f.id);
  if (!v) return null;
  const { pagoCents: _cotizacion, ...vista } = v;
  const contacto = await contactoDelViaje(userId, f.id);
  return { ...vista, modo: f.modo, pruebas: f.pruebas, pago: { cents: f.cents, de: f.de }, contacto, bloqueo: f.bloqueo ?? null };
}
