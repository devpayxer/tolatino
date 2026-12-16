/* C-016 · Los especiales de un evento (columna events.specials, 0475): «cubetazo 2×$20 hasta las 10», «tacos a $1 toda la noche». Cada uno es un
   texto en los dos idiomas y, si tiene hora límite, el minuto del día en que se acaba (hora de la ciudad). Aquí viven el tipo, la forma que se acepta
   al guardar y lo que le queda a uno hoy; el Inicio, la ficha del evento, el panel y el Super Admin usan lo mismo. Pura: sin red ni base. */

export type Especial = { t: { es: string; en: string }; hasta: number | null };

export const MAX_ESPECIALES = 6;
const MAX_TEXTO = 80;

/* La forma que se guarda: hasta 6, texto de 2 a 80 letras en cada idioma (si falta uno, se copia el otro), hasta = 0–1439 o null. Lo que no cumple
   se rechaza entero (null), nunca se recorta en silencio. */
export function especialesValidos(v: unknown): Especial[] | null {
  if (!Array.isArray(v) || v.length > MAX_ESPECIALES) return null;
  const out: Especial[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") return null;
    const o = x as { t?: unknown; hasta?: unknown };
    const t = o.t as { es?: unknown; en?: unknown } | undefined;
    const es = typeof t?.es === "string" ? t.es.trim() : "", en = typeof t?.en === "string" ? t.en.trim() : "";
    const a = es || en, b = en || es;
    if (a.length < 2 || a.length > MAX_TEXTO || b.length > MAX_TEXTO) return null;
    const h = o.hasta;
    if (h !== null && h !== undefined && !(Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 1439)) return null;
    out.push({ t: { es: a, en: b }, hasta: h == null ? null : (h as number) });
  }
  return out;
}

/* Lo de la base, sin confiar en ella: lo que no tiene forma se ignora (para mostrar, no para guardar). */
export function especialesDe(v: unknown): Especial[] {
  return Array.isArray(v) ? (especialesValidos(v.slice(0, MAX_ESPECIALES)) ?? []) : [];
}

/* Minutos que le quedan hoy a un especial con hora límite (ahora = minuto del día en la ciudad); null si no tiene hora; 0 si ya pasó. Si el evento
   empieza de noche (inicio) y el especial acaba antes de esa hora («hasta las 2 AM»), se acaba de madrugada: cuenta hasta el día siguiente. */
export function quedan(e: Especial, ahora: number, inicio: number | null = null): number | null {
  if (e.hasta == null) return null;
  const fin = inicio != null && e.hasta < inicio ? e.hasta + 1440 : e.hasta;
  const ya = inicio != null && ahora < inicio && e.hasta < inicio ? ahora + 1440 : ahora;
  return Math.max(0, fin - ya);
}
