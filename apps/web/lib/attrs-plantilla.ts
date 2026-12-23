/* 22 dic (CA-7a, porción P, P-0) · Los datos que puede llevar un servicio sugerido (service_templates.attrs): la ÚNICA lista de claves y la regla de cada una.
   La leen el tipo (AttrsPlantilla), el Super Admin (lib/catalogo-sub.ts validarPlantilla), el alta (lib/onb/alta-catalogo.ts) y el generador
   (scripts/catalogo/generar.mjs), y son las mismas de la base: service_templates_attrs_check (las claves) y service_templates_attrs_valores (los valores), 0535.
   Si se separan caen el guardián catalogoPorSubcategoria y la prueba plantilla-datos. Datos puros: sin importar nada que corra (el generador lo carga solo).
   Qué clave pide cada forma de cobrar: `pide`, en lib/cobro/<categoría>.ts (el guardián formaConMotor lo compara con el validador real).
   · `u` tiene dos formas y la manda la forma de cobrar: por unidad (Fiestas) es un texto {es, en}; en «cotiza» vale ese texto o la clave de siempre
     de Hogar («Desde $25 por página»); en cualquier otra, solo la clave.
   · `mes` = honorario fijo mensual (Profesionales).
   · `dep` y `plan_n` van en 0: la matrícula, el depósito y los pagos son dinero, y un sugerido no trae dinero (lo pone el negocio). El motor los pide escritos.
   · `team` no lo pide el motor, pero si falta guarda «por jugador»: una liga que cobra por equipo tiene que decirlo. */
import type { Attrs, Bi } from "./oficios";

export type AttrsPlantilla = Omit<Attrs, "u"> & { u?: Attrs["u"] | Bi; dep?: 0; plan_n?: 0; sem?: number; horas?: number; until?: number; pax?: number; sal?: number[]; to?: Bi; team?: boolean; mes?: boolean };
export const CLAVES_ATTRS = ["rng", "sz", "days", "w", "walk", "per", "cred", "alt", "free", "mh", "u", "min", "sur", "fr", "cls", "sym", "inc", "no", "x", "pm",
  "dep", "plan_n", "sem", "horas", "until", "pax", "sal", "to", "team", "mes"] as const satisfies readonly (keyof AttrsPlantilla)[];
/* Una clave del tipo que no está en la lista no compila (al revés lo cuida el satisfies). */
export const CLAVES_COMPLETAS: Exclude<keyof AttrsPlantilla, (typeof CLAVES_ATTRS)[number]> extends never ? true : never = true;

/* Las unidades de «por medida» de Hogar: las de lib/cobro/hogar.ts (este archivo no importa nada que corra). Una de más o de menos no compila; la base repite las claves (0750). */
export const UNIDADES_U = ["pie2", "pie", "cuarto", "cuadro", "yarda", "punto", "salida"] as const satisfies readonly NonNullable<Attrs["u"]>[];
export const UNIDADES_COMPLETAS: Exclude<NonNullable<Attrs["u"]>, (typeof UNIDADES_U)[number]> extends never ? true : never = true;

const ent = (v: unknown, lo: number, hi: number): boolean => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const bi = (v: unknown, max: number): boolean => {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some((k) => k !== "es" && k !== "en")) return false;
  return [(v as Bi).es, (v as Bi).en].every((t) => typeof t === "string" && t === t.trim() && Array.from(t).length >= 2 && Array.from(t).length <= max);
};
/* clave → [vale(valor, forma de cobrar), cómo va]. Las de siempre (Auto y Hogar) que no están aquí las valida su motor. */
const REGLAS: Record<string, readonly [(v: unknown, k: string) => boolean, string]> = {
  pm: [(v) => v === true, "solo true"],
  u: [(v, k) => (k === "unid" || (k === "cotiza" && typeof v === "object") ? bi(v, 20) : (UNIDADES_U as readonly unknown[]).includes(v)), `por unidad, {es, en} de 2 a 20 letras; en cotiza, eso o una de estas; en las demás, una de estas: ${UNIDADES_U.join(", ")}`],
  dep: [(v) => v === 0, "solo 0: el depósito lo pone el negocio"],
  plan_n: [(v) => v === 0, "solo 0: los pagos los pone el negocio"],
  sem: [(v) => ent(v, 1, 104), "semanas, de 1 a 104"],
  horas: [(v) => ent(v, 1, 2000), "horas, de 1 a 2000"],
  until: [(v) => ent(v, 540, 780) && (v as number) % 60 === 0, "minutos desde las 12 PM, de 540 a 780, en horas enteras"],
  pax: [(v) => ent(v, 1, 56), "personas, de 1 a 56"],
  sal: [(v) => Array.isArray(v) && v.length >= 1 && v.length <= 12 && v.every((h) => ent(h, 0, 23)), "de 1 a 12 horas de salida, de 0 a 23"],
  to: [(v) => bi(v, 40), "{es, en} de 2 a 40 letras"],
  team: [(v) => typeof v === "boolean", "true (por equipo) o false (por jugador)"],
  mes: [(v) => typeof v === "boolean", "true (cada mes) o false"],
};
/* Lo primero que no vale de los datos de una plantilla: la clave y cómo va (que = null: esa clave no existe). null = todo bien. */
export function malAttrs(k: string, a: Readonly<Record<string, unknown>>): { clave: string; que: string | null } | null {
  for (const [clave, v] of Object.entries(a)) {
    if (!(CLAVES_ATTRS as readonly string[]).includes(clave)) return { clave, que: null };
    const r = Object.hasOwn(REGLAS, clave) ? REGLAS[clave] : undefined;
    if (r && !r[0](v, k)) return { clave, que: r[1] };
  }
  return null;
}
