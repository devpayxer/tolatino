/* ASE, inspector autorizado y trabaja con seguros: las claves y la etiqueta de filtro verificada (filter_values) que corresponde a cada una. */
export const ETIQUETAS_EDITABLES = ["ase", "inspector_pa", "seguro_choques"] as const;
export type EtiquetaClave = (typeof ETIQUETAS_EDITABLES)[number];
export const FILTRO_ETIQUETA: Record<EtiquetaClave, string> = { ase: "ase", inspector_pa: "inspector", seguro_choques: "seguro" };
