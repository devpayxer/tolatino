/* ADM-32/33 (23 dic) · LA comprobación de una fecha u hora escrita a mano: «2026-02-30» o «2026-13-45 99:00» tienen la forma pero no existen, y la base
   falla al convertirlas (o el navegador las pasa a marzo sin decirlo). Sin importaciones: la usan el servidor y las pantallas. */
export const NO_EXISTE = { es: "Esa fecha no existe.", en: "That date does not exist." };
/* ¿Es un día que existe (AAAA-MM-DD)? */
export const diaReal = (iso: string | null): iso is string => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const d = new Date(`${iso}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso; };
/* ¿«AAAA-MM-DD HH:MM» (o con T) de un día que existe y una hora de reloj? */
export const fechaHoraReal = (x: string): boolean => { const m = /^(\d{4}-\d{2}-\d{2})[ T](?:[01]\d|2[0-3]):[0-5]\d$/.exec(x); return !!m && diaReal(m[1]!); };
/* ¿Tiene la forma de fecha (con o sin hora)? Para decir «no existe» en vez de «así se escribe». */
export const formaDeFecha = (x: string) => /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?$/.test(x);
/* Como la landing dice el día de apertura («1 de marzo de 2027» · «March 1, 2027»). Solo con un día real. */
export const diaDeApertura = (iso: string, lang: "es" | "en") => new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
