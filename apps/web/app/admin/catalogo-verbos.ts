/* Los verbos del historial del catálogo por subcategoría: uno solo para Catalogo y para la ficha de Experiencia y servicios,
   con TODAS las acciones catalogo.sub.* para que nunca se lea una clave cruda. */
type EF = (es: string, en: string) => string;
export const VERBO_SUB = (E2: EF): Record<string, string> => ({
  "catalogo.sub.agregar": E2("agregó la subcategoría", "added the subcategory"), "catalogo.sub.quitar": E2("quitó la subcategoría", "removed the subcategory"), "catalogo.sub.restaurar": E2("restauró la subcategoría", "restored the subcategory"),
  "catalogo.sub.nombre": E2("cambió el nombre de la subcategoría", "renamed the subcategory"), "catalogo.sub.mover": E2("movió la subcategoría", "moved the subcategory"),
  "catalogo.sub.fusionar": E2("fusionó la subcategoría", "merged the subcategory"), "catalogo.sub.separar": E2("separó la subcategoría", "split the subcategory"),
  "catalogo.sub.perfil": E2("cambió la experiencia de la subcategoría", "changed the subcategory experience"), "catalogo.sub.perfil_crear": E2("creó la experiencia de la subcategoría", "created the subcategory experience"),
  "catalogo.sub.plantilla_agregar": E2("agregó un servicio sugerido", "added a suggested service"), "catalogo.sub.plantilla_editar": E2("editó un servicio sugerido", "edited a suggested service"),
  "catalogo.sub.plantilla_apagar": E2("apagó un servicio sugerido", "turned off a suggested service"), "catalogo.sub.plantilla_encender": E2("encendió un servicio sugerido", "turned on a suggested service"),
  "catalogo.sub.plantilla_orden": E2("cambió el orden de un servicio", "changed a service’s order"),
});
