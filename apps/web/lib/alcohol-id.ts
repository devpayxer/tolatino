import "server-only";
import { qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { cumple21, diaDeTexto, leerDia } from "./alcohol-edad";

/* 9al-2 · La identificación en la mano (decisión BQ; plan docs/diseno/plan/alcohol.md §3.3, §4.3, §4.7; migración 0440). Sin pantallas: el repartidor
   (9al-8, en la puerta) y el mostrador del negocio (9al-7, «Lo recogió») llaman aquí; «Entregado» y «Lo recogió» exigirán la revisión «ok» (9al-6, 9al-7,
   con alcohol_revision_ok en la misma transacción).
   Como DoorDash (el Dasher revisa la ID en persona), Uber Eats (los datos del ID y el nombre del pedido) e Instacart (no se deja sin atender): quien
   entrega mira la identificación, teclea su fecha de nacimiento y su vencimiento y confirma tres cosas (la foto es de la persona, el nombre es el del
   pedido, no se ve bajo los efectos del alcohol). El SERVIDOR calcula aquí si tiene 21 y si la ID está vigente, con el día de HOY EN LA CIUDAD del pedido;
   las dos fechas se olvidan: a la base van solo los sí/no y el resultado. Sin imagen, sin número y sin fecha de ningún ID (F3; sinImagenDeID).
   Cualquier «no» da su resultado y no hay forma de saltarlo: la base exige que «ok» traiga los cinco sí (alcohol_id_checks_ok).
   Quién puede revisar lo vuelve a comprobar la base (alcohol_id_registrar): el repartidor asignado a ESE pedido, ya en camino, en la puerta; el dueño o un
   miembro activo del negocio, en el mostrador de un pedido para recoger y listo; nunca la persona del pedido. Tope de revisiones por pedido:
   alcohol_id_intentos. Un «no» siempre queda (deja sin valor un «ok» anterior); tras «menor», «tomado» o «no_coincide» el pedido ya no admite «ok»: el
   alcohol vuelve a la tienda (§4.4). */
type Bi = { es: string; en: string };

export const RESULTADOS_ID = {
  ok: { es: "Identificación revisada. Puedes entregar.", en: "ID checked. You can hand it over." },
  sin_id: { es: "No tiene identificación. No entregues el alcohol.", en: "No ID. Do not hand over the alcohol." },
  menor: { es: "Tiene menos de 21 años. No entregues el alcohol.", en: "Under 21. Do not hand over the alcohol." },
  id_vencida: { es: "La identificación está vencida. No entregues el alcohol.", en: "The ID is expired. Do not hand over the alcohol." },
  no_coincide: { es: "La persona o el nombre no coinciden con el pedido. No entregues el alcohol.", en: "The person or the name does not match the order. Do not hand over the alcohol." },
  tomado: { es: "Se ve bajo los efectos del alcohol. No entregues el alcohol.", en: "They appear intoxicated. Do not hand over the alcohol." },
  se_nego: { es: "No quiso mostrar la identificación. No entregues el alcohol.", en: "They would not show their ID. Do not hand over the alcohol." },
  no_esta: { es: "No estaba la persona del pedido. No entregues el alcohol.", en: "The person who ordered was not there. Do not hand over the alcohol." },
} as const satisfies Record<string, Bi>;
export type ResultadoId = keyof typeof RESULTADOS_ID;

export const TIPOS_ID = {
  licencia: { es: "Licencia de conducir", en: "Driver's license" },
  id_estatal: { es: "Identificación del estado", en: "State ID" },
  pasaporte: { es: "Pasaporte", en: "Passport" },
  militar: { es: "Identificación militar", en: "Military ID" },
  otro: { es: "Otra identificación oficial con foto", en: "Other government photo ID" },
} as const satisfies Record<string, Bi>;
export type TipoId = keyof typeof TIPOS_ID;

/* Lo que llega de la pantalla. Sin identificación a la vista: solo el motivo. Con ella: el tipo, el estado (dos letras, opcional), las dos fechas que se
   teclean (se usan y se olvidan) y las tres confirmaciones (solo `true` cuenta como sí). */
export type EntradaRevision =
  | { vista: false; motivo: "sin_id" | "se_nego" | "no_esta" }
  | { vista: true; tipo: TipoId; estado?: string | null; nacimiento: unknown; vence: unknown; fotoCoincide: unknown; nombreCoincide: unknown; sobrio: unknown };
export type Punto = { lat: number; lng: number };
export type QuienRevisa = "repartidor" | "equipo";
export type ResRevision = { ok: true; id: string; resultado: ResultadoId; entregar: boolean; msg: Bi } | { ok: false; msg: Bi };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPID = /^[0-9]{1,18}$/;
const ESTADO = /^[A-Z]{2}$/;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const NO_SE_PUDO = { es: "No pudimos guardar la revisión. Inténtalo otra vez.", en: "We could not save the check. Try again." };
const FECHAS = { es: "Revisa las fechas de la identificación.", en: "Check the dates on the ID." };

/* Lo que la base dice (sus raise) en palabras para quien revisa. Nunca se muestra el error crudo. */
function enPalabras(e: unknown): Bi {
  const m = String((e as Error)?.message ?? e);
  if (/no lleva alcohol/.test(m)) return { es: "Este pedido no lleva alcohol.", en: "This order has no alcohol." };
  if (/su propio pedido/.test(m)) return { es: "No puedes revisar la identificación de tu propio pedido.", en: "You cannot check the ID on your own order." };
  if (/ya no está activo|no existe/.test(m)) return { es: "Este pedido ya no está activo.", en: "This order is no longer active." };
  if (/no es de este repartidor/.test(m)) return { es: "Este pedido ya no es tuyo. Pregúntale al negocio.", en: "This order is no longer yours. Ask the business." };
  if (/todavía no está listo/.test(m)) return { es: "Primero marca el pedido como listo.", en: "First mark the order as ready." };
  if (/todavía no va en camino/.test(m)) return { es: "Primero toca «Recogí, voy en camino».", en: "First tap “Picked up, on my way”." };
  if (/no es del negocio/.test(m)) return { es: "No eres parte del equipo de este negocio.", en: "You are not on this business's team." };
  if (/en la puerta|en el mostrador/.test(m)) return { es: "Este pedido no se revisa aquí.", en: "This order is not checked here." };
  return NO_SE_PUDO;
}

/* Revisar la identificación en la mano y registrar el resultado. Devuelve si se puede entregar el alcohol (solo con «ok»). */
export async function revisarId(userId: string, quien: QuienRevisa, opId: string, e: EntradaRevision, punto: Punto | null = null): Promise<ResRevision> {
  if (!UUID.test(userId) || !OPID.test(opId) || (quien !== "repartidor" && quien !== "equipo") || !e || typeof e !== "object") return no("Ese pedido no existe.", "That order does not exist.");
  const p = punto && Number.isFinite(punto.lat) && Number.isFinite(punto.lng) && Math.abs(punto.lat) <= 90 && Math.abs(punto.lng) <= 180 ? punto : null;
  let tipo: TipoId | null = null, estado: string | null = null;
  if (e.vista === true) {
    if (!Object.hasOwn(TIPOS_ID, e.tipo)) return no("Elige qué identificación te mostró.", "Choose which ID they showed you.");
    tipo = e.tipo;
    estado = e.estado == null || e.estado === "" ? null : String(e.estado).toUpperCase();
    if (estado !== null && !ESTADO.test(estado)) return no("Revisa el estado de la identificación (dos letras).", "Check the state on the ID (two letters).");
  } else if (e.vista !== false || !["sin_id", "se_nego", "no_esta"].includes(e.motivo)) return no("Elige qué pasó.", "Choose what happened.");
  // Las fechas tecleadas: se leen aquí y no salen de esta función (ni a la base, ni a un registro, ni a un aviso).
  const nac = e.vista ? leerDia(e.nacimiento) : null, vence = e.vista ? leerDia(e.vence) : null;
  if (e.vista && (!nac || !vence)) return no(FECHAS.es, FECHAS.en);
  try {
    return await txAcceso({ usuario: userId }, async (c) => {
      const h = (await c.query<{ hoy: string }>(`select hoy_en_ciudad(o.city_id)::text as hoy from operations o where o.id = $1::bigint`, [opId])).rows[0];
      if (!h) return no("Ese pedido no existe.", "That order does not exist.");
      const hoy = diaDeTexto(h.hoy);
      if (!hoy) return { ok: false as const, msg: NO_SE_PUDO };
      let resultado: ResultadoId, s: { exp: boolean | null; age: boolean | null; name: boolean | null; photo: boolean | null; sober: boolean | null };
      if (e.vista && nac && vence) {
        const k = (x: { y: number; m: number; d: number }) => x.y * 10000 + x.m * 100 + x.d;
        if (k(nac) > k(hoy)) return no(FECHAS.es, FECHAS.en);
        s = { age: cumple21(nac, hoy), exp: k(vence) >= k(hoy), name: e.nombreCoincide === true, photo: e.fotoCoincide === true, sober: e.sobrio === true };
        resultado = !s.age ? "menor" : !s.exp ? "id_vencida" : !(s.name && s.photo) ? "no_coincide" : !s.sober ? "tomado" : "ok";
      } else {
        s = { exp: null, age: null, name: null, photo: null, sober: null };
        resultado = (e as { motivo: ResultadoId }).motivo;
      }
      const r = (await c.query<{ r: { ok: boolean; id?: number; resultado?: ResultadoId; motivo?: string } }>(
        `select alcohol_id_registrar($1::bigint, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) as r`,
        [opId, userId, quien, quien === "repartidor" ? "puerta" : "mostrador", resultado, tipo, estado, s.exp, s.age, s.name, s.photo, s.sober, p?.lng ?? null, p?.lat ?? null])).rows[0]?.r;
      if (!r?.ok) return r?.motivo === "intentos"
        ? no("Ya no se puede revisar otra vez la identificación de este pedido. No entregues el alcohol.", "The ID on this order cannot be checked again. Do not hand over the alcohol.")
        : r?.motivo === "cerrado"
          ? no("Este pedido ya no admite otra revisión: el alcohol vuelve a la tienda. No entregues el alcohol.", "This order takes no more checks: the alcohol goes back to the store. Do not hand over the alcohol.")
          : { ok: false as const, msg: NO_SE_PUDO };
      const fin = (r.resultado ?? resultado) as ResultadoId;
      return { ok: true as const, id: String(r.id), resultado: fin, entregar: fin === "ok", msg: RESULTADOS_ID[fin] };
    });
  } catch (err) {
    return { ok: false, msg: enPalabras(err) };
  }
}

export type Revision = {
  id: string; resultado: ResultadoId; donde: "puerta" | "mostrador" | "mesa"; quien: "repartidor" | "equipo" | "drive" | "uber"; quienId: string | null; tipo: TipoId | null;
  vigente: boolean | null; edad: boolean | null; nombre: boolean | null; foto: boolean | null; sobrio: boolean | null; at: string; punto: Punto | null;
};

/* Las revisiones de un pedido, de la más nueva a la más vieja, para quien pide: la persona del pedido (sin quién revisó), quien revisó (lo suyo) y el
   negocio (sus pedidos), sin la ubicación; el equipo y el sistema, con ella. Sin declaración, nada. `ok`: lo que dice la base (alcohol_revision_ok: una
   «ok» sin ningún «no» después, de nadie), solo para quien ve alguna revisión del pedido. */
export async function revisionDe(acceso: Acceso, opId: string): Promise<{ revisiones: Revision[]; ok: boolean }> {
  if (!OPID.test(opId)) return { revisiones: [], ok: false };
  const r = await qAcceso<{ id: string; result: ResultadoId; where_at: Revision["donde"]; by_kind: Revision["quien"]; by_user_id: string | null; id_kind: TipoId | null;
    id_expiry_ok: boolean | null; age_ok: boolean | null; name_ok: boolean | null; photo_ok: boolean | null; sober_ok: boolean | null; at: string; lat: number | null; lng: number | null }>(acceso,
    `select id::text, result, where_at, by_kind, by_user_id::text, id_kind, id_expiry_ok, age_ok, name_ok, photo_ok, sober_ok,
            to_char(checked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, lat, lng
       from alcohol_revision_de($1::bigint)`, [opId]);
  const revisiones = r.rows.map((x) => ({
    id: x.id, resultado: x.result, donde: x.where_at, quien: x.by_kind, quienId: x.by_user_id, tipo: x.id_kind, vigente: x.id_expiry_ok, edad: x.age_ok,
    nombre: x.name_ok, foto: x.photo_ok, sobrio: x.sober_ok, at: x.at, punto: x.lat != null && x.lng != null ? { lat: Number(x.lat), lng: Number(x.lng) } : null,
  }));
  if (revisiones.length === 0) return { revisiones, ok: false };
  const v = await qAcceso<{ ok: boolean }>(acceso, `select alcohol_revision_ok($1::bigint, null) is not null as ok`, [opId]);
  return { revisiones, ok: v.rows[0]?.ok === true };
}
