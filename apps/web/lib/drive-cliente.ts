import "server-only";
import { db } from "./db";
import { reglaDriveDe } from "./drive-dinero";
import { cargoDrive, claveDrive, pedidoParaDrive } from "./drive-dinero-calculo";
import { leerEntregaDrive, modoDrive } from "./drive-proveedor";
import { dirEntrega } from "./pedir";

/* 9dd-7 (BN y BS, 11 dic; plan docs/diseno/plan/doordash-drive.md §1.4, §4.6) · Lo que VE el cliente de DoorDash Drive. Solo LECTURA: no cambia el
   dinero ni el despacho (eso es de drive-dinero.ts y drive-despacho.ts). Dos cosas:
   · ofertaDriveCliente: al pagar, el cargo de entrega que el servidor cobraría con la regla de Drive (el MISMO cargo venga quien venga a llevarlo) y la
     clave de la regla que el cliente vio (pedir.ts la compara al enviar). Sin Drive para este pedido (apagado, sin tarjeta, fuera de los límites): null.
   · driveDelPedido: en el seguimiento, la entrega de DoorDash del pedido de ESTA persona (solo suyo: se une por user_id). Sin teléfono del Dasher
     (nunca se guarda ni se pide); el enlace de seguimiento solo mientras la entrega sigue viva; la foto de la entrega se lee de DoorDash al verla
     (DoorDash la firma y vence: no se copia). */

type Q = Parameters<typeof reglaDriveDe>[0];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OfertaDrive = { clave: string; cargo: number };
export async function ofertaDriveCliente(userId: string, negocio: string, direccion: string | null, sub: number, conTarjeta: boolean): Promise<OfertaDrive | null> {
  if (typeof negocio !== "string" || !negocio || !Number.isSafeInteger(sub) || sub <= 0 || !conTarjeta) return null;
  const q = db() as unknown as Q;
  const b = (await db().query<{ city: string }>(`select city_id as city from businesses where id = $1`, [negocio])).rows[0];
  if (!b) return null;
  const R = await reglaDriveDe(q, negocio, b.city);
  if (!R) return null;
  // Las millas de SU dirección (la que eligió o la predeterminada), como las cuenta el pedido; la zona del negocio la revisa el pedido aparte.
  const dir = await dirEntrega(q as never, userId, negocio, 0, typeof direccion === "string" && UUID.test(direccion) ? direccion : null);
  if (!dir || !pedidoParaDrive(R, sub, dir.mi, true)) return null;
  return { clave: claveDrive(R), cargo: cargoDrive(R, sub) };
}

export type FaseDrive = "asignado" | "camino" | "entregado" | "fallo";
export type DriveVista = {
  fase: FaseDrive;
  dasher: string | null;          // «Ana R.»: lo que da DoorDash (nombre de pila e inicial)
  vehiculo: string | null;        // solo si DoorDash lo dio
  seguimiento: string | null;     // tracking_url de DoorDash; solo mientras la entrega sigue viva
  llega: string | null;           // «4:35 PM» (la hora estimada de DoorDash, en la hora de la ciudad)
  horas: { asignado: string | null; recogido: string | null; entregado: string | null };
  foto: string | null;            // dropoff_verification_image_url (solo entregado, si DoorDash la manda)
};

const FASE: Record<string, FaseDrive | null> = {
  requesting: null, quote: null, quote_rejected: null,
  created: "asignado", confirmed: "asignado", enroute_to_pickup: "asignado", arrived_at_pickup: "asignado",
  picked_up: "camino", enroute_to_dropoff: "camino", arrived_at_dropoff: "camino",
  delivered: "entregado", enroute_to_return: "fallo", arrived_at_return: "fallo", returned: "fallo", cancelled: null,
};
const PLAZO_FOTO_MS = 2500;

type Fila = { id: string; ext: string; status: string; aceptada: boolean; recogida: boolean; dasher: string | null; vehiculo: string | null; seguimiento: string | null; llega: string | null;
  h_asignado: string | null; h_recogido: string | null; h_entregado: string | null };
const HORA = (c: string) => `to_char(${c} at time zone ci.timezone, 'FMHH12:MI AM')`;

export async function driveDelPedido(userId: string, numero: string): Promise<DriveVista | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  // La última entrega del pedido (un intento por fila). Solo del pedido de esta persona.
  const d = (await db().query<Fila>(
    `select d.id::text, d.external_delivery_id as ext, d.status, d.accepted_at is not null as aceptada, d.picked_up_at is not null as recogida,
            d.dasher_name as dasher, d.dasher_vehicle as vehiculo, d.tracking_url as seguimiento, ${HORA("d.dropoff_eta")} as llega,
            ${HORA("d.dasher_at")} as h_asignado, ${HORA("d.picked_up_at")} as h_recogido, ${HORA("coalesce(d.delivered_at, d.returned_at)")} as h_entregado
       from drive_deliveries d join operations o on o.id = d.operation_id join cities ci on ci.id = o.city_id
      where o.number = $1 and o.user_id = $2 and o.kind = 'order' order by d.attempt desc limit 1`, [numero, userId])).rows[0];
  if (!d) return null;
  // «cancelled» solo es un fallo si ya iba con el pedido en la mano (lo que se perdió); antes de recoger el pedido sigue su camino (otro intento o el panel).
  const fase = d.status === "cancelled" ? (d.aceptada && d.recogida ? "fallo" : null) : FASE[d.status] ?? null;
  if (!fase) return null;
  const viva = fase === "asignado" || fase === "camino";
  let foto: string | null = null;
  if (fase === "entregado" && modoDrive() !== "apagado") {
    // La lectura es a DoorDash: con tope de espera, y si falla la pantalla sigue sin foto.
    const r = await Promise.race([leerEntregaDrive(d.ext).catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), PLAZO_FOTO_MS))]);
    foto = r && r.ok ? r.dato.fotoEntrega : null;
  }
  return { fase, dasher: d.dasher, vehiculo: d.vehiculo, seguimiento: viva ? d.seguimiento : null, llega: viva ? d.llega : null,
    horas: { asignado: d.h_asignado, recogido: d.h_recogido, entregado: d.h_entregado }, foto };
}
