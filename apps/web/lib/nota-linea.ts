import { PII } from "./resenas-filtro";
import { normalizarDatos } from "./texto-datos";

/* P-1 (DA) · La nota corta por línea («sin hueso, en trozos chicos»). ÚNICO lugar de su regla: el teléfono la usa para avisar antes de enviar y el
   servidor la vuelve a correr y decide. Pura (sin base ni cookies). Hoy la usa el mercado; Comida la adopta en P-2.
   - Hasta 200 (como operation_lines.instructions). Más larga se rechaza: cortarla en silencio podría quitar justo el «sin hueso».
   - Sin teléfonos, correos ni enlaces: el filtro de las reseñas y la Comunidad (PII) sobre el texto como lo leería una persona (normalizarDatos). */
type Bi = { es: string; en: string };
export const NOTA_LINEA_MAX = 200;
// Las terminaciones que también son palabras («delgado.me lo») solo cuentan con «/» detrás.
const ENLACE = /https?:\/\/|\bwww\.|\bwa\.me\b|\b[a-z0-9-]+\.(?:com|net|org|info|biz|app|link|shop|store)\b|\b[a-z0-9-]+\.(?:me|co|us|io|ly|gl|gg|tv)\//i;
export type NotaLinea = { ok: true; nota: string | null } | { ok: false; msg: Bi };
export function notaLinea(x: unknown): NotaLinea {
  const t = typeof x === "string" ? x.replace(/[\u0000-\u001F\u007F]+/g, " ").trim() : "";
  const leido = normalizarDatos(t).trim();
  if (!leido) return { ok: true, nota: null };
  if ([...t].length > NOTA_LINEA_MAX) return { ok: false, msg: { es: `La nota es de hasta ${NOTA_LINEA_MAX} letras.`, en: `The note can be up to ${NOTA_LINEA_MAX} characters.` } };
  if (PII.test(leido) || ENLACE.test(leido)) return { ok: false, msg: { es: "En la nota no van teléfonos, correos ni enlaces.", en: "No phone numbers, emails or links in the note." } };
  return { ok: true, nota: t };
}
