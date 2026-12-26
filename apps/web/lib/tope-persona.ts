import "server-only";
import type { Q } from "./citas";

/* 23 dic (Hogar H-1b, regla 13 de docs/diseno/plan/plazo-del-negocio.md) · Cuántas solicitudes puede tener una persona. La cuenta es de la base (tope_persona, 0720) y los números, de
   Configuración; aquí solo se dice con palabras. Va dentro de la transacción que guarda la solicitud, después del candado del negocio y antes de bloquear filas o retener una tarjeta:
   la función toma el candado de la persona, y dos envíos a la vez se cuentan uno detrás del otro.
   Cómo se engancha (1.º el candado del negocio, 2.º el de la persona, que lo toma esta llamada, 3.º las filas; nunca al revés):
     await c.query("begin");
     await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [negocio.id]); // 1.º, el que ya usa ese motor
     const dep = …;                                                                          // si lleva depósito, se sabe antes
     const tope = await topePersona(c, userId, negocio, "order", { conDeposito: dep > 0 });  // 2.º
     if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }               // el mensaje {es, en} se enseña tal cual
     // 3.º: bloquear filas, retener la tarjeta e insertar en operations, en esta misma transacción. Y en el guardián topePorPersona, el archivo sale de la lista. */
/* HGR-3 · garantia: la ayuda (su id) por la que se pone una visita sin cargo. No cuenta, como toda garantía, pero lo dice la base, no quien llama: esa ayuda es de esta persona, de una operación
   suya con este negocio, pidió que volvieran, hay un sí guardado (del negocio; o del equipo, escrito en esta misma transacción o que ya puso una visita que se perdió: cerrar el caso con solo un mensaje no es un sí) y no tiene ya una visita viva. Si algo falta, se cuenta como cualquiera. */
const GARANTIA_SQL = `select 1 from help_requests h join operations o on o.id = h.operation_id
  where h.id = $1::bigint and h.user_id = $2::uuid and o.user_id = $2::uuid and o.business_id = $3 and h.wants = 'reponer'
    and ((h.decision = 'ok' and h.status in ('answered', 'resolved')) or (h.status = 'resolved' and h.closed_by = 'admin' and (h.warranty_op_id is not null or h.resolved_at = now())))
    and (h.warranty_op_id is null or garantia_perdida(h.warranty_op_id))`;
type Bi = { es: string; en: string };
// Lo pedido, en singular y plural; `una`: «cancela una» o «cancela uno».
const QUE = {
  appointment: { es: ["cita", "citas"], en: ["booking", "bookings"], una: "una" },
  order: { es: ["pedido", "pedidos"], en: ["order", "orders"], una: "uno" },
  market_order: { es: ["pedido", "pedidos"], en: ["order", "orders"], una: "uno" },
  hold: { es: ["apartado", "apartados"], en: ["hold", "holds"], una: "uno" },
  table: { es: ["reserva de mesa", "reservas de mesa"], en: ["table reservation", "table reservations"], una: "una" },
  night: { es: ["reserva", "reservas"], en: ["reservation", "reservations"], una: "una" },
  party: { es: ["reserva", "reservas"], en: ["reservation", "reservations"], una: "una" },
  private_event: { es: ["evento privado", "eventos privados"], en: ["private event", "private events"], una: "uno" },
  trip: { es: ["viaje", "viajes"], en: ["trip", "trips"], una: "uno" },
  enrollment: { es: ["inscripción", "inscripciones"], en: ["enrollment", "enrollments"], una: "una" },
  visit: { es: ["visita", "visitas"], en: ["visit", "visits"], una: "una" },
  rental: { es: ["renta", "rentas"], en: ["rental", "rentals"], una: "una" },
  quote: { es: ["cotización", "cotizaciones"], en: ["quote", "quotes"], una: "una" },
} as const;
export type KindTope = keyof typeof QUE;
type Regla = "esperando_negocio" | "esperando_total" | "vivas_negocio" | "vivas_total" | "enviadas_negocio" | "enviadas_total" | "cupo";

export async function topePersona(c: Q, userId: string, negocio: { id: string; name: string }, kind: KindTope, o: { conDeposito?: boolean; garantia?: string } = {}): Promise<Bi | null> {
  if (o.garantia && /^\d{1,18}$/.test(o.garantia) && (await c.query(GARANTIA_SQL, [o.garantia, userId, negocio.id])).rowCount) return null;
  const r = (await c.query<{ r: Regla | null }>(`select tope_persona($1::uuid, $2, $3, $4) as r`, [userId, negocio.id, kind, o.conDeposito === true])).rows[0]!.r;
  if (!r) return null;
  const q = QUE[kind], x = negocio.name;
  if (r === "cupo") return { es: `Ya usaste tus solicitudes en línea de este mes con ${x}. Para pedir otra, llama al negocio.`, en: `You have used your online requests with ${x} for this month. To ask for another, call the business.` };
  const n = (await c.query<{ n: number }>(`select tope_persona_valor($1, $2) as n`, [kind, r.replace("enviadas_", "dia_")])).rows[0]!.n;
  const es = `${n} ${q.es[n === 1 ? 0 : 1]}`, en = `${n} ${q.en[n === 1 ? 0 : 1]}`, sol = `${n} ${n === 1 ? "solicitud" : "solicitudes"} de ${q.es[0]}`, req = `${n} ${q.en[0]} ${n === 1 ? "request" : "requests"}`;
  const M: Record<Exclude<Regla, "cupo">, Bi> = {
    esperando_negocio: { es: `Puedes tener hasta ${es} esperando respuesta de ${x} a la vez. Espera a que te contesten, cancela ${q.una} o llama al negocio.`, en: `You can have up to ${en} waiting for a reply from ${x} at once. Wait for an answer, cancel one or call the business.` },
    esperando_total: { es: `Puedes tener hasta ${es} esperando respuesta a la vez. Espera a que te contesten, cancela ${q.una} o llama al negocio.`, en: `You can have up to ${en} waiting for a reply at once. Wait for an answer, cancel one or call the business.` },
    vivas_negocio: { es: `Puedes tener hasta ${es} por delante en ${x}. Cancela ${q.una} que no necesites o llama al negocio para pedir más.`, en: `You can have up to ${en} coming up with ${x}. Cancel one you do not need or call the business to ask for more.` },
    vivas_total: { es: `Puedes tener hasta ${es} por delante. Cancela ${q.una} que no necesites o llama al negocio para pedir más.`, en: `You can have up to ${en} coming up. Cancel one you do not need or call the business to ask for more.` },
    enviadas_negocio: { es: `Puedes enviar hasta ${sol} a ${x} en 24 horas. Vuelve a intentarlo más tarde o llama al negocio.`, en: `You can send up to ${req} to ${x} in 24 hours. Try again later or call the business.` },
    enviadas_total: { es: `Puedes enviar hasta ${sol} en 24 horas. Vuelve a intentarlo más tarde o llama al negocio.`, en: `You can send up to ${req} in 24 hours. Try again later or call the business.` },
  };
  // Un pedido de Comida aceptado ya no se cancela desde la app: no se le dice que lo cancele (0721: cuenta hasta su hora).
  if (kind === "order") {
    M.vivas_negocio = { es: `Puedes tener hasta ${es} por delante en ${x}. Podrás pedir otro cuando recibas uno de los que ya tienes, o llama al negocio.`, en: `You can have up to ${en} coming up with ${x}. You can order again when you receive one of the ones you have, or call the business.` };
    M.vivas_total = { es: `Puedes tener hasta ${es} por delante. Podrás pedir otro cuando recibas uno de los que ya tienes, o llama al negocio.`, en: `You can have up to ${en} coming up. You can order again when you receive one of the ones you have, or call the business.` };
  }
  return M[r];
}
