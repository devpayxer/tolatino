/* Los verbos del historial del catálogo por subcategoría: uno solo para Catalogo y para la ficha de Experiencia y servicios,
   con TODAS las acciones catalogo.sub.* para que nunca se lea una clave cruda. */
type EF = (es: string, en: string) => string;
export const VERBO_SUB = (E2: EF): Record<string, string> => ({
  "catalogo.sub.agregar": E2("agregó la subcategoría", "added the subcategory"), "catalogo.sub.quitar": E2("quitó la subcategoría", "removed the subcategory"), "catalogo.sub.restaurar": E2("restauró la subcategoría", "restored the subcategory"),
  "catalogo.sub.nombre": E2("cambió el nombre de la subcategoría", "renamed the subcategory"), "catalogo.sub.mover": E2("movió la subcategoría", "moved the subcategory"),
  "catalogo.sub.fusionar": E2("fusionó la subcategoría", "merged the subcategory"), "catalogo.sub.separar": E2("separó la subcategoría", "split the subcategory"),
  "catalogo.sub.perfil": E2("cambió la experiencia de la subcategoría", "changed the subcategory experience"), "catalogo.sub.perfil_crear": E2("creó la experiencia de la subcategoría", "created the subcategory experience"),
  "catalogo.sub.plantilla_agregar": E2("agregó un servicio sugerido", "added a suggested service"), "catalogo.sub.plantilla_editar": E2("editó un servicio sugerido", "edited a suggested service"),
  "catalogo.sub.plantilla_control": E2("cambió el control de un servicio sugerido", "changed a suggested service’s control"),
  "catalogo.sub.control": E2("cambió el permiso que pide la subcategoría", "changed the permit the subcategory needs"),
  "catalogo.permiso.regla_agregar": E2("agregó una regla de permiso", "added a permit rule"), "catalogo.permiso.regla_encender": E2("encendió una regla de permiso", "turned on a permit rule"), "catalogo.permiso.regla_apagar": E2("apagó una regla de permiso", "turned off a permit rule"),
  "catalogo.permiso.grupo_encender": E2("encendió juntos los sugeridos de un permiso", "turned on a permit’s suggestions together"), "catalogo.permiso.grupo_apagar": E2("apagó juntos los sugeridos de un permiso", "turned off a permit’s suggestions together"),
  "catalogo.sub.plantilla_apagar": E2("apagó un servicio sugerido", "turned off a suggested service"), "catalogo.sub.plantilla_encender": E2("encendió un servicio sugerido", "turned on a suggested service"),
  "catalogo.sub.plantilla_orden": E2("cambió el orden de un servicio", "changed a service’s order"),
  // CA-4 · La experiencia de la categoría, sus familias y sus tipos de negocio.
  "catalogo.seguro.agregar": E2("agregó una compañía de seguros", "added an insurance company"), "catalogo.seguro.abrir_estado": E2("agregó los seguros públicos de un estado", "added a state’s public insurance"),
  "catalogo.seguro.ocultar": E2("ocultó un seguro", "hid an insurance"), "catalogo.seguro.mostrar": E2("volvió a mostrar un seguro", "showed an insurance again"),
  "catalogo.seguro.plan_agregar": E2("agregó un plan de seguro", "added an insurance plan"), "catalogo.seguro.plan_ocultar": E2("ocultó un plan de seguro", "hid an insurance plan"), "catalogo.seguro.plan_mostrar": E2("volvió a mostrar un plan de seguro", "showed an insurance plan again"),
  "catalogo.sub.tipo": E2("cambió el tipo de negocio de la subcategoría", "changed the subcategory’s business type"),
  "catalogo.cat.experiencia_encender": E2("encendió la experiencia por subcategoría", "turned on the per-subcategory experience"),
  "catalogo.cat.experiencia_apagar": E2("apagó la experiencia por subcategoría", "turned off the per-subcategory experience"),
  "catalogo.familia.agregar": E2("agregó una familia", "added a family"), "catalogo.familia.nombre": E2("cambió el nombre de una familia", "renamed a family"),
  "catalogo.familia.orden": E2("cambió el orden de una familia", "changed a family’s order"), "catalogo.familia.apagar": E2("apagó una familia", "turned off a family"),
  "catalogo.familia.encender": E2("encendió una familia", "turned on a family"), "catalogo.tipo.nombre": E2("cambió el nombre de un tipo de negocio", "renamed a business type"),
  "catalogo.tipo.orden": E2("cambió el orden de un tipo de negocio", "changed a business type’s order"), "catalogo.tipo.apagar": E2("apagó un tipo de negocio", "turned off a business type"),
  "catalogo.tipo.encender": E2("encendió un tipo de negocio", "turned on a business type"),
});
