import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { normalizarTelefono } from "./cuenta";
import { enteroONulo, uuidONulo } from "./llave-sql";
import { notaLinea } from "./nota-linea";
import { VE_TELEFONO } from "./ve-telefono";
import { soloLectura } from "./vista-equipo";

/* C-7a (docs/diseno/plan/comida-parte-4.md, O1 y O2; 1502) · «Es para otra persona». ÚNICO archivo que lee o escribe operation_recibe (además de exportar, purgar y retener, por el mapa de datos).
   La ven quien pidió, el negocio (el teléfono, solo mientras vería el del cliente: lib/ve-telefono) y quien lo lleva, mientras lo lleva. A esa persona no se le escribe, y sus datos no entran en
   avisos, registros ni auditoría (guardián recibePrivado). Comparado (regla 4): DoorDash pide el teléfono de quien recibe para encontrarlo; aquí igual, pero sin mandarle mensajes. */
type Bi = { es: string; en: string };
export type RecibeIn = { nombre?: unknown; telefono?: unknown; nota?: unknown };
export type Recibe = { nombre: string; telefono: string | null; nota: string | null };
export type RecibeVista = Recibe & { borrado: boolean };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });

/* Lo que llega de la pantalla, revisado antes de retener la tarjeta. null = es para quien pide. */
export function leerRecibe(x: unknown, modo: "pickup" | "delivery"): { ok: true; v: Recibe | null } | No {
  if (x == null) return { ok: true, v: null };
  if (typeof x !== "object") return no("Revisa los datos de quien recibe.", "Check the details of who receives it.");
  const r = x as RecibeIn, nom = notaLinea(r.nombre, 60), nota = notaLinea(r.nota, 120);
  if (!nom.ok || !nom.nota || [...nom.nota].length < 2) return no("Escribe el nombre de quien lo recibe, sin teléfonos ni enlaces.", "Write the name of who receives it, without phone numbers or links.");
  if (!nota.ok) return nota;
  const crudo = String(r.telefono ?? "").trim(), tel = crudo ? normalizarTelefono(crudo) : null;
  if (crudo && !tel) return no("Revisa el teléfono de quien lo recibe.", "Check the phone number of who receives it.");
  if (!tel && modo === "delivery") return no("Escribe el teléfono de quien lo recibe, para poder encontrarlo en la puerta.", "Write the phone number of who receives it, so they can be found at the door.");
  return { ok: true, v: { nombre: nom.nota, telefono: tel, nota: nota.nota } };
}
export const RECIBE_ALCOHOL: Bi = { es: "Un pedido con alcohol se entrega a quien lo pidió, con su identificación. Quita el alcohol o recíbelo tú.", en: "An order with alcohol is handed to the person who placed it, with their ID. Remove the alcohol or receive it yourself." };
export const RECIBE_DOORDASH: Bi = { es: "Este pedido lo entrega DoorDash a tu nombre: por ahora no puede ser para otra persona.", en: "DoorDash delivers this order in your name: for now it can’t be for someone else." };
export const RECIBE_APAGADO: Bi = { es: "Por ahora aquí no se puede pedir para otra persona.", en: "Ordering for someone else isn’t available here for now." };

/* En la transacción del pedido, justo después de insertarlo. */
export async function guardarRecibe(c: PoolClient, x: { opId: string; userId: string; negocio: string; v: Recibe }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: x.userId });
  await c.query(`insert into operation_recibe (operation_id, city_id, business_id, user_id, nombre, telefono, nota)
    select o.id, o.city_id, o.business_id, o.user_id, $4, $5, $6 from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.business_id = $3`, [enteroONulo(x.opId), uuidONulo(x.userId), x.negocio, x.v.nombre, x.v.telefono, x.v.nota]);
}
export function errorRecibe(e: unknown): Bi | null {
  const h = (e as { hint?: string } | null)?.hint;
  return h === "recibe_alcohol" ? RECIBE_ALCOHOL : h === "recibe_apagado" ? RECIBE_APAGADO : h?.startsWith("recibe_") ? { es: "No se pudo guardar quién lo recibe. Intenta de nuevo.", en: "We couldn’t save who receives it. Try again." } : null;
}

type Fila = { nombre: string | null; telefono: string | null; nota: string | null };
const vista = (f: Fila | undefined): RecibeVista | null => (f ? { nombre: f.nombre ?? "", telefono: f.telefono, nota: f.nota, borrado: f.nombre === null } : null);
/* null = es para quien lo pidió (o no le toca verlo). borrado = fue para otra persona y sus datos ya se borraron. */
export async function recibeDelCliente(userId: string, numero: string): Promise<RecibeVista | null> {
  if (!uuidONulo(userId) || !/^\d{1,12}$/.test(numero)) return null;
  return vista((await qAcceso<Fila>({ usuario: userId }, `select r.nombre, r.telefono, r.nota from operation_recibe r join operations o on o.id = r.operation_id where o.user_id = $1::uuid and o.number = $2`, [userId, numero])).rows[0]);
}
/* Los pedidos de un negocio (los que ya puede ver quien atiende): el nombre y la nota van a la cocina y al ticket; el teléfono, solo mientras vería el del cliente. El equipo que mira el panel no los recibe. */
export async function recibeDelNegocio(negocio: string, persona: string, numeros: string[]): Promise<Map<string, RecibeVista>> {
  if (soloLectura() || !uuidONulo(persona) || !numeros.length) return new Map();
  const r = await qAcceso<Fila & { num: string }>({ negocio },
    `select o.number as num, r.nombre, case when ${VE_TELEFONO("o")} then r.telefono end as telefono, r.nota from operation_recibe r join operations o on o.id = r.operation_id
      where o.business_id = $1 and o.number = any ($2::text[]) and atiende_pedidos(o.business_id, $3::uuid)`, [negocio, numeros, persona]);
  return new Map(r.rows.map((x) => [x.num, vista(x)!]));
}
/* Quien lo lleva, mientras lo lleva (recibe_de_reparto lo comprueba en la base). Por número de pedido. */
export async function recibeDelReparto(userId: string): Promise<Map<string, Recibe>> {
  if (!uuidONulo(userId)) return new Map();
  const r = await qAcceso<Recibe & { num: string }>({ usuario: userId }, `select o.number as num, r.nombre, r.telefono, r.nota from recibe_de_reparto($1::uuid) r join operations o on o.id = r.operation_id`, [userId]);
  return new Map(r.rows.map((x) => [x.num, { nombre: x.nombre, telefono: x.telefono, nota: x.nota }]));
}
/* Para el Super Admin: solo si lo hay y cuántos, nunca de quién. */
export const esParaOtra = async (equipo: string, opId: string): Promise<boolean> => !!(await qAcceso({ equipo }, `select 1 from operation_recibe r where r.operation_id = $1::bigint`, [enteroONulo(opId)])).rowCount;
export const cuantosParaOtra = async (equipo: string, negocio: string): Promise<number> =>
  (await qAcceso<{ n: number }>({ equipo }, `select count(*)::int as n from operation_recibe r join operations o on o.id = r.operation_id where r.business_id = $1 and o.kind = 'order' and o.sent_at > now() - interval '30 days'`, [negocio])).rows[0]!.n;
