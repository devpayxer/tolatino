/* Por qué el equipo no aprobó un traspaso, para las dos personas: una lista fija, en ES y EN. Lo que el equipo escribe con sus palabras queda solo en la auditoría.
   Sin "server-only": la pantalla de Colas pinta la misma lista. */
export const MOTIVOS_TRASPASO = {
  no_confirmado: { es: "no pudimos confirmarlo con las dos personas", en: "we could not confirm it with both people" },
  datos: { es: "los datos del negocio no coinciden", en: "the business details do not match" },
  pendiente: { es: "el negocio tiene algo pendiente que resolver antes", en: "the business has something pending to resolve first" },
  cuenta: { es: "una de las dos cuentas no puede hacer este cambio ahora", en: "one of the two accounts cannot make this change right now" },
  otro: { es: "no cumple lo necesario por ahora; escribe a Soporte", en: "it does not meet the requirements for now; write to Support" },
} as const;
export type MotivoTraspaso = keyof typeof MOTIVOS_TRASPASO;
export const motivoTraspaso = (k: unknown): MotivoTraspaso => (typeof k === "string" && Object.hasOwn(MOTIVOS_TRASPASO, k) ? (k as MotivoTraspaso) : "otro");
