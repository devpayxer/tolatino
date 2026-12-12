/* 9dd-4 (plan docs/diseno/plan/doordash-drive.md §5) · Las clases de lo que DoorDash Drive NO lleva: la marca de un artículo del menú o del mercado
   (items.restricted). La lista cerrada es la de la base (0424 › items_restricted_clase); aquí, una sola vez, sus nombres en ES/EN para el panel (Lo que
   vendes), el checkout y el despacho (lib/drive-despacho.ts › motivoProhibido). Sin «server-only»: la pantalla del panel también la lee.
   BQ: «alcohol» hoy nunca va por Drive y no hay interruptor que lo encienda; la marca de 21+ del mercado (age_min) cuenta igual sin marcarla. */
type Bi = { es: string; en: string };
export const CLASES_RESTRINGIDAS = ["alcohol", "tabaco", "receta", "cannabis", "armas", "peligrosos", "tarjetas_regalo", "animales"] as const;
export type ClaseRestringida = (typeof CLASES_RESTRINGIDAS)[number];
export const CLASE_NOMBRE: Record<ClaseRestringida, Bi> = {
  alcohol: { es: "alcohol", en: "alcohol" }, tabaco: { es: "tabaco o vape", en: "tobacco or vape" }, receta: { es: "medicina con receta", en: "prescription medicine" },
  cannabis: { es: "cannabis o CBD", en: "cannabis or CBD" }, armas: { es: "armas o municiones", en: "weapons or ammunition" }, peligrosos: { es: "materiales peligrosos", en: "hazardous materials" },
  tarjetas_regalo: { es: "tarjetas de regalo de alto valor", en: "high-value gift cards" }, animales: { es: "animales vivos", en: "live animals" },
};
export const esClaseRestringida = (x: unknown): x is ClaseRestringida => typeof x === "string" && (CLASES_RESTRINGIDAS as readonly string[]).includes(x);
