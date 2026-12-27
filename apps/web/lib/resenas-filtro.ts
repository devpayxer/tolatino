/* Lo que una reseña pública nunca lleva (cliente y servidor usan lo mismo; el servidor decide).
   PII: teléfonos y correos. PRIVADO (4m · Doctores y Profesionales): A-number, número de caso de USCIS, diagnósticos y
   medicinas comunes, dosis. */
export const PII = /(\d[\s().-]*){10}|\S+@\S+\.\S+/;
export const PRIVADO = /\bA[\s-]?\d{8,9}\b|\b[A-Z]{3}\d{10}\b|\b(diagn[oó]stic\w*|vih|hiv|sida|c[aá]ncer|diabetes|depresi[oó]n|ansiedad cr[oó]nica|embarazad\w*|aborto|esquizofrenia|bipolar|metformina|insulina|sertralina|fluoxetina|prozac|xanax|alprazolam|adderall|oxicodona|suboxone|metadona|\d+\s?mg)\b/i;

/* Seguridad · S-36 · Doctores y Profesionales: junto al nombre de quien escribe no va lo que pagó, el total, si tenía seguro ni los servicios que recomienda,
   tampoco en las reseñas ya guardadas. Lo aplica el servidor en cada tarjeta (lib/resenas.ts); las cifras del negocio (las barras, «Los más recomendados»)
   se siguen contando en la base. Las demás categorías salen igual. */
export const RESERVADAS: Readonly<Record<string, "salud" | "pro">> = { "NEG-SALUD": "salud", "NEG-PRO": "pro" };
export function publicable<F extends object, A extends object, R>(cat: string, x: { facts: F; answers: A; rec: R[] }): { facts: F; answers: A; rec: R[]; sp: "salud" | "pro" | null } {
  const sp = RESERVADAS[cat] ?? null;
  if (!sp) return { ...x, sp };
  const facts = { ...x.facts } as Record<string, unknown>, answers = { ...x.answers } as Record<string, unknown>;
  for (const k of ["pago", "tot", "seg", "segOk"]) delete facts[k];
  delete answers.seguro;
  return { facts: facts as F, answers: answers as A, rec: [], sp };
}
