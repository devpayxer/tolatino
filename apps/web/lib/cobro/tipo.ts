/* Contrato de formas de cobro (22 dic, previo a CA-7b; docs/diseno/plan/catalogo-abierto.md). UN archivo por categoría en esta carpeta: la ÚNICA lista de las
   formas (svc_kind) que su motor sabe guardar y cobrar HOY. De aquí las leen catalogo-kinds.ts, las constantes de los validadores, los rótulos
   (catalogo-sub-comun.ts) y el generador (scripts/catalogo/generar.mjs). Datos puros: sin «server-only» y sin importar nada que corra (solo este tipo),
   porque también los lee el navegador y los cargan solos los guardianes y las pruebas. Guardián formaConMotor.
   Cómo agrega un carril una forma: docs/mapas/catalogo-por-subcategoria.md §8. */
export type CobroCat = {
  cat: string; // NEG-…
  motor: string | null; // «ruta#función» del validador que la guarda; null solo con kinds vacío
  kinds: readonly string[]; // las claves, en el orden en que se ofrecen; todas están en charge_kinds (0525)
  /* El nombre de las formas que esta categoría TRAE (una que ya nombra otro archivo no se repite). Es el mismo de charge_kinds.name. */
  etiquetas: Readonly<Record<string, { es: string; en: string }>>;
};
