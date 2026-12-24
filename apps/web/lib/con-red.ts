"use client";
/* 23 dic (ADM-6) · La forma única de llamar a una acción del servidor desde una pantalla. NUNCA lanza por un fallo de red o del servidor: devuelve
   { ok: false, sinRed: true, msg } y la pantalla se queda como estaba, con lo escrito, el botón encendido otra vez y el motivo en palabras. Sin esto,
   una acción que fallaba dentro de start(async …) tumbaba la pantalla entera. Guardián accionProtegida (guardianes/fragmentos/accion-protegida.mjs).
   - Sin red (lo dice el teléfono): no se manda nada, y se puede afirmar que no se guardó.
   - La señal se cortó a medias, o nadie contestó en ESPERA_MS: el servidor pudo haberlo hecho. Se dice así, no «no se guardó».
   - `repetible: true` SOLO donde repetir es seguro (la acción lleva su clave o mira el estado): el texto invita a tocar otra vez porque no se hace dos veces.
   - Una redirección o un «no existe» de la acción no son fallos: siguen su camino (unstable_rethrow).
   Para los envíos con fetch (Entrar, «Publica tu negocio») está enviarJson (lib/enviar-json.ts), con la misma respuesta. */
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { sinRed } from "@/lib/nativo/senal";
import { SESION_TERMINO } from "@/lib/sesion-termino";

export type Bi = { es: string; en: string };
export type Fallo = { ok: false; sinRed: true; msg: Bi; mensaje: Bi /* lo mismo, con el nombre que usan otras acciones */ };
export const ESPERA_ACCION_MS = 30_000;

export const SIN_CONEXION: Bi = { es: "Sin conexión. No se guardó nada: lo que escribiste sigue aquí.", en: "No connection. Nothing was saved: what you typed is still here." };
const A_MEDIAS: Bi = { es: "Se cortó la conexión y no sabemos si se guardó. Revísalo antes de repetir.", en: "The connection dropped and we can’t tell if it was saved. Check before you repeat it." };
const REPETIBLE: Bi = { es: "Se cortó la conexión. Toca otra vez: si ya se hizo, no se repite.", en: "The connection dropped. Tap again: if it already went through, it won’t happen twice." };
const DEL_SERVIDOR: Bi = { es: "Algo falló de nuestro lado. Lo que escribiste sigue aquí: intenta otra vez en un momento.", en: "Something failed on our side. What you typed is still here: try again in a moment." };
const VERSION_NUEVA: Bi = { es: "Hay una versión nueva de To'Latino. Copia lo que escribiste y recarga la página.", en: "There is a new version of To'Latino. Copy what you typed and reload the page." };
const SIN_SESION: Bi = { es: "Tu sesión terminó y no se guardó nada. Entra otra vez en otra pestaña y vuelve a tocar: lo que escribiste sigue aquí.", en: "Your session ended and nothing was saved. Sign in again in another tab and tap again: what you typed is still here." };

class Tarde extends Error {}

export async function conRed<T>(f: () => Promise<T>, o: { repetible?: boolean; espera?: number } = {}): Promise<T | Fallo> {
  const fallo = (msg: Bi): Fallo => ({ ok: false, sinRed: true, msg, mensaje: msg });
  if (sinRed()) return fallo(SIN_CONEXION);
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const r = await Promise.race([f(), new Promise<never>((_, no) => { t = setTimeout(() => no(new Tarde()), o.espera ?? ESPERA_ACCION_MS); })]);
    // Sin respuesta y sin error: Next ya está llevando a otra página (la sesión terminó). No hay nada que leer.
    return r === undefined ? fallo(o.repetible ? REPETIBLE : A_MEDIAS) : r;
  } catch (e) {
    unstable_rethrow(e);
    if (unstable_isUnrecognizedActionError(e)) return fallo(VERSION_NUEVA);
    if ((e as { digest?: unknown } | null)?.digest === SESION_TERMINO) return fallo(SIN_SESION);
    if (typeof (e as { digest?: unknown } | null)?.digest === "string") return fallo(DEL_SERVIDOR);
    return fallo(o.repetible ? REPETIBLE : A_MEDIAS);
  } finally { clearTimeout(t); }
}

/* La misma, para las acciones del Super Admin (su respuesta trae `mensaje` ya en un idioma). */
export async function conRedAdm<T>(f: () => Promise<T>, en: boolean, o: { repetible?: boolean; espera?: number } = {}): Promise<T | { ok: false; sinRed: true; mensaje: string }> {
  const r = await conRed(f, o);
  return esFallo(r) ? { ok: false, sinRed: true, mensaje: en ? r.msg.en : r.msg.es } : r;
}
export const esFallo = (r: unknown): r is Fallo => !!r && typeof r === "object" && (r as { sinRed?: unknown }).sinRed === true;
