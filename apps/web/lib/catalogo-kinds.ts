import "server-only";
/* CA-2b (plan «catalogo-abierto», punto 1e y cambios 10 y 11 de su revisión) · Lo que acepta el catálogo por subcategoría de CADA categoría, en un solo
   lugar: las formas de cobrar (svc_kind) que su motor sabe guardar, las claves de lo que se le pregunta al cliente (ask) y de los datos propios del
   negocio (biz_fields). El perfil y la plantilla se validan contra esto en el servidor (app/admin/acciones-catalogo-sub.ts) y el generador
   (scripts/catalogo/generar.mjs) valida cada JSON contra lo mismo. Las formas NO se escriben aquí: salen de lib/cobro/<categoría>.ts, un archivo por
   categoría, el mismo que lee el validador de su motor (guardián formaConMotor; cómo se agrega una: docs/mapas/catalogo-por-subcategoria.md §8).
   Una categoría sin formas (Comida, Mercados, Tiendas; y hoy Belleza, Bienes Raíces y Venta de Autos, con su archivo vacío) tiene perfiles solo de
   productos (kinds vacío, plantillas 'menu' o 'shop' según categories.main_module / allowed_modules).
   Fuera de Auto no se pide vehículo, placa ni VIN, síntomas, seguro ni la forma de cotizar de Auto, ni datos de taller: solo fotos y ubicación, y
   ningún biz_field hasta que llegue su flujo (cambio 11). */
import { EMER_AUTO, ESP } from "./catalogo-auto-comun";
import { COBROS } from "./cobro/indice";
import { FE } from "./cobro/fe";
import type { Camino } from "./pro-camino";
import { editorDe } from "./modulos-editor";

/* Iglesias (limpiarFe): gratis y donativo sugerido se guardan como «clase», el precio total de la funeraria como «fijo», el curso con grupos como «curso». */
export const KINDS_FE: readonly string[] = FE.kinds;

export const KINDS_CAT: Readonly<Record<string, readonly string[]>> = Object.fromEntries(COBROS.map((c) => [c.cat, c.kinds]));
export const kindsDe = (cat: string): readonly string[] => KINDS_CAT[cat] ?? [];

/* Las claves de «ask» que acepta cada categoría. */
export const ASK_AUTO = ["veh", "vin", "fotos", "ubic", "sintomas", "seguro", "pq"] as const;
export const ASK_COMUN = ["fotos", "ubic"] as const;
export const askDe = (cat: string): readonly string[] => (cat === "NEG-AUTO" ? ASK_AUTO : ASK_COMUN);
/* Las claves de biz_fields de cada categoría (las de taller son de Auto). */
export const bizDe = (cat: string): readonly string[] => (cat === "NEG-AUTO" ? Object.keys(ESP) : []);
/* Auto sigue igual: su perfil cobra al menos de una forma. En las demás, un perfil solo de productos lleva kinds vacío (cambio 10). */
export const kindsMinDe = (cat: string): number => (cat === "NEG-AUTO" ? 1 : 0);

/* PR-2a D · El camino de cada subcategoría (lib/pro-camino.ts): solo Profesionales; el primero es el de siempre. */
export const caminosDe = (cat: string): readonly Camino[] => (cat === "NEG-PRO" ? ["caso", "encargo", "reparacion", "proyecto", "una_vez"] : []);

/* AUT-75 · Para qué urgencia es un sugerido («u:…» en attrs.sym): solo en la grúa de Auto, y solo las que su motor conoce. */
export const urgDe = (cat: string): Readonly<Record<string, [string, string, string[]]>> => (cat === "NEG-AUTO" ? EMER_AUTO : {});
export const urgOk = (cat: string, k: string, sym: unknown): boolean => sym === undefined || (Array.isArray(sym) && sym.length <= 8 && new Set(sym).size === sym.length
  && sym.every((z) => typeof z === "string" && /^[a-z]:[a-z0-9]{2,12}$/.test(z) && (!z.startsWith("u:") || (k === "grua" && Object.hasOwn(urgDe(cat), z)))));
export const urgTxt = (cat: string, sym: unknown): string => (Array.isArray(sym) ? sym.map((z) => urgDe(cat)[String(z)]?.[0]).filter(Boolean).join(", ") : "") || "—";
export type ReglasCat = { kinds: readonly string[]; kindsMin: number; ask: readonly string[]; biz: readonly string[]; caminos: readonly Camino[] };
export const reglasDe = (cat: string): ReglasCat => ({ kinds: kindsDe(cat), kindsMin: kindsMinDe(cat), ask: askDe(cat), biz: bizDe(cat), caminos: caminosDe(cat) });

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
