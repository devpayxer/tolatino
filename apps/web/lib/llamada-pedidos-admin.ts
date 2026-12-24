import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { KIND_REPARTO, NUM_REPARTO } from "./reparto-comun";

/* 10 dic (W4, LAUNCH «Las llamadas de pedidos de comida o mercado no salen en el Super Admin» · regla 8, el espejo) · Lo que el Super Admin ve de las llamadas
   ocultas de un PEDIDO (el repartidor y el cliente, 0306: masked_calls.order_id), igual que ve las de un tramo de un Envío (llamadasDeTramos): quién llamó a
   quién (por su papel), cuándo, cómo terminó, cuánto duró y cuánto costó. Nunca un número, una huella ni un PIN. Permiso «Transacciones › ver»; las ciudades del rol
   se aplican en la misma consulta. Solo lectura: no hay nada que cambiar aquí (la llamada la pone en marcha la persona desde su app). Archivo propio: el de la llamada
   (lib/llamada.ts) es de otro encargo. Guardián llamadasDePedidoEnElAdmin. */
export type PapelPedido = "driver" | "customer" | "business" | "requester" | "counterpart" | "origin";
export type LlamadaPedido = { de: PapelPedido; a: PapelPedido; estado: string; creada: string; duracion: number | null; costoCents: number; motivo: string | null };
export const TOPE_LLAMADAS_PEDIDO = 100;

/* ¿Cuáles de estos pedidos tienen alguna llamada? (Transacciones muestra «Ver llamadas» solo ahí). Una consulta para toda la página. */
export async function conLlamadas(s: Staff, numeros: string[]): Promise<Set<string>> {
  const L = numeros.filter((n) => NUM_REPARTO.test(n)).slice(0, 200);
  if (!s.puede("tx", "ver") || !L.length) return new Set();
  const r = await db().query<{ n: string }>(
    `select distinct o.number as n from masked_calls m join operations o on o.id = m.order_id
      where o.number = any($1::text[]) and o.kind in ${KIND_REPARTO} and (cardinality($2::text[]) = 0 or m.city_id = any($2::text[]))`, [L, s.cities]);
  return new Set(r.rows.map((x) => x.n));
}

/* Las llamadas de UN pedido (las más viejas primero, hasta TOPE_LLAMADAS_PEDIDO), con el negocio y la ciudad para el encabezado. null si el pedido no existe o no es de sus ciudades. */
export async function llamadasDePedido(s: Staff, numero: string): Promise<{ numero: string; negocio: string; ciudad: string; tz: string; llamadas: LlamadaPedido[] } | null> {
  if (!s.puede("tx", "ver") || !NUM_REPARTO.test(String(numero ?? ""))) return null;
  const o = (await db().query<{ id: string; city: string; tz: string; negocio: string }>(
    `select o.id::text, o.city_id as city, zona_ciudad(o.city_id) as tz, b.name as negocio from operations o join businesses b on b.id = o.business_id
      where o.number = $1 and o.kind in ${KIND_REPARTO} and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [numero, s.cities])).rows[0];
  if (!o) return null;
  const r = await db().query<LlamadaPedido>(
    `select m.caller_role as de, m.callee_role as a, m.status as estado, to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creada,
            m.duration_sec as duracion, m.cost_cents as "costoCents", m.end_reason as motivo
       from masked_calls m where m.order_id = $1::bigint and (cardinality($2::text[]) = 0 or m.city_id = any($2::text[])) order by m.id limit $3`, [o.id, s.cities, TOPE_LLAMADAS_PEDIDO]);
  return { numero, negocio: o.negocio, ciudad: o.city, tz: o.tz, llamadas: r.rows };
}
