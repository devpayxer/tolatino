/* 23 dic (Br-1, D9) · Buscar casa por grupo: dentro de un grupo todo se cobra igual (al mes, por hora, por fecha o en venta), así «del más barato»
   compara lo mismo con lo mismo. Todo tipo de propiedad (PROP) está en un grupo y solo en uno: lo exige el guardián buscarCasaPorGrupo.
   Son grupos de la propiedad, nunca de quién vive en ella. */
import type { Deal, KindProp } from "./inmuebles-comun";
import { PROP } from "./inmuebles-comun";

export type GrupoCasa = "vivienda" | "terreno" | "local" | "parqueo" | "cocina" | "salon";
export const GRUPOS_CASA: Record<GrupoCasa, { es: string; en: string; kinds: KindProp[] }> = {
  vivienda: { es: "Vivienda", en: "Housing", kinds: ["apto", "casa", "cuarto", "compartida", "amueblado", "opcion", "s8", "mayores", "venta_casa", "condo", "obra", "multi", "rural", "movil"] },
  terreno: { es: "Terrenos y lotes", en: "Land and lots", kinds: ["terreno", "lote_movil"] },
  local: { es: "Locales y bodegas", en: "Commercial space", kinds: ["local", "oficina", "bodega", "almacen"] },
  parqueo: { es: "Estacionamiento", en: "Parking", kinds: ["parqueo"] },
  cocina: { es: "Cocinas por hora", en: "Kitchens by the hour", kinds: ["cocina"] },
  salon: { es: "Salones por fecha", en: "Halls by the date", kinds: ["salon"] },
};
export const kindsDe = (g: GrupoCasa, deal: Deal): KindProp[] => GRUPOS_CASA[g].kinds.filter((k) => PROP[k][deal]);
/* Los grupos que existen en renta o en venta (en venta no hay cocinas por hora). */
export const gruposDe = (deal: Deal) => (Object.keys(GRUPOS_CASA) as GrupoCasa[]).filter((g) => kindsDe(g, deal).length > 0);
