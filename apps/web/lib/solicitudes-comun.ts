/* C-2a · 19 dic · Qué servicio admite «Pedir a hasta 3» (pq) y «Preguntar por una pieza» (pz), y la forma de la respuesta de una pieza. Una sola regla,
   sin server-only, que leen el servidor (lib/solicitudes.ts), las páginas y la ficha (como PRE_K y puedePre en lib/oficios-texto.ts). Lo que depende
   del momento (el módulo «cot» en pausa, los interruptores globales sol_pq_auto y sol_pz, el plan del negocio) lo decide el servidor aparte.
   La base revisa la misma forma de la respuesta (0494: request_targets_forma) y los mismos topes. */

/* El perfil de la subcategoría del servicio (subcategory_profiles del items.subcategory_id): solo cuenta su botón principal (cta). */
export type PerfilSolicitud = { cta?: string | null } | null | undefined;

/* «Pedir a hasta 3»: en Hogar, el servicio de presupuesto (svc_kind «pres»); en Auto, un servicio que se cotiza (svc_kind «cotiza») cuyo perfil
   tiene el botón «cotizar». */
export const PQ_K: Record<string, string> = { hogar: "pres", auto: "cotiza" };
export function admitePq(rubro: string | null | undefined, k: string, perfil: PerfilSolicitud): boolean {
  if (rubro === "hogar") return k === PQ_K.hogar;
  if (rubro === "auto") return k === PQ_K.auto && perfil?.cta === "cotizar";
  return false;
}

/* «Preguntar por una pieza»: un servicio cuyo perfil tiene el botón «piezas» (repuestos y yonke). Solo Auto. */
export const admitePz = (perfil: PerfilSolicitud): boolean => perfil?.cta === "piezas";

/* El número de una pieza: Z- (P- pre-estimado, Q- presupuesto, E- urgencia). */
export const PZ_PREFIJO = "Z-";

/* Lo que manda la persona en una pieza (form): qué pieza (3-80), número de parte (opcional, hasta 40), lado o posición (lista cerrada), hasta 4
   fotos y una nota opcional (hasta 300). El VIN va en su columna (customer_vin), nunca en form. */
export const PZ_PIEZA = { min: 3, max: 80 } as const;
export const PZ_PARTE_MAX = 40;
export const PZ_FOTOS_MAX = 4;
export const PZ_NOTA_MAX = 300;
export const PZ_LADOS = ["izq", "der", "del", "tras", "na"] as const;
export type PzLado = (typeof PZ_LADOS)[number];
export const PZ_LADO_ETIQ: Record<PzLado, { es: string; en: string }> = {
  izq: { es: "Izquierdo", en: "Left" }, der: { es: "Derecho", en: "Right" }, del: { es: "Delantero", en: "Front" }, tras: { es: "Trasero", en: "Rear" }, na: { es: "No aplica", en: "Does not apply" },
};

/* La respuesta del negocio: «ten» (la tengo), «con» (la consigo en N días) o «no» (no la tengo). Con «ten» y «con»: precio exacto en centavos,
   condición y garantía en días; «con» lleva sus días; «no» no lleva precio. La nota, hasta 300. */
export const PZ_ESTADOS = ["ten", "con", "no"] as const;
export type PzEstado = (typeof PZ_ESTADOS)[number];
export const PZ_COND = ["nueva", "usada", "recon"] as const;
export type PzCond = (typeof PZ_COND)[number];
export const PZ_COND_ETIQ: Record<PzCond, { es: string; en: string }> = {
  nueva: { es: "Nueva", en: "New" }, usada: { es: "Usada", en: "Used" }, recon: { es: "Reconstruida", en: "Remanufactured" },
};
export const PZ_PRECIO_MAX = 5000000;
export const PZ_GAR_MAX = 3650;
export const PZ_DIAS = { min: 1, max: 60 } as const;
export type PzRespuesta = { precio?: number; cond?: PzCond; gar?: number; dias?: number; nota?: string | null };

const entero = (x: unknown, lo: number, hi: number) => typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;
/* ¿La respuesta tiene la forma de una pieza? La misma regla que la base (request_targets_forma): true si cabe. */
export function formaPz(que: string, r: PzRespuesta | null): boolean {
  if (!(PZ_ESTADOS as readonly string[]).includes(que)) return false;
  if (r?.nota != null && (typeof r.nota !== "string" || [...r.nota].length > PZ_NOTA_MAX)) return false;
  if (que === "no") return !r || (r.precio === undefined && r.cond === undefined && r.gar === undefined && r.dias === undefined);
  if (!r || !entero(r.precio, 1, PZ_PRECIO_MAX) || !(PZ_COND as readonly string[]).includes(String(r.cond)) || !entero(r.gar, 0, PZ_GAR_MAX)) return false;
  return que === "con" ? entero(r.dias, PZ_DIAS.min, PZ_DIAS.max) : r.dias === undefined;
}

/* C-2b · «Preguntar precio» de llantas: un servicio por llanta con «precio según la medida» (svc_attrs.pm) va por el mismo motor de la pieza (pz, número
   Z-), con forma de llanta: la medida (obligatoria, normalizarMedida de lib/oficios-texto.ts), cuántas (1 a LL_TOPE) y si las quiere nuevas, usadas o
   le da igual. El servidor escribe la pieza «Llanta 225/65R17». La respuesta del negocio es el precio POR LLANTA instalada (formaPz igual); al apartar,
   la línea lleva la cantidad de la solicitud y el total precio × cantidad (lib/apartados.ts). Comparado con Discount Tire y Costco Tire (por medida y
   cantidad, precio por llanta instalada) y Tire Rack (nueva o usada, la medida del costado). */
export const admiteLlanta = (a: { pm?: unknown } | null | undefined): boolean => a?.pm === true;
export const LL_TOPE = 6;
export const LL_PREF = ["nueva", "usada", "cualquiera"] as const;
export type LlPref = (typeof LL_PREF)[number];
export const LL_PREF_ETIQ: Record<LlPref, { es: string; en: string }> = {
  nueva: { es: "Nuevas", en: "New" }, usada: { es: "Usadas", en: "Used" }, cualquiera: { es: "Me da igual", en: "Either" },
};
/* La pieza que escribe el servidor para una llanta (la abierta por pieza y el nombre de la línea del apartado la leen). */
export const piezaLlanta = (medida: string): string => `Llanta ${medida}`;
