import "server-only";
import type { QueryResult, QueryResultRow } from "pg";
import { MOTIVO_ALCOHOL, MOTIVO_DIRECCION, esAlcoholSql, esMotivoAlcohol, mlAOz, textoPausa, type MotivoAlcohol } from "./alcohol-comun";
import { declararEdad, type ResEdad } from "./alcohol-edad";
import { db } from "./db";

/* 9al-5 (decisión BQ; CA del 13 dic; plan docs/diseno/plan/alcohol.md §4.5) · LA decisión de venta de alcohol, del lado del servidor de la app. Aquí no se
   decide nada: se le PREGUNTA a la base (alcohol_puede_vender, 0442) con lo que el servidor va a guardar y se traduce el primer motivo a ES/EN
   (lib/alcohol-comun.ts). La base lo vuelve a exigir al confirmar (operation_lines_alcohol_venta), así que un camino que se salte esta pregunta no guarda.
   Como DoorDash, Uber Eats e Instacart: el alcohol se decide al pagar con el carrito entero (límites, horas, edad, dirección), y el catálogo solo pinta si
   un artículo se puede pedir (alcohol_vendible). */
type Bi = { es: string; en: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = { query: <R extends QueryResultRow = any>(text: string, values?: unknown[]) => Promise<QueryResult<R>> };

export type LineaAlcohol = { item: string; q: number };
/* cuando: la hora programada del pedido (fecha de la ciudad + minuto del día, en su zona); null = ahora. */
export type PedidoAlcohol = { negocio: string; userId: string; lineas: LineaAlcohol[]; modo: "pickup" | "delivery"; pago: "tarjeta" | "efectivo" | "local";
  direccion: string | null; cuando: { fecha: string; min: number; tz: string } | null };
export type DecisionAlcohol =
  | { ok: true; alcohol: false }
  | { ok: true; alcohol: true; licencia: string; regla: string; ml: Record<string, number>; items: string[] }
  | { ok: false; motivo: MotivoAlcohol; dato: unknown; items: string[]; msg: Bi };

const ID = /^\d{1,18}$/;

/* EL predicado de «es alcohol» vive en lib/alcohol-comun.ts (sin dependencias: la ficha pública y las pruebas lo cargan sin la base); aquí se reexporta. */
export { esAlcoholSql };
/* La venta del negocio (motivos 1–4 de la decisión y que el negocio tenga recoger o domicilio), UNA vez por consulta: una fila (regla, vino, rtd) si vende. */
export const VENTA_NEGOCIO_SQL = (negocio: string) => `left join lateral alcohol_negocio_venta(${negocio}) av on true`;
/* Por fila, solo alcohol_articulo_ok con esos datos (sin N+1): lo que no es alcohol pasa; lo que es alcohol, solo si el negocio vende y el artículo cumple. */
export const alcoholOkSql = (a: string) => `(not ${esAlcoholSql(a)} or (av.regla is not null and alcohol_articulo_ok(${a}.id, ${a}.business_id, av.regla, av.vino, av.rtd)))`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/* El texto del motivo (con el dato cuando ayuda: cuánto pasa el límite, por qué la dirección, la pausa del equipo). Sobrio, sin consejo legal. */
export function textoMotivo(motivo: MotivoAlcohol, dato: unknown): Bi {
  // 9al-8 · La pausa del equipo (dato.pausa, 0444) no es la edad ni el negocio: su propio texto (el mismo que las pantallas, lib/alcohol-comun.ts).
  const pausa = textoPausa(motivo, dato);
  if (pausa) return pausa;
  const d = (dato && typeof dato === "object" ? dato : {}) as Record<string, unknown>;
  if (motivo === "direccion" && typeof d.motivo === "string" && d.motivo in MOTIVO_DIRECCION) return MOTIVO_DIRECCION[d.motivo as keyof typeof MOTIVO_DIRECCION];
  if (motivo === "limite" && typeof d.max === "number") {
    const max = mlAOz(d.max);
    return { es: `${MOTIVO_ALCOHOL.limite.es} Máximo ${max} oz por pedido.`, en: `${MOTIVO_ALCOHOL.limite.en} Up to ${max} oz per order.` };
  }
  return MOTIVO_ALCOHOL[motivo];
}

/* 9al-8 · Lo del `dato` de la decisión que puede salir a la pantalla (con qué decir el motivo: la pausa, el máximo y la clase del límite, el porqué de la
   dirección). Nada más: ni la zona ni su nombre (0439), ni los ml del carrito ni los artículos malos. */
export function datoPublico(dato: unknown): { pausa?: string; max?: number; clase?: string; motivo?: string } | null {
  if (!dato || typeof dato !== "object") return null;
  const d = dato as Record<string, unknown>, o: { pausa?: string; max?: number; clase?: string; motivo?: string } = {};
  if (d.pausa === "cuenta" || d.pausa === "equipo") o.pausa = d.pausa;
  if (typeof d.max === "number" && Number.isFinite(d.max)) o.max = d.max;
  if (typeof d.clase === "string" && /^[a-z]{1,12}$/.test(d.clase)) o.clase = d.clase;
  if (typeof d.motivo === "string" && Object.hasOwn(MOTIVO_DIRECCION, d.motivo)) o.motivo = d.motivo;
  return Object.keys(o).length ? o : null;
}

function leer(r: unknown): DecisionAlcohol {
  const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
  const items = Array.isArray(x.items) ? x.items.map(String).filter((s) => ID.test(s)) : [];
  if (x.ok === true && x.alcohol !== true) return { ok: true, alcohol: false };
  if (x.ok === true) return { ok: true, alcohol: true, licencia: String(x.licencia), regla: String(x.regla), ml: (x.ml ?? {}) as Record<string, number>, items };
  // Lo que no se entiende no vende (falla cerrada): el primer motivo, el candado.
  const motivo: MotivoAlcohol = esMotivoAlcohol(x.motivo) ? x.motivo : "produccion";
  return { ok: false, motivo, dato: x.dato ?? null, items, msg: textoMotivo(motivo, x.dato) };
}

/* Antes de retener: ¿se puede vender este pedido? Una sola llamada por carrito (no por línea). Sin alcohol ni 21+: { ok, alcohol: false }. */
export async function decidirAlcohol(c: Q, p: PedidoAlcohol): Promise<DecisionAlcohol> {
  // Las cantidades van tal cual (también las no enteras: la base dice «articulo», el alcohol va por unidades); solo se descarta lo que no es un número.
  const lineas = p.lineas.filter((l) => ID.test(l.item) && typeof l.q === "number" && Number.isFinite(l.q)).map((l) => ({ item: l.item, q: Math.round(l.q * 1000) / 1000 }));
  // «Un pedido con alcohol activo a la vez»: dos pedidos de la misma persona al mismo tiempo no pasan los dos (el candado vive hasta el commit; el segundo
  // espera y ya ve al primero).
  if (UUID.test(p.userId)) await c.query(`select pg_advisory_xact_lock(hashtext('alcohol-activo:' || $1))`, [p.userId]);
  const cuando = p.cuando && FECHA.test(p.cuando.fecha) && Number.isInteger(p.cuando.min) ? p.cuando : null;
  const r = await c.query<{ d: unknown }>(
    `select alcohol_puede_vender($1, $2::uuid, $3::jsonb, $4, $5, $6::uuid,
            case when $7::date is null then null else ($7::date + make_interval(mins => $8::int)) at time zone $9 end, null) as d`,
    [p.negocio, UUID.test(p.userId) ? p.userId : null, JSON.stringify(lineas), p.modo, p.pago, p.direccion && UUID.test(p.direccion) ? p.direccion : null,
      cuando?.fecha ?? null, cuando?.min ?? 0, cuando?.tz ?? "America/New_York"]);
  return leer(r.rows[0]?.d);
}

/* La misma pregunta con lo guardado de una operación (aceptar un sustituto, despachar). */
export async function decisionDeOperacion(c: Q, opId: string): Promise<DecisionAlcohol> {
  if (!ID.test(opId)) return leer(null);
  const r = await c.query<{ d: unknown }>(`select alcohol_puede_vender_op($1::bigint) as d`, [opId]);
  return leer(r.rows[0]?.d);
}

/* La edad al pedir (plan §4.2): la pantalla manda la fecha de nacimiento SOLO como «AAAA-MM-DD» cuando la base dijo «edad». Se declara antes de abrir la
   transacción del pedido (la declaración tiene la suya: lib/alcohol-edad.ts › declararEdad, que la olvida y guarda solo «ok» o «menor»), con la ciudad DEL
   NEGOCIO (la del pedido) y solo si el carrito lleva alcohol. null = no había nada que declarar. alcohol = los artículos que salen del carrito con «menor». */
export async function edadAlPedir(userId: string, fecha: unknown, negocio: string, items: string[]): Promise<(ResEdad & { alcohol: string[] }) | null> {
  if (fecha === undefined || fecha === null || fecha === "") return null;
  const ids = [...new Set(items.filter((x) => ID.test(x)))];
  const r = (await db().query<{ ciudad: string | null; alc: string[] | null }>(
    `select b.city_id as ciudad, (select array_agg(i.id::text order by i.id) from items i where i.business_id = b.id and i.id = any($2::bigint[])
                                    and ${esAlcoholSql("i")}) as alc
       from businesses b where b.id = $1`, [negocio, ids])).rows[0];
  const alcohol = r?.alc ?? [];
  if (!r?.ciudad || !alcohol.length) return null;
  // Solo AAAA-MM-DD (la pantalla convierte lo que se teclea): otra forma no se adivina.
  if (typeof fecha !== "string" || !FECHA.test(fecha)) return { ok: false, motivo: "fecha", msg: { es: "Revisa la fecha de nacimiento.", en: "Check the date of birth." }, alcohol };
  return { ...(await declararEdad(userId, fecha, "checkout", { ciudad: r.ciudad })), alcohol };
}

/* «Dejar en la puerta» no existe con alcohol (plan §4.3): se entrega en la mano, con la identificación. */
export const EN_LA_MANO: Bi = { es: "Un pedido con alcohol se entrega en la mano, con tu identificación. Elige «En la mano».", en: "An order with alcohol is handed over in person, with your ID. Choose “Hand it to me”." };

/* Lo que la base vuelve a exigir al guardar o al confirmar (0442: operations_alcohol_edad, operation_lines_alcohol, operation_lines_alcohol_venta) llega como
   un error con su pista: aquí se traduce a su texto ES/EN (un «no» para la persona, nunca un error 500). null = no es un error del alcohol. */
export function errorAlcohol(e: unknown): (Bi & { motivo: MotivoAlcohol }) | null {
  const x = (e && typeof e === "object" ? e : {}) as { hint?: unknown; message?: unknown };
  const h = typeof x.hint === "string" ? x.hint : "";
  if (!h.startsWith("alc_")) return null;
  let motivo: MotivoAlcohol = "articulo";
  if (h === "alc_venta") { const m = /\(([a-z_]+)\)$/.exec(String(x.message ?? "")); motivo = m && esMotivoAlcohol(m[1]) ? m[1] : "produccion"; }
  else if (h === "alc_edad") motivo = "edad";
  else if (h === "alc_licencia" || h === "alc_regla") motivo = "licencia";
  return { ...MOTIVO_ALCOHOL[motivo], motivo };
}
