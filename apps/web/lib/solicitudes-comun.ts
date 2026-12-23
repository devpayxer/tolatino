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

/* C-2b · Los modos de solicitud de Auto que corren por el motor de la cotización: cotizar a hasta 3 (pq, también el de Hogar), preguntar por una pieza
   (pz) y el traslado de un vehículo (tr). UNA lista: el vencimiento, el panel, «Respondidas», el candado y los topes por persona, el tope del día por
   negocio, las fotos del equipo, la cola del Super Admin y «Mis cotizaciones» la usan (en SQL, MODOS_AUTO_SQL). Guardián trasladoDosLugares: ningún
   literal 'pq' en una lista de modos fuera de esta. */
export const MODOS_AUTO = ["pq", "pz", "tr"] as const;
export type ModoAuto = (typeof MODOS_AUTO)[number];
export const MODOS_AUTO_SQL = "('pq', 'pz', 'tr')";
export const esModoAuto = (m: unknown): m is ModoAuto => (MODOS_AUTO as readonly unknown[]).includes(m);

/* C-2b · Flotas (perfil 30, ask.pq «flota»): cuántos vehículos (1-200), de qué clases (las del vehículo: carro, SUV o pickup, van, moto, diésel o
   camión; al menos una) y cada cuánto (una vez, semanal, mensual, cada 3 meses, cada 6 meses). La valida el servidor (flotaDe); los candidatos atienden
   TODAS las clases marcadas (la van cuenta como SUV, como en el vehículo de la persona). */
export const FLOTA_N = { min: 1, max: 200 } as const;
export const FLOTA_TIPOS = ["c", "s", "v", "m", "d"] as const;
export const FLOTA_CADA = ["una", "sem", "mes", "tri", "sem6"] as const;
export const FLOTA_TIPO_ETIQ: Record<(typeof FLOTA_TIPOS)[number], { es: string; en: string }> = {
  c: { es: "Carros", en: "Cars" }, s: { es: "SUV o pickup", en: "SUVs or pickups" }, v: { es: "Vans", en: "Vans" }, m: { es: "Motos", en: "Motorcycles" }, d: { es: "Diésel o camión", en: "Diesel or truck" } };
export const FLOTA_CADA_ETIQ: Record<(typeof FLOTA_CADA)[number], { es: string; en: string }> = {
  una: { es: "Una vez", en: "One time" }, sem: { es: "Cada semana", en: "Weekly" }, mes: { es: "Cada mes", en: "Monthly" }, tri: { es: "Cada 3 meses", en: "Every 3 months" }, sem6: { es: "Cada 6 meses", en: "Every 6 months" } };
export type Flota = { n: number; tipos: (typeof FLOTA_TIPOS)[number][]; cada: (typeof FLOTA_CADA)[number] };
export function flotaDe(v: unknown): Flota | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, n = typeof o.n === "number" || typeof o.n === "string" ? Number(o.n) : NaN;
  if (!Number.isInteger(n) || n < FLOTA_N.min || n > FLOTA_N.max) return null;
  if (!Array.isArray(o.tipos) || !o.tipos.length || o.tipos.length > FLOTA_TIPOS.length || o.tipos.some((t) => !(FLOTA_TIPOS as readonly unknown[]).includes(t))) return null;
  if (!(FLOTA_CADA as readonly unknown[]).includes(o.cada)) return null;
  const tipos = FLOTA_TIPOS.filter((t) => (o.tipos as unknown[]).includes(t));
  return { n, tipos, cada: o.cada as Flota["cada"] };
}
/* Las clases que tiene que atender el negocio (category_attrs.veh): la van cuenta como SUV. */
export const clasesFlota = (f: Flota | null): string[] => (f ? [...new Set(f.tipos.map((t) => (t === "v" ? "s" : t)))] : []);

/* C-2b · Traslado (perfil 39, ask.pq «traslado»): la fecha deseada va de hoy a TR_DIAS días; si enciende y si rueda (form.tr). La nota no lleva
   direcciones (van aparte y el transportista las ve al confirmar): una calle con número se rechaza (TR_CALLE). */
export const TR_DIAS = 90;
export const TR_CALLE = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Za-zÁÉÍÓÚÑáéíóúñ0-9.'-]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ.'-]+){0,3}\s+(?:st|street|ave|avenue|av|rd|road|blvd|dr|drive|ln|lane|way|ct|court|pl|place|pike|hwy|highway|calle|avenida)\b\.?/i;
export const TR_AVISO_NOTA = { es: "No escribas direcciones aquí: ya van aparte y el transportista las ve al confirmar.", en: "Do not type addresses here: they go separately and the carrier sees them once confirmed." } as const;
