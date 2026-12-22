import "server-only";
/* CA-2b (plan «catalogo-abierto», punto 1e y cambios 10 y 11 de su revisión) · Lo que acepta el catálogo por subcategoría de CADA categoría, en un solo
   lugar: las formas de cobrar (svc_kind) que su motor sabe guardar, las claves de lo que se le pregunta al cliente (ask) y de los datos propios del
   negocio (biz_fields). El perfil y la plantilla se validan contra esto en el servidor (app/admin/acciones-catalogo-sub.ts) y el generador
   (scripts/catalogo/generar.mjs) lee ESTE archivo para validar cada JSON: es la ÚNICA lista. No se copian listas: cada entrada apunta a la lista del
   validador de su motor, que es lo que de verdad se puede guardar en items.svc_kind:
     · Auto y Hogar: KINDS de lib/oficios.ts (limpiarOficio).
     · Salud y Profesionales: KINDS_SP (limpiarSP); Fiestas: KINDS_FIESTA (limpiarFiesta); Transporte: KINDS_TRANS (limpiarTrans); Noche: KINDS_NOCHE
       (limpiarNoche); Educación, Niños y Deporte: KINDS_INSC (limpiarInsc); Iglesias: KINDS_FE (lo que devuelve limpiarFe).
     · Las demás (Comida, Mercados, Tiendas, Belleza, Bienes Raíces, Venta de Autos): sin formas de cobrar del catálogo; sus perfiles son solo de
       productos (kinds vacío, plantillas 'menu' o 'shop' según categories.main_module / allowed_modules) hasta que su motor entre aquí.
   Fuera de Auto no se pide vehículo, placa ni VIN, síntomas, seguro ni la forma de cotizar de Auto, ni datos de taller: solo fotos y ubicación, y
   ningún biz_field hasta que llegue su flujo (cambio 11). */
import { KINDS } from "./oficios";
import { KINDS_FIESTA, KINDS_NOCHE, KINDS_SP, KINDS_TRANS } from "./servicios";
import { KINDS_INSC } from "./inscripciones-comun";
import { ESP } from "./catalogo-auto-comun";
import { editorDe } from "./modulos-editor";

/* Iglesias (limpiarFe): gratis y donativo sugerido se guardan como «clase», el precio total de la funeraria como «fijo», el curso con grupos como «curso». */
export const KINDS_FE: readonly string[] = ["clase", "fijo", "curso"];

export const KINDS_CAT: Readonly<Record<string, readonly string[]>> = {
  "NEG-AUTO": KINDS.auto,
  "NEG-HOGAR": KINDS.hogar,
  "NEG-SALUD": KINDS_SP.salud,
  "NEG-PRO": KINDS_SP.pro,
  "NEG-FIESTA": KINDS_FIESTA,
  "NEG-TRANS": KINDS_TRANS,
  "NEG-NOCHE": KINDS_NOCHE,
  "NEG-EDU": KINDS_INSC,
  "NEG-NINOS": KINDS_INSC,
  "NEG-DEPORTE": KINDS_INSC,
  "NEG-FE": KINDS_FE,
};
export const kindsDe = (cat: string): readonly string[] => KINDS_CAT[cat] ?? [];

/* Las claves de «ask» que acepta cada categoría. */
export const ASK_AUTO = ["veh", "vin", "fotos", "ubic", "sintomas", "seguro", "pq"] as const;
export const ASK_COMUN = ["fotos", "ubic"] as const;
export const askDe = (cat: string): readonly string[] => (cat === "NEG-AUTO" ? ASK_AUTO : ASK_COMUN);
/* Las claves de biz_fields de cada categoría (las de taller son de Auto). */
export const bizDe = (cat: string): readonly string[] => (cat === "NEG-AUTO" ? Object.keys(ESP) : []);
/* Auto sigue igual: su perfil cobra al menos de una forma. En las demás, un perfil solo de productos lleva kinds vacío (cambio 10). */
export const kindsMinDe = (cat: string): number => (cat === "NEG-AUTO" ? 1 : 0);

export type ReglasCat = { kinds: readonly string[]; kindsMin: number; ask: readonly string[]; biz: readonly string[] };
export const reglasDe = (cat: string): ReglasCat => ({ kinds: kindsDe(cat), kindsMin: kindsMinDe(cat), ask: askDe(cat), biz: bizDe(cat) });

/* Qué clase de plantilla admite la categoría (categories.main_module y allowed_modules): servicio si su motor tiene formas de cobrar y admite 'svc';
   plato ('menu') o producto ('shop') SOLO si el panel de esa categoría lo sabe editar (modulos-editor.ts, la única lista): sin editor nadie le pondría
   precio y quedaría oculto para siempre (hallazgo G, 22 dic). */
export type Modulo = "svc" | "menu" | "shop";
export const modulosDe = (cat: string, main: string, permitidos: readonly string[]): Modulo[] => {
  const ed = editorDe(cat);
  return [
    ...(kindsDe(cat).length && permitidos.includes("svc") ? (["svc"] as const) : []),
    ...(ed && (ed === "menu" ? main === "menu" : permitidos.includes("shop")) ? [ed] : []),
  ];
};
