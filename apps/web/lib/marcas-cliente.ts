/* H-2 · Las marcas informativas de un sugerido de Hogar (service_templates.marks) dichas para quien lee la ficha o el panel. Hablan del
   TRABAJO, nunca del negocio: ninguna dice ni parece decir que To'Latino comprobó algo. El nombre corto del Super Admin es otro (lib/marcas/). */
const FRASES: Record<string, { es: string; en: string }> = {
  licencia: { es: "Trabajo que puede pedir licencia", en: "Work that may require a license" },
  hic: { es: "Trabajo que puede pedir registro de contratista", en: "Work that may require contractor registration" },
  permiso: { es: "Puede pedir permiso de la ciudad", en: "May need a city permit" },
  plomo: { es: "Casas antiguas: cuidado con la pintura con plomo", en: "Older homes: watch for lead paint" },
  gas: { es: "Se trabaja con gas o combustión", en: "Involves gas or combustion" },
  pesticida: { es: "Se usan pesticidas", en: "Pesticides are used" },
  en_local: { es: "Se hace en el local", en: "Done at the shop" },
  temporada: { es: "Trabajo de temporada", en: "Seasonal work" },
};
export function marcasDichas(marcas: readonly string[] | null | undefined, es: boolean): string[] {
  return (marcas ?? []).flatMap((k) => (Object.hasOwn(FRASES, k) ? [es ? FRASES[k]!.es : FRASES[k]!.en] : []));
}
