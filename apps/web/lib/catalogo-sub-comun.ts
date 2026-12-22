/* Parte común (cliente y servidor) del catálogo por subcategoría, para TODA categoría: los rótulos de las formas de cobrar, de dónde se hace un
   servicio, del botón principal y de lo que se le pide al cliente, y la regla del botón del patrocinado. Sin «server-only»: el Super Admin y el
   Panel muestran estas mismas etiquetas. Nada de aquí es de una categoría: lo de vehículo (marcas, tipos, datos de taller, filtros, familias de
   Auto) vive en catalogo-auto-comun.ts; qué acepta cada categoría (formas de cobrar, claves de «ask» y de biz_fields), en catalogo-kinds.ts; si una
   categoría tiene la experiencia encendida, en categories.catalog_on (0519); sus familias, en catalog_families. */
export type Bi2 = { es: string; en: string };

/* Formas de cobrar (svc_kind) en claro: el Super Admin las muestra y la auditoría las guarda así («Precio fijo», no «fijo»). */
export const KIND_ETIQ: Record<string, Bi2> = {
  fijo: { es: "Precio fijo", en: "Fixed price" }, desde: { es: "Desde", en: "Starting at" }, cotiza: { es: "Cotización", en: "Quote" }, diag: { es: "Diagnóstico", en: "Diagnosis" },
  lav: { es: "Lavado", en: "Wash" }, goma: { es: "Por llanta", en: "Per tire" }, insp: { es: "Inspección", en: "Inspection" }, grua: { es: "Grúa", en: "Tow" }, visita: { es: "Visita", en: "Visit" },
  hora: { es: "Por hora", en: "Hourly" }, area: { es: "Por área", en: "By area" }, pres: { es: "Presupuesto", en: "Estimate" }, emer: { es: "Emergencia", en: "Emergency" }, plan: { es: "Plan", en: "Plan" },
};
export const kindEtiqueta = (k: string, en = false) => { const x = KIND_ETIQ[k]; return x ? (en ? x.en : x.es) : k; };

/* Dónde se hace un servicio sugerido (attrs.w), en claro. */
export const DONDE_ETIQ: Record<string, Bi2> = {
  "": { es: "Sin indicar", en: "Not set" }, espera: { es: "Se espera ahí", en: "Wait on site" }, deja: { es: "Se deja el vehículo", en: "Drop off" }, ambos: { es: "Las dos", en: "Either" },
  dom: { es: "A domicilio", en: "On location" }, call: { es: "Por teléfono", en: "By phone" },
};

/* Rótulo del botón principal de cada perfil (subcategory_profiles.cta), en la tarjeta de la lista y en cada servicio de la ficha. */
export const CTA_ETIQ: Record<"reservar" | "cotizar" | "pedir" | "llamar" | "piezas", Bi2> = {
  reservar: { es: "Reservar", en: "Book" }, cotizar: { es: "Cotizar", en: "Get a quote" }, pedir: { es: "Pedir ahora", en: "Request now" }, llamar: { es: "Llamar", en: "Call" },
  piezas: { es: "Preguntar por una pieza", en: "Ask for a part" },
};
export const ctaEtiqueta = (c: string, en = false) => { const x = (CTA_ETIQ as Record<string, Bi2>)[c]; return x ? (en ? x.en : x.es) : ""; };

/* Lo que se le pide al cliente (subcategory_profiles.ask), en claro: los rótulos de TODAS las claves que admite la base (0484). Qué claves acepta cada
   categoría lo decide catalogo-kinds.ts (fuera de Auto, solo fotos y ubicación). */
export const ASK_ETIQ: Record<"veh" | "vin" | "fotos" | "ubic" | "sintomas" | "seguro" | "pq", Bi2> = {
  veh: { es: "Vehículo", en: "Vehicle" }, vin: { es: "Placa o VIN", en: "Plate or VIN" }, fotos: { es: "Fotos", en: "Photos" }, ubic: { es: "Ubicación", en: "Location" },
  sintomas: { es: "Síntomas", en: "Symptoms" }, seguro: { es: "Seguro", en: "Insurance" }, pq: { es: "Forma de cotizar", en: "Quote form" },
};
/* El botón del negocio patrocinado de la categoría con la MISMA regla que la ficha (n/[id]/Oficios.tsx accionDe): pedir y llamar llaman; piezas llama salvo que el negocio
   tenga tienda; sin citas en línea (o sin teléfono para llamar) queda el botón de siempre (null). Nunca «Pedir ahora»: ese flujo llega con otro mandato. */
export function ctaPatrocinado(cta: string, o: { cita: boolean; tienda: boolean; tel: boolean }): "reservar" | "cotizar" | "llamar" | "piezas" | null {
  if (!o.cita) return null;
  if (cta === "reservar" || cta === "cotizar") return cta;
  if (cta === "piezas" && o.tienda) return "piezas";
  return o.tel ? "llamar" : null;
}
