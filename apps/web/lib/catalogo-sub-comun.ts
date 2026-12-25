/* Parte común (cliente y servidor) del catálogo por subcategoría, para TODA categoría: los rótulos de las formas de cobrar, de dónde se hace un
   servicio, del botón principal y de lo que se le pide al cliente, y la regla del botón del patrocinado. Sin «server-only»: el Super Admin y el
   Panel muestran estas mismas etiquetas. Nada de aquí es de una categoría: lo de vehículo (marcas, tipos, datos de taller, filtros, familias de
   Auto) vive en catalogo-auto-comun.ts; qué acepta cada categoría (formas de cobrar, claves de «ask» y de biz_fields), en catalogo-kinds.ts; si una
   categoría tiene la experiencia encendida, en categories.catalog_on (0519); sus familias, en catalog_families. */
import { COBROS } from "./cobro/indice";
export type Bi2 = { es: string; en: string };

/* Formas de cobrar (svc_kind) en claro: el Super Admin las muestra y la auditoría las guarda así («Precio fijo», no «fijo»). El nombre lo trae el archivo de
   la categoría que trae la forma (lib/cobro/<categoría>.ts, etiquetas) y es el de charge_kinds.name (0525; guardián formaConMotor). */
export const KIND_ETIQ: Readonly<Record<string, Bi2>> = Object.assign({}, ...COBROS.map((c) => c.etiquetas));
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
/* CA-7a, porción H (0528) · El control de un sugerido: 'normal', 'permiso' (pide una licencia) o 'abogado' (lo revisa un abogado). Lo de permiso se
   enciende solo si su clase tiene una regla (license_rules) y sale solo del negocio que lo tiene vigente; lo de abogado, solo con cat:encender (0533). */
export type Control = "normal" | "permiso" | "abogado";
/* La clase de permiso que pide un sugerido (service_templates.license_need), en claro. El generador del catálogo no acepta una clase sin nombre aquí. */
export const PERMISO_ETIQ: Record<string, Bi2> = {
  certificacion_aplicador_fertilizante: { es: "Certificación de aplicador de fertilizante", en: "Fertilizer applicator certification" },
  licencia_aplicador_pesticidas: { es: "Licencia de aplicador de pesticidas", en: "Pesticide applicator license" },
  certificacion_epa_608: { es: "Certificación EPA 608 (refrigerante)", en: "EPA 608 certification (refrigerant)" },
  permiso_arte_corporal: { es: "Permiso de tatuaje o maquillaje permanente", en: "Tattoo or permanent makeup permit" },
  licencia_instalador_sistemas_seguridad: { es: "Licencia de instalador de sistemas de seguridad", en: "Security system installer license" },
  licor: { es: "Licencia de licor", en: "Liquor license" },
  inspeccion_estado: { es: "Inspector autorizado por el estado", en: "State-authorized inspector" },
  inspeccion_inflables: { es: "Inspección de inflables", en: "Inflatable inspection" },
  alimentos: { es: "Licencia de alimentos", en: "Food license" },
  licencia_transporte_pasajeros: { es: "Permiso de transporte de pasajeros", en: "Passenger transportation permit" },
  certificado_dron_faa: { es: "Certificado de piloto de dron FAA", en: "FAA remote pilot certificate" },
  licencia_alimentos_casa: { es: "Licencia de alimentos caseros", en: "Cottage food license" },
  licencia_alimentos_movil: { es: "Licencia de alimentos móvil", en: "Mobile food license" },
  licencia_venta_ambulante: { es: "Permiso de venta ambulante", en: "Street vending permit" },
  licencia_licor_eventos: { es: "Licencia de licor para eventos", en: "Event liquor license" },
  licencia_cerveza_barril: { es: "Licencia para vender barriles de cerveza", en: "Beer keg sales license" },
  licencia_comerciante_segunda_mano: { es: "Licencia de comerciante de segunda mano", en: "Secondhand dealer license" },
  ea: { es: "Agente registrado, CPA o abogado ante el IRS", en: "Enrolled agent, CPA or attorney before the IRS" },
  caa: { es: "Agente certificador de ITIN del IRS (CAA)", en: "IRS certifying acceptance agent (CAA)" },
  pasajeros_en_el_estado: { es: "Permiso para llevar pasajeros dentro del estado", en: "Permit to carry passengers within the state" },
  pasajeros_entre_estados: { es: "Autoridad para llevar pasajeros entre estados", en: "Authority to carry passengers across states" },
  carga_en_el_estado: { es: "Permiso de mudanza y carga dentro del estado", en: "Moving and freight permit within the state" },
  carga_entre_estados: { es: "Autoridad de carga entre estados", en: "Interstate freight authority" },
  carga_comercial: { es: "Número USDOT de vehículo comercial", en: "Commercial vehicle USDOT number" },
  envio_al_extranjero: { es: "Licencia de envíos al extranjero", en: "Overseas shipping license" },
  transporte_escolar: { es: "Autorización de transporte escolar", en: "School transport authorization" },
  inmigracion: { es: "Licencia de abogado o acreditación del Departamento de Justicia", en: "Attorney license or Department of Justice accreditation" },
  abogado: { es: "Licencia de abogado", en: "Attorney license" },
  licencia_mudanza: { es: "Licencia de mudanza", en: "Moving company license" },
  autoridad_corredor_fmcsa: { es: "Autoridad de corredor de carga (FMCSA)", en: "Freight broker authority (FMCSA)" },
  licencia_dietista: { es: "Licencia de dietista o nutricionista", en: "Dietitian-nutritionist license" },
  licencia_agencia_cuidado_casa: { es: "Licencia de agencia de cuidado en casa", en: "Home care agency license" },
  licencia_agencia_salud_casa: { es: "Licencia de agencia de salud en casa", en: "Home health agency license" },
  licencia_cuidado_adultos_mayores: { es: "Licencia de centro de día para adultos mayores", en: "Older adult daily living center license" },
  licencia_hospicio: { es: "Licencia de hospicio", en: "Hospice license" },
  licencia_transporte_medico: { es: "Permiso de transporte médico", en: "Medical transportation permit" },
  licencia_ambulancia: { es: "Licencia de ambulancia", en: "Ambulance license" },
  corredor_inmuebles: { es: "Licencia de corredor o agente de bienes raíces", en: "Real estate broker or agent license" },
  prestamista_hipotecario: { es: "Registro de prestamista de hipotecas (NMLS)", en: "Mortgage lender registration (NMLS)" },
  avaluo_inmuebles: { es: "Licencia de avaluador de bienes raíces", en: "Real estate appraiser license" },
  titulo_y_cierre: { es: "Licencia de agente de título", en: "Title agent license" },
};
/* Marcas informativas de un sugerido (service_templates.marks), en claro: cada categoría trae las suyas (lib/marcas/<categoría>.ts) y son las de catalog_marks (0535). */
export { MARCA_ETIQ } from "./marcas/indice";
/* El botón del negocio patrocinado de la categoría con la MISMA regla que la ficha (n/[id]/Oficios.tsx accionDe): pedir y llamar llaman; piezas llama salvo que el negocio
   tenga tienda; sin citas en línea (o sin teléfono para llamar) queda el botón de siempre (null). Nunca «Pedir ahora»: ese flujo llega con otro mandato. */
/* TIE-1 · En Tiendas no se cotiza en línea todavía (TIE-5): el botón cambia a «Llamar» donde se va a preguntar (tintorería, lavandería,
   arreglo de relojes, vendedor móvil) y a «Reservar» donde la tienda ya recibe citas (TIE-1b: `cita`). En lo demás queda «Ver», que abre la tienda, y nunca se ofrece algo que la página no hace. */
export const ctaTienda = (cta: string | null | undefined, tel: boolean, cita = false): "llamar" | "reservar" | "ver" | null => (!cta ? null : cta === "llamar" && tel ? "llamar" : cta === "reservar" && cita ? "reservar" : "ver");
export function ctaPatrocinado(cta: string, o: { cita: boolean; tienda: boolean; tel: boolean }): "reservar" | "cotizar" | "llamar" | "piezas" | null {
  if (!o.cita) return null;
  if (cta === "reservar" || cta === "cotizar") return cta;
  if (cta === "piezas" && o.tienda) return "piezas";
  return o.tel ? "llamar" : null;
}
