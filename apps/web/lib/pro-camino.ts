/* PR-2a D · El camino de un servicio de Profesionales, decidido en un solo sitio (guardián proCaminos). Hoy hay dos recorridos de verdad: el del caso (consulta → total por escrito →
   contratado → terminado) y la cita de una vez (se reserva, se hace y se paga en la oficina). Lista blanca: de una vez es SOLO un precio fijo, que no sea por mes, de una subcategoría
   «una_vez», con la experiencia de Profesionales encendida. Todo lo demás es un caso: lo que se cotiza o va por porcentaje necesita su total por escrito.
   La cita guarda el recorrido con el que nació (details.camino) y ya no cambia aunque el dato cambie. Una cita sin él es un caso. */
export const CAMINOS = ["caso", "encargo", "reparacion", "proyecto", "una_vez"] as const;
export type Camino = (typeof CAMINOS)[number];
export const CAMINO_ETIQ: Record<Camino, { es: string; en: string }> = {
  caso: { es: "Caso con total por escrito", en: "Case with a written total" }, encargo: { es: "Encargo con prueba", en: "Order with a proof" }, reparacion: { es: "Reparación", en: "Repair" }, proyecto: { es: "Proyecto por etapas", en: "Project in stages" },
  una_vez: { es: "Cita de una vez", en: "One-time appointment" },
};
/* `i` es el alias de items. */
export const UNA_VEZ_SQL = (i: string) => `(coalesce(${i}.svc_kind, '') = 'fijo' and coalesce(${i}.svc_attrs->>'mes', '') <> 'true' and exists (select 1 from subcategory_profiles sp join subcategorias_vivas sk on sk.id = sp.subcategory_id
    join categories ck on ck.id = sk.category_id where sp.subcategory_id = ${i}.subcategory_id and sp.path = 'una_vez' and ck.id = 'NEG-PRO' and ck.catalog_on))`;
/* `o` es el alias de operations. */
export const ES_UNA_SQL = (o: string) => `coalesce(${o}.details->>'camino' = 'una_vez', false)`;
/* Lo mismo en operations_cifras (1323), que es lo que lee Analítica: ahí la marca es una columna. */
export const ES_UNA_CIFRA_SQL = (o: string) => `coalesce(${o}.camino = 'una_vez', false)`;
export const esUna = (det: Record<string, unknown> | null | undefined) => det?.camino === "una_vez";
/* PR-2a G · La tarifa del gobierno, siempre a la vista. `i` es el alias de items: el servicio la lleva y la oficina no puso cuánto es (lo dijo ella: svc_attrs.gx; o su sugerido
   trae la marca «gobierno» del catálogo). Con la cantidad puesta (svc_attrs.gov) sale la cantidad. */
/* La cita guardó que su trámite lleva tarifa del gobierno, se sepa cuánto o no. Donde se diga un total que no la incluye, va con SIN_GOB. */
export const llevaGob = (det: { gx?: unknown; gov?: unknown } | null | undefined) => det?.gx === true || Number(det?.gov ?? 0) > 0;
export const SIN_GOB = { es: "más la tarifa del gobierno", en: "plus the government fee" };
/* 1188 · Lo que la oficina dice de esa tarifa al mandar el total por escrito, leído en un solo sitio: el panel, la cita, el aviso y la reseña salen de aquí (guardián proRespuestas).
   monto: va aparte y se sabe cuánto · aparte: va aparte y no está en el total · incluida: va dentro del honorario (cents = cuánto, 0 si no lo puso) · no: no lleva · null: no dijo nada. */
export const GOB_COMO = ["aparte", "incluida", "no"] as const;
export type GobComo = (typeof GOB_COMO)[number];
export type GobDe = { k: "monto" | "aparte" | "incluida" | "no" | null; cents: number };
export const gobDe = (t: { gov: number; como: GobComo | null; gobIn: number }, lleva: boolean): GobDe =>
  t.como === "incluida" ? { k: "incluida", cents: t.gobIn } : t.como === "no" ? { k: "no", cents: 0 } : t.gov > 0 ? { k: "monto", cents: t.gov } : { k: t.como === "aparte" || lleva ? "aparte" : null, cents: 0 };
/* Lo que la reseña guarda de la tarifa del gobierno: si ese total no la incluye, o si va dentro (y cuánto, 0 si no lo dijo). */
export const gobHecho = (g: GobDe): { sinGob?: true; gobIn?: number } => (g.k === "aparte" ? { sinGob: true } : g.k === "incluida" ? { gobIn: g.cents } : {});
/* Lo que se dice pegado a un total: nada si la cantidad ya está sumada, si no lleva o si no se sabe. */
export const conGob = (g: GobDe, usd: (n: number) => string): { es: string; en: string } => g.k === "aparte" ? { es: ` ${SIN_GOB.es}`, en: ` ${SIN_GOB.en}` }
  : g.k === "incluida" ? { es: `, incluye la tarifa del gobierno${g.cents ? ` (${usd(g.cents)})` : ""}`, en: `, includes the government fee${g.cents ? ` (${usd(g.cents)})` : ""}` } : { es: "", en: "" };
export const GOV_APARTE_SQL = (i: string) => `(coalesce((${i}.svc_attrs->>'gov')::int, 0) = 0
    and (coalesce(${i}.svc_attrs->>'gx', '') = 'true' or exists (select 1 from service_templates tg where tg.id = ${i}.template_id and 'gobierno' = any(tg.marks))))`;
