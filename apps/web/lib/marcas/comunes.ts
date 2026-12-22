/* Las marcas que usan varias categorías con el mismo significado. Una que solo usa una va en su archivo. */
import type { NombreMarca } from "./tipo";
export const COMUNES: Readonly<Record<string, NombreMarca>> = {
  licencia: { es: "Pide licencia", en: "License required" },
  domicilio: { es: "A domicilio", en: "At your location" },
  consulta_previa: { es: "Con consulta previa", en: "Consultation first" },
  en_linea: { es: "En línea", en: "Online" },
  prueba_gratis: { es: "Primera clase gratis", en: "First class free" },
  menores: { es: "Para niños o jóvenes", en: "For kids or teens" },
  opcional: { es: "Opcional", en: "Optional" },
  no_legal: { es: "No es asesoría legal", en: "Not legal advice" },
  informacion: { es: "Información general", en: "General information" },
  encargo: { es: "Por encargo", en: "Made or ordered on request" },
};
