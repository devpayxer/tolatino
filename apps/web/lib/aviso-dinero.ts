/* Seguridad · S-149 · Lo que un aviso del negocio dice del dinero, en dos versiones: la de quien lleva Cobros y `sin`, la del resto del equipo. avisarNegocio (lib/avisos.ts) solo acepta así las
   variables de LLAVES_DINERO: sin su `sin`, no compila. El total y «cobra en el local $X» sí los lee todo el que atiende (lo mismo que ve en su panel). Guardián avisoDineroSinCobros. */
export type Bi = { es: string; en: string };
export type DineroEquipo = Bi & { sin: Bi };
type Valor = string | number | (Bi & { sin?: Bi });
export const LLAVES_DINERO = ["dinero", "monto", "dep", "mat", "tarjeta", "precio", "dice"] as const;
export type VarsNegocio = Record<string, Valor> & { [K in (typeof LLAVES_DINERO)[number]]?: "" | DineroEquipo };

const bi = (x: string | Bi): Bi => (typeof x === "string" ? { es: x, en: x } : { es: x.es, en: x.en });
/* A quien no lleva Cobros le llega `sin` (por defecto, nada: la plantilla termina en «.{dinero}» y la frase se lee entera sin ella). */
export const soloCobros = (x: string | Bi, sin: Bi = { es: "", en: "" }): DineroEquipo => ({ ...bi(x), sin });
/* Lo que lee todo el que atiende: el total o lo que se cobra en el local. */
export const paraTodos = (x: string | Bi): DineroEquipo => ({ ...bi(x), sin: bi(x) });

/* Los avisos que cuentan cómo va el cobro: a quien no lleva Cobros le llega su propia plantilla (1386), que dice lo mismo que el panel y qué hacer; null: no tiene nada que hacer y no le llega. */
export const DE_EQUIPO: Record<string, string | null> = {
  biz_mesa_gar_disputa: "biz_mesa_gar_disputa_eq", biz_mesa_gar_cobrada: null, biz_mesa_gar_nopaso: null,
  biz_hold_fallo: "biz_hold_fallo_eq", biz_hold_fallo_suelta: "biz_hold_fallo_suelta_eq",
  biz_cita_dep_no: "biz_cita_dep_no_eq", biz_sal_dep_no: "biz_sal_dep_no_eq",
  biz_env_nadie_retenido: "biz_env_nadie_retenido_eq", biz_env_nadie_vuelta_retenido: "biz_env_nadie_vuelta_retenido_eq",
  biz_merc_abierto: "biz_merc_abierto_eq", biz_merc_mas_venc: "biz_merc_mas_venc_eq",
};

/* La red: lo que quedó guardado antes de esta regla (offsession_charges.fail_notice) o se escape de los tipos sale sin el monto; antes una frase corta que un monto de más. Solo en las variables
   (y en el {que} de una renta) que escribimos nosotros: lo que escribió una persona (un mensaje, el nombre de un servicio) no se toca. */
const MONTO = /\s*\(?\$\s?\d[\d.,]*\)?/g, RED = new Set<string>(LLAVES_DINERO);
export const sinMontos = (v: Record<string, Valor>): Record<string, Valor> => Object.fromEntries(Object.entries(v).map(([k, x]) => {
  if (!(RED.has(k) || (k === "que" && "articulo" in v)) || typeof x === "number" || (typeof x === "object" && x.sin)) return [k, x];
  const corta = (t: string) => t.replace(MONTO, "");
  return [k, typeof x === "string" ? corta(x) : { es: corta(x.es), en: corta(x.en) }];
}));
