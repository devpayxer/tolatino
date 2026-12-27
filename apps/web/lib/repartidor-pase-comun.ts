/* repartidor2-6 · Por qué un pedido que ya salió pasa a otro repartidor. Lo elige el negocio de esta lista (nunca un texto suelto sobre la persona). */
type Bi = { es: string; en: string };
export const RAZONES_PASE = ["vehiculo", "accidente", "no_puede", "ruta", "otro"] as const;
export type RazonPase = (typeof RAZONES_PASE)[number];
export const RAZON_PASE_L: Record<RazonPase, Bi> = {
  vehiculo: { es: "Falló su vehículo", en: "Vehicle problem" }, accidente: { es: "Tuvo un accidente", en: "They had an accident" }, no_puede: { es: "No puede seguir", en: "They cannot continue" },
  ruta: { es: "Otra persona va por esa zona", en: "Someone else is headed that way" }, otro: { es: "Otra razón", en: "Another reason" } };
export const DONDE_MAX = 120;
export type PasePanel = { para: string; de: string | null; donde: string | null; min: number };
export type PaseRep = { id: string; numero: string; negocio: { nombre: string; tel: string | null }; otro: string | null; donde: string | null; calle: string | null; efectivo: number | null; alcohol: boolean; entra: boolean };
