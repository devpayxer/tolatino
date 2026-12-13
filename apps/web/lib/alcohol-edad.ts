import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";

/* 9al-2 · La edad para pedir alcohol (decisión BQ; plan docs/diseno/plan/alcohol.md §3.3, §4.2, §3.7; migración 0440). Sin pantallas: el pago (9al-8) y la
   decisión (9al-5, alcohol_puede_vender) llaman aquí.
   Como DoorDash, Uber Eats e Instacart: 21 o más antes de pagar un pedido con alcohol, y la identificación en la mano al entregar (lib/alcohol-id.ts).
   F3 del fundador (13 dic): la fecha de nacimiento se pide y NO se guarda en ningún lado. Este archivo la lee, la compara con el día de HOY EN LA CIUDAD
   (hoy_en_ciudad, no UTC) y la olvida: a la base solo va «ok» o «menor» (alcohol_edad_declarar), ni a un registro, ni a un aviso, ni a la analítica.
   Nunca se escribe en un mensaje de error ni en la consola; un error de la base se dice con un texto fijo.
   La espera tras un «menor» y los intentos del día los pone la base (Configuración: alcohol_edad_espera_horas, alcohol_edad_intentos_dia); cuánto vale la
   declaración, alcohol_edad_recordar_dias (edad_21_vigente). */
type Bi = { es: string; en: string };

/* El texto que la persona acepta al declarar (su versión queda con el resultado). Lo aprueba el fundador sobre la captura (F8); un cambio de texto es una
   versión nueva. */
export const DECLARACION_EDAD = {
  version: "alc-edad-2026-12",
  es: "Confirmo que la fecha es la mía y que tengo 21 años o más. Quien reciba el pedido debe ser la persona del pedido, tener 21 o más y mostrar su identificación. Si no, el alcohol vuelve a la tienda.",
  en: "I confirm this date is mine and that I am 21 or older. Whoever receives the order must be the person who placed it, be 21 or older and show their ID. If not, the alcohol goes back to the store.",
} as const;

export type ContextoEdad = "checkout" | "cuenta";
export type ResEdad =
  /* despuesDeMenor: esta cuenta ya declaró antes menos de 21 (pasada la espera). Quien llama decide qué hacer (9al-5: revisión del equipo, §4.2). */
  | { ok: true; resultado: "ok" | "menor"; vigente: boolean; despuesDeMenor: boolean; msg: Bi | null }
  | { ok: false; motivo: "fecha" | "ciudad" | "espera" | "intentos" | "error"; msg: Bi };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPID = /^[0-9]{1,18}$/;
const CIUDAD = /^[a-z]{2,10}$/;
const TEXTO = {
  fecha: { es: "Revisa la fecha de nacimiento.", en: "Check the date of birth." },
  ciudad: { es: "No sabemos en qué ciudad pides. Elige tu ciudad e inténtalo otra vez.", en: "We do not know which city you are ordering in. Choose your city and try again." },
  menor: { es: "Para pedir alcohol necesitas tener 21 años o más. Puedes pedir lo demás.", en: "You need to be 21 or older to order alcohol. You can order everything else." },
  espera: { es: "Por ahora no puedes pedir alcohol con esta cuenta. Puedes pedir lo demás.", en: "For now you cannot order alcohol with this account. You can order everything else." },
  intentos: { es: "Hiciste muchos intentos hoy. Vuelve a intentarlo mañana.", en: "You made too many tries today. Try again tomorrow." },
  error: { es: "No pudimos confirmar tu edad. Inténtalo otra vez.", en: "We could not confirm your age. Try again." },
} as const satisfies Record<string, Bi>;

type Dia = { y: number; m: number; d: number };
const bisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const diasDelMes = (y: number, m: number) => [31, bisiesto(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
const clave = (x: Dia) => x.y * 10000 + x.m * 100 + x.d;

/* Una fecha del calendario, solo «AAAA-MM-DD» (la pantalla convierte lo que se teclea, p. ej. MM/DD/AAAA, antes de enviarla: una sola forma en el
   servidor, sin ambigüedad de día y mes). Nada más; un día que no existe, null. */
export function leerDia(x: unknown): Dia | null {
  if (typeof x !== "string" || x.length !== 10) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
  if (!iso) return null;
  const n = (s: string | undefined) => Number(s ?? "NaN");
  const y = n(iso[1]), mes = n(iso[2]), d = n(iso[3]);
  if (!Number.isInteger(y) || !Number.isInteger(mes) || !Number.isInteger(d)) return null;
  if (y < 1900 || y > 2999 || mes < 1 || mes > 12 || d < 1 || d > diasDelMes(y, mes)) return null;
  return { y, m: mes, d };
}

/* ¿Cumplió 21 el día «hoy» (de la ciudad)? Quien nació un 29 de febrero los cumple el 1 de marzo en un año que no es bisiesto (lo más estricto;
   pregunta al abogado). Pura: no toca la base ni guarda nada. */
export function cumple21(nac: Dia, hoy: Dia): boolean {
  let c: Dia = { y: nac.y + 21, m: nac.m, d: nac.d };
  if (c.m === 2 && c.d === 29 && !bisiesto(c.y)) c = { y: c.y, m: 3, d: 1 };
  return clave(hoy) >= clave(c);
}

/* El día de hoy en la ciudad, como lo dice la base (hoy_en_ciudad: la zona de la ciudad, no la del servidor). */
export function diaDeTexto(t: string): Dia | null { return leerDia(t); }

/* Declarar la edad (al pagar o desde la cuenta). La fecha se usa aquí y se olvida: a la base va solo el resultado. Con «menor», el alcohol sale del carrito
   y el resto se puede pedir (lo hace quien llama). */
export async function declararEdad(userId: string, fecha: unknown, contexto: ContextoEdad, opciones: { ciudad?: string; operacion?: string } = {}): Promise<ResEdad> {
  if (!UUID.test(userId) || (contexto !== "checkout" && contexto !== "cuenta")) return { ok: false, motivo: "error", msg: TEXTO.error };
  if (opciones.operacion != null && !OPID.test(opciones.operacion)) return { ok: false, motivo: "error", msg: TEXTO.error };
  if (opciones.ciudad != null && !CIUDAD.test(opciones.ciudad)) return { ok: false, motivo: "ciudad", msg: TEXTO.ciudad };
  const nac = leerDia(fecha);
  if (!nac) return { ok: false, motivo: "fecha", msg: TEXTO.fecha };
  try {
    return await txAcceso({ usuario: userId }, async (c) => {
      // La ciudad del día: la del pedido cuando lo hay (de esta persona; si no es suyo, error); si no, la elegida o la de su cuenta.
      const ciudad = opciones.operacion != null
        ? (await c.query<{ ciudad: string | null }>(`select o.city_id as ciudad from operations o where o.id = $1::bigint and o.user_id = $2::uuid`, [opciones.operacion, userId])).rows[0]?.ciudad ?? null
        : opciones.ciudad ?? (await c.query<{ ciudad: string | null }>(`select home_city_id as ciudad from users where id = $1::uuid`, [userId])).rows[0]?.ciudad ?? null;
      if (!ciudad) return { ok: false as const, motivo: "ciudad" as const, msg: TEXTO.ciudad };
      const hoyTxt = (await c.query<{ hoy: string | null }>(`select hoy_en_ciudad(c.id)::text as hoy from cities c where c.id = $1`, [ciudad])).rows[0]?.hoy ?? null;
      const hoy = hoyTxt ? diaDeTexto(hoyTxt) : null;
      if (!hoy) return { ok: false as const, motivo: "ciudad" as const, msg: TEXTO.ciudad };
      // Una fecha de nacimiento en el futuro no es una fecha: se pide otra vez (no cuenta como «menor»).
      if (clave(nac) > clave(hoy)) return { ok: false as const, motivo: "fecha" as const, msg: TEXTO.fecha };
      const resultado = cumple21(nac, hoy) ? "ok" as const : "menor" as const;
      const r = (await c.query<{ r: { ok: boolean; motivo?: string; resultado?: string; despues_de_menor?: boolean } }>(
        `select alcohol_edad_declarar($1::uuid, $2, $3, $4, $5, $6::bigint) as r`,
        [userId, ciudad, resultado, contexto, DECLARACION_EDAD.version, opciones.operacion ?? null])).rows[0]?.r;
      if (!r?.ok) return r?.motivo === "espera" ? { ok: false as const, motivo: "espera" as const, msg: TEXTO.espera }
        : r?.motivo === "intentos" ? { ok: false as const, motivo: "intentos" as const, msg: TEXTO.intentos } : { ok: false as const, motivo: "error" as const, msg: TEXTO.error };
      return { ok: true as const, resultado, vigente: resultado === "ok", despuesDeMenor: r.despues_de_menor === true, msg: resultado === "menor" ? TEXTO.menor : null };
    });
  } catch {
    // Texto fijo: el error de la base no se muestra ni se anota aquí (no lleva la fecha, pero lo que se muestra es siempre lo mismo).
    return { ok: false, motivo: "error", msg: TEXTO.error };
  }
}

/* ¿Tiene esta persona una declaración de 21+ vigente? (un «ok» dentro de alcohol_edad_recordar_dias y ningún «menor» posterior). */
export async function edad21Vigente(userId: string): Promise<boolean> {
  if (!UUID.test(userId)) return false;
  const r = await qAcceso<{ v: boolean }>({ usuario: userId }, `select edad_21_vigente($1::uuid) as v`, [userId]);
  return r.rows[0]?.v === true;
}
