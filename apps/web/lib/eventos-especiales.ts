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

/* Minutos que le quedan a un especial con hora límite; null si no tiene hora; 0 si ya pasó. `ahora` = minuto del día en la ciudad, contado desde
   la medianoche del día en que empieza el evento (pasada la medianoche sigue creciendo: 1500 = 1:00 AM del día siguiente); `despues` = la página se
   cargó ya pasada la medianoche de ese día (entonces `ahora` cuenta desde la medianoche nueva). Una hora límite antes de que empiece el evento
   (`inicio`) y antes del mediodía («hasta las 2 AM» en una fiesta de las 10 PM) acaba de madrugada; antes de que empiece y por la tarde
   («hasta las 8:30 PM» en una de las 10 PM), es del mismo día. */
export function quedan(e: Especial, ahora: number, inicio: number | null = null, despues = false): number | null {
  if (e.hasta == null) return null;
  const madrugada = inicio != null && e.hasta < inicio && e.hasta < 720;
  const fin = madrugada ? e.hasta + (despues ? 0 : 1440) : despues ? -1 : e.hasta;
  return Math.max(0, fin - ahora);
}
